// Everything docs/schema.sql guarantees that IndexedDB will not.
//
// Postgres refuses a bad row. IndexedDB stores whatever you hand it: no types,
// no enum domains, no NOT NULL, no CHECK, no foreign keys. So every constraint
// in the SQL has to exist twice - once there, once here - or the local store
// and the eventual remote store will disagree about what a valid row is.
//
// `SQL_TABLE_CONSTRAINTS` and `SQL_COLUMN_CHECKS` in schema.ts are generated
// straight from the SQL and are the checklist this file has to satisfy. When a
// constraint is added to schema.sql, it appears there, and the matching guard
// belongs here.
//
// Uniqueness and foreign keys are not here: those need to look at other rows,
// so Dexie's unique indexes handle the former and LocalAdapter handles the
// latter inside a transaction.

import {
  APPROVAL_MODE_VALUES,
  BATCH_STAGE_VALUES,
  CAMPAIGN_KIND_VALUES,
  CURRENCY_CODE_VALUES,
  DOCUMENT_KIND_VALUES,
  EARNINGS_SOURCE_VALUES,
  FIELD_SOURCE_VALUES,
  PAYOUT_SCHEDULE_VALUES,
  PAY_MODEL_VALUES,
  PLAN_BLOCK_KIND_VALUES,
  SESSION_TYPE_VALUES,
  SETUP_TYPE_VALUES,
  SIDE_INCOME_SOURCE_VALUES,
  SQL_COLUMNS,
  VIDEO_KIND_VALUES,
  VIDEO_PHASE_VALUES,
  type Batch,
  type BatchMark,
  type Bottleneck,
  type BonusClaim,
  type BonusTier,
  type Campaign,
  type CampaignAccount,
  type CampaignAngle,
  type CampaignPayout,
  type EarningsEvent,
  type CampaignHook,
  type CoachNote,
  type IdeateNote,
  type CampaignDocument,
  type CampaignField,
  type CampaignRule,
  type PhaseEvent,
  type PlanBlock,
  type SideIncome,
  type TableName,
  type TableRowMap,
  type TimeEstimate,
  type TrybeVideo,
  type UserSettings,
  type Video,
  type VideoPost,
  type WarmupEvent,
  type WarmupMark,
  type CalendarChoice,
  type CalendarEvent,
  type WorkSession,
} from './schema'

/** A row that Postgres would have rejected. Carries the constraint name from
 *  the SQL where there is one, so a failure here and a failure after sync
 *  reads the same. */
export class ConstraintError extends Error {
  readonly table: TableName
  readonly constraint: string

  constructor(table: TableName, constraint: string, message: string) {
    super(`${table}: ${message}`)
    this.name = 'ConstraintError'
    this.table = table
    this.constraint = constraint
  }
}

// --- Primitive guards ------------------------------------------------------

function fail(table: TableName, constraint: string, message: string): never {
  throw new ConstraintError(table, constraint, message)
}

function isEnum<T extends string>(
  table: TableName,
  column: string,
  value: unknown,
  allowed: readonly T[],
  nullable: boolean,
): void {
  if (value === null || value === undefined) {
    if (!nullable) fail(table, `${column}_not_null`, `${column} must not be null`)
    return
  }
  if (!allowed.includes(value as T)) {
    fail(
      table,
      `${column}_enum`,
      `${column} must be one of ${allowed.join(', ')}, got ${JSON.stringify(value)}`,
    )
  }
}

/** Integer columns. Money is integer cents everywhere, so a float reaching one
 *  of these is a bug worth stopping on rather than rounding away. */
function integer(
  table: TableName,
  column: string,
  value: unknown,
  { min, exclusiveMin, nullable }: { min?: number; exclusiveMin?: number; nullable: boolean },
): void {
  if (value === null || value === undefined) {
    if (!nullable) fail(table, `${column}_not_null`, `${column} must not be null`)
    return
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fail(table, `${column}_integer`, `${column} must be an integer, got ${JSON.stringify(value)}`)
  }
  if (min !== undefined && value < min) {
    fail(table, `${column}_check`, `${column} must be >= ${min}, got ${value}`)
  }
  if (exclusiveMin !== undefined && value <= exclusiveMin) {
    fail(table, `${column}_check`, `${column} must be > ${exclusiveMin}, got ${value}`)
  }
}

