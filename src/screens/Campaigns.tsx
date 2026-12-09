import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'

import { ChevronRightIcon, PlatformGlyph, PlusIcon } from '../components/icons'
import { CARD_CLASS, buttonClass } from '../components/styles'
import { Card, ScreenHeader, SectionLabel } from '../components/ui'
import type { Campaign, CampaignAccount } from '../data'
import { hasAccountsAdded } from '../data/accountsAdded'
import { isRetainer, isTrybe } from '../data/campaignKind'
import { recordingGroups } from '../data/campaignOrder'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { formatViews } from '../data/views'
import {
  byBestPay,
  campaignEarnings,
  campaignsPaidOnResults,
  campaignsWithoutRate,
  formatCents,
  formatCentsGrouped,
  hasMonthlyOverride,
  resultsTerms,
  toCadCents,
  totalEarnings,
} from '../money'
import { SPRINGS, prefersReducedMotion, useSpring } from '../motion'

/** Every campaign, as tiles, in the order he records them.
 *
 *  "Campaigns that need high-quality videos come first - they are recorded
 *  first in a batch; quick and easy ones last." So the campaigns with a
 *  minimum number of views are one group at the top and the rest a group
 *  under it (src/data/campaignOrder.ts), each best-pay first. This is the
 *  Campaigns list only: the Post screen keeps the order he set by hand.
 *
 *  A tile holds the name, the platforms as logos, what it pays a day and -
 *  for a high-quality one - the minimum views. Everything else is one tap
 *  away on the campaign page.
 *
 *  The money sits at the bottom, small: what finishing every post pays a
 *  day, and what the signed contracts come to a month. It used to be a tab
 *  of its own. */
