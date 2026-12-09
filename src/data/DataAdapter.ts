// The only persistence contract in the app.
//
// LocalAdapter implements it now over Dexie. SupabaseAdapter implements it in
// phase 9 over Postgres. No component imports Dexie or supabase-js - ever - so
// swapping one for the other, or putting one in front of the other, changes
// nothing above this line.
//
// Every method here returns as soon as the write has landed locally. Nothing in
// this interface waits on a network round trip, because he taps "posted" on a
// phone with bad signal, in a hurry, and a spinner there means the app is
// broken. Propagation to the server is the outbox's job, not the caller's.
//
// Note what this interface does NOT offer: any way to update or delete a
// phase_event. History is append-only, and the cheapest way to guarantee that
// is to give callers no verb for it.

import type {
  Batch,
  BatchMark,
  BatchStage,
  Bottleneck,
  BonusClaim,
  BonusTier,
  Campaign,
  CampaignAccount,
  CampaignAngle,
  CampaignPayout,
  CoachNote,
  IdeateNote,
  NewPlanBlock,
  NewSideIncome,
  PlanBlock,
  SideIncome,
  EarningsEvent,
  CampaignDocument,
  CampaignField,
  CampaignHook,
  CampaignRule,
  NewBonusTier,
  NewCampaign,
  NewCampaignAccount,
  NewCampaignAngle,
  NewCampaignDocument,
  NewCampaignHook,
  NewCampaignRule,
  NewVideo,
  NewWorkSession,
  NewVideoPost,
  PhaseEvent,
  SessionType,
  TableName,
  TimeEstimate,
  TrybeVideo,
  UserSettings,
  Video,
  VideoPhase,
  VideoPost,
  WarmupEvent,
  WarmupMark,
  CalendarChoice,
  CalendarEvent,
  WorkSession,
} from './schema'
import type { WarmupMarkKey } from './warmupChecklist'

/** One of his own things as the form hands it over: every week on `weekdays`,
 *  or once on `on_date`, never both. */
export type CalendarEventInput = Pick<
  CalendarEvent,
  'title' | 'color' | 'weekdays' | 'on_date' | 'start_minute' | 'duration_minutes'
> & { id?: string }

/** A complete, portable copy of every table. This is the backup of record:
 *  browsers block downloads in some contexts, so it is rendered into a
 *  textarea with a copy button rather than offered as a file. */
export interface BackupSnapshot {
  /** Bumped only when the shape changes in a way an importer must handle. */
  format_version: number
  exported_at: string
  campaigns: Campaign[]
  campaign_accounts: CampaignAccount[]
  campaign_documents: CampaignDocument[]
  campaign_fields: CampaignField[]
  campaign_angles: CampaignAngle[]
  campaign_hooks: CampaignHook[]
  campaign_rules: CampaignRule[]
  videos: Video[]
  video_posts: VideoPost[]
  phase_events: PhaseEvent[]
  work_sessions: WorkSession[]
  warmup_events: WarmupEvent[]
  earnings_events: EarningsEvent[]
  campaign_payouts: CampaignPayout[]
  side_income: SideIncome[]
  plan_blocks: PlanBlock[]
  trybe_videos: TrybeVideo[]
  ideate_notes: IdeateNote[]
  /** Pull-only: exported so the backup is complete, never restored over what
   *  the device has (see importAll). */
  coach_notes: CoachNote[]
  batches: Batch[]
  batch_marks: BatchMark[]
  bottlenecks: Bottleneck[]
  warmup_marks: WarmupMark[]
  calendar_events: CalendarEvent[]
  calendar_choices: CalendarChoice[]
  bonus_tiers: BonusTier[]
  bonus_claims: BonusClaim[]
  time_estimates: TimeEstimate[]
  user_settings: UserSettings[]
}

export interface ImportResult {
  /** Rows written, per table. */
  counts: Record<string, number>
}

