// What has to go out today, and where - the model behind the Post screen.
//
// The shape of the problem, in his words: "Posts owed per day: 1, Platforms:
// YouTube + Instagram + TikTok means there should be 3 separate
// platform-specific post items under Inflow, each with its own checkbox."
//
// So a campaign's board is a grid:
//
//     rows    = the campaign's accounts (one per platform it posts to)
//     columns = SLOTS, one per deliverable owed today (daily_post_quota)
//     cell    = did this deliverable go out on this platform today?
//
// Two rules hold the whole thing together:
//
//   1. A slot is ONE deliverable. Ticking Instagram, TikTok and YouTube for
//      slot 1 records three video_posts against the SAME video, so it is
//      earned once. This is what stops the platform count from multiplying
//      either the daily obligation or the money.
//   2. Ticking is never gated on anything having been filmed in the app. He
//      films elsewhere, edits elsewhere, and posts things this app never saw.
//      A tick with no suitable video behind it creates one; it does not
//      refuse. "Nothing ready to post" was the app telling him his own work
//      did not happen.

import { isTrybe } from './campaignKind'
import type { DataAdapter } from './DataAdapter'
import { localToday } from './index'
import type { Campaign, CampaignAccount, Video, VideoPost } from './schema'

export interface PostingCell {
  slot: number
  account: CampaignAccount
  /** Today's post on this platform for this deliverable, if it went out. */
  post: VideoPost | null
}

export interface PostingRow {
  account: CampaignAccount
  cells: PostingCell[]
}

export interface PostingBoard {
  campaign: Campaign
  /** Slot index -> the deliverable occupying it today, once it has one. */
  videoIdBySlot: (string | null)[]
  /** How many deliverables the campaign owes today. */
  quota: number
  /** Columns to render: the quota, or more if he over-delivered. */
  slots: number
  rows: PostingRow[]
  /** Deliverables that went out today on at least one platform. */
  doneToday: number
}

/** The order a new slot reaches for a video: finished stock first, then
 *  anything else unposted, oldest first. Posting drains what is already made
 *  before it invents a new row, which is what keeps "days of posts banked"
 *  meaning something. */
const PHASE_RANK: Record<string, number> = { edited: 0, filmed: 1, to_film: 2 }

function rank(video: Video): number {
  return PHASE_RANK[video.phase] ?? 3
}

export function pickVideoForSlot(
  videos: readonly Video[],
  campaignId: string,
  taken: ReadonlySet<string>,
): Video | null {
  const candidates = videos
    .filter((v) => v.campaign_id === campaignId && v.phase !== 'posted' && !taken.has(v.id))
    .sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at))
  return candidates[0] ?? null
}

/** Builds one campaign's board for `date` from rows already loaded.
 *
 *  Which deliverable sits in which slot is derived, never stored: the videos
 *  that received a post today, ordered by when their first post landed. That
 *  makes the board survive a refresh with no extra state to keep in step, and
 *  makes tomorrow's board empty without anything having to run at midnight. */
