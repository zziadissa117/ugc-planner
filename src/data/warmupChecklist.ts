// THE WARM-UP CHECKLIST - what a new account gets in its first two weeks.
//
// "Whenever I create an account it needs to be warmed directly and it could
// be a system implemented in the planner." Every new Instagram, TikTok or
// Facebook account gets the same dated steps, counted from the day it was
// added: set up on day 1, a scroll session on days 1 and 2 (his own numbers:
// 15 to 30 minutes), the first brand video on day 3, a look at whether the
// first videos are being shown on day 5, and a verdict on day 14.
//
// Where the steps come from: his framework, checked against what the
// platforms publish and what operators report
// (reports/Social account warm up framework.md). Two things from that are
// built in here and must not drift back:
//
//   - There is no "warm-up post that has to hit 1,000". A normal new
//     account's video lands in the low hundreds most of the time, so that
//     test failed accounts that were working. An account is judged on its run
//     of videos, on day 14.
//   - Nothing here gates posting. `canPostFrom` (./warmup) is still always
//     true, the Post grid never reads this, and a step left open stops
//     nothing. It is a list of what to do, not a lock.
//
// No platform publishes a warm-up period. The steps are a routine, and the
// app must not present them as a platform rule.
//
// Every tick is a warmup_marks row, only ever added; the latest row for an
// account's step is its state. Pure functions and one read (loadWarmup) - the
// screen (src/screens/Warmup.tsx) and TODAY's line (WarmupLine.tsx) both go
// through it, so they can never count differently.

import { daysIn } from './batch'
import type { DataAdapter } from './DataAdapter'
import { campaignsInOrder, localDay } from './ideate'
import type { Campaign, CampaignAccount, VideoPost, WarmupMark } from './schema'

/** The platforms that get a checklist. YouTube never warmed up ("youtube
 *  accounts dont need to warmup"), and nothing was researched for the rest. */
export const WARMUP_PLATFORMS: readonly string[] = ['Instagram', 'TikTok', 'Facebook']

/** The last day of the checklist: the day the account is judged. */
export const WARMUP_DAYS = 14

export type WarmupStepKey =
  | 'page'
  | 'profile'
  | 'creator'
  | 'status'
  | 'region'
  | 'countries'
  | 'session_1'
  | 'session_2'
  | 'first_post'
  | 'shown'
  | 'verdict'

/** The one mark that is not a step: "this is not a new account". */
export const WARMUP_SKIPPED = 'skipped'

/** Everything a warmup_marks row can name. */
export type WarmupMarkKey = WarmupStepKey | typeof WARMUP_SKIPPED

export interface WarmupStep {
  key: WarmupStepKey
  /** The day of the account's life it belongs to. 1 is the day it was added. */
  day: number
  label: string
  /** One short line, shown while the step is waiting on him. */
  hint: string
  /** Where it is in the platform's app, as taps. Read from each platform's
   *  help pages on 2026-12-01, not checked on a phone. */
  path?: string
  /** Only when the brief asks for it. Never counted as something to do. */
  optional?: boolean
  /** Shows the country list under it. */
  countries?: boolean
}

const SESSION_1: WarmupStep = {
  key: 'session_1',
  day: 1,
  label: 'Scroll session 1',
  hint: '15-30 min in your niche. Save 3-5 hooks.',
}
const SESSION_2: WarmupStep = {
  key: 'session_2',
  day: 2,
  label: 'Scroll session 2',
  hint: '15-30 min. Follow a few accounts in the niche.',
}
const FIRST_POST: WarmupStep = {
  key: 'first_post',
  day: 3,
  label: 'Post the first brand video',
  hint: 'Clean export, hook in the first 3 seconds. Never a file you used on another account.',
}
const VERDICT: WarmupStep = {
  key: 'verdict',
  day: WARMUP_DAYS,
  label: 'Judge the account',
  hint: 'Count how many of its videos cleared the minimum. One video is not a verdict.',
}
const PROFILE: WarmupStep = { key: 'profile', day: 1, label: 'Fill in the profile', hint: 'Name, photo and bio. Keep it public.' }