/** What a phase advance needs to know beyond the video itself. */
export interface AdvanceOptions {
  /** Recorded on the phase_event so MEASURED timings can be split by the kind
   *  of session the work happened in. */
  session?: SessionType
  /** Wall-clock seconds spent in the phase being left, where the UI measured
   *  it. Omitted rather than estimated when it was not actually measured. */
  durationSeconds?: number
  /** Which sitting this move happened in. `session` above records the kind of
   *  session; this records which one, so an evening's count and its real
   *  durations are both answerable from the log rather than from a counter
   *  held somewhere that can drift. Absent for moves made outside a session,
   *  like a tap on the tick-off list. */
  workSessionId?: string
}

/** How far a reset goes. Both sit behind a two-tap confirmation in the UI. */
export type ResetScope =
  /** Today's videos only. History, the ledger and settings survive. */
  | 'today'
  /** Everything, including the ledger and the user-entered opening balance. */
  | 'everything'

export interface DataAdapter {
  /** Runs `body` so that everything written inside it lands together or not
   *  at all.
   *
   *  Exists for one situation: creating a campaign is not one write. It is a
   *  campaign row, then its documents, then a field per extracted value, then
   *  its bonus tiers and rules. Without this, a failure partway leaves a
   *  half-built campaign - a rate with no document behind it, or a brief page
   *  with rules and no fields - and the app has no way to tell that apart from
   *  a campaign that genuinely lacks them. That is exactly the kind of
   *  plausible-looking wrong state the rest of the design works to prevent.
   *
   *  The adapter passed to `body` is the one to use inside it. Calls made on
   *  the outer adapter from within `body` are not part of the transaction.
   *
   *  Deliberately narrow. Most writes are a single row and need nothing here;
   *  reach for it only where several rows are one fact. */
  runTransaction<T>(body: (adapter: DataAdapter) => Promise<T>): Promise<T>

  // --- Campaigns ---------------------------------------------------------

  listCampaigns(options?: { includeInactive?: boolean }): Promise<Campaign[]>
  getCampaign(id: string): Promise<Campaign | null>
  createCampaign(campaign: NewCampaign): Promise<Campaign>

  /** Setting `pay_per_video_cents` on a campaign that had none also backfills
   *  the rate onto that campaign's posted-but-unpriced videos - see
   *  backfillUnpricedVideos for exactly what that does and does not touch. */
  updateCampaign(id: string, patch: Partial<Omit<Campaign, 'id' | 'user_id'>>): Promise<Campaign>

  /** Takes a campaign off every screen, for good.
   *
   *  `is_active: false`, the same soft delete as deleteCampaignAccount, and
   *  for the same two reasons. Its videos carry phase_events, and that log is
   *  append-only: a real delete would cascade through it and rewrite the
   *  history that explains every figure the app has ever shown. And a delete
   *  has to survive sync, which pushes rows - a row that is gone locally
   *  pushes nothing, so the campaign would come back on the next pull.
   *
   *  Nothing lists it afterwards: listCampaigns filters on is_active unless
   *  asked otherwise, so it stops being owed, stops being paid, and stops
   *  appearing anywhere he can reach. */
  deleteCampaign(id: string): Promise<void>

  /** Takes a campaign off every screen but keeps it: inactive like a delete,
   *  with `archived_at` set so it can be found and restored. Its accounts go
   *  off the lists with it. */
  archiveCampaign(id: string): Promise<void>
  /** Brings an archived campaign back, with the accounts the archive switched
   *  off. A no-op for a campaign that is not archived. */
  restoreCampaign(id: string): Promise<void>
  /** The archived campaigns, for the Archived view. */
  listArchivedCampaigns(): Promise<Campaign[]>