export function buildBoard(
  campaign: Campaign,
  accounts: readonly CampaignAccount[],
  videos: readonly Video[],
  posts: readonly VideoPost[],
  date: string = localToday(),
): PostingBoard {
  // Every account he has switched on, new, warming or ready. Accounts still
  // warming used to be left off - "If a campaign is not set to ready then dont
  // put it in the post tab" - until he reversed it: "All accounts have to be
  // shown in the post section, even if they're new or they're warm,
  // whatever." Warming them up is still the home screen's list; it no longer
  // decides what he may tick.
  const mine = accounts.filter((a) => a.campaign_id === campaign.id && a.is_active)
  const accountIds = new Set(mine.map((a) => a.id))

  const todays = posts.filter(
    (p) =>
      p.account_id !== null &&
      accountIds.has(p.account_id) &&
      localToday(new Date(p.posted_at)) === date,
  )

  // THE SLOTS ARE THE OWED VIDEO ROWS, in the order they were raised.
  //
  // They already exist: ensureTodaysQuota creates one per unit of the
  // campaign's daily quota before this screen ever renders, and a row's
  // created_at does not change. So box 3 is the third deliverable owed today,
  // today, tomorrow and after a reload.
  //
  // It used to be built the other way round - the videos that had received a
  // post today, packed in from the left - and that moved the boxes under his
  // thumb. Ticking box 3 put the tick in box 1, because box 1 was simply the
  // first entry of a list one item long. Clicking box 1 next then landed on a
  // cell that already held that post and silently took it back down, which is
  // how he found it: "There are some cases when i click on them they dont make
  // noise." CLAUDE.md has said since the beginning that a box must stay in
  // place; this is what was breaking it.
  const quota = campaign.daily_post_quota

  const owedAll = videos
    .filter((v) => v.campaign_id === campaign.id && v.owed_for_date === date)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    .map((v) => v.id)

  // THE QUOTA DECIDES HOW MANY OF THOSE ROWS ARE BOXES.
  //
  // ensureTodaysQuota only ever adds rows. So a campaign that owed 2 a day
  // and was cut to 1 kept its second row for the rest of the day, and the
  // board drew a box for it - two boxes to tick for one post owed, which is
  // the campaign's number being ignored by the very screen that exists to
  // count it. The rows stay in the store (raising the quota again brings the
  // box back, and nothing is deleted from a ledger), but only as many
  // UNPOSTED ones as the quota still has room for are drawn.
  //
  // A row that has been posted is always drawn, whatever the quota says now:
  // it went out, over-delivering has to be visible, and a box he ticked must
  // never vanish. Rows keep their original order, so no box changes place.
  const postedIds = new Set(todays.map((p) => p.video_id))
  let room = Math.max(0, quota - owedAll.filter((id) => postedIds.has(id)).length)
  const owed = owedAll.filter((id) => {
    if (postedIds.has(id)) return true
    if (room > 0) {
      room -= 1
      return true
    }
    return false
  })

  // Anything posted today that is not one of those rows: stock drained from
  // the backlog, or an extra beyond the quota. Appended in the order it went
  // out, so over-delivery is visible rather than vanishing.
  const extra = todays
    .slice()
    .sort((a, b) => a.posted_at.localeCompare(b.posted_at))
    .map((p) => p.video_id)
    .filter((id, index, all) => all.indexOf(id) === index && !owed.includes(id))

  const videoIdBySlot = [...owed, ...extra]

  // Never fewer columns than there are deliverables to show: over-delivering
  // is real and has to be visible.
  const slots = Math.max(quota, videoIdBySlot.length)

  const rows: PostingRow[] = mine.map((account) => ({
    account,
    cells: Array.from({ length: slots }, (_, slot) => {
      const videoId = videoIdBySlot[slot] ?? null
      const post =
        videoId === null
          ? null
          : (todays.find((p) => p.video_id === videoId && p.account_id === account.id) ?? null)
      return { slot, account, post }
    }),
  }))

  // Counted rather than taken from the length of the slot list: that list is
  // now the day's obligation, most of which has not gone out yet.
  // A post on a bonus-only account is an extra, not part of what is owed, so
  // it never counts a deliverable as done.
  const bonusOnly = new Set(mine.filter((a) => a.bonus_only).map((a) => a.id))
  const postedVideoIds = new Set(
    todays.filter((p) => p.account_id === null || !bonusOnly.has(p.account_id)).map((p) => p.video_id),
  )
  const doneToday = videoIdBySlot.filter((id) => postedVideoIds.has(id)).length

  return {
    campaign,
    videoIdBySlot: Array.from({ length: slots }, (_, i) => videoIdBySlot[i] ?? null),
    quota,
    slots,
    rows,
    doneToday,
  }
}