export function Campaigns() {
  const data = useData()
  const [loaded] = useLoaded(async () => {
    const [campaigns, accounts, archived] = await Promise.all([
      data.listCampaigns(),
      data.listCampaignAccounts(),
      data.listArchivedCampaigns(),
    ])
    return { campaigns, accounts, archived: archived.length }
  }, [data])
  const campaigns = loaded?.campaigns ?? null
  const accounts = loaded?.accounts ?? []
  const { highQuality, quick } = recordingGroups(byBestPay(campaigns ?? [], accounts))
  const archived = loaded?.archived ?? 0

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-8">
      <ScreenHeader
        kicker="Campaigns"
        title="Your campaigns"
        aside={
          campaigns !== null && campaigns.length > 0 ? (
            <Link to="/campaigns/new" aria-label="New campaign" className={buttonClass('now', 'small')}>
              <PlusIcon className="h-4 w-4" />
              New
            </Link>
          ) : null
        }
      />

      {campaigns === null ? null : campaigns.length === 0 ? (
        <div className={`${CARD_CLASS} flex flex-col items-start gap-4 p-6`}>
          <p className="text-base text-text-dim">No campaigns yet.</p>
          <Link to="/campaigns/new" aria-label="New campaign" className={buttonClass('now')}>
            <PlusIcon className="h-5 w-5" />
            Add a campaign
          </Link>
        </div>
      ) : (
        <>
          {highQuality.length > 0 ? (
            <Group label="High quality - record first" campaigns={highQuality} accounts={accounts} />
          ) : null}
          {quick.length > 0 ? (
            <Group label="Quick and easy - last" campaigns={quick} accounts={accounts} offset={highQuality.length} />
          ) : null}
          <MoneySummary campaigns={campaigns} accounts={accounts} />
        </>
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {campaigns !== null && campaigns.length === 0 ? (
          <Link to="/money/history" className="meta text-state-later underline underline-offset-4">
            Earnings history
          </Link>
        ) : null}
        {archived > 0 ? (
          <Link to="/campaigns/archived" className="meta text-state-later underline underline-offset-4">
            Archived ({archived})
          </Link>
        ) : null}
      </div>
    </section>
  )
}

function Group({
  label,
  campaigns,
  accounts,
  offset = 0,
}: {
  label: string
  campaigns: readonly Campaign[]
  accounts: readonly CampaignAccount[]
  /** How many tiles came before this group, so the stagger carries on. */
  offset?: number
}) {
  return (
    <div className="flex flex-col gap-3">
      <SectionLabel trailing={campaigns.length}>{label}</SectionLabel>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {campaigns.map((campaign, index) => (
          <li key={campaign.id} className="settle-in flex" style={{ '--i': offset + index } as CSSProperties}>
            <CampaignTile campaign={campaign} accounts={accounts} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One campaign: name, platform logos, pay a day, and the minimum views when
 *  it has one.
 *
 *  The day is the same figure the campaign page shows - a seventh of the
 *  week, or a thirtieth of the month he corrected - so the two never
 *  disagree. No rate reads "not saved yet" rather than a number. */
function CampaignTile({
  campaign,
  accounts,
}: {
  campaign: Campaign
  accounts: readonly CampaignAccount[]
}) {
  const earnings = campaignEarnings(campaign, accounts)
  // What depends on views, ad spend or sales - "$2.00 CPM", "10% of GMV" -
  // said as the deal, never turned into a guessed figure.
  const results = hasMonthlyOverride(campaign) ? null : resultsTerms(campaign)
  const platforms = accounts
    .filter((a) => a.campaign_id === campaign.id && a.is_active)
    .map((a) => ({ id: a.id, platform: a.platform }))

  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className={`${CARD_CLASS} press flex min-w-0 flex-1 flex-col gap-4 p-4 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-edge-lit`}
    >
      <div className="min-w-0">
        <h3 className="display break-words text-xl text-text md:text-2xl">{campaign.name}</h3>
        {platforms.length === 0 ? null : (
          // Logos only, wrapping freely: a glyph never sits in a slot sized
          // for a name.
          <p
            role="img"
            aria-label={platforms.map((p) => p.platform).join(', ')}
            className="mt-3 flex flex-wrap gap-3 text-text"
          >
            {platforms.map((p) => (
              <PlatformGlyph key={p.id} platform={p.platform} className="h-6 w-6" />
            ))}
          </p>
        )}
        {/* Red: nobody can post from this campaign yet. Never for Trybe,
            which has no accounts by design. */}
        {isTrybe(campaign) || hasAccountsAdded(accounts, campaign.id) ? null : (
          <p className="meta mt-3 font-semibold text-state-blocked">add your accounts</p>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div>
          <p className="label text-state-later">{earnings === null && results ? 'pays' : 'per day'}</p>
          {earnings !== null ? (
            <>
              <p className="numeric mt-1 text-[1.625rem] font-semibold leading-none text-text md:text-[1.875rem]">
                {formatCents(earnings.dayCents)}
              </p>
              {results ? <p className="numeric meta mt-1.5 text-text-dim">+ {results}</p> : null}
            </>
          ) : results ? (
            <p className="numeric mt-1 text-lg font-semibold leading-tight text-text">{results}</p>
          ) : (
            <p className="mt-1 text-base text-state-later">not saved yet</p>
          )}
        </div>
        {campaign.min_views == null ? null : (
          <div>
            <p className="label text-state-later">min views</p>
            <p className="numeric mt-1 text-xl font-semibold leading-none text-text">
              {formatViews(campaign.min_views)}
            </p>
          </div>
        )}
      </div>
    </Link>
  )
}

/** What the campaigns pay, under the list, as a small dashboard - "make it
 *  cooler, like a dashboard-looking thing... more flamboyant and keep it very
 *  professional."
 *
 *  The headline is the signed contracts a month, rolling up when the screen
 *  opens, with its rough CAD beside it; under it what finishing every post
 *  pays a day and a week; then each campaign's share of the month as a bar.
 *  The figures are the same as everywhere else (src/money.ts): a week is the
 *  deliverable's value x posts a week, a day a seventh of it, a month 30/7 of
 *  it - or his own month where he corrected one. A campaign with no figure is
 *  left out and named, because unknown is not zero. Blue is the look here,
 *  not a state: nothing on it is green, because nothing on it is posted. */
function MoneySummary({
  campaigns,
  accounts,
}: {
  campaigns: readonly Campaign[]
  accounts: readonly CampaignAccount[]
}) {
  const totals = totalEarnings(campaigns, accounts)
  const unrated = campaignsWithoutRate(campaigns, accounts)
  // What is missing, by name: a retainer has a month, the rest a rate.
  const unsaved = unrated.every(isRetainer) ? 'monthly pay' : unrated.some(isRetainer) ? 'pay' : 'pay per video'
  const onResults = campaignsPaidOnResults(campaigns)
  // Each campaign with a month to its name, biggest first.
  const shares = campaigns
    .map((campaign) => ({ campaign, month: campaignEarnings(campaign, accounts)?.monthCents ?? 0 }))
    .filter((share) => share.month > 0)
    .sort((a, b) => b.month - a.month || a.campaign.name.localeCompare(b.campaign.name))

  return (
    <section className="flex flex-col gap-3" aria-label="Money">
      <SectionLabel>Money</SectionLabel>
      <Card className="relative overflow-hidden">
        {/* The deck's blue glow, behind the headline only. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(101,133,245,0.32),rgba(29,64,194,0.12)_55%,transparent)]"
        />
        <div className="relative flex flex-col gap-6 p-5 sm:p-6">
          <div>
            <p className="kicker">Signed contracts</p>
            <p className="numeric mt-3 font-bold leading-none text-text" style={{ fontSize: 'clamp(2.5rem, 12vw, 3.5rem)' }}>
              <RollingCents cents={totals.monthCents} />{' '}
              <span className="mt-3 block text-base font-normal leading-normal tracking-normal text-text-dim">
                a month
                <span className="text-state-later"> · ~{formatCentsGrouped(toCadCents(totals.monthCents))} CAD</span>
              </span>
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            <Stat label="Finish all your posts" cents={totals.dayCents} per="a day" />
            <Stat label="Every week" cents={totals.weekCents} per="a week" />
          </dl>

          {shares.length > 0 ? (
            <div className="flex flex-col gap-3 border-t border-rule pt-5">
              <p className="label text-state-later">By campaign</p>
              <ul aria-label="By campaign" className="flex flex-col gap-3.5">
                {shares.map((share, index) => {
                  const percent = totals.monthCents > 0 ? Math.round((share.month * 100) / totals.monthCents) : 0
                  return (
                    <li key={share.campaign.id} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-semibold text-text">{share.campaign.name}</span>
                        <span className="numeric shrink-0 text-sm text-text-dim">
                          {formatCentsGrouped(share.month)}
                          <span className="ml-2 inline-block w-9 text-right text-state-later">{percent}%</span>
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="grow-x h-full rounded-full bg-[linear-gradient(90deg,#86A8FF_0%,#6585F5_45%,#1D40C2_100%)] shadow-[0_0_12px_rgba(101,133,245,0.45)]"
                          style={{ width: `${Math.max(2, percent)}%`, '--i': index } as CSSProperties}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </Card>

      {unrated.length > 0 ? (
        <p className="meta text-state-later">
          {unrated.length === 1 ? `${unrated[0].name} has` : `${unrated.length} campaigns have`} no {unsaved}{' '}
          saved, so {unrated.length === 1 ? "it isn't" : "they aren't"} counted.
        </p>
      ) : null}
      {onResults.length > 0 ? (
        <p className="meta text-state-later">
          {onResults.length === 1
            ? `Not counted: what ${onResults[0].name} makes on views, ad spend or sales. Set its month on its page to count it.`
            : `Not counted: what ${onResults.length} campaigns make on views, ad spend or sales. Set a month on a campaign's page to count it.`}
        </p>
      ) : null}
      <Link
        to="/money/history"
        className="press group flex items-center gap-1 self-start meta text-state-later transition-colors hover:text-text"
      >
        Earnings history
        <ChevronRightIcon className="h-4 w-4 text-brand transition-transform duration-200 group-hover:translate-x-0.5" />
      </Link>
    </section>
  )
}

/** One figure under the headline: a small caption, the amount, its period. */
function Stat({ label, cents, per }: { label: string; cents: number; per: string }) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-edge bg-white/[0.025] px-4 py-3.5">
      <dt className="label text-state-later">{label}</dt>
      <dd className="numeric text-[1.375rem] font-semibold leading-none text-text">
        <RollingCents cents={cents} />{' '}
        <span className="mt-1.5 block text-sm font-normal leading-normal tracking-normal text-state-later">{per}</span>
      </dd>
    </div>
  )
}

/** An amount that rolls up from nothing when the screen opens, and to its new
 *  value when it changes - once, on the settle spring, and not at all under
 *  reduced motion. A screen reader gets the amount itself, never a number
 *  mid-roll. */
function RollingCents({ cents }: { cents: number }) {
  const [target, setTarget] = useState(() => (prefersReducedMotion() ? cents : 0))
  useEffect(() => {
    const frame = requestAnimationFrame(() => setTarget(cents))
    return () => cancelAnimationFrame(frame)
  }, [cents])
  const shown = Math.round(useSpring(target, SPRINGS.settle))
  return (
    <>
      <span aria-hidden>{formatCentsGrouped(shown)}</span>
      <span className="sr-only">{formatCentsGrouped(cents)}</span>
    </>
  )
}