  /** Writes the campaign's current rate onto its posted videos that have no
   *  rate snapshot yet, and returns how many it changed.
   *
   *  Only videos where `rate_snapshot_cents` is null - videos posted while the
   *  campaign had no confirmed rate. A video that already snapshotted a real
   *  rate is never touched, at any rate, ever: that snapshot is what makes the
   *  ledger non-rewritable, and backfilling over it would repay past work at
   *  today's number.
   *
   *  A no-op when the campaign still has no rate. There is nothing to write,
   *  and 0 would be a fabricated "earned nothing". */
  backfillUnpricedVideos(campaignId: string): Promise<number>

  // --- Documents ---------------------------------------------------------

  /** Raw uploaded text, kept forever. */
  addCampaignDocument(document: NewCampaignDocument): Promise<CampaignDocument>
  listCampaignDocuments(campaignId: string): Promise<CampaignDocument[]>

  // --- Fields, with their provenance attached ----------------------------

  listCampaignFields(campaignId: string): Promise<CampaignField[]>

  /** Upsert by (campaign_id, field_key). The `source` decides how the field
   *  renders: `parsed_unreviewed` is amber until confirmed, `missing` reads
   *  "not saved yet". Nothing may be written as `documented` here - only
   *  confirmCampaignField promotes a field to that. */
  setCampaignField(
    field: Omit<CampaignField, 'id' | 'user_id' | 'updated_at' | 'confirmed_at'>,
  ): Promise<CampaignField>

  /** The user's tap on the review screen. Promotes a parsed field to
   *  `documented` if it cites a quote, and to `user_entered` if it does not,
   *  because a rate with no document behind it is not a documented rate. */
  confirmCampaignField(campaignId: string, fieldKey: string): Promise<CampaignField>

  // --- Angles and rules --------------------------------------------------

  listCampaignAngles(campaignId: string): Promise<CampaignAngle[]>
  addCampaignAngle(angle: NewCampaignAngle): Promise<CampaignAngle>
  listCampaignRules(campaignId: string): Promise<CampaignRule[]>
  addCampaignRule(rule: NewCampaignRule): Promise<CampaignRule>

  // --- Videos ------------------------------------------------------------

  listVideos(filter?: {
    campaignId?: string
    phases?: readonly VideoPhase[]
    owedForDate?: string
  }): Promise<Video[]>
  getVideo(id: string): Promise<Video | null>
  createVideo(video: NewVideo): Promise<Video>

  /** Field edits that are not phase movement: the pasted script, the setup
   *  override, the blocked reason. Phase is deliberately not patchable here -
   *  it moves only through advance/revert, so no path exists that changes a
   *  phase without writing the matching history row. */
  updateVideo(
    id: string,
    patch: Partial<Omit<Video, 'id' | 'user_id' | 'campaign_id' | 'phase'>>,
  ): Promise<Video>

  /** One tap. Moves the video to the next phase in its campaign's chain,
   *  appends a phase_event, and - on reaching `posted` - snapshots the
   *  campaign's current rate onto the video so the ledger cannot be rewritten
   *  by a later rate change. Atomic: the row and its history move together or
   *  not at all. */
  advanceVideoPhase(id: string, options?: AdvanceOptions): Promise<Video>

  /** Tap again to undo. Steps back one phase and appends a further event
   *  recording the reversal - history is added to, never erased. */
  revertVideoPhase(id: string, options?: AdvanceOptions): Promise<Video>

  /** Straight to posted from wherever it is.
   *
   *  This is the tick-off list's tap. He posted it on his phone an hour ago;
   *  the app is being told after the fact, and making him walk the chain five
   *  taps to record one thing that already happened would defeat the point of
   *  a screen that must not require planning anything first.
   *
   *  The skip is recorded honestly: one event, from whatever phase it was in,
   *  to posted. The log says what the app was actually told. */
  markVideoPosted(id: string, options?: AdvanceOptions): Promise<Video>