function text(
  table: TableName,
  column: string,
  value: unknown,
  { nullable }: { nullable: boolean },
): void {
  if (value === null || value === undefined) {
    if (!nullable) fail(table, `${column}_not_null`, `${column} must not be null`)
    return
  }
  if (typeof value !== 'string') {
    fail(table, `${column}_type`, `${column} must be text, got ${typeof value}`)
  }
}

function boolean(table: TableName, column: string, value: unknown): void {
  if (typeof value !== 'boolean') {
    fail(table, `${column}_type`, `${column} must be a boolean, got ${typeof value}`)
  }
}

/** timestamptz. Stored as an ISO 8601 string so it sorts lexicographically and
 *  survives a JSON round trip unchanged. */
function timestamp(
  table: TableName,
  column: string,
  value: unknown,
  { nullable }: { nullable: boolean },
): void {
  if (value === null || value === undefined) {
    if (!nullable) fail(table, `${column}_not_null`, `${column} must not be null`)
    return
  }
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    fail(table, `${column}_type`, `${column} must be an ISO timestamp, got ${JSON.stringify(value)}`)
  }
}

/** date. Calendar day, no time and no zone: the posting quota resets at the
 *  user's midnight, not UTC's. */
function dateOnly(
  table: TableName,
  column: string,
  value: unknown,
  { nullable }: { nullable: boolean },
): void {
  if (value === null || value === undefined) {
    if (!nullable) fail(table, `${column}_not_null`, `${column} must not be null`)
    return
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(table, `${column}_type`, `${column} must be YYYY-MM-DD, got ${JSON.stringify(value)}`)
  }
}

// --- Per-table validators --------------------------------------------------

export function assertCampaign(row: Campaign): void {
  const t: TableName = 'campaigns'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'name', row.name, { nullable: false })
  text(t, 'company', row.company, { nullable: true })
  boolean(t, 'is_active', row.is_active)
  isEnum(t, 'approval_mode', row.approval_mode, APPROVAL_MODE_VALUES, false)
  isEnum(t, 'default_setup', row.default_setup, SETUP_TYPE_VALUES, true)
  integer(t, 'daily_post_quota', row.daily_post_quota, { min: 0, nullable: false })
  integer(t, 'pay_per_video_cents', row.pay_per_video_cents, { min: 0, nullable: true })
  integer(t, 'cycle_size', row.cycle_size, { exclusiveMin: 0, nullable: true })
  integer(t, 'monthly_pay_override_cents', row.monthly_pay_override_cents, {
    min: 0,
    nullable: true,
  })
  boolean(t, 'pays_per_platform', row.pays_per_platform)
  boolean(t, 'needs_submission', row.needs_submission)
  integer(t, 'post_position', row.post_position, { min: 0, nullable: true })
  integer(t, 'posts_per_week', row.posts_per_week, { min: 0, nullable: false })
  isEnum(t, 'payout_schedule', row.payout_schedule, PAYOUT_SCHEDULE_VALUES, false)
  dateOnly(t, 'payout_date', row.payout_date, { nullable: true })
  integer(t, 'opening_post_count', row.opening_post_count, { min: 0, nullable: false })
  boolean(t, 'brief_is_incomplete', row.brief_is_incomplete)
  timestamp(t, 'archived_at', row.archived_at, { nullable: true })
  integer(t, 'min_views', row.min_views, { exclusiveMin: 0, nullable: true })
  // Absent on a row pulled before migration 0030 (read as 'base', and left
  // out of the push, so the server keeps its own) - never null.
  if (row.pay_model !== undefined) isEnum(t, 'pay_model', row.pay_model, PAY_MODEL_VALUES, false)
  // The same for kind (migration 0031): absent reads as media maxing.
  if (row.kind !== undefined) isEnum(t, 'kind', row.kind, CAMPAIGN_KIND_VALUES, false)
  integer(t, 'cpm_cents', row.cpm_cents, { min: 0, nullable: true })
  integer(t, 'share_bps', row.share_bps, { min: 0, nullable: true })
  if (typeof row.share_bps === 'number' && row.share_bps > 10_000) {
    fail(t, 'share_bps_check', `share_bps must be <= 10000, got ${row.share_bps}`)
  }
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertCampaignDocument(row: CampaignDocument): void {
  const t: TableName = 'campaign_documents'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  isEnum(t, 'kind', row.kind, DOCUMENT_KIND_VALUES, false)
  text(t, 'filename', row.filename, { nullable: true })
  // The raw upload is kept forever, so the brief page can render the real
  // document rather than a summary of it.
  text(t, 'raw_text', row.raw_text, { nullable: false })
  timestamp(t, 'uploaded_at', row.uploaded_at, { nullable: false })
}