const STEPS: Readonly<Record<string, readonly WarmupStep[]>> = {
  Instagram: [
    PROFILE,
    { key: 'creator', day: 1, label: 'Switch to a creator account', hint: 'It unlocks Account Status and Insights.' },
    {
      key: 'status',
      day: 1,
      label: 'Check Account Status is clean',
      hint: 'Nothing flagged before the first post.',
      path: 'Profile > Menu > Account Status',
    },
    {
      key: 'countries',
      day: 1,
      label: 'Restrict countries',
      hint: 'Only if the brief checks where viewers are. Set age 25 for each country.',
      path: 'Profile > Menu > Account type and tools > Other > Minimum age',
      optional: true,
      countries: true,
    },
    SESSION_1,
    SESSION_2,
    FIRST_POST,
    {
      key: 'shown',
      day: 5,
      label: 'Check the first videos are being shown',
      hint: 'More than a handful of views, some from non-followers. If not, open "Stuck at low views?".',
    },
    VERDICT,
  ],
  TikTok: [
    PROFILE,
    {
      key: 'status',
      day: 1,
      label: 'Run Account check',
      hint: 'Nothing flagged before the first post.',
      path: 'Profile > Menu > TikTok Studio > Account check',
    },
    {
      key: 'region',
      day: 1,
      label: 'Check the account region',
      hint: 'TikTok has no country block. The region is set when the account is made.',
      path: 'Profile > Menu > Settings and privacy > Account > User information > Account region',
    },
    SESSION_1,
    SESSION_2,
    FIRST_POST,
    {
      key: 'shown',
      day: 5,
      label: 'Check the first videos are being shown',
      hint: 'More than a handful of views, some from For You. If not, open "Stuck at low views?".',
    },
    VERDICT,
  ],
  Facebook: [
    {
      key: 'page',
      day: 1,
      label: 'Make it a Page, not a new profile',
      hint: 'Facebook allows one personal account. Each campaign gets its own Page under yours.',
    },
    PROFILE,
    {
      key: 'status',
      day: 1,
      label: 'Check Recommendation status is clean',
      hint: 'Nothing flagged before the first post.',
      path: 'Professional dashboard > Tools > Recommendation status',
    },
    {
      key: 'countries',
      day: 1,
      label: 'Restrict countries',
      hint: 'Only if the brief checks where viewers are. It hides the Page from anyone logged out, so check the brand can still open your links.',
      path: 'On a computer: Settings & privacy > Settings > Followers and public content > Country restrictions',
      optional: true,
      countries: true,
    },
    SESSION_1,
    SESSION_2,
    FIRST_POST,
    {
      key: 'shown',
      day: 5,
      label: 'Check the first videos are being shown',
      hint: 'More than a handful of views. If not, open "Stuck at low views?".',
    },
    VERDICT,
  ],
}

/** The countries to restrict when a brief checks where viewers are, biggest
 *  effect first.
 *
 *  Not a tested list: it is ranked from the size of each country's audience
 *  and what its ad views sell for (the report's tier-1 section). The first
 *  six are the ones with Instagram's own audience figures behind them; the
 *  rest rest on Facebook and TikTok figures. */
export const COUNTRIES_TO_RESTRICT: readonly string[] = [
  'India',
  'Indonesia',
  'Brazil',
  'Turkey',
  'Mexico',
  'Philippines',
  'Pakistan',
  'Bangladesh',
  'Egypt',
  'Nigeria',
  'Vietnam',
  'Argentina',
  'Thailand',
  'Colombia',
]

/** How many of COUNTRIES_TO_RESTRICT come first. */
export const COUNTRIES_FIRST = 6

/** True when this platform's accounts get a checklist. */
export function hasWarmupChecklist(platform: string): boolean {
  return WARMUP_PLATFORMS.includes(platform)
}

/** The steps for a platform, in the order they are done. Empty for a
 *  platform with no checklist. */
export function stepsFor(platform: string): readonly WarmupStep[] {
  return STEPS[platform] ?? []
}

/** Which day of its life an account is on: 1 on the day it was added. */
export function warmupDay(account: Pick<CampaignAccount, 'created_at'>, today: string): number {
  return Math.max(1, daysIn(localDay(account.created_at), today))
}

/** The latest mark for each key on one account - its state. */
export function latestMarks(marks: readonly WarmupMark[], accountId: string): Map<string, WarmupMark> {
  const latest = new Map<string, WarmupMark>()
  for (const mark of marks) {
    if (mark.account_id !== accountId) continue
    const held = latest.get(mark.step)
    if (!held || mark.made_at > held.made_at || (mark.made_at === held.made_at && mark.id > held.id)) {
      latest.set(mark.step, mark)
    }
  }
  return latest
}