/** Every board the Post tab shows today, in one place.
 *
 *  This exists because the home screen and the Post tab used to work today out
 *  separately - Now summed raw daily_post_quota over every campaign and counted
 *  every video_post in the store, while Post built boards, filtered them, and
 *  only counted posts on accounts he can post from. Two derivations of one
 *  number cannot help but drift, and they did: a day he had filled on the Post
 *  tab still read as unfinished on the home screen. Both screens now render
 *  this, so the home count IS the Post tab summed, by construction rather than
 *  by two pieces of arithmetic agreeing.
 *
 *  A campaign is on the tab when it has an account switched on - whatever its
 *  warm-up status - or when it has none at all, which says "add one". A
 *  Trybe campaign never is: its videos go to the brand, with no account and
 *  nothing to post. */
export function boardsForToday(
  campaigns: readonly Campaign[],
  accounts: readonly CampaignAccount[],
  videos: readonly Video[],
  posts: readonly VideoPost[],
  date: string = localToday(),
): PostingBoard[] {
  return campaigns
    .filter((campaign) => !isTrybe(campaign))
    .map((campaign) => buildBoard(campaign, accounts, videos, posts, date))
    .filter((board) => {
      if (board.rows.length > 0) return true
      if (board.quota <= 0) return false
      return !accounts.some((a) => a.campaign_id === board.campaign.id && a.is_active)
    })
}

/** What today owes and what has gone out, summed off those boards. */
export function tallyBoards(boards: readonly PostingBoard[]): { owed: number; posted: number } {
  // A board with no account to post from stays on the tab to say "add one",
  // but its quota is not owed today: nothing he can tick fills it, so with
  // it counted the day could never read done.
  const fillable = boards.filter((board) => board.rows.length > 0)
  return {
    owed: fillable.reduce((sum, board) => sum + board.quota, 0),
    posted: fillable.reduce((sum, board) => sum + board.doneToday, 0),
  }
}

/** The box a tap in the neural view should fill: the campaign's first ready
 *  account, in slot order - the same box a first tap on that row of the list
 *  view would fill. Once every owed slot on that account is posted, one more
 *  beyond the quota, exactly like the list view's dashed "+" button. Null
 *  only when the campaign has no account he can post from at all. */
export function nextUnfilledCell(
  board: PostingBoard,
): { account: CampaignAccount; slot: number } | null {
  const row = board.rows.find((r) => !r.account.bonus_only) ?? board.rows[0]
  if (!row) return null
  const open = row.cells.find((cell) => cell.post === null)
  return open ? { account: row.account, slot: open.slot } : { account: row.account, slot: board.slots }
}

/** The boxes "check all" fills: every one still open that today owes - not a
 *  bonus-only account's (never owed, and he does not always post there) and
 *  not one beyond the quota (an extra is his to add). */
export function openOwedCells(board: PostingBoard): { account: CampaignAccount; slot: number }[] {
  return board.rows
    .filter((row) => !row.account.bonus_only)
    .flatMap((row) => row.cells.filter((cell) => cell.post === null && cell.slot < board.quota))
    .sort((a, b) => a.slot - b.slot)
    .map((cell) => ({ account: cell.account, slot: cell.slot }))
}

/** "Check all" on one campaign: ticks every open owed box, one at a time
 *  through markPosted - the same write a tap makes, so each earns, locks the
 *  rate and enqueues exactly as if he had tapped it. The board is rebuilt
 *  after every tick, because the first tick in a column binds that column to
 *  its video and the rest of the column must land on the same one. Returns
 *  how many boxes it ticked. */
export async function markAllOwed(
  data: DataAdapter,
  campaignId: string,
  date: string = localToday(),
): Promise<number> {
  let ticked = 0
  // A bound on the loop, not a rule: no campaign owes anything near this.
  for (let guard = 0; guard < 500; guard++) {
    const [campaigns, accounts, videos, posts] = await Promise.all([
      data.listCampaigns(),
      data.listCampaignAccounts(),
      data.listVideos(),
      data.listAllVideoPosts(),
    ])
    const campaign = campaigns.find((c) => c.id === campaignId)
    if (!campaign) break
    const board = buildBoard(campaign, accounts, videos, posts, date)
    const next = openOwedCells(board)[0]
    if (!next) break
    await markPosted(data, board, next.account, next.slot, videos, date)
    ticked++
  }
  return ticked
}