export function assertCampaignField(row: CampaignField): void {
  const t: TableName = 'campaign_fields'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'field_key', row.field_key, { nullable: false })
  text(t, 'field_value', row.field_value, { nullable: true })
  isEnum(t, 'source', row.source, FIELD_SOURCE_VALUES, false)
  text(t, 'source_quote', row.source_quote, { nullable: true })
  text(t, 'source_document_id', row.source_document_id, { nullable: true })
  timestamp(t, 'confirmed_at', row.confirmed_at, { nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })

  // constraint parsed_is_unconfirmed
  if (row.source === 'parsed_unreviewed' && row.confirmed_at !== null) {
    fail(
      t,
      'parsed_is_unconfirmed',
      'a parsed field is by definition unconfirmed, so it cannot carry confirmed_at',
    )
  }
  // constraint documented_needs_proof
  if (row.source === 'documented' && (row.confirmed_at === null || row.source_quote === null)) {
    fail(
      t,
      'documented_needs_proof',
      'a documented field must be confirmed and must quote the document it came from',
    )
  }
  // constraint missing_is_empty
  if (row.source === 'missing' && row.field_value !== null) {
    fail(t, 'missing_is_empty', 'a missing field holds no value - it renders "not saved yet"')
  }
}

export function assertCampaignAngle(row: CampaignAngle): void {
  const t: TableName = 'campaign_angles'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'label', row.label, { nullable: false })
  text(t, 'body', row.body, { nullable: true })
  text(t, 'family', row.family, { nullable: true })
  // Unverified angles came from somewhere other than the campaign's own
  // documents and must be displayed separately, never merged into the
  // documented list.
  boolean(t, 'is_verified', row.is_verified)
  integer(t, 'sort_order', row.sort_order, { nullable: false })
}

export function assertCampaignAccount(row: CampaignAccount): void {
  const t: TableName = 'campaign_accounts'
  text(t, 'id', row.id, { nullable: false }); text(t, 'user_id', row.user_id, { nullable: false }); text(t, 'campaign_id', row.campaign_id, { nullable: false }); text(t, 'platform', row.platform, { nullable: false }); text(t, 'handle', row.handle, { nullable: true }); text(t, 'email', row.email, { nullable: true }); text(t, 'password', row.password, { nullable: true })
  integer(t, 'posts_per_day', row.posts_per_day, { min: 0, nullable: false }); isEnum(t, 'status', row.status, ['new', 'warming', 'ready'], false); boolean(t, 'is_active', row.is_active); boolean(t, 'bonus_only', row.bonus_only); integer(t, 'pay_per_post_cents', row.pay_per_post_cents, { min: 0, nullable: true }); integer(t, 'sort_order', row.sort_order, { nullable: false }); timestamp(t, 'created_at', row.created_at, { nullable: false }); timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertCampaignHook(row: CampaignHook): void {
  const t: TableName = 'campaign_hooks'
  text(t, 'id', row.id, { nullable: false }); text(t, 'user_id', row.user_id, { nullable: false }); text(t, 'campaign_id', row.campaign_id, { nullable: false }); text(t, 'angle_id', row.angle_id, { nullable: true }); text(t, 'body', row.body, { nullable: false }); text(t, 'outline', row.outline, { nullable: true }); isEnum(t, 'source', row.source, ['generated', 'user_entered'], false); text(t, 'model', row.model, { nullable: true }); timestamp(t, 'generated_at', row.generated_at, { nullable: true }); timestamp(t, 'used_at', row.used_at, { nullable: true }); timestamp(t, 'created_at', row.created_at, { nullable: false }); timestamp(t, 'updated_at', row.updated_at, { nullable: false })
  if (row.source === 'generated' && (row.model === null || row.generated_at === null)) fail(t, 'generated_names_its_model', 'a generated hook needs a model and time')
  if (row.source === 'user_entered' && (row.model !== null || row.generated_at !== null)) fail(t, 'user_entered_has_no_model', 'a user-entered hook cannot name a model')
}

export function assertCampaignRule(row: CampaignRule): void {
  const t: TableName = 'campaign_rules'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'body', row.body, { nullable: false })
  boolean(t, 'is_verified', row.is_verified)
  integer(t, 'sort_order', row.sort_order, { nullable: false })
}