/** Where a step stands today.
 *
 *    done      ticked, or - the first brand video - posted from this account
 *    due       its day is today
 *    late      its day has passed and it is still open
 *    later     its day has not come
 *    optional  only when the brief asks; never due and never late
 */
export type StepState = 'done' | 'due' | 'late' | 'later' | 'optional'

export interface StepStatus {
  step: WarmupStep
  state: StepState
  /** Done because a post went out from the account, not because he ticked
   *  it: POST is the record of that, so there is nothing here to un-tick. */
  byPost: boolean
}

export interface WarmupAccount {
  account: CampaignAccount
  campaign: Campaign
  day: number
  steps: StepStatus[]
  /** Steps waiting on him today: due or late. */
  toDo: number
}

/** Why an account is off the list. */
export type WarmupAside = WarmupAccount & { reason: 'judged' | 'skipped' }

/** Every account with a checklist, split into the ones still on it and the
 *  ones put aside.
 *
 *  On the list: an Instagram, TikTok or Facebook account of a live campaign,
 *  not skipped and not judged yet, that is either inside its first 14 days or
 *  has a mark on it. The second half is what keeps an account he started on
 *  the list until he judges it, while one made long before this existed -
 *  with no mark at all - never turns up.
 *
 *  The order is the campaigns' own and then the accounts' own, and never
 *  changes with a tick: a row must not move under his thumb. */
export function warmupAccounts(input: {
  accounts: readonly CampaignAccount[]
  /** Already in the order the screens list campaigns in. */
  campaigns: readonly Campaign[]
  marks: readonly WarmupMark[]
  posts: readonly Pick<VideoPost, 'account_id'>[]
  today: string
}): { warming: WarmupAccount[]; aside: WarmupAside[] } {
  const posted = new Set(input.posts.map((post) => post.account_id))
  const warming: WarmupAccount[] = []
  const aside: WarmupAside[] = []

  for (const campaign of input.campaigns) {
    if (campaign.is_active === false || campaign.archived_at != null) continue
    const accounts = input.accounts
      .filter((a) => a.campaign_id === campaign.id && a.is_active && hasWarmupChecklist(a.platform))
      // The order every other screen lists a campaign's accounts in.
      .sort((a, b) => a.sort_order - b.sort_order || a.platform.localeCompare(b.platform) || a.id.localeCompare(b.id))

    for (const account of accounts) {
      const latest = latestMarks(input.marks, account.id)
      const day = warmupDay(account, input.today)
      const steps = stepsFor(account.platform).map((step): StepStatus => {
        const byPost = step.key === 'first_post' && posted.has(account.id)
        if (byPost || latest.get(step.key)?.done) return { step, state: 'done', byPost }
        if (step.optional) return { step, state: 'optional', byPost }
        return { step, state: day > step.day ? 'late' : day === step.day ? 'due' : 'later', byPost }
      })
      const row: WarmupAccount = {
        account,
        campaign,
        day,
        steps,
        toDo: steps.filter((s) => s.state === 'due' || s.state === 'late').length,
      }

      if (latest.get(WARMUP_SKIPPED)?.done) aside.push({ ...row, reason: 'skipped' })
      else if (latest.get('verdict')?.done) aside.push({ ...row, reason: 'judged' })
      else if (day <= WARMUP_DAYS || latest.size > 0) warming.push(row)
    }
  }
  return { warming, aside }
}

/** Steps waiting on him today, across every account on the list. */
export function warmupToDo(warming: readonly WarmupAccount[]): number {
  return warming.reduce((sum, row) => sum + row.toDo, 0)
}

/** Reads everything the checklist needs and works it out for `today`. */
export async function loadWarmup(
  data: Pick<DataAdapter, 'listCampaigns' | 'listCampaignAccounts' | 'listWarmupMarks' | 'listAllVideoPosts'>,
  today: string,
): Promise<{ warming: WarmupAccount[]; aside: WarmupAside[] }> {
  const accounts = await data.listCampaignAccounts()
  // Nothing to warm up is the usual case, and TODAY asks every time it opens.
  if (!accounts.some((a) => hasWarmupChecklist(a.platform))) return { warming: [], aside: [] }
  const [campaigns, marks, posts] = await Promise.all([data.listCampaigns(), data.listWarmupMarks(), data.listAllVideoPosts()])
  return warmupAccounts({ accounts, campaigns: campaignsInOrder(campaigns, accounts), marks, posts, today })
}
