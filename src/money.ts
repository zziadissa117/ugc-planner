// What the work pays.
//
// One formula, in his words: "$ per post x posts per day" - now per WEEK,
// because that is how most contracts are written. $35 a post and seven posts a
// week is $245 a week, $35 a day. Three platforms does not make it $105, and a
// backlog of old videos marked posted in one sitting does not make it $455 -
// both of those were real figures this screen showed, and both came from
// counting something other than the campaign's own numbers.
//
// The week is the base unit and the rest follow from it: a day is a seventh, a
// month is 30/7 of a week (the same thirty-day month as before). Computed once
// from the week and rounded once, so the three never disagree by a stray cent.
//
// There are two exceptions, and both are things he told the app rather than
// things it worked out:
//
//   - a month he corrected by hand, for a deal no per-video rate can express
//     (Pump.Fun is a retainer; Inflow pays per completed 60-post cycle)
//   - a campaign that pays for each platform separately, where the same video
//     on Instagram, TikTok and YouTube really does earn three times
//
// That second one looks exactly like the bug this file exists to prevent, and
// the difference is the whole point: the old $105 came from the app DERIVING
// pay from the account list on its own. Here the campaign carries a flag he
// set, and the default is off. Nothing infers it.
//
// Everything is integer cents. Division happens only at the display edge.

import type { Campaign, CampaignAccount } from './data'
import { canPostFrom } from './data'
import { isRetainer } from './data/campaignKind'
import { deliverableCents, paysPerPlatform } from './data/earnings'
import { baseRateCents, formatBps, hasBasePay, hasCpm, isShare, paysOnResults, shareOf } from './data/payModel'

/** Days used for the week and month figures. Fixed rather than calendar-aware
 *  on purpose: this is what the work pays at his current quota, not a ledger
 *  of a particular month, so "a month" is thirty days of it. */
export const DAYS_PER_WEEK = 7
export const DAYS_PER_MONTH = 30

export interface PeriodEarnings {
  dayCents: number
  weekCents: number
  monthCents: number
}

/** Accounts of this campaign he can actually post from today. */
function postableAccounts(
  campaign: Campaign,
  accounts: readonly CampaignAccount[],
): CampaignAccount[] {
  return accounts.filter(
    (account) => account.campaign_id === campaign.id && account.is_active && canPostFrom(account),
  )
}

/** How many times one deliverable is paid for.
 *
 *  One, unless the campaign says each platform pays separately - and then it
 *  is the number of accounts he can post from, because an account still
 *  warming up earns nothing yet. Never fewer than one: a campaign with no
 *  ready account is handled by campaignIsLive, and returning zero here would
 *  quietly report a rate of nothing instead. */
export function payingPlatforms(
  campaign: Campaign,
  accounts: readonly CampaignAccount[] = [],
): number {
  if (!paysPerPlatform(campaign, accounts)) return 1
  return Math.max(1, postableAccounts(campaign, accounts).filter((account) => !account.bonus_only).length)
}

/** What one week of this campaign pays, or null when it has no rate saved.
 *
 *  What one deliverable is worth across its platforms (see deliverableCents -
 *  one rate once, or each paying platform's own rate added up when platforms
 *  pay separately) times the posts the campaign owes a week. Null rather than
 *  zero: a campaign whose rate nobody has typed yet pays an unknown amount,
 *  and showing $0.00 would be a claim about his earnings rather than a gap in
 *  what the app was told. Null for a retainer too: it pays the month he
 *  typed, and posts times a rate would be a different deal. */
export function weeklyEarningsCents(
  campaign: Campaign,
  accounts: readonly CampaignAccount[] = [],
): number | null {
  if (isRetainer(campaign)) return null
  const each = deliverableCents(campaign, accounts)
  if (each === null) return null
  return each * campaign.posts_per_week
}

/** A day of the same: a seventh of the week. */
export function dailyEarningsCents(
  campaign: Campaign,
  accounts: readonly CampaignAccount[] = [],
): number | null {
  const week = weeklyEarningsCents(campaign, accounts)
  return week === null ? null : Math.round(week / DAYS_PER_WEEK)
}

/** Day, week and month from a week's pay. */
export function periodsFromWeek(weekCents: number): PeriodEarnings {
  return {
    dayCents: Math.round(weekCents / DAYS_PER_WEEK),
    weekCents,
    monthCents: Math.round((weekCents * DAYS_PER_MONTH) / DAYS_PER_WEEK),
  }
}