/** The boxes "uncheck all" clears: every tick on the board today, whatever
 *  the account or column - the exact undo of a day's ticking. */
export function tickedCells(board: PostingBoard): { account: CampaignAccount; post: VideoPost }[] {
  return board.rows.flatMap((row) =>
    row.cells.flatMap((cell) => (cell.post ? [{ account: row.account, post: cell.post }] : [])),
  )
}

/** "Uncheck all" on one campaign: takes every one of today's ticks back down
 *  through unmarkPosted, the same undo a tap makes - each appends its reversal
 *  to the earnings history rather than erasing anything. Returns how many. */
export async function unmarkAllToday(
  data: DataAdapter,
  campaignId: string,
  date: string = localToday(),
): Promise<number> {
  let removed = 0
  for (let guard = 0; guard < 500; guard++) {
    const [campaigns, accounts, videos, posts] = await Promise.all([
      data.listCampaigns(),
      data.listCampaignAccounts(),
      data.listVideos(),
      data.listAllVideoPosts(),
    ])
    const campaign = campaigns.find((c) => c.id === campaignId)
    if (!campaign) break
    const next = tickedCells(buildBoard(campaign, accounts, videos, posts, date))[0]
    if (!next) break
    await unmarkPosted(data, next.account, next.post)
    removed++
  }
  return removed
}

// ONE BOX PER VIDEO (src/postOneBox.ts). For people who post with Postiz,
// which sends a video to every platform at once: a box per deliverable with
// the logos of where it goes, and one tap ticks it on all of them. Not a
// second way of recording anything - every tick below is the markPosted or
// unmarkPosted a tap on one platform's box makes, so a video earns once
// however many logos its box has, exactly as rule 1 says.

/** The accounts a video's box stands for: every one it is owed on. A
 *  bonus-only account is never owed and not always posted to, so it keeps
 *  its own boxes. */
export function owedRows(board: PostingBoard): PostingRow[] {
  return board.rows.filter((row) => !row.account.bonus_only)
}

/** Where one video stands across the accounts it is owed on: out on none of
 *  them, some (one platform taken back down, or ticked one at a time before),
 *  or all. */
export function slotState(board: PostingBoard, slot: number): 'open' | 'part' | 'done' {
  const rows = owedRows(board)
  const out = rows.filter((row) => row.cells[slot]?.post).length
  if (rows.length === 0 || out === 0) return 'open'
  return out === rows.length ? 'done' : 'part'
}

/** The box a tap in the neural view fills with one box per video: the first
 *  video not out everywhere yet, or one more beyond them. */
export function nextOpenSlot(board: PostingBoard): number {
  for (let slot = 0; slot < board.slots; slot++) {
    if (slotState(board, slot) !== 'done') return slot
  }
  return board.slots
}

async function boardOf(data: DataAdapter, campaignId: string, date: string) {
  const [campaigns, accounts, videos, posts] = await Promise.all([
    data.listCampaigns(),
    data.listCampaignAccounts(),
    data.listVideos(),
    data.listAllVideoPosts(),
  ])
  const campaign = campaigns.find((c) => c.id === campaignId)
  return campaign ? { board: buildBoard(campaign, accounts, videos, posts, date), videos } : null
}

/** A tap on a video's box: puts it out on every owed account it is not out
 *  on yet, one at a time through markPosted. The board is read again after
 *  each, because the first tick binds the box to its video and the rest must
 *  land on that same one - followed by the video, not the box: an extra (one
 *  past the last box) can be drawn in another box once it is out, and the
 *  rest of its ticks belong to it. Returns how many it ticked. */