export function assertVideo(row: Video): void {
  const t: TableName = 'videos'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  isEnum(t, 'kind', row.kind, VIDEO_KIND_VALUES, false)
  isEnum(t, 'setup', row.setup, SETUP_TYPE_VALUES, true)
  text(t, 'angle_id', row.angle_id, { nullable: true })
  isEnum(t, 'phase', row.phase, VIDEO_PHASE_VALUES, false)
  text(t, 'script', row.script, { nullable: true })
  text(t, 'blocked_reason', row.blocked_reason, { nullable: true })
  dateOnly(t, 'owed_for_date', row.owed_for_date, { nullable: true })
  integer(t, 'rate_snapshot_cents', row.rate_snapshot_cents, { min: 0, nullable: true })
  timestamp(t, 'posted_at', row.posted_at, { nullable: true })
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })

  // constraint posted_is_timestamped. A posted video must say when it went
  // live. It need not carry a rate: rate_snapshot_cents null means UNPRICED,
  // not free. An unconfirmed rate must not block the posting tap, and a 0 in
  // the ledger would be a fabricated "earned nothing".
  //
  // What still makes the ledger non-rewritable is that a snapshot, once
  // written, is never touched by a later rate change.
  if (row.phase === 'posted' && row.posted_at === null) {
    fail(t, 'posted_is_timestamped', 'a posted video must say when it went live')
  }
}

