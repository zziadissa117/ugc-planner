// THE WARM-UP CHECKLIST - what an account gets in its first two weeks.
//
// "Whenever I create an account it needs to be warmed directly and it could
// be a system implemented in the planner." Then: "I want to choose the
// accounts I want to warm up. Make it a feature that I can choose again,
// because some accounts don't need warmup, and it's annoying to remove all of
// them." So no account is ever put on the list for him: he picks which
// Instagram, TikTok and Facebook accounts are on it, and picks again whenever
// he likes. Every one of them gets the same dated steps, counted from the day
// it was picked: set up on day 1 - added to Postiz as early as it can be
// ("ADD ACCOUNTS TO POSTIZ ASAP") - a scroll session on days 1 and 2 (his own numbers:
// 15 to 30 minutes), a warm-up post on day 3, then the first brand video once
// the account is ready, a look at whether the first videos are being shown,
// and a verdict on day 14.
//
// The warm-up post is his: "on day 3 do a warm up post, if it performs good ->
// account ready, if not do another warm up post." He ticks it posted, and the
// next day says whether it did well. Yes: the account is ready and the first
// brand video is next. No: another warm-up post, as many times as it takes.
// Once a brand video has gone out there is nothing left to wait for, so any
// open warm-up post turns optional.
//
// Where the steps come from: his framework, checked against what the
// platforms publish and what operators report
// (reports/Social account warm up framework.md). Two things from that are
// built in here and must not drift back:
//
//   - Whether a warm-up post did well is his answer, never a number the app
//     checks, and 1,000 views is not the bar. A normal new account's video
//     lands in the low hundreds most of the time, so a 1,000 test failed
//     accounts that were working. What the step says to look for is whether
//     people who don't follow the account are being shown the post.
//   - Nothing here gates posting. `canPostFrom` (./warmup) is still always
//     true, the Post grid never reads this, and a step left open stops
//     nothing. It is a list of what to do, not a lock.
//
// No platform publishes a warm-up period. The steps are a routine, and the
// app must not present them as a platform rule.
//
// Every tick is a warmup_marks row, only ever added; the latest row for an
// account's step is its state. Pure functions and one read (loadWarmup) - the
// screen (src/screens/Warmup.tsx) and TODAY's card (WarmupCard.tsx) both go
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
  | 'postiz'
  | 'profile'
  | 'creator'
  | 'status'
  | 'region'
  | 'countries'
  | 'session_1'
  | 'session_2'
  | `warm_post_${number}`
  | `warm_check_${number}`
  | 'first_post'
  | 'shown'
  | 'verdict'

/** Not a step: he picked this account to warm up, or - with `done` false -
 *  took it off the list. */
export const WARMUP_PICKED = 'picked'

/** Not a step either, and no longer written: "this is not a new account",
 *  from when every new account was put on the list for him. Still read, so an
 *  account he put aside then stays off until he picks it. */
export const WARMUP_SKIPPED = 'skipped'

/** How warm-up post n did: good is "account ready", bad is "do another". */
export type WarmupAnswer = 'good' | 'bad'

/** Everything a warmup_marks row can name. A check is never ticked itself:
 *  its answer is the mark. */
export type WarmupMarkKey =
  | Exclude<WarmupStepKey, `warm_check_${number}`>
  | `warm_good_${number}`
  | `warm_bad_${number}`
  | typeof WARMUP_PICKED
  | typeof WARMUP_SKIPPED

export interface WarmupStep {
  key: WarmupStepKey
  /** The day of the warm-up it belongs to. 1 is the day the account was picked. */
  day: number
  label: string
  /** One short line, shown while the step is waiting on him. */
  hint: string
  /** How to do it, one tap or one action a line. */
  how?: readonly string[]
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
  how: [
    'Search your niche and open the videos your buyer would watch.',
    'Watch them to the end. Like the good ones.',
    'Leave 1-3 real comments.',
    'Save 3-5 strong hooks to use later.',
  ],
}
const SESSION_2: WarmupStep = {
  key: 'session_2',
  day: 2,
  label: 'Scroll session 2',
  hint: '15-30 min. Follow a few accounts in the niche.',
  how: ['Same as session 1: watch to the end, like, 1-3 real comments.', 'Follow a handful of accounts in the niche.', 'Save 3-5 more hooks.'],
}