  /** Undo the most recent phase move, whatever it was.
   *
   *  Reads the last phase_event and returns the video to that event's
   *  from_phase, so undoing a skip straight to posted goes back where it came
   *  from rather than to the chain's predecessor. Appends a new event; it
   *  never deletes the one it reverses. */
  undoLastPhaseMove(id: string, options?: AdvanceOptions): Promise<Video>

  // --- Where a video went live -------------------------------------------

  /** One piece of content on two platforms is one video and two rows here -
   *  still a single deliverable. */
  addVideoPost(post: NewVideoPost): Promise<VideoPost>

  /** Untick: this video did not go out on that account after all. Deleted
   *  rather than flagged - video_posts records where a video actually is, and
   *  a row saying "not here" is not a record of anything. The phase_event
   *  history of the posting itself is untouched and stays append-only: what is
   *  removed is the claim about where the video currently sits, never the log
   *  of what happened.
   *
   *  The money comes off today - unless `correction`: the tick was the app's
   *  own mistake (the cutter bridge put it on the wrong day, or in a second
   *  column), and the money comes off the day it was wrongly counted on. Taken
   *  off today, every such fix made today's total negative. */
  removeVideoPost(videoId: string, accountId: string, options?: { correction?: boolean }): Promise<void>
  listVideoPosts(videoId: string): Promise<VideoPost[]>
  /** Every video_post, in one read. The Post and home screens need all of
   *  them to work out today, and fetching them one video at a time made every
   *  tap cost one query per video ever made - a list that grows by a row a
   *  day, forever. */
  listAllVideoPosts(): Promise<VideoPost[]>
  setViewCount(videoPostId: string, viewCount: number): Promise<VideoPost>

  // --- History. Readable and appendable, never editable ------------------

  listPhaseEvents(filter?: { videoId?: string; since?: string }): Promise<PhaseEvent[]>

  // --- Warm-up. Readable and appendable, never editable -------------------
  //
  // "Warmed up twice" is a count taken from this log, never a mutable number
  // on the campaign - the same reasoning, for the same reason, as phase_events.

  listWarmupEvents(filter?: { campaignId?: string }): Promise<WarmupEvent[]>

  /** One completed warm-up session for this campaign's account, for the
   *  minutes the session actually ran. */
  /** Records one completed warm-up session against an account, and promotes
   *  the account once it has enough of them. The campaign is resolved from the
   *  account rather than passed, so the two can never disagree. */
  recordWarmupEvent(accountId: string, minutes: number): Promise<WarmupEvent>

  // --- Earnings history. Readable and appendable, never editable ----------
  //
  // Ticking a post appends what it paid; unticking appends a reversal. Nothing
  // is rewritten, so a day's total cannot move after the fact. The events are
  // written by addVideoPost / removeVideoPost themselves, in the same
  // transaction as the post - there is deliberately no way to append one by
  // hand, so the history cannot disagree with the posts that explain it.

  listEarningsEvents(filter?: { since?: string; campaignId?: string }): Promise<EarningsEvent[]>

  /** Writes the history for ticks that predate it: posts dated on or after
   *  EARNINGS_HISTORY_START with no event yet. Idempotent, and safe to run on
   *  every device - the event id is the post's own id, so two devices that
   *  both backfill write the same row. Returns how many were written. */
  backfillEarningsHistory(): Promise<number>

  /** Moves a correction's reversal that was written on today onto the day of
   *  the checkoff it undoes, by appending two more rows - money back on the
   *  reversal's day, and taken off the checkoff's day - never by editing it.
   *  For the corrections the cutter bridge made before `correction` existed.
   *  Idempotent and safe on every device: the two rows' ids come from the
   *  reversal's own. Returns whether it wrote them. */
  redateReversal(reversalId: string): Promise<boolean>

  // --- Weekly plan ----------------------------------------------------------

  /** His week as placed on the calendar. */
  listPlanBlocks(): Promise<PlanBlock[]>

  /** Replaces the whole week in one go: every old block deleted, every new
   *  one inserted, all queued for the server. */
  replacePlanBlocks(blocks: NewPlanBlock[]): Promise<PlanBlock[]>