export async function markSlot(
  data: DataAdapter,
  campaignId: string,
  slot: number,
  date: string = localToday(),
): Promise<number> {
  let ticked = 0
  let at = slot
  let videoId: string | null = null
  for (let guard = 0; guard < 100; guard++) {
    const read = await boardOf(data, campaignId, date)
    if (!read) break
    if (videoId !== null) at = read.board.videoIdBySlot.indexOf(videoId)
    if (at < 0) break
    const next = owedRows(read.board).find((row) => !row.cells[at]?.post)
    if (!next) break
    videoId = await markPosted(data, read.board, next.account, at, read.videos, date)
    ticked++
  }
  return ticked
}

/** A second tap on a video's box: takes it back down from every owed
 *  account, through unmarkPosted - each appends its reversal rather than
 *  erasing anything. Returns how many. */
export async function unmarkSlot(
  data: DataAdapter,
  campaignId: string,
  slot: number,
  date: string = localToday(),
): Promise<number> {
  let removed = 0
  for (let guard = 0; guard < 100; guard++) {
    const read = await boardOf(data, campaignId, date)
    if (!read) break
    const next = owedRows(read.board)
      .map((row) => ({ account: row.account, post: row.cells[slot]?.post ?? null }))
      .find((cell) => cell.post !== null)
    if (!next?.post) break
    await unmarkPosted(data, next.account, next.post)
    removed++
  }
  return removed
}

/** Records that this deliverable went out on this platform.
 *
 *  Binds the slot to a deliverable if it has none yet - reusing stock where
 *  there is any, creating a row where there is not - and marks that
 *  deliverable posted the first time it goes out anywhere, which is the
 *  moment its rate is locked in. Posting it to a second platform afterwards
 *  adds a destination, never a second payment. */
export async function markPosted(
  data: DataAdapter,
  board: PostingBoard,
  account: CampaignAccount,
  slot: number,
  videos: readonly Video[],
  date: string = localToday(),
  /** Where it went out, when something else (the cutter) already knows. */
  url: string | null = null,
  /** When it went out, when that is known and not now (the cutter's post
   *  from last night, ticked this morning, belongs to last night). */
  postedAt: string | null = null,
): Promise<string> {
  let videoId = board.videoIdBySlot[slot] ?? null

  if (videoId === null) {
    const taken = new Set(board.videoIdBySlot.filter((id): id is string => id !== null))
    const existing = pickVideoForSlot(videos, board.campaign.id, taken)
    if (existing) {
      videoId = existing.id
    } else {
      const created = await data.createVideo({
        campaign_id: board.campaign.id,
        kind: 'contracted',
        setup: board.campaign.default_setup,
        angle_id: null,
        script: null,
        blocked_reason: null,
        owed_for_date: date,
        rate_snapshot_cents: null,
        posted_at: null,
      })
      videoId = created.id
    }
  }

  const already = await data.listVideoPosts(videoId)
  if (!already.some((p) => p.account_id === account.id)) {
    await data.addVideoPost({
      video_id: videoId,
      account_id: account.id,
      platform: account.platform,
      url,
      ...(postedAt ? { posted_at: postedAt } : {}),
      view_count: null,
      view_count_entered_at: null,
    })
  }

  const current = await data.getVideo(videoId)
  if (current !== null && current.phase !== 'posted') {
    await data.markVideoPosted(videoId, { session: 'post' })
  }
  return videoId
}

/** Takes a post back off a platform.
 *
 *  The deliverable stays posted while it is still out anywhere else - it did
 *  go out, and un-earning it because one of three platforms was unticked
 *  would be wrong. Only when the last destination is removed does it stop
 *  counting, which also releases its rate snapshot. `correction`: the app
 *  is putting right its own tick, see removeVideoPost. */
export async function unmarkPosted(
  data: DataAdapter,
  account: CampaignAccount,
  post: VideoPost,
  options?: { correction?: boolean },
): Promise<void> {
  await data.removeVideoPost(post.video_id, account.id, options)

  const left = await data.listVideoPosts(post.video_id)
  if (left.length === 0) {
    const current = await data.getVideo(post.video_id)
    if (current !== null && current.phase === 'posted') {
      await data.undoLastPhaseMove(post.video_id, { session: 'post' })
    }
  }
}