/** Warm-up post n. The first is on day 3; another has no day of its own, it
 *  is due the day the one before it was answered "no". */
function warmPost(n: number): WarmupStep {
  return {
    key: `warm_post_${n}`,
    day: 3,
    label: n === 1 ? 'Warm-up post' : `Warm-up post ${n}`,
    hint: n === 1 ? 'One video in your niche. Not about the brand.' : 'A new video with a different hook. Not about the brand.',
    how: [
      n === 1 ? 'Pick one of the hooks you saved.' : 'Pick a hook you have not tried on this account.',
      'Film it fresh. Never a file you used on another account.',
      'Hook in the first 3 seconds, no watermark from another app.',
      'Post it by hand in the app, then tick this.',
    ],
  }
}

/** Where to look, per platform, to answer it. */
const READ_THE_POST: Readonly<Record<string, string>> = {
  Instagram: 'Open the reel > View insights, and look at the non-followers share.',
  TikTok: "Open the video's analytics, and look at For You under traffic source.",
  Facebook: "Open the reel's insights, and look at the views.",
}

function warmCheck(platform: string, n: number): WarmupStep {
  return {
    key: `warm_check_${n}`,
    day: 4,
    label: n === 1 ? 'Did the warm-up post do well?' : `Did warm-up post ${n} do well?`,
    hint: "Good means people who don't follow you are seeing it. Tens to low hundreds of views is normal for a new account.",
    how: [
      'Wait 24 hours.',
      READ_THE_POST[platform],
      'Good: the account is ready.',
      n === 1 ? 'Not good: do another warm-up post.' : 'Not good again: open "Stuck at low views?", then do another.',
    ],
  }
}

const FIRST_POST: WarmupStep = {
  key: 'first_post',
  day: 4,
  label: 'Post the first brand video',
  hint: 'Clean export, hook in the first 3 seconds. Never a file you used on another account.',
}
const VERDICT: WarmupStep = {
  key: 'verdict',
  day: WARMUP_DAYS,
  label: 'Judge the account',
  hint: 'Count how many of its videos cleared the minimum. One video is not a verdict.',
}
const PROFILE: WarmupStep = {
  key: 'profile',
  day: 1,
  label: 'Fill in the profile',
  hint: 'Name, photo and bio. Keep it public.',
  how: [
    'Name and bio: say your niche in plain words.',
    'Photo and bio: not copied from another of your accounts.',
    'Verify the email and phone number, and turn on two-factor.',
  ],
}

/** Connecting the account to Postiz, as early as it can be done: "ADD
 *  ACCOUNTS TO POSTIZ ASAP". So it is first on TikTok, right after the Page
 *  on Facebook, and right after the switch to creator on Instagram, because
 *  Postiz needs a professional Instagram account. The clicks are Postiz's
 *  own help (docs.postiz.com, "Connect a channel" and "Instagram"), read on
 *  2026-12-17: Calendar, Add Channel in the left sidebar, pick the platform,
 *  approve it there, and on Facebook pick the Page - a channel is not usable
 *  until that is done. It is one tick like the others and gates nothing. */
function postizStep(platform: 'Instagram' | 'TikTok' | 'Facebook'): WarmupStep {
  const hints = {
    Instagram: 'Right after the switch to creator: Postiz needs a professional account.',
    TikTok: 'Do it today, the day the account is made.',
    Facebook: 'Do it today, as soon as the Page is made.',
  }
  return {
    key: 'postiz',
    day: 1,
    label: 'Add it to Postiz ASAP',
    hint: hints[platform],
    how: [
      'In Postiz, open Calendar and click Add Channel in the left sidebar.',
      platform === 'Facebook' ? 'Pick Facebook and log in.' : `Pick ${platform} and log in to this account.`,
      'Approve Postiz on the screen that opens.',
      ...(platform === 'Facebook' ? ["Pick this campaign's Page and finish: it can't post until you do."] : []),
      'Check it is the right account, then tick this.',
    ],
  }
}

