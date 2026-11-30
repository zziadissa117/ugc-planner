// THE BATCH - the days he records for in one go, and how many videos each
// campaign needs for them. He asked for it: "it's Monday and I want my batch
// to be done by Sunday so I record again Monday, it says do x amount of vids
// for each campaign and a little tracker for all of them... when I press
// finished filming it goes to editing and then it's done."
//
// Pure functions over rows already read. The numbers are never stored: a
// campaign's planned, filmed and edited figures are the sums of its
// batch_marks, one row per press (docs/schema.sql). Nothing here touches a
// video, a POST box or the money - he ticks POST himself (CLAUDE.md).
//
//   - What a campaign needs is its share of what it owes a week
//     (posts_per_week, the only source of a week's obligation), with the
//     rounding carried from day to day so any seven days in a row are exactly
//     the week and two batches back to back add up to what their days owe.
//   - A campaign he left out of his last batch (0) starts at 0 again.
//   - Campaigns he makes with the cutter's Batch tab - clips mixed into many
//     videos, not filmed one by one - start at 0 for him: "forget about
//     Nansen".

import { campaignsInOrder } from './ideate'
import type { Batch, BatchMark, Campaign, CampaignAccount } from './schema'

/** His campaigns made with the cutter's Batch tab, by name: a new batch
 *  leaves them out (0) for the owner. Students film theirs, so it is his only. */
export const OWNER_LEFT_OUT_OF_BATCH: readonly string[] = ['nansen']

export interface BatchTally {
  planned: number
  filmed: number
  edited: number
}

const EMPTY: BatchTally = { planned: 0, filmed: 0, edited: 0 }

// --- Days ----------------------------------------------------------------

/** A calendar day as a whole number of days. Date-string arithmetic only, so
 *  no clock or time zone can move a day. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** How many days a batch covers, both ends included. */
export function daysIn(firstDay: string, lastDay: string): number {
  return dayNumber(lastDay) - dayNumber(firstDay) + 1
}

// --- How many --------------------------------------------------------------

/** What a campaign owing `postsPerWeek` a week needs from `firstDay` to
 *  `lastDay`. Counted as "owed by the end of each day", rounded up and taken
 *  as a difference, so seven days in a row are always exactly the week and
 *  back-to-back batches never round up twice. */
export function shareOfWeek(postsPerWeek: number, firstDay: string, lastDay: string): number {
  if (!(postsPerWeek > 0) || lastDay < firstDay) return 0
  const owedBefore = (day: number) => Math.ceil((postsPerWeek * day) / 7)
  return owedBefore(dayNumber(lastDay) + 1) - owedBefore(dayNumber(firstDay))
}

export interface BatchPlanRow {
  campaign: Campaign
  /** Its share of the week for these days. */
  owes: number
  /** What the batch starts with: `owes`, or 0 when it is left out. */
  videos: number
  /** Why it starts at 0 when it owes something. */
  leftOut: 'last_batch' | 'cutter_batch' | null
}

/** The rows of a new batch, in recording order (high-quality campaigns
 *  first), each with the number it starts at. */
export function planRows(input: {
  campaigns: readonly Campaign[]
  accounts: readonly CampaignAccount[]
  firstDay: string
  lastDay: string
  /** The marks of his most recent batch, if any: a campaign he set to 0 there
   *  starts at 0 here. */
  lastBatchMarks: readonly BatchMark[]
  isOwner: boolean
}): BatchPlanRow[] {
  const last = tallies(input.lastBatchMarks)
  const inLast = new Set(input.lastBatchMarks.filter((m) => m.stage === 'planned').map((m) => m.campaign_id))
  return campaignsInOrder(input.campaigns, input.accounts)
    .filter((campaign) => campaign.archived_at === null)
    .map((campaign) => {
      const owes = shareOfWeek(campaign.posts_per_week, input.firstDay, input.lastDay)
      const cutterBatch = input.isOwner && OWNER_LEFT_OUT_OF_BATCH.includes(campaign.name.trim().toLowerCase())
      const skippedLast = inLast.has(campaign.id) && (last.get(campaign.id)?.planned ?? 0) === 0
      const leftOut = owes === 0 ? null : cutterBatch ? 'cutter_batch' : skippedLast ? 'last_batch' : null
      return { campaign, owes, videos: leftOut ? 0 : owes, leftOut }
    })
}