/** True when the month shown is his own correction rather than the estimate.
 *
 *  Loose `!= null` on purpose, so an undefined reads as "no correction" too. A
 *  campaign row pulled from the server before this column existed arrives
 *  without the field at all, and a strict check would have treated that
 *  absence as a figure and turned every total into NaN. */
export function hasMonthlyOverride(campaign: Campaign): boolean {
  return campaign.monthly_pay_override_cents != null
}

/** What this campaign pays in a month: his figure where he has given one, the
 *  estimate otherwise, and null when there is neither. */
export function monthlyPayCents(
  campaign: Campaign,
  accounts: readonly CampaignAccount[] = [],
): number | null {
  if (hasMonthlyOverride(campaign)) return campaign.monthly_pay_override_cents as number
  const week = weeklyEarningsCents(campaign, accounts)
  return week === null ? null : periodsFromWeek(week).monthCents
}

/** Campaigns ordered by what they pay, best first.
 *
 *  "Pays" is the month figure every screen already shows - his own where he
 *  gave one, the estimate otherwise - so the order on the screen agrees with
 *  the numbers beside it. A campaign with no rate saved has no known pay, and
 *  unknown is not zero: it goes last rather than being ranked as if it paid
 *  nothing. Ties fall back to the rate per video, then to the name, so the
 *  order never shuffles between renders. */
export function byBestPay<T extends Campaign>(
  campaigns: readonly T[],
  accounts: readonly CampaignAccount[] = [],
): T[] {
  const month = new Map(campaigns.map((c) => [c.id, monthlyPayCents(c, accounts)]))
  return [...campaigns].sort((a, b) => {
    const pa = month.get(a.id) ?? null
    const pb = month.get(b.id) ?? null
    if (pa === null && pb !== null) return 1
    if (pb === null && pa !== null) return -1
    if (pa !== null && pb !== null && pa !== pb) return pb - pa
    const ra = baseRateCents(a) ?? -1
    const rb = baseRateCents(b) ?? -1
    return rb - ra || a.name.localeCompare(b.name)
  })
}

/** Campaigns in the order the Post screen shows them: the ones he has placed
 *  himself first, by the position he gave them, then every campaign he has
 *  not placed in best-pay order - so a new campaign lands at the end rather
 *  than shoving his arrangement around. With nothing placed this is exactly
 *  byBestPay. */
export function inPostOrder<T extends Campaign>(
  campaigns: readonly T[],
  accounts: readonly CampaignAccount[] = [],
): T[] {
  const ranked = byBestPay(campaigns, accounts)
  const placed = ranked
    .filter((c) => c.post_position != null)
    .sort((a, b) => (a.post_position as number) - (b.post_position as number))
  return [...placed, ...ranked.filter((c) => c.post_position == null)]
}

/** True once he has arranged the Post screen himself. */
export function hasOwnPostOrder(campaigns: readonly Campaign[]): boolean {
  return campaigns.some((c) => c.post_position != null)
}

export function campaignEarnings(
  campaign: Campaign,
  accounts: readonly CampaignAccount[] = [],
): PeriodEarnings | null {
  if (!hasMonthlyOverride(campaign)) {
    const week = weeklyEarningsCents(campaign, accounts)
    return week === null ? null : periodsFromWeek(week)
  }

  // Working back from his monthly figure, so the three periods agree with each
  // other rather than one of them quietly contradicting the number he typed.
  // The month stays exactly what he said; the day is what it divides into.
  const month = campaign.monthly_pay_override_cents as number
  const perDay = Math.round(month / DAYS_PER_MONTH)
  return { dayCents: perDay, weekCents: perDay * DAYS_PER_WEEK, monthCents: month }
}

/** True when this campaign's pay counts right now.
 *
 *  Active, and with at least one account he can actually post from: switched
 *  on, and marked ready. One is the whole test even where each platform pays
 *  separately - the others change what it is worth, not whether it counts.
 *
 *  `canPostFrom` is the same function the Post tab uses, deliberately. If this
 *  screen decided "ready" for itself the two would drift, and MONEY would be
 *  counting campaigns POST refuses to show him a box for. */
export function campaignIsLive(
  campaign: Campaign,
  accounts: readonly CampaignAccount[],
): boolean {
  if (!campaign.is_active) return false
  return postableAccounts(campaign, accounts).length > 0
}

/** Every campaign that has a figure, added together.
 *
 *  Months are summed exactly rather than multiplied back up from the day
 *  total: where he has corrected a month, that number is the one he is owed,
 *  and a rounded day times thirty would quietly disagree with it. */