const STEPS: Readonly<Record<string, readonly WarmupStep[]>> = {
  Instagram: [
    PROFILE,
    {
      key: 'creator',
      day: 1,
      label: 'Switch to a creator account',
      hint: 'Free. It unlocks Account Status and Insights. It does not boost views.',
      // Instagram's help page, read through a search on 2026-12-08.
      how: [
        'Open your profile and tap the menu, top right.',
        'Tap Account type and tools.',
        'Tap Switch to professional account.',
        'Pick a category, like Digital creator.',
        'Choose Creator, not Business.',
        'Skip anything optional. A private account turns public.',
      ],
    },
    postizStep('Instagram'),
    {
      key: 'status',
      day: 1,
      label: 'Check Account Status is clean',
      hint: 'Nothing flagged before the first post. If something is, open it and fix it or appeal.',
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
    warmPost(1),
    warmCheck('Instagram', 1),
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
    postizStep('TikTok'),
    {
      ...PROFILE,
      how: [...(PROFILE.how ?? []), "Leave it a personal account: that is TikTok's creator account. Business limits your sounds."],
    },
    {
      key: 'status',
      day: 1,
      label: 'Run Account check',
      hint: 'Nothing flagged before the first post. If something is, open it and fix it or appeal.',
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
    warmPost(1),
    warmCheck('TikTok', 1),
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
      how: ['In the Facebook app, open the menu and tap Pages.', 'Tap Create.', 'Type the Page name and pick a category.', 'Tap Create again.'],
    },
    postizStep('Facebook'),
    PROFILE,
    {
      key: 'status',
      day: 1,
      label: 'Check Recommendation status is clean',
      hint: 'Nothing flagged before the first post. If something is, open it and fix it or appeal.',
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
    warmPost(1),
    warmCheck('Facebook', 1),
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

/** An account's handle as he reads it, or the app's words for a blank. */
export function handleOf(handle: string | null): string {
  const clean = (handle ?? '').trim().replace(/^@+/, '')
  return clean === '' ? 'not saved yet' : `@${clean}`
}

/** True when this platform's accounts get a checklist. */
export function hasWarmupChecklist(platform: string): boolean {
  return WARMUP_PLATFORMS.includes(platform)
}

/** The steps for a platform, in the order they are done. Empty for a
 *  platform with no checklist. */
export function stepsFor(platform: string): readonly WarmupStep[] {
  return STEPS[platform] ?? []
}

/** The day an account's warm-up started.
 *
 *  It is the day he picked it - the last time he did before ticking anything,
 *  so one picked, dropped and picked again a month later is on day 1 and not
 *  a month late. Once a step is ticked the start stays put: dropping it and
 *  picking it again goes on from where it was. An account he started before
 *  there was anything to pick counts from the day it was added, as it did. */
export function warmupStart(account: Pick<CampaignAccount, 'id' | 'created_at'>, marks: readonly WarmupMark[]): string {
  let start: string | null = null
  const own = marks
    .filter((mark) => mark.account_id === account.id && mark.step !== WARMUP_SKIPPED)
    .sort((a, b) => a.made_at.localeCompare(b.made_at) || a.id.localeCompare(b.id))
  for (const mark of own) {
    if (mark.step !== WARMUP_PICKED) break
    if (mark.done) start = mark.made_at
  }
  return localDay(start ?? account.created_at)
}

/** Which day of the warm-up `day` is: 1 on the day it started. */
export function warmupDay(start: string, day: string): number {
  return Math.max(1, daysIn(start, day))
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
 *    done      ticked or answered, or - the first brand video - posted from
 *              this account
 *    due       its day is today
 *    late      its day has passed and it is still open
 *    later     its day has not come
 *    optional  only when the brief asks, or a warm-up post on an account
 *              already posting brand videos; never due and never late
 */
export type StepState = 'done' | 'due' | 'late' | 'later' | 'optional'

export interface StepStatus {
  step: WarmupStep
  state: StepState
  /** Done because a post went out from the account, not because he ticked
   *  it: POST is the record of that, so there is nothing here to un-tick. */
  byPost: boolean
  /** The day it is due, or null while it waits for the account to be ready. */
  day: number | null
  /** On "did it do well?": which post, whether it is up, and his answer. */
  check?: { n: number; posted: boolean; answer: WarmupAnswer | null }
  /** A warm-up post already answered: changing the answer is how to undo. */
  locked?: boolean
}

export interface WarmupAccount {
  account: CampaignAccount
  campaign: Campaign
  day: number
  steps: StepStatus[]
  /** Steps waiting on him today: due or late. */
  toDo: number
  /** He said a warm-up post did well. Shown, and stops nothing. */
  ready: boolean
}

/** An account he can pick, on the list or not. */
export interface WarmupChoice {
  account: CampaignAccount
  campaign: Campaign
  /** It is on the list. */
  picked: boolean
  /** Its 14 days were finished and judged. Picking it opens them again. */
  judged: boolean
}

export interface WarmupState {
  /** The accounts being warmed up, with their steps. */
  warming: WarmupAccount[]
  /** Every account that could be, for "Choose accounts". */
  choices: WarmupChoice[]
}

/** Where an open step stands on `today`, given the day it is due. */
const openState = (due: number, today: number): StepState => (today > due ? 'late' : today === due ? 'due' : 'later')

/** The warm-up posts: the first, and another after every "no", each with its
 *  check. `readyDay` is the day he said one did well, or null. */
function warmupPosts(
  platform: string,
  start: string,
  latest: ReadonlyMap<string, WarmupMark>,
  day: number,
  brandOut: boolean,
): { steps: StepStatus[]; readyDay: number | null } {
  const doneMark = (key: WarmupMarkKey) => {
    const mark = latest.get(key)
    return mark?.done ? mark : undefined
  }
  const dayOf = (mark: WarmupMark) => warmupDay(start, localDay(mark.made_at))
  const steps: StepStatus[] = []
  let due = 3

  for (let n = 1; ; n += 1) {
    const good = doneMark(`warm_good_${n}`)
    const bad = good ? undefined : doneMark(`warm_bad_${n}`)
    const up = doneMark(`warm_post_${n}`)
    const answer: WarmupAnswer | null = good ? 'good' : bad ? 'bad' : null
    const posted = up !== undefined || answer !== null
    // Read a day after it went up; not up yet, a day after it can.
    const checkDue = (up ? dayOf(up) : Math.max(due, day)) + 1
    const open = (state: StepState): StepState => (brandOut ? 'optional' : state)

    steps.push(
      {
        step: warmPost(n),
        state: posted ? 'done' : open(openState(due, day)),
        byPost: false,
        day: due,
        locked: answer !== null,
      },
      {
        step: warmCheck(platform, n),
        state: answer ? 'done' : open(posted ? openState(checkDue, day) : 'later'),
        byPost: false,
        day: checkDue,
        check: { n, posted, answer },
      },
    )
    if (good) return { steps, readyDay: dayOf(good) }
    if (!bad) return { steps, readyDay: null }
    due = dayOf(bad)
  }
}

/** Whether an account is on the list. His pick decides. One he never picked or
 *  dropped is on it only if he had already ticked something, from when new
 *  accounts were put there for him: what he was working on stays. */
function isPicked(latest: ReadonlyMap<string, WarmupMark>): boolean {
  if (latest.get('verdict')?.done) return false
  const picked = latest.get(WARMUP_PICKED)
  if (picked) return picked.done
  if (latest.get(WARMUP_SKIPPED)?.done) return false
  return [...latest.keys()].some((step) => step !== WARMUP_SKIPPED)
}

/** The accounts being warmed up, and every account that could be: the
 *  Instagram, TikTok and Facebook accounts of live campaigns.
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
}): WarmupState {
  const posted = new Set(input.posts.map((post) => post.account_id))
  const warming: WarmupAccount[] = []
  const choices: WarmupChoice[] = []

  for (const campaign of input.campaigns) {
    if (campaign.is_active === false || campaign.archived_at != null) continue
    const accounts = input.accounts
      .filter((a) => a.campaign_id === campaign.id && a.is_active && hasWarmupChecklist(a.platform))
      // The order every other screen lists a campaign's accounts in.
      .sort((a, b) => a.sort_order - b.sort_order || a.platform.localeCompare(b.platform) || a.id.localeCompare(b.id))

    for (const account of accounts) {
      const latest = latestMarks(input.marks, account.id)
      const picked = isPicked(latest)
      choices.push({ account, campaign, picked, judged: latest.get('verdict')?.done === true })
      if (!picked) continue

      const start = warmupStart(account, input.marks)
      const day = warmupDay(start, input.today)
      const brandOut = posted.has(account.id) || latest.get('first_post')?.done === true
      const warm = warmupPosts(account.platform, start, latest, day, brandOut)
      const steps = stepsFor(account.platform).flatMap((step): StepStatus[] => {
        if (step.key === 'warm_post_1') return warm.steps
        if (step.key === 'warm_check_1') return []
        const byPost = step.key === 'first_post' && posted.has(account.id)
        // The brand video comes once the account is ready, and the look at
        // the first videos two days after that.
        const afterReady = step.key === 'first_post' ? 0 : step.key === 'shown' ? 2 : null
        const due =
          afterReady === null
            ? step.day
            : warm.readyDay !== null
              ? warm.readyDay + afterReady
              : brandOut
                ? step.day
                : null
        if (byPost || latest.get(step.key)?.done) return [{ step, state: 'done', byPost, day: due }]
        if (step.optional) return [{ step, state: 'optional', byPost, day: due }]
        return [{ step, state: due === null ? 'later' : openState(due, day), byPost, day: due }]
      })
      warming.push({
        account,
        campaign,
        day,
        steps,
        toDo: steps.filter((s) => s.state === 'due' || s.state === 'late').length,
        ready: warm.readyDay !== null,
      })
    }
  }
  return { warming, choices }
}

/** Saves which accounts are warmed up: the ones in `picked`, and no others.
 *  Only what changed is written, so saving the same list twice moves nobody
 *  back to day 1. What was ticked on an account he drops is kept. */
export async function chooseWarmup(
  data: Pick<DataAdapter, 'markWarmupStep'>,
  choices: readonly WarmupChoice[],
  picked: ReadonlySet<string>,
): Promise<void> {
  for (const choice of choices) {
    const on = picked.has(choice.account.id)
    if (on === choice.picked) continue
    if (on && choice.judged) await data.markWarmupStep({ account_id: choice.account.id, step: 'verdict', done: false })
    await data.markWarmupStep({ account_id: choice.account.id, step: WARMUP_PICKED, done: on })
  }
}

/** Steps waiting on him today, across every account on the list. */
export function warmupToDo(warming: readonly WarmupAccount[]): number {
  return warming.reduce((sum, row) => sum + row.toDo, 0)
}

/** Reads everything the checklist needs and works it out for `today`. */
export async function loadWarmup(
  data: Pick<DataAdapter, 'listCampaigns' | 'listCampaignAccounts' | 'listWarmupMarks' | 'listAllVideoPosts'>,
  today: string,
): Promise<WarmupState> {
  const accounts = await data.listCampaignAccounts()
  // Nothing to read without an account, and TODAY asks every time it opens.
  if (!accounts.some((a) => hasWarmupChecklist(a.platform))) return { warming: [], choices: [] }
  const [campaigns, marks, posts] = await Promise.all([data.listCampaigns(), data.listWarmupMarks(), data.listAllVideoPosts()])
  return warmupAccounts({ accounts, campaigns: campaignsInOrder(campaigns, accounts), marks, posts, today })
}