// --- Counting --------------------------------------------------------------

/** Planned, filmed and edited per campaign: the sums of its marks. */
export function tallies(marks: readonly BatchMark[]): Map<string, BatchTally> {
  const out = new Map<string, BatchTally>()
  for (const mark of marks) {
    const tally = { ...(out.get(mark.campaign_id) ?? EMPTY) }
    tally[mark.stage] += mark.videos
    out.set(mark.campaign_id, tally)
  }
  return out
}

export function tallyOf(marks: readonly BatchMark[], campaignId: string): BatchTally {
  return tallies(marks.filter((m) => m.campaign_id === campaignId)).get(campaignId) ?? { ...EMPTY }
}

const instant = (iso: string) => Date.parse(iso.trim().replace(/(\.\d{3})\d+/, '$1'))

function byTime(a: BatchMark, b: BatchMark): number {
  return instant(a.made_at) - instant(b.made_at) || a.id.localeCompare(b.id)
}

export interface BatchRow {
  campaign: Campaign
  tally: BatchTally
}

/** The campaigns in a running batch, in the order they were put in it - so
 *  nothing reorders mid-week when a campaign's pay or minimum changes - and
 *  only those with videos planned. Campaigns that are gone are left out. */
export function batchRows(marks: readonly BatchMark[], campaigns: readonly Campaign[]): BatchRow[] {
  const byId = new Map(campaigns.map((c) => [c.id, c]))
  const sums = tallies(marks)
  const firstPlanned = new Map<string, BatchMark>()
  for (const mark of [...marks].sort(byTime)) {
    if (mark.stage === 'planned' && !firstPlanned.has(mark.campaign_id)) firstPlanned.set(mark.campaign_id, mark)
  }
  return [...firstPlanned.values()]
    .map((mark) => ({ campaign: byId.get(mark.campaign_id), tally: sums.get(mark.campaign_id) ?? { ...EMPTY } }))
    .filter((row): row is BatchRow => row.campaign !== undefined && row.tally.planned > 0)
}

export interface BatchTotals extends BatchTally {
  /** Every campaign in it has all its videos edited. */
  done: boolean
}

export function batchTotals(rows: readonly BatchRow[]): BatchTotals {
  const totals = rows.reduce(
    (sum, { tally }) => ({
      planned: sum.planned + tally.planned,
      filmed: sum.filmed + Math.min(tally.filmed, tally.planned),
      edited: sum.edited + Math.min(tally.edited, tally.planned),
    }),
    { ...EMPTY },
  )
  return { ...totals, done: totals.planned > 0 && rows.every(({ tally }) => tally.edited >= tally.planned) }
}

/** The press Undo takes back: his latest "+1" or "finished", not already
 *  undone. Newest first, so each undo returns the batch to a state it was
 *  really in. */
export function lastPress(marks: readonly BatchMark[]): BatchMark | null {
  const undone = new Set(marks.map((m) => m.undoes).filter((id): id is string => id !== null))
  const presses = marks.filter((m) => m.stage !== 'planned' && m.undoes === null && !undone.has(m.id))
  return presses.sort(byTime).at(-1) ?? null
}

// --- Which batch -----------------------------------------------------------

/** The batch he is in: the newest one not ended and not past its last day. */
export function openBatch(batches: readonly Batch[], today: string): Batch | null {
  return (
    [...batches]
      .filter((b) => b.ended_at === null && b.last_day >= today)
      .sort((a, b) => instant(b.created_at) - instant(a.created_at) || b.id.localeCompare(a.id))[0] ?? null
  )
}

/** His most recent batch, open or not. */
export function latestBatch(batches: readonly Batch[]): Batch | null {
  return [...batches].sort((a, b) => instant(b.created_at) - instant(a.created_at) || b.id.localeCompare(a.id))[0] ?? null
}