  // --- Trybe videos ----------------------------------------------------------
  //
  // One row per Trybe video he made: a tap on "+1 video" during the Trybe
  // timer. How many a day or a week made is counted from these rows, never
  // kept as a number. There is no update: a row is only ever added, or
  // removed to undo a mistaken tap.

  /** Records one Trybe video, made at `at` (now when omitted). */
  logTrybeVideo(at?: Date): Promise<TrybeVideo>

  /** Takes back a mistaken tap: the row is deleted, and the delete queued for
   *  the server. Nothing happens if it is already gone. */
  undoTrybeVideo(id: string): Promise<void>

  /** Trybe videos with made_at from `from` (inclusive) up to `to` (exclusive),
   *  both ISO timestamps, oldest first. Either bound may be left out. */
  listTrybeVideos(options?: { from?: string; to?: string }): Promise<TrybeVideo[]>

  // --- Batches ----------------------------------------------------------------
  //
  // The days he records for in one go (src/data/batch.ts). Every number in a
  // batch is a batch_marks row, only ever added: how many a campaign has in
  // it, how many are filmed, how many edited. Nothing here touches a video,
  // a POST box or the money.

  /** Starts a batch: the batch and one 'planned' mark per campaign (0 for one
   *  he left out), kept in the order given, all queued together. A batch still
   *  open is ended first - there is one at a time. */
  startBatch(input: {
    first_day: string
    last_day: string
    plan: readonly { campaign_id: string; videos: number }[]
  }): Promise<Batch>

  /** One press - "+1 filmed", "12 edited" - or a change to how many videos a
   *  campaign has in the batch (a signed 'planned' mark). Refused when it
   *  would film more than are planned, edit more than are filmed, or plan
   *  fewer than are filmed. */
  markBatch(input: { batch_id: string; campaign_id: string; stage: BatchStage; videos: number }): Promise<BatchMark>

  /** Takes back his latest press in the batch, with a mark that names it.
   *  Null when there is nothing to take back. */
  undoBatchPress(batchId: string): Promise<BatchMark | null>

  /** Ends a batch before its last day. */
  endBatch(batchId: string): Promise<Batch>

  listBatches(): Promise<Batch[]>
  /** A batch's marks, oldest first. */
  listBatchMarks(batchId: string): Promise<BatchMark[]>

  // --- Bottlenecks ------------------------------------------------------------
  //
  // What he is stuck on, typed at the top of TODAY. Solving one dates it and
  // takes it off the list; nothing is deleted.

  /** Every bottleneck, solved or not, oldest first. */
  listBottlenecks(): Promise<Bottleneck[]>
  /** Logs one, in his own words. */
  addBottleneck(body: string): Promise<Bottleneck>
  /** Marks it solved (now), or - with `solved` false - brings it back. */
  setBottleneckSolved(id: string, solved: boolean): Promise<Bottleneck>

  // --- Warm-up checklist --------------------------------------------------------
  //
  // The steps a new account gets (src/data/warmupChecklist.ts). Every tick is
  // a warmup_marks row, only ever added: the latest row for an account's step
  // is its state. It gates nothing - posting never waits on it.

  /** Every mark, oldest first. */
  listWarmupMarks(): Promise<WarmupMark[]>
  /** Ticks one step of an account's checklist, or - with `done` false -
   *  un-ticks it. 'skipped' is the one key that is not a step: the account is
   *  not new, and is left off the list. */
  markWarmupStep(input: { account_id: string; step: WarmupMarkKey; done: boolean }): Promise<WarmupMark>

  // --- His calendar -------------------------------------------------------------
  //
  // What he put on TODAY's calendar himself, and how he set it up
  // (src/data/calendar.ts). Never part of the plan: nothing is counted from it.