export function totalEarnings(
  campaigns: readonly Campaign[],
  accounts: readonly CampaignAccount[] = [],
): PeriodEarnings {
  return campaigns.reduce<PeriodEarnings>(
    (sum, campaign) => {
      const earnings = campaignEarnings(campaign, accounts)
      if (earnings === null) return sum
      return {
        dayCents: sum.dayCents + earnings.dayCents,
        weekCents: sum.weekCents + earnings.weekCents,
        monthCents: sum.monthCents + earnings.monthCents,
      }
    },
    { dayCents: 0, weekCents: 0, monthCents: 0 },
  )
}

/** Campaigns with no figure because the pay was never typed - no rate, and no
 *  month he has given (for a retainer, the month is the pay). */
export function campaignsWithoutRate(
  campaigns: readonly Campaign[],
  accounts: readonly CampaignAccount[] = [],
): Campaign[] {
  return campaigns.filter((campaign) => hasBasePay(campaign) && monthlyPayCents(campaign, accounts) === null)
}

/** Campaigns where some of the pay depends on views, ad spend or sales and
 *  he has not given a month for them: that part is in no total, because it is
 *  not known - a CPM campaign is not a campaign paying nothing. Base + CPM
 *  is here too, with its fixed part already counted. */
export function campaignsPaidOnResults(campaigns: readonly Campaign[]): Campaign[] {
  return campaigns.filter((campaign) => paysOnResults(campaign) && !hasMonthlyOverride(campaign))
}

/** The part of a deal that depends on views, ad spend or sales, in a few
 *  words - "$2.00 CPM", "10% of GMV" - or just its kind ("CPM", "% of GMV")
 *  while the amount is not saved yet. Null for Base, which has no such part. */
export function resultsTerms(campaign: Campaign): string | null {
  if (hasCpm(campaign)) return campaign.cpm_cents == null ? 'CPM' : `${formatCents(campaign.cpm_cents)} CPM`
  if (isShare(campaign)) {
    const of = `of ${shareOf(campaign)}`
    return campaign.share_bps == null ? `% ${of}` : `${formatBps(campaign.share_bps)} ${of}`
  }
  return null
}

/** The whole deal in a few words - "$35.00 a post", "$35.00 a post + $2.00
 *  CPM", "10% of GMV", "$1500.00 a month" for a retainer - or null when
 *  nothing about its pay is saved yet. */
export function payTerms(campaign: Campaign): string | null {
  const retainer = isRetainer(campaign)
  const fixed = retainer ? campaign.monthly_pay_override_cents : baseRateCents(campaign)
  const base = fixed == null ? null : `${formatCents(fixed)} ${retainer ? 'a month' : 'a post'}`
  const results = resultsTerms(campaign)
  if (base === null && !paysOnResults(campaign)) return null
  return [base, results].filter((part): part is string => part !== null).join(' + ')
}

/** A fixed approximation, not a live rate - the app is local-first and works
 *  fully offline, so this deliberately does not fetch one. It is labelled as
 *  approximate everywhere it is shown; update this constant by hand if it
 *  drifts far from the real rate. */
export const USD_TO_CAD_RATE = 1.37

export function toCadCents(usdCents: number): number {
  return Math.round(usdCents * USD_TO_CAD_RATE)
}

/** The other way: a CAD amount as USD, at the same fixed approximate rate. */
export function toUsdCents(cadCents: number): number {
  return Math.round(cadCents / USD_TO_CAD_RATE)
}

/** His side income for a day in USD cents - each amount as he typed it, a
 *  CAD one converted - so it adds into "Made today" beside the UGC money. */
export function sideIncomeUsdCents(entries: readonly { amount_cents: number; currency: 'USD' | 'CAD' }[]): number {
  return entries.reduce((sum, e) => sum + (e.currency === 'CAD' ? toUsdCents(e.amount_cents) : e.amount_cents), 0)
}

/** The same with thousands grouped - "$1,650.00" - for the money dashboard,
 *  where a month in the thousands is the headline. Integer arithmetic; the
 *  grouping is only commas put into the whole dollars. */
export function formatCentsGrouped(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  const dollars = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}$${dollars}.${String(absolute % 100).padStart(2, '0')}`
}

/** Integer cents in, a readable figure out. The division happens at the edge,
 *  for display only - storage is always integer cents. */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  return `${sign}$${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`
}