export function assertVideoPost(row: VideoPost): void {
  const t: TableName = 'video_posts'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'video_id', row.video_id, { nullable: false })
  text(t, 'account_id', row.account_id, { nullable: true })
  text(t, 'platform', row.platform, { nullable: false })
  text(t, 'url', row.url, { nullable: true })
  timestamp(t, 'posted_at', row.posted_at, { nullable: false })
  integer(t, 'view_count', row.view_count, { min: 0, nullable: true })
  timestamp(t, 'view_count_entered_at', row.view_count_entered_at, { nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertPhaseEvent(row: PhaseEvent): void {
  const t: TableName = 'phase_events'
  integer(t, 'id', row.id, { min: 1, nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'video_id', row.video_id, { nullable: false })
  isEnum(t, 'from_phase', row.from_phase, VIDEO_PHASE_VALUES, true)
  isEnum(t, 'to_phase', row.to_phase, VIDEO_PHASE_VALUES, false)
  isEnum(t, 'session', row.session, SESSION_TYPE_VALUES, true)
  text(t, 'work_session_id', row.work_session_id, { nullable: true })
  timestamp(t, 'occurred_at', row.occurred_at, { nullable: false })
  integer(t, 'duration_seconds', row.duration_seconds, { min: 0, nullable: true })
}

export function assertWarmupEvent(row: WarmupEvent): void {
  const t: TableName = 'warmup_events'
  integer(t, 'id', row.id, { min: 1, nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'account_id', row.account_id, { nullable: true })
  integer(t, 'minutes', row.minutes, { exclusiveMin: 0, nullable: false })
  timestamp(t, 'occurred_at', row.occurred_at, { nullable: false })
  text(t, 'client_id', row.client_id, { nullable: false })
}

export function assertEarningsEvent(row: EarningsEvent): void {
  const t: TableName = 'earnings_events'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'video_id', row.video_id, { nullable: false })
  text(t, 'account_id', row.account_id, { nullable: true })
  text(t, 'platform', row.platform, { nullable: false })
  integer(t, 'amount_cents', row.amount_cents, { nullable: false })
  isEnum(t, 'source', row.source, EARNINGS_SOURCE_VALUES, false)
  dateOnly(t, 'earned_on', row.earned_on, { nullable: false })
  text(t, 'reverses_id', row.reverses_id, { nullable: true })
  timestamp(t, 'occurred_at', row.occurred_at, { nullable: false })
  if (row.source === 'checkoff' && row.amount_cents < 0) {
    fail(t, 'checkoff_is_not_negative', 'a checkoff cannot take money away')
  }
  if (row.source === 'reversal' && row.amount_cents > 0) {
    fail(t, 'reversal_is_not_positive', 'a reversal cannot add money')
  }
  if (row.source === 'reversal' && row.reverses_id === null) {
    fail(t, 'reversal_names_its_checkoff', 'a reversal must say which checkoff it undoes')
  }
}

export function assertCampaignPayout(row: CampaignPayout): void {
  const t: TableName = 'campaign_payouts'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  dateOnly(t, 'due_date', row.due_date, { nullable: false })
  timestamp(t, 'paid_at', row.paid_at, { nullable: false })
  integer(t, 'received_cents', row.received_cents, { min: 0, nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertPlanBlock(row: PlanBlock): void {
  const t: TableName = 'plan_blocks'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  isEnum(t, 'kind', row.kind, PLAN_BLOCK_KIND_VALUES, false)
  integer(t, 'weekday', row.weekday, { min: 0, nullable: false })
  if (row.weekday > 6) fail(t, 'weekday_check', 'weekday must be 0 (Monday) to 6 (Sunday)')
  integer(t, 'start_minute', row.start_minute, { min: 0, nullable: false })
  if (row.start_minute > 1439) fail(t, 'start_minute_check', 'start_minute must be within the day')
  integer(t, 'duration_minutes', row.duration_minutes, { exclusiveMin: 0, nullable: false })
  if (row.duration_minutes > 720) fail(t, 'duration_minutes_check', 'a block is at most 12 hours')
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertTrybeVideo(row: TrybeVideo): void {
  const t: TableName = 'trybe_videos'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  timestamp(t, 'made_at', row.made_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest note the SQL takes: `char_length(body) between 1 and 4000`. */
export const IDEATE_NOTE_MAX_LENGTH = 4000

export function assertIdeateNote(row: IdeateNote): void {
  const t: TableName = 'ideate_notes'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'account_id', row.account_id, { nullable: true })
  dateOnly(t, 'week_start', row.week_start, { nullable: false })
  // extract(dow from week_start) = 0. A calendar day has no zone, so it is
  // read as UTC midnight to get its own weekday back.
  if (new Date(`${row.week_start}T00:00:00Z`).getUTCDay() !== 0) {
    fail(t, 'week_start_check', `week_start must be a Sunday, got ${row.week_start}`)
  }
  text(t, 'body', row.body, { nullable: false })
  // char_length counts characters, not the UTF-16 units String#length counts,
  // so an emoji is one here as it is in Postgres.
  const length = Array.from(row.body).length
  if (length < 1 || length > IDEATE_NOTE_MAX_LENGTH) {
    fail(t, 'body_check', `body must be 1 to ${IDEATE_NOTE_MAX_LENGTH} characters, got ${length}`)
  }
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest coach note the SQL takes: `char_length(body) between 1 and 4000`. */
export const COACH_NOTE_MAX_LENGTH = 4000

/** A coach_notes row. The planner only ever receives these (from the pull),
 *  never writes them; they are checked all the same, like any row pulled from
 *  the server, so a bad one is skipped rather than shown. */
export function assertCoachNote(row: CoachNote): void {
  const t: TableName = 'coach_notes'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'author_id', row.author_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: true })
  text(t, 'post_id', row.post_id, { nullable: true })
  text(t, 'post_url', row.post_url, { nullable: true })
  dateOnly(t, 'week_start', row.week_start, { nullable: true })
  // week_start is null or extract(dow from week_start) = 0, read as UTC
  // midnight for the same reason as ideate_notes.
  if (row.week_start != null && new Date(`${row.week_start}T00:00:00Z`).getUTCDay() !== 0) {
    fail(t, 'week_start_check', `week_start must be a Sunday, got ${row.week_start}`)
  }
  text(t, 'body', row.body, { nullable: false })
  // Characters, not UTF-16 units, as char_length counts them.
  const length = Array.from(row.body).length
  if (length < 1 || length > COACH_NOTE_MAX_LENGTH) {
    fail(t, 'body_check', `body must be 1 to ${COACH_NOTE_MAX_LENGTH} characters, got ${length}`)
  }
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertSideIncome(row: SideIncome): void {
  const t: TableName = 'side_income'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  isEnum(t, 'source', row.source, SIDE_INCOME_SOURCE_VALUES, false)
  integer(t, 'amount_cents', row.amount_cents, { exclusiveMin: 0, nullable: false })
  isEnum(t, 'currency', row.currency, CURRENCY_CODE_VALUES, false)
  dateOnly(t, 'earned_on', row.earned_on, { nullable: false })
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertWorkSession(row: WorkSession): void {
  const t: TableName = 'work_sessions'
  text(t, 'id', row.id, { nullable: false }); text(t, 'user_id', row.user_id, { nullable: false }); text(t, 'campaign_id', row.campaign_id, { nullable: false }); isEnum(t, 'kind', row.kind, SESSION_TYPE_VALUES, false); integer(t, 'goal_videos', row.goal_videos, { exclusiveMin: 0, nullable: false }); integer(t, 'planned_minutes', row.planned_minutes, { exclusiveMin: 0, nullable: false }); timestamp(t, 'started_at', row.started_at, { nullable: false }); timestamp(t, 'ended_at', row.ended_at, { nullable: true }); timestamp(t, 'created_at', row.created_at, { nullable: false }); timestamp(t, 'updated_at', row.updated_at, { nullable: false })
  if (row.ended_at !== null && Date.parse(row.ended_at) < Date.parse(row.started_at)) fail(t, 'ends_after_it_starts', 'ended_at must not be before started_at')
}

export function assertBonusTier(row: BonusTier): void {
  const t: TableName = 'bonus_tiers'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  text(t, 'label', row.label, { nullable: false })
  integer(t, 'threshold_views', row.threshold_views, { exclusiveMin: 0, nullable: false })
  integer(t, 'payout_cents', row.payout_cents, { min: 0, nullable: false })
  integer(t, 'view_window_days', row.view_window_days, { nullable: true })
}

export function assertBonusClaim(row: BonusClaim): void {
  const t: TableName = 'bonus_claims'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'video_id', row.video_id, { nullable: false })
  text(t, 'bonus_tier_id', row.bonus_tier_id, { nullable: false })

  // EXPECTED bonus is payout times a probability the user typed. numeric(3,2),
  // 0..1. It defaults to zero so the expected column reads $0 until he judges
  // it - never a guessed likelihood.
  if (typeof row.probability !== 'number' || Number.isNaN(row.probability)) {
    fail(t, 'probability_type', 'probability must be a number')
  }
  if (row.probability < 0 || row.probability > 1) {
    fail(t, 'probability_check', `probability must be between 0 and 1, got ${row.probability}`)
  }
  if (Math.round(row.probability * 100) !== row.probability * 100) {
    fail(t, 'probability_scale', 'probability is numeric(3,2) - at most two decimal places')
  }

  integer(t, 'received_cents', row.received_cents, { min: 0, nullable: true })
  timestamp(t, 'received_at', row.received_at, { nullable: true })

  // constraint received_needs_date
  if (row.received_cents !== null && row.received_at === null) {
    fail(t, 'received_needs_date', 'money logged as received must say when it was received')
  }
}

export function assertTimeEstimate(row: TimeEstimate): void {
  const t: TableName = 'time_estimates'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  isEnum(t, 'setup', row.setup, SETUP_TYPE_VALUES, false)
  integer(t, 'film_minutes', row.film_minutes, { exclusiveMin: 0, nullable: false })
  integer(t, 'edit_minutes', row.edit_minutes, { exclusiveMin: 0, nullable: false })
  integer(t, 'post_minutes', row.post_minutes, { exclusiveMin: 0, nullable: false })
}

export function assertUserSettings(row: UserSettings): void {
  const t: TableName = 'user_settings'
  text(t, 'user_id', row.user_id, { nullable: false })
  integer(t, 'setup_switch_minutes', row.setup_switch_minutes, { min: 0, nullable: false })
  // Ships null on purpose. The runway figure depends on it, and a seeded guess
  // would be indistinguishable from a real count.
  integer(t, 'opening_unedited_count', row.opening_unedited_count, { min: 0, nullable: true })
  timestamp(t, 'last_export_at', row.last_export_at, { nullable: true })
  text(t, 'student_name', row.student_name, { nullable: true })
  text(t, 'timezone', row.timezone, { nullable: true })
  text(t, 'goal', row.goal, { nullable: true })
  text(t, 'wish', row.wish, { nullable: true })
  if (row.minutes_per_day !== null && ![60, 90, 120, 180].includes(row.minutes_per_day as number)) {
    fail(t, 'minutes_per_day_check', 'minutes_per_day must be 60, 90, 120 or 180')
  }
  timestamp(t, 'onboarded_at', row.onboarded_at, { nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertBatch(row: Batch): void {
  const t: TableName = 'batches'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  dateOnly(t, 'first_day', row.first_day, { nullable: false })
  dateOnly(t, 'last_day', row.last_day, { nullable: false })
  // batch_days_in_order: last_day >= first_day. ISO days sort as text.
  if (row.last_day < row.first_day) fail(t, 'batch_days_in_order', `last_day ${row.last_day} is before first_day ${row.first_day}`)
  timestamp(t, 'ended_at', row.ended_at, { nullable: true })
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

export function assertBatchMark(row: BatchMark): void {
  const t: TableName = 'batch_marks'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'batch_id', row.batch_id, { nullable: false })
  text(t, 'campaign_id', row.campaign_id, { nullable: false })
  isEnum(t, 'stage', row.stage, BATCH_STAGE_VALUES, false)
  integer(t, 'videos', row.videos, { nullable: false })
  text(t, 'undoes', row.undoes, { nullable: true })
  // batch_mark_sign: an undo takes videos back, a press adds them, a planned
  // row is any change (0 is "left out").
  if (row.undoes != null ? row.videos >= 0 : row.stage !== 'planned' && row.videos <= 0) {
    fail(t, 'batch_mark_sign', `a ${row.undoes != null ? 'undo' : row.stage} mark cannot count ${row.videos}`)
  }
  timestamp(t, 'made_at', row.made_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest bottleneck the SQL takes: `char_length(body) between 1 and 500`. */
export const BOTTLENECK_MAX_LENGTH = 500

export function assertBottleneck(row: Bottleneck): void {
  const t: TableName = 'bottlenecks'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'body', row.body, { nullable: false })
  // Characters, not UTF-16 units, as char_length counts them.
  const length = Array.from(row.body).length
  if (length < 1 || length > BOTTLENECK_MAX_LENGTH) {
    fail(t, 'body_check', `body must be 1 to ${BOTTLENECK_MAX_LENGTH} characters, got ${length}`)
  }
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'solved_at', row.solved_at, { nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest step key the SQL takes: `char_length(step) between 1 and 40`. */
export const WARMUP_STEP_MAX_LENGTH = 40

export function assertWarmupMark(row: WarmupMark): void {
  const t: TableName = 'warmup_marks'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'account_id', row.account_id, { nullable: false })
  text(t, 'step', row.step, { nullable: false })
  const length = Array.from(row.step).length
  if (length < 1 || length > WARMUP_STEP_MAX_LENGTH) {
    fail(t, 'step_check', `step must be 1 to ${WARMUP_STEP_MAX_LENGTH} characters, got ${length}`)
  }
  boolean(t, 'done', row.done)
  timestamp(t, 'made_at', row.made_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest name the SQL takes: `char_length(title) between 1 and 80`. */
export const CALENDAR_TITLE_MAX_LENGTH = 80

export function assertCalendarEvent(row: CalendarEvent): void {
  const t: TableName = 'calendar_events'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'title', row.title, { nullable: false })
  const length = Array.from(row.title).length
  if (length < 1 || length > CALENDAR_TITLE_MAX_LENGTH) {
    fail(t, 'title_check', `title must be 1 to ${CALENDAR_TITLE_MAX_LENGTH} characters, got ${length}`)
  }
  text(t, 'color', row.color, { nullable: false })
  if (!/^#[0-9a-f]{6}$/.test(row.color)) fail(t, 'color_check', `color must be #rrggbb, got ${JSON.stringify(row.color)}`)
  integer(t, 'weekdays', row.weekdays, { min: 1, nullable: true })
  if (row.weekdays != null && row.weekdays > 127) fail(t, 'weekdays_check', 'weekdays must be 1 to 127')
  dateOnly(t, 'on_date', row.on_date, { nullable: true })
  if ((row.weekdays == null) === (row.on_date == null)) {
    fail(t, 'calendar_event_when', 'an event is either every week on some days, or once on a date')
  }
  integer(t, 'start_minute', row.start_minute, { min: 0, nullable: false })
  integer(t, 'duration_minutes', row.duration_minutes, { exclusiveMin: 0, nullable: false })
  if (row.start_minute + row.duration_minutes > 1440) fail(t, 'calendar_event_ends_by_midnight', 'an event ends by midnight')
  timestamp(t, 'created_at', row.created_at, { nullable: false })
  timestamp(t, 'removed_at', row.removed_at, { nullable: true })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** The longest name and value the SQL takes. */
export const CALENDAR_CHOICE_MAX_LENGTH = 40

export function assertCalendarChoice(row: CalendarChoice): void {
  const t: TableName = 'calendar_choices'
  text(t, 'id', row.id, { nullable: false })
  text(t, 'user_id', row.user_id, { nullable: false })
  text(t, 'name', row.name, { nullable: false })
  text(t, 'value', row.value, { nullable: true })
  for (const column of ['name', 'value'] as const) {
    const value = row[column]
    if (value == null) continue
    const length = Array.from(value).length
    if (length < 1 || length > CALENDAR_CHOICE_MAX_LENGTH) {
      fail(t, `${column}_check`, `${column} must be 1 to ${CALENDAR_CHOICE_MAX_LENGTH} characters, got ${length}`)
    }
  }
  timestamp(t, 'made_at', row.made_at, { nullable: false })
  timestamp(t, 'updated_at', row.updated_at, { nullable: false })
}

/** Dispatch by table name. Used by the importer, which is handed arbitrary
 *  JSON and must not trust a single field of it. */
const VALIDATORS = {
  campaigns: assertCampaign,
  campaign_accounts: assertCampaignAccount,
  campaign_documents: assertCampaignDocument,
  campaign_fields: assertCampaignField,
  campaign_angles: assertCampaignAngle,
  campaign_hooks: assertCampaignHook,
  campaign_rules: assertCampaignRule,
  videos: assertVideo,
  video_posts: assertVideoPost,
  phase_events: assertPhaseEvent,
  work_sessions: assertWorkSession,
  warmup_events: assertWarmupEvent,
  earnings_events: assertEarningsEvent,
  campaign_payouts: assertCampaignPayout,
  side_income: assertSideIncome,
  plan_blocks: assertPlanBlock,
  trybe_videos: assertTrybeVideo,
  ideate_notes: assertIdeateNote,
  coach_notes: assertCoachNote,
  batches: assertBatch,
  batch_marks: assertBatchMark,
  bottlenecks: assertBottleneck,
  warmup_marks: assertWarmupMark,
  calendar_events: assertCalendarEvent,
  calendar_choices: assertCalendarChoice,
  bonus_tiers: assertBonusTier,
  bonus_claims: assertBonusClaim,
  time_estimates: assertTimeEstimate,
  user_settings: assertUserSettings,
} satisfies { [K in TableName]: (row: never) => void }

export function assertRow<K extends TableName>(
  table: K,
  row: Parameters<(typeof VALIDATORS)[K]>[0],
): void {
  ;(VALIDATORS[table] as (r: unknown) => void)(row)
}

// --- Filling in what an older build never wrote --------------------------

/** A SQL default, as the value it stands for. `now()` is the moment of the
 *  fill; an id the database would mint (`gen_random_uuid()`, bigserial) is
 *  left alone, because a row without its id is not a row to repair but one
 *  to refuse. */
function valueOfDefault(sqlDefault: string | null): unknown {
  if (sqlDefault === null) return undefined
  const text = sqlDefault.trim().replace(/::\w+$/, '')
  if (/^(now|clock_timestamp)\(\)$/i.test(text)) return new Date().toISOString()
  if (/^gen_random_uuid\(\)$/i.test(text)) return undefined
  if (/^'.*'$/.test(text)) return text.slice(1, -1)
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === 'true'
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text)
  if (/^null$/i.test(text)) return null
  return undefined
}

/** Columns whose fill is worked out from the row rather than taken from the
 *  SQL default: the weekly quota of a campaign written when only the daily
 *  one existed is seven times it, the same arithmetic as migration 0016 and
 *  the v8 upgrade, so no figure on screen moves. */
const DERIVED_FILLS: Partial<Record<TableName, Record<string, (row: Record<string, unknown>) => unknown>>> = {
  campaigns: {
    posts_per_week: (row) => (typeof row.daily_post_quota === 'number' ? row.daily_post_quota * 7 : undefined),
  },
}

/** The row with every column an older build never wrote filled in the way the
 *  database would have: a nullable column gets null, one with a default gets
 *  it. Nothing already there is touched.
 *
 *  Every new column used to need an upgrade of its own in db.ts, and the ones
 *  that were missed (archived_at, cutter_campaign_id, post_position,
 *  pay_per_post_cents...) came back from the store as undefined. The validators
 *  let that through, because undefined reads as "nothing" for a nullable
 *  column - but a screen's `=== null` check reads it as a value, and formatting
 *  it took the whole screen down ("undefined is not an object (evaluating
 *  'e.toLocaleString')"). So every row now passes through here on its way in:
 *  the Dexie upgrade, a restored backup, a row pulled from the server, a row
 *  claimed for an account. */
export function completeRow<K extends TableName>(table: K, row: Record<string, unknown>): TableRowMap[K] {
  const out: Record<string, unknown> = { ...row }
  for (const column of SQL_COLUMNS[table]) {
    const value = out[column.name]
    if (value !== undefined && !(value === null && !column.nullable)) continue
    const derived = DERIVED_FILLS[table]?.[column.name]?.(out)
    if (derived !== undefined) {
      out[column.name] = derived
      continue
    }
    const fallback = valueOfDefault(column.sqlDefault)
    if (fallback !== undefined) out[column.name] = fallback
    else if (column.nullable) out[column.name] = null
  }
  return out as unknown as TableRowMap[K]
}