  /** His own things, less the ones he removed, by start time. */
  listCalendarEvents(): Promise<CalendarEvent[]>
  /** Adds one, or - with an `id` - changes it. */
  saveCalendarEvent(input: CalendarEventInput): Promise<CalendarEvent>
  /** Takes one off the calendar. The row is kept, dated. */
  removeCalendarEvent(id: string): Promise<void>
  /** Every choice he has made, oldest first: the latest for a name counts. */
  listCalendarChoices(): Promise<CalendarChoice[]>
  /** Writes a row for each choice given. Null puts one back to usual. */
  chooseCalendar(choices: Readonly<Record<string, string | null>>): Promise<void>

  // --- Ideate notes -----------------------------------------------------------
  //
  // What he wrote in an ideate session about one account's posts in a week,
  // for the next recording. account_id null is a note about the campaign as a
  // whole. week_start is the Sunday that starts the week, as YYYY-MM-DD.

  /** Notes for a campaign, a week, both or neither: by week, then oldest
   *  first. */
  listIdeateNotes(options?: { campaignId?: string; weekStart?: string }): Promise<IdeateNote[]>

  /** Saves a note: a new one without an id (or with an id not saved yet), an
   *  edit of the saved one with it. The account, when given, must be one of
   *  the campaign's. */
  saveIdeateNote(note: {
    id?: string
    campaign_id: string
    account_id: string | null
    week_start: string
    body: string
  }): Promise<IdeateNote>

  /** Deletes a note, and queues the delete. Nothing happens if it is already
   *  gone. */
  deleteIdeateNote(id: string): Promise<void>

  // --- Coach notes -------------------------------------------------------------
  //
  // Notes the coach wrote to this student ("notes from Ziad"). The server
  // writes them - the `coach` Edge Function, with the service role - and they
  // reach this device only by the sync pull. There is no write intent, on
  // purpose: RLS lets the student read them and nothing else, so a queued
  // write would be refused forever. A note the coach deletes stays on the
  // device, because a pull never deletes (true of every table).

  /** Notes for the signed-in student, newest created_at first; one campaign's
   *  when `campaignId` is given. */
  listCoachNotes(options?: { campaignId?: string }): Promise<CoachNote[]>

  // --- Side income ---------------------------------------------------------

  /** His income outside UGC campaigns (detailing, media maxing), for one day
   *  or all of it. Only the owner is shown the screen that writes it. */
  listSideIncome(options?: { on?: string }): Promise<SideIncome[]>

  addSideIncome(entry: NewSideIncome): Promise<SideIncome>

  /** A mistaken entry goes, not a reversal: it is his own note of money
   *  received, not the campaign earnings ledger. */
  deleteSideIncome(id: string): Promise<void>

  // --- Payouts -------------------------------------------------------------
  //
  // When a campaign pays is on the campaign (payout_schedule, payout_date).
  // Whether the payout due on a given date has arrived is a row here.

  listCampaignPayouts(campaignId?: string): Promise<CampaignPayout[]>
  /** Marks the payout due on `dueDate` as received. `receivedCents` is what
   *  actually arrived, when he says; never inferred. Marking twice updates. */
  markPayoutPaid(
    campaignId: string,
    dueDate: string,
    receivedCents?: number | null,
  ): Promise<CampaignPayout>
  /** Back to pending. */
  unmarkPayoutPaid(campaignId: string, dueDate: string): Promise<void>

  // --- Accounts ----------------------------------------------------------
  //
  // Where a campaign actually posts. One video is cross-posted to every one of
  // them and is still one deliverable, which is contractual for Inflow. These
  // replace the handle_tiktok / handle_instagram fields: a handle was never a
  // claim about a document - no brief states one - and a single per-campaign
  // quota could not say "1 on TikTok, 1 on Instagram" or "2 on YouTube, 2 on
  // Instagram".

  listCampaignAccounts(campaignId?: string): Promise<CampaignAccount[]>
  addCampaignAccount(account: NewCampaignAccount): Promise<CampaignAccount>
  updateCampaignAccount(
    id: string,
    patch: Partial<Omit<CampaignAccount, 'id' | 'user_id' | 'campaign_id'>>,
  ): Promise<CampaignAccount>
  deleteCampaignAccount(id: string): Promise<void>

  // --- Work sessions -----------------------------------------------------
  //
  // One sitting: a campaign, a goal of N videos and a window. This holds the
  // intent and the wall-clock bracket, and deliberately holds no progress
  // counter - "3 of 7 done" is counted from phase_events at query time, the
  // same reasoning as "warmed up twice". A stored counter drifts from the log
  // that explains it, and the log is what measured timings come from.

  listWorkSessions(filter?: { campaignId?: string; openOnly?: boolean }): Promise<WorkSession[]>
  startWorkSession(session: NewWorkSession): Promise<WorkSession>

  /** Closes it. Idempotent: a session already ended keeps its first end time,
   *  because a reopened tab should not extend an evening that finished. */
  endWorkSession(id: string): Promise<WorkSession>

  // --- Hooks -------------------------------------------------------------
  //
  // Not campaign_fields: a field is a claim about a document and carries a
  // quote that can be checked against it. A hook is invented text that no
  // document contains, so the honest question is a different one - who made
  // this up, when, and with what - which is what `source`, `model` and
  // `generated_at` answer.

  listCampaignHooks(campaignId: string, filter?: { unusedOnly?: boolean }): Promise<CampaignHook[]>
  addCampaignHook(hook: NewCampaignHook): Promise<CampaignHook>

  /** Marks a hook used so it is not offered again, or clears that mark. */
  setHookUsed(id: string, used: boolean): Promise<CampaignHook>

  /** Deletes a hook. Material, not history: nothing is preserved. */
  deleteCampaignHook(id: string): Promise<void>

  // --- Money -------------------------------------------------------------

  listBonusTiers(campaignId: string): Promise<BonusTier[]>
  addBonusTier(tier: NewBonusTier): Promise<BonusTier>
  listBonusClaims(filter?: { videoId?: string }): Promise<BonusClaim[]>

  /** EXPECTED bonus. The probability is one the user typed; it defaults to
   *  zero and is never inferred from view counts or past performance. */
  setBonusProbability(videoId: string, bonusTierId: string, probability: number): Promise<BonusClaim>

  /** USER ENTERED bonus. Only what was actually logged as received. */
  recordBonusReceived(
    videoId: string,
    bonusTierId: string,
    receivedCents: number,
    receivedAt: string,
  ): Promise<BonusClaim>

  // --- Settings and estimates --------------------------------------------

  getUserSettings(): Promise<UserSettings>
  updateUserSettings(patch: Partial<Omit<UserSettings, 'user_id'>>): Promise<UserSettings>
  listTimeEstimates(): Promise<TimeEstimate[]>
  upsertTimeEstimate(estimate: Omit<TimeEstimate, 'id' | 'user_id'>): Promise<TimeEstimate>

  // --- Backup ------------------------------------------------------------

  exportAll(): Promise<BackupSnapshot>

  /** Replaces everything with the snapshot's contents. Every row is validated
   *  against the schema constraints first, and the whole import runs in one
   *  transaction: a snapshot that fails validation leaves the store untouched
   *  rather than half-written.
   *
   *  Pull-only tables (coach_notes) are the exception: the server's copy is
   *  the record, so the device keeps what the pull brought down and the
   *  snapshot's rows for them are ignored. Nothing is queued either way. */
  importAll(snapshot: unknown): Promise<ImportResult>

  reset(scope: ResetScope): Promise<void>

  // --- The outbox --------------------------------------------------------
  //
  // Every write enqueues one of these. Draining them is what "syncs in the
  // background" means: the queue is the record of what the server has not been
  // told yet, and it is the reason no user action ever waits on a network.

  /** Oldest first, so writes reach the server in the order they happened. */
  listPendingWrites(limit?: number): Promise<PendingWrite[]>

  /** The server has it. Drop it from the queue. */
  markWriteSynced(id: number): Promise<void>

  /** Push failed. Records the reason, leaving the entry queued so the next
   *  drain tries again. Counts the attempt unless `countAttempt` is false: a
   *  server that could not be reached says nothing about the write, and a
   *  laptop waking before its Wi-Fi must not use up a write's tries. */
  markWriteFailed(id: number, reason: string, countAttempt?: boolean): Promise<void>

  /** Gives every write that stopped being retried another full set of tries.
   *  Returns how many there were. A write to a pull-only table (coach_notes)
   *  is never revived: the server refuses it every time. */
  retryStuckWrites(): Promise<number>

  /** Replaces a local row with the server's version, without enqueuing the
   *  change - the server already has it, and echoing it back would loop. */
  applyRemoteRow(table: TableName, row: unknown): Promise<void>

  /** The server holds this row under another id (NATURAL_KEYS): the same
   *  field saved on two devices before either had seen the other's. The local
   *  row takes the server's id, and every write queued under the old id is
   *  answered at once. `choose` picks between this device's latest and the
   *  server's (src/sync/conflict.ts): the server's is kept as it is, or this
   *  device's goes up under the server's id. 'gone' when nothing is left here
   *  under the old id. */
  adoptServerRow(
    table: TableName,
    localId: string,
    remote: Record<string, unknown>,
    choose: (local: Record<string, unknown>, remote: Record<string, unknown>) => { winner: 'local' | 'remote' },
  ): Promise<'local' | 'remote' | 'gone'>

  /** Rewrites every row from the local user id to a real account id, once.
   *
   *  Local rows are minted with an id from localStorage, because there is no
   *  auth.uid() before sign-in. On the first sign-in every row has to be
   *  reassigned to the real account or RLS refuses all of them and the first
   *  sync silently pushes nothing - the worst possible failure, because it
   *  looks exactly like success.
   *
   *  Atomic, and a no-op when the rows already belong to that account, so
   *  running it twice cannot split the data between two owners.
   *
   *  Pending outbox entries are rewritten too. They were queued under the old
   *  id and would be refused on arrival otherwise.
   *
   *  Pull-only tables (coach_notes) are left alone: their user_id is the
   *  server's statement of whom a note is for, and they are never queued. */
  claimRowsForUser(userId: string): Promise<ClaimResult>

  /** Queues every local row the server may not have, and returns how many.
   *
   *  The outbox only ever held what was enqueued at the moment of the write,
   *  and two things were never enqueued: rows written before a write path
   *  learned to queue them, and rows created inside a Dexie upgrade, which
   *  writes to the store directly and so bypasses the queue entirely.
   *
   *  claimRowsForUser sweeps everything, but only while actually claiming -
   *  it returns early once the rows already belong to the account - so after
   *  the first sign-in there was no path that could ever carry that history
   *  to the server. This is that path.
   *
   *  Safe to run more than once: mutable tables upsert, and append-only
   *  tables are deduplicated by client_id on arrival. Pull-only tables
   *  (coach_notes) are never queued. */
  backfillOutbox(): Promise<number>
}

export interface ClaimResult {
  /** False when the rows already belonged to this account. */
  claimed: boolean
  rowsClaimed: number
  pendingWritesRewritten: number
  previousUserId: string
}

/** A write waiting to go to the server. */
export interface PendingWrite {
  id: number
  table_name: TableName
  row_id: string
  op: 'insert' | 'update' | 'delete'
  /** The row as it stood after the write. For a delete, as it stood before -
   *  the server is told which row to remove, and the payload is kept so a
   *  stuck entry can say what it was going to drop. */
  payload: unknown
  queued_at: string
  attempts: number
  last_error?: string | null
}
