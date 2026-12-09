// GENERATED FILE - DO NOT EDIT BY HAND.
//
// Produced from docs/schema.sql by scripts/generate-types.mjs.
// Change the SQL, then run `npm run generate:types`.
//
// docs/schema.sql is the authoritative shape: the local store mirrors
// Postgres table for table and column for column, so that the eventual
// SupabaseAdapter needs no translation layer.

// --- Enums ---------------------------------------------------------------

export type SetupType =
  | 'face'
  | 'screen'
  | 'phone'
  | 'notalk'

export const SETUP_TYPE_VALUES = [
  'face',
  'screen',
  'phone',
  'notalk',
] as const satisfies readonly SetupType[]

export type SessionType =
  | 'film'
  | 'edit'
  | 'post'
  | 'warm_up'

export const SESSION_TYPE_VALUES = [
  'film',
  'edit',
  'post',
  'warm_up',
] as const satisfies readonly SessionType[]

export type AccountStatus =
  | 'new'
  | 'warming'
  | 'ready'

export const ACCOUNT_STATUS_VALUES = [
  'new',
  'warming',
  'ready',
] as const satisfies readonly AccountStatus[]

export type HookSource =
  | 'generated'
  | 'user_entered'

export const HOOK_SOURCE_VALUES = [
  'generated',
  'user_entered',
] as const satisfies readonly HookSource[]

export type VideoPhase =
  | 'awaiting_brief'
  | 'awaiting_script_approval'
  | 'to_film'
  | 'filmed'
  | 'edited'
  | 'submitted'
  | 'approved'
  | 'posted'

export const VIDEO_PHASE_VALUES = [
  'awaiting_brief',
  'awaiting_script_approval',
  'to_film',
  'filmed',
  'edited',
  'submitted',
  'approved',
  'posted',
] as const satisfies readonly VideoPhase[]

export type ApprovalMode =
  | 'none'
  | 'video'
  | 'script_and_video'
  | 'brand_scripted'

export const APPROVAL_MODE_VALUES = [
  'none',
  'video',
  'script_and_video',
  'brand_scripted',
] as const satisfies readonly ApprovalMode[]

export type VideoKind =
  | 'contracted'
  | 'warm_up'
  | 'wider_topic'
  | 'no_quota'

export const VIDEO_KIND_VALUES = [
  'contracted',
  'warm_up',
  'wider_topic',
  'no_quota',
] as const satisfies readonly VideoKind[]

export type FieldSource =
  | 'documented'
  | 'parsed_unreviewed'
  | 'user_entered'
  | 'missing'

export const FIELD_SOURCE_VALUES = [
  'documented',
  'parsed_unreviewed',
  'user_entered',
  'missing',
] as const satisfies readonly FieldSource[]

export type DocumentKind =
  | 'brief'
  | 'contract'
  | 'other'

export const DOCUMENT_KIND_VALUES = [
  'brief',
  'contract',
  'other',
] as const satisfies readonly DocumentKind[]

export type PayoutSchedule =
  | 'none'
  | 'one_off'
  | 'weekly'
  | 'biweekly'
  | 'monthly'

export const PAYOUT_SCHEDULE_VALUES = [
  'none',
  'one_off',
  'weekly',
  'biweekly',
  'monthly',
] as const satisfies readonly PayoutSchedule[]

export type PlanBlockKind =
  | 'record'
  | 'ideate'
  | 'backup'

export const PLAN_BLOCK_KIND_VALUES = [
  'record',
  'ideate',
  'backup',
] as const satisfies readonly PlanBlockKind[]

export type SideIncomeSource =
  | 'detailing'
  | 'media_maxing'

export const SIDE_INCOME_SOURCE_VALUES = [
  'detailing',
  'media_maxing',
] as const satisfies readonly SideIncomeSource[]

export type CurrencyCode =
  | 'USD'
  | 'CAD'

export const CURRENCY_CODE_VALUES = [
  'USD',
  'CAD',
] as const satisfies readonly CurrencyCode[]

export type EarningsSource =
  | 'checkoff'
  | 'reversal'

export const EARNINGS_SOURCE_VALUES = [
  'checkoff',
  'reversal',
] as const satisfies readonly EarningsSource[]

export type BatchStage =
  | 'planned'
  | 'filmed'
  | 'edited'

export const BATCH_STAGE_VALUES = [
  'planned',
  'filmed',
  'edited',
] as const satisfies readonly BatchStage[]

export type PayModel =
  | 'base'
  | 'cpm'
  | 'ad_spend'
  | 'gmv'
  | 'base_cpm'

export const PAY_MODEL_VALUES = [
  'base',
  'cpm',
  'ad_spend',
  'gmv',
  'base_cpm',
] as const satisfies readonly PayModel[]

export type CampaignKind =
  | 'media_maxing'
  | 'trybe'
  | 'base'
  | 'retainer'

export const CAMPAIGN_KIND_VALUES = [
  'media_maxing',
  'trybe',
  'base',
  'retainer',
] as const satisfies readonly CampaignKind[]

// --- Row types -----------------------------------------------------------

/** Mirrors `campaigns`. */
export interface Campaign {
  id: string
  user_id: string
  name: string
  company: string | null
  is_active: boolean
  approval_mode: ApprovalMode
  default_setup: SetupType | null
  daily_post_quota: number
  pay_per_video_cents: number | null
  cycle_size: number | null
  monthly_pay_override_cents: number | null
  pays_per_platform: boolean
  needs_submission: boolean
  post_position: number | null
  cutter_campaign_id: string | null
  archived_at: string | null
  min_views: number | null
  pay_model: PayModel
  kind: CampaignKind
  cpm_cents: number | null
  share_bps: number | null
  posts_per_week: number
  payout_schedule: PayoutSchedule
  payout_date: string | null
  opening_post_count: number
  brief_is_incomplete: boolean
  created_at: string
  updated_at: string
}

/** `campaigns` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaign = Omit<Campaign, 'user_id' | 'id' | 'is_active' | 'approval_mode' | 'daily_post_quota' | 'monthly_pay_override_cents' | 'pays_per_platform' | 'needs_submission' | 'post_position' | 'cutter_campaign_id' | 'archived_at' | 'min_views' | 'pay_model' | 'kind' | 'cpm_cents' | 'share_bps' | 'posts_per_week' | 'payout_schedule' | 'payout_date' | 'opening_post_count' | 'brief_is_incomplete' | 'created_at' | 'updated_at'> &
  Partial<Pick<Campaign, 'id' | 'is_active' | 'approval_mode' | 'daily_post_quota' | 'monthly_pay_override_cents' | 'pays_per_platform' | 'needs_submission' | 'post_position' | 'cutter_campaign_id' | 'archived_at' | 'min_views' | 'pay_model' | 'kind' | 'cpm_cents' | 'share_bps' | 'posts_per_week' | 'payout_schedule' | 'payout_date' | 'opening_post_count' | 'brief_is_incomplete' | 'created_at' | 'updated_at'>>

/** Mirrors `campaign_accounts`. */
export interface CampaignAccount {
  id: string
  user_id: string
  campaign_id: string
  platform: string
  handle: string | null
  email: string | null
  password: string | null
  posts_per_day: number
  status: AccountStatus
  is_active: boolean
  bonus_only: boolean
  pay_per_post_cents: number | null
  sort_order: number
  created_at: string
  updated_at: string
}

/** `campaign_accounts` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignAccount = Omit<CampaignAccount, 'user_id' | 'id' | 'email' | 'password' | 'posts_per_day' | 'status' | 'is_active' | 'bonus_only' | 'pay_per_post_cents' | 'sort_order' | 'created_at' | 'updated_at'> &
  Partial<Pick<CampaignAccount, 'id' | 'email' | 'password' | 'posts_per_day' | 'status' | 'is_active' | 'bonus_only' | 'pay_per_post_cents' | 'sort_order' | 'created_at' | 'updated_at'>>

/** Mirrors `campaign_documents`. */
export interface CampaignDocument {
  id: string
  user_id: string
  campaign_id: string
  kind: DocumentKind
  filename: string | null
  raw_text: string
  uploaded_at: string
}

/** `campaign_documents` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignDocument = Omit<CampaignDocument, 'user_id' | 'id' | 'uploaded_at'> &
  Partial<Pick<CampaignDocument, 'id' | 'uploaded_at'>>

/** Mirrors `campaign_fields`. */
export interface CampaignField {
  id: string
  user_id: string
  campaign_id: string
  field_key: string
  field_value: string | null
  source: FieldSource
  source_quote: string | null
  source_document_id: string | null
  confirmed_at: string | null
  updated_at: string
}

/** `campaign_fields` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignField = Omit<CampaignField, 'user_id' | 'id' | 'updated_at'> &
  Partial<Pick<CampaignField, 'id' | 'updated_at'>>

/** Mirrors `campaign_angles`. */
export interface CampaignAngle {
  id: string
  user_id: string
  campaign_id: string
  label: string
  body: string | null
  family: string | null
  is_verified: boolean
  sort_order: number
  updated_at: string
}

/** `campaign_angles` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignAngle = Omit<CampaignAngle, 'user_id' | 'id' | 'is_verified' | 'sort_order' | 'updated_at'> &
  Partial<Pick<CampaignAngle, 'id' | 'is_verified' | 'sort_order' | 'updated_at'>>

/** Mirrors `campaign_hooks`. */
export interface CampaignHook {
  id: string
  user_id: string
  campaign_id: string
  angle_id: string | null
  body: string
  outline: string | null
  source: HookSource
  model: string | null
  generated_at: string | null
  used_at: string | null
  created_at: string
  updated_at: string
}

/** `campaign_hooks` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignHook = Omit<CampaignHook, 'user_id' | 'id' | 'created_at' | 'updated_at'> &
  Partial<Pick<CampaignHook, 'id' | 'created_at' | 'updated_at'>>

/** Mirrors `campaign_rules`. */
export interface CampaignRule {
  id: string
  user_id: string
  campaign_id: string
  body: string
  is_verified: boolean
  sort_order: number
  updated_at: string
}

/** `campaign_rules` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignRule = Omit<CampaignRule, 'user_id' | 'id' | 'is_verified' | 'sort_order' | 'updated_at'> &
  Partial<Pick<CampaignRule, 'id' | 'is_verified' | 'sort_order' | 'updated_at'>>

/** Mirrors `videos`. */
export interface Video {
  id: string
  user_id: string
  campaign_id: string
  kind: VideoKind
  setup: SetupType | null
  angle_id: string | null
  phase: VideoPhase
  script: string | null
  blocked_reason: string | null
  owed_for_date: string | null
  rate_snapshot_cents: number | null
  posted_at: string | null
  created_at: string
  updated_at: string
}

/** `videos` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewVideo = Omit<Video, 'user_id' | 'id' | 'kind' | 'phase' | 'created_at' | 'updated_at'> &
  Partial<Pick<Video, 'id' | 'kind' | 'phase' | 'created_at' | 'updated_at'>>

/** Mirrors `video_posts`. */
export interface VideoPost {
  id: string
  user_id: string
  video_id: string
  account_id: string | null
  platform: string
  url: string | null
  posted_at: string
  view_count: number | null
  view_count_entered_at: string | null
  updated_at: string
}

/** `video_posts` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewVideoPost = Omit<VideoPost, 'user_id' | 'id' | 'account_id' | 'posted_at' | 'updated_at'> &
  Partial<Pick<VideoPost, 'id' | 'account_id' | 'posted_at' | 'updated_at'>>

/** Mirrors `phase_events`. */
export interface PhaseEvent {
  id: number
  user_id: string
  video_id: string
  from_phase: VideoPhase | null
  to_phase: VideoPhase
  session: SessionType | null
  work_session_id: string | null
  occurred_at: string
  duration_seconds: number | null
  client_id: string
}

/** `phase_events` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewPhaseEvent = Omit<PhaseEvent, 'user_id' | 'id' | 'work_session_id' | 'occurred_at' | 'client_id'> &
  Partial<Pick<PhaseEvent, 'id' | 'work_session_id' | 'occurred_at' | 'client_id'>>

/** Mirrors `work_sessions`. */
export interface WorkSession {
  id: string
  user_id: string
  campaign_id: string
  kind: SessionType
  goal_videos: number
  planned_minutes: number
  started_at: string
  ended_at: string | null
  created_at: string
  updated_at: string
}

/** `work_sessions` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewWorkSession = Omit<WorkSession, 'user_id' | 'id' | 'started_at' | 'created_at' | 'updated_at'> &
  Partial<Pick<WorkSession, 'id' | 'started_at' | 'created_at' | 'updated_at'>>

/** Mirrors `warmup_events`. */
export interface WarmupEvent {
  id: number
  user_id: string
  campaign_id: string
  account_id: string | null
  minutes: number
  occurred_at: string
  client_id: string
}

/** `warmup_events` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewWarmupEvent = Omit<WarmupEvent, 'user_id' | 'id' | 'account_id' | 'occurred_at' | 'client_id'> &
  Partial<Pick<WarmupEvent, 'id' | 'account_id' | 'occurred_at' | 'client_id'>>

/** Mirrors `bonus_tiers`. */
export interface BonusTier {
  id: string
  user_id: string
  campaign_id: string
  label: string
  threshold_views: number
  payout_cents: number
  view_window_days: number | null
  updated_at: string
}

/** `bonus_tiers` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewBonusTier = Omit<BonusTier, 'user_id' | 'id' | 'updated_at'> &
  Partial<Pick<BonusTier, 'id' | 'updated_at'>>

/** Mirrors `bonus_claims`. */
export interface BonusClaim {
  id: string
  user_id: string
  video_id: string
  bonus_tier_id: string
  probability: number
  received_cents: number | null
  received_at: string | null
  updated_at: string
}

/** `bonus_claims` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewBonusClaim = Omit<BonusClaim, 'user_id' | 'id' | 'probability' | 'updated_at'> &
  Partial<Pick<BonusClaim, 'id' | 'probability' | 'updated_at'>>

/** Mirrors `earnings_events`. */
export interface EarningsEvent {
  id: string
  user_id: string
  campaign_id: string
  video_id: string
  account_id: string | null
  platform: string
  amount_cents: number
  source: EarningsSource
  earned_on: string
  reverses_id: string | null
  occurred_at: string
}

/** `earnings_events` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewEarningsEvent = Omit<EarningsEvent, 'user_id' | 'id' | 'account_id' | 'reverses_id' | 'occurred_at'> &
  Partial<Pick<EarningsEvent, 'id' | 'account_id' | 'reverses_id' | 'occurred_at'>>

/** Mirrors `campaign_payouts`. */
export interface CampaignPayout {
  id: string
  user_id: string
  campaign_id: string
  due_date: string
  paid_at: string
  received_cents: number | null
  updated_at: string
}

/** `campaign_payouts` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCampaignPayout = Omit<CampaignPayout, 'user_id' | 'id' | 'paid_at' | 'received_cents' | 'updated_at'> &
  Partial<Pick<CampaignPayout, 'id' | 'paid_at' | 'received_cents' | 'updated_at'>>

/** Mirrors `side_income`. */
export interface SideIncome {
  id: string
  user_id: string
  source: SideIncomeSource
  amount_cents: number
  currency: CurrencyCode
  earned_on: string
  created_at: string
  updated_at: string
}

/** `side_income` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewSideIncome = Omit<SideIncome, 'user_id' | 'id' | 'created_at' | 'updated_at'> &
  Partial<Pick<SideIncome, 'id' | 'created_at' | 'updated_at'>>

/** Mirrors `time_estimates`. */
export interface TimeEstimate {
  id: string
  user_id: string
  setup: SetupType
  film_minutes: number
  edit_minutes: number
  post_minutes: number
  updated_at: string
}

/** `time_estimates` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewTimeEstimate = Omit<TimeEstimate, 'user_id' | 'id' | 'updated_at'> &
  Partial<Pick<TimeEstimate, 'id' | 'updated_at'>>

/** Mirrors `user_settings`. */
export interface UserSettings {
  user_id: string
  setup_switch_minutes: number
  opening_unedited_count: number | null
  last_export_at: string | null
  student_name: string | null
  timezone: string | null
  goal: string | null
  wish: string | null
  minutes_per_day: number | null
  onboarded_at: string | null
  updated_at: string
}

/** `user_settings` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewUserSettings = Omit<UserSettings, 'user_id' | 'setup_switch_minutes' | 'student_name' | 'timezone' | 'goal' | 'wish' | 'minutes_per_day' | 'onboarded_at' | 'updated_at'> &
  Partial<Pick<UserSettings, 'setup_switch_minutes' | 'student_name' | 'timezone' | 'goal' | 'wish' | 'minutes_per_day' | 'onboarded_at' | 'updated_at'>>

/** Mirrors `plan_blocks`. */
export interface PlanBlock {
  id: string
  user_id: string
  kind: PlanBlockKind
  weekday: number
  start_minute: number
  duration_minutes: number
  updated_at: string
}

/** `plan_blocks` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewPlanBlock = Omit<PlanBlock, 'user_id' | 'id' | 'updated_at'> &
  Partial<Pick<PlanBlock, 'id' | 'updated_at'>>

/** Mirrors `trybe_videos`. */
export interface TrybeVideo {
  id: string
  user_id: string
  made_at: string
  updated_at: string
}

/** `trybe_videos` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewTrybeVideo = Omit<TrybeVideo, 'user_id' | 'id' | 'made_at' | 'updated_at'> &
  Partial<Pick<TrybeVideo, 'id' | 'made_at' | 'updated_at'>>

/** Mirrors `ideate_notes`. */
export interface IdeateNote {
  id: string
  user_id: string
  campaign_id: string
  account_id: string | null
  week_start: string
  body: string
  created_at: string
  updated_at: string
}

/** `ideate_notes` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewIdeateNote = Omit<IdeateNote, 'user_id' | 'id' | 'account_id' | 'created_at' | 'updated_at'> &
  Partial<Pick<IdeateNote, 'id' | 'account_id' | 'created_at' | 'updated_at'>>

/** Mirrors `coach_notes`. */
export interface CoachNote {
  id: string
  user_id: string
  author_id: string
  campaign_id: string | null
  post_id: string | null
  post_url: string | null
  week_start: string | null
  body: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}

/** `coach_notes` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCoachNote = Omit<CoachNote, 'user_id' | 'id' | 'campaign_id' | 'post_id' | 'post_url' | 'week_start' | 'created_at' | 'updated_at' | 'deleted_at'> &
  Partial<Pick<CoachNote, 'id' | 'campaign_id' | 'post_id' | 'post_url' | 'week_start' | 'created_at' | 'updated_at' | 'deleted_at'>>

/** Mirrors `batches`. */
export interface Batch {
  id: string
  user_id: string
  first_day: string
  last_day: string
  ended_at: string | null
  created_at: string
  updated_at: string
}

/** `batches` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewBatch = Omit<Batch, 'user_id' | 'id' | 'ended_at' | 'created_at' | 'updated_at'> &
  Partial<Pick<Batch, 'id' | 'ended_at' | 'created_at' | 'updated_at'>>

/** Mirrors `batch_marks`. */
export interface BatchMark {
  id: string
  user_id: string
  batch_id: string
  campaign_id: string
  stage: BatchStage
  videos: number
  undoes: string | null
  made_at: string
  updated_at: string
}

/** `batch_marks` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewBatchMark = Omit<BatchMark, 'user_id' | 'id' | 'undoes' | 'made_at' | 'updated_at'> &
  Partial<Pick<BatchMark, 'id' | 'undoes' | 'made_at' | 'updated_at'>>

/** Mirrors `bottlenecks`. */
export interface Bottleneck {
  id: string
  user_id: string
  body: string
  created_at: string
  solved_at: string | null
  updated_at: string
}

/** `bottlenecks` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewBottleneck = Omit<Bottleneck, 'user_id' | 'id' | 'created_at' | 'solved_at' | 'updated_at'> &
  Partial<Pick<Bottleneck, 'id' | 'created_at' | 'solved_at' | 'updated_at'>>

/** Mirrors `warmup_marks`. */
export interface WarmupMark {
  id: string
  user_id: string
  account_id: string
  step: string
  done: boolean
  made_at: string
  updated_at: string
}

/** `warmup_marks` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewWarmupMark = Omit<WarmupMark, 'user_id' | 'id' | 'made_at' | 'updated_at'> &
  Partial<Pick<WarmupMark, 'id' | 'made_at' | 'updated_at'>>

/** Mirrors `calendar_events`. */
export interface CalendarEvent {
  id: string
  user_id: string
  title: string
  color: string
  weekdays: number | null
  on_date: string | null
  start_minute: number
  duration_minutes: number
  created_at: string
  removed_at: string | null
  updated_at: string
}

/** `calendar_events` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCalendarEvent = Omit<CalendarEvent, 'user_id' | 'id' | 'weekdays' | 'on_date' | 'created_at' | 'removed_at' | 'updated_at'> &
  Partial<Pick<CalendarEvent, 'id' | 'weekdays' | 'on_date' | 'created_at' | 'removed_at' | 'updated_at'>>

/** Mirrors `calendar_choices`. */
export interface CalendarChoice {
  id: string
  user_id: string
  name: string
  value: string | null
  made_at: string
  updated_at: string
}

/** `calendar_choices` as supplied by a caller: user_id comes from the session, and
 *  columns the database defaults are optional. */
export type NewCalendarChoice = Omit<CalendarChoice, 'user_id' | 'id' | 'value' | 'made_at' | 'updated_at'> &
  Partial<Pick<CalendarChoice, 'id' | 'value' | 'made_at' | 'updated_at'>>

// --- Table registry ------------------------------------------------------

/** Every table, in dependency order: parents before children, so an import
 *  can replay them top to bottom without dangling references. */
export const TABLE_NAMES = [
  'campaigns',
  'campaign_accounts',
  'campaign_documents',
  'campaign_fields',
  'campaign_angles',
  'campaign_hooks',
  'campaign_rules',
  'videos',
  'video_posts',
  'phase_events',
  'work_sessions',
  'warmup_events',
  'bonus_tiers',
  'bonus_claims',
  'earnings_events',
  'campaign_payouts',
  'side_income',
  'time_estimates',
  'user_settings',
  'plan_blocks',
  'trybe_videos',
  'ideate_notes',
  'coach_notes',
  'batches',
  'batch_marks',
  'bottlenecks',
  'warmup_marks',
  'calendar_events',
  'calendar_choices',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

/** Maps each table name to its row type. */
export interface TableRowMap {
  campaigns: Campaign
  campaign_accounts: CampaignAccount
  campaign_documents: CampaignDocument
  campaign_fields: CampaignField
  campaign_angles: CampaignAngle
  campaign_hooks: CampaignHook
  campaign_rules: CampaignRule
  videos: Video
  video_posts: VideoPost
  phase_events: PhaseEvent
  work_sessions: WorkSession
  warmup_events: WarmupEvent
  bonus_tiers: BonusTier
  bonus_claims: BonusClaim
  earnings_events: EarningsEvent
  campaign_payouts: CampaignPayout
  side_income: SideIncome
  time_estimates: TimeEstimate
  user_settings: UserSettings
  plan_blocks: PlanBlock
  trybe_videos: TrybeVideo
  ideate_notes: IdeateNote
  coach_notes: CoachNote
  batches: Batch
  batch_marks: BatchMark
  bottlenecks: Bottleneck
  warmup_marks: WarmupMark
  calendar_events: CalendarEvent
  calendar_choices: CalendarChoice
}

// --- Constraints carried over from the SQL --------------------------------

/** The table-level constraints IndexedDB cannot enforce, kept here verbatim
 *  so that src/data/constraints.ts can be checked against them by eye.
 *  The enforcing code lives there; this is the record of what it owes. */
export const SQL_TABLE_CONSTRAINTS: Readonly<Record<string, readonly string[]>> = {
  campaign_accounts: [
    "unique (campaign_id, platform)",
  ],
  campaign_fields: [
    "unique (campaign_id, field_key)",
    "constraint parsed_is_unconfirmed check (source <> 'parsed_unreviewed' or confirmed_at is null)",
    "constraint documented_needs_proof check (source <> 'documented' or (confirmed_at is not null and source_quote is not null))",
    "constraint missing_is_empty check (source <> 'missing' or field_value is null)",
  ],
  campaign_hooks: [
    "constraint generated_names_its_model check (source <> 'generated' or (model is not null and generated_at is not null))",
    "constraint user_entered_has_no_model check (source <> 'user_entered' or (model is null and generated_at is null))",
  ],
  videos: [
    "constraint posted_is_timestamped check (phase <> 'posted' or posted_at is not null)",
  ],
  video_posts: [
    "unique (video_id, platform)",
    "unique (video_id, account_id)",
  ],
  phase_events: [
    "unique (user_id, client_id)",
  ],
  work_sessions: [
    "constraint ends_after_it_starts check (ended_at is null or ended_at >= started_at)",
  ],
  warmup_events: [
    "unique (user_id, client_id)",
  ],
  bonus_tiers: [
    "unique (campaign_id, threshold_views)",
  ],
  bonus_claims: [
    "unique (video_id, bonus_tier_id)",
    "constraint received_needs_date check (received_cents is null or received_at is not null)",
  ],
  earnings_events: [
    "constraint checkoff_is_not_negative check (source <> 'checkoff' or amount_cents >= 0)",
    "constraint reversal_is_not_positive check (source <> 'reversal' or amount_cents <= 0)",
    "constraint reversal_names_its_checkoff check (source <> 'reversal' or reverses_id is not null)",
  ],
  campaign_payouts: [
    "unique (campaign_id, due_date)",
  ],
  time_estimates: [
    "unique (user_id, setup)",
  ],
  batches: [
    "constraint batch_days_in_order check (last_day >= first_day)",
  ],
  batch_marks: [
    "constraint batch_mark_sign check ( case when undoes is not null then videos < 0 when stage = 'planned' then true else videos > 0 end )",
  ],
  calendar_events: [
    "constraint calendar_event_when check ((weekdays is null) <> (on_date is null))",
    "constraint calendar_event_ends_by_midnight check (start_minute + duration_minutes <= 1440)",
  ],
}

/** Column-level CHECKs, per table, per column. Mostly the non-negative
 *  guards on money and counts - IndexedDB enforces none of them. */
export const SQL_COLUMN_CHECKS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  campaigns: {
    daily_post_quota: ["check (daily_post_quota >= 0)"],
    pay_per_video_cents: ["check (pay_per_video_cents >= 0)"],
    cycle_size: ["check (cycle_size > 0)"],
    monthly_pay_override_cents: ["check (monthly_pay_override_cents >= 0)"],
    post_position: ["check (post_position >= 0)"],
    min_views: ["check (min_views is null or min_views > 0)"],
    cpm_cents: ["check (cpm_cents is null or cpm_cents >= 0)"],
    share_bps: ["check (share_bps is null or (share_bps >= 0 and share_bps <= 10000))"],
    posts_per_week: ["check (posts_per_week >= 0)"],
    opening_post_count: ["check (opening_post_count >= 0)"],
  },
  campaign_accounts: {
    posts_per_day: ["check (posts_per_day >= 0)"],
    pay_per_post_cents: ["check (pay_per_post_cents >= 0)"],
  },
  videos: {
    rate_snapshot_cents: ["check (rate_snapshot_cents >= 0)"],
  },
  video_posts: {
    view_count: ["check (view_count >= 0)"],
  },
  phase_events: {
    duration_seconds: ["check (duration_seconds >= 0)"],
  },
  work_sessions: {
    goal_videos: ["check (goal_videos > 0)"],
    planned_minutes: ["check (planned_minutes > 0)"],
  },
  warmup_events: {
    minutes: ["check (minutes > 0)"],
  },
  bonus_tiers: {
    threshold_views: ["check (threshold_views > 0)"],
    payout_cents: ["check (payout_cents >= 0)"],
  },
  bonus_claims: {
    probability: ["check (probability >= 0 and probability <= 1)"],
    received_cents: ["check (received_cents >= 0)"],
  },
  campaign_payouts: {
    received_cents: ["check (received_cents >= 0)"],
  },
  side_income: {
    amount_cents: ["check (amount_cents > 0)"],
  },
  time_estimates: {
    film_minutes: ["check (film_minutes > 0)"],
    edit_minutes: ["check (edit_minutes > 0)"],
    post_minutes: ["check (post_minutes > 0)"],
  },
  user_settings: {
    setup_switch_minutes: ["check (setup_switch_minutes >= 0)"],
    opening_unedited_count: ["check (opening_unedited_count >= 0)"],
    minutes_per_day: ["check (minutes_per_day in (60, 90, 120, 180))"],
  },
  plan_blocks: {
    weekday: ["check (weekday between 0 and 6)"],
    start_minute: ["check (start_minute between 0 and 1439)"],
    duration_minutes: ["check (duration_minutes > 0 and duration_minutes <= 720)"],
  },
  ideate_notes: {
    week_start: ["check (extract(dow from week_start) = 0)"],
    body: ["check (char_length(body) between 1 and 4000)"],
  },
  coach_notes: {
    week_start: ["check (week_start is null or extract(dow from week_start) = 0)"],
    body: ["check (char_length(body) between 1 and 4000)"],
  },
  bottlenecks: {
    body: ["check (char_length(body) between 1 and 500)"],
  },
  warmup_marks: {
    step: ["check (char_length(step) between 1 and 40)"],
  },
  calendar_events: {
    title: ["check (char_length(title) between 1 and 80)"],
    color: ["check (color ~ '^#[0-9a-f]{6}$')"],
    weekdays: ["check (weekdays between 1 and 127)"],
    start_minute: ["check (start_minute between 0 and 1439)"],
    duration_minutes: ["check (duration_minutes > 0)"],
  },
  calendar_choices: {
    name: ["check (char_length(name) between 1 and 40)"],
    value: ["check (char_length(value) between 1 and 40)"],
  },
}

/** Every column of every table: whether it may be null, and the default the
 *  SQL gives it, as written (null for none). A row written by an older build
 *  is missing the columns added since; this is what fills them in the way
 *  the database would, instead of leaving them undefined for a screen to
 *  trip over - see completeRow in src/data/constraints.ts. */
export const SQL_COLUMNS: Readonly<Record<TableName, readonly { name: string; nullable: boolean; sqlDefault: string | null }[]>> = {
  campaigns: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'name', nullable: false, sqlDefault: null },
    { name: 'company', nullable: true, sqlDefault: null },
    { name: 'is_active', nullable: false, sqlDefault: "true" },
    { name: 'approval_mode', nullable: false, sqlDefault: "'none'" },
    { name: 'default_setup', nullable: true, sqlDefault: null },
    { name: 'daily_post_quota', nullable: false, sqlDefault: "0" },
    { name: 'pay_per_video_cents', nullable: true, sqlDefault: null },
    { name: 'cycle_size', nullable: true, sqlDefault: null },
    { name: 'monthly_pay_override_cents', nullable: true, sqlDefault: "null" },
    { name: 'pays_per_platform', nullable: false, sqlDefault: "false" },
    { name: 'needs_submission', nullable: false, sqlDefault: "false" },
    { name: 'post_position', nullable: true, sqlDefault: "null" },
    { name: 'cutter_campaign_id', nullable: true, sqlDefault: "null" },
    { name: 'archived_at', nullable: true, sqlDefault: "null" },
    { name: 'min_views', nullable: true, sqlDefault: "null" },
    { name: 'pay_model', nullable: false, sqlDefault: "'base'" },
    { name: 'kind', nullable: false, sqlDefault: "'media_maxing'" },
    { name: 'cpm_cents', nullable: true, sqlDefault: "null" },
    { name: 'share_bps', nullable: true, sqlDefault: "null" },
    { name: 'posts_per_week', nullable: false, sqlDefault: "0" },
    { name: 'payout_schedule', nullable: false, sqlDefault: "'none'" },
    { name: 'payout_date', nullable: true, sqlDefault: "null" },
    { name: 'opening_post_count', nullable: false, sqlDefault: "0" },
    { name: 'brief_is_incomplete', nullable: false, sqlDefault: "false" },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_accounts: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'platform', nullable: false, sqlDefault: null },
    { name: 'handle', nullable: true, sqlDefault: null },
    { name: 'email', nullable: true, sqlDefault: "null" },
    { name: 'password', nullable: true, sqlDefault: "null" },
    { name: 'posts_per_day', nullable: false, sqlDefault: "0" },
    { name: 'status', nullable: false, sqlDefault: "'new'" },
    { name: 'is_active', nullable: false, sqlDefault: "true" },
    { name: 'bonus_only', nullable: false, sqlDefault: "false" },
    { name: 'pay_per_post_cents', nullable: true, sqlDefault: "null" },
    { name: 'sort_order', nullable: false, sqlDefault: "0" },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_documents: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'kind', nullable: false, sqlDefault: null },
    { name: 'filename', nullable: true, sqlDefault: null },
    { name: 'raw_text', nullable: false, sqlDefault: null },
    { name: 'uploaded_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_fields: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'field_key', nullable: false, sqlDefault: null },
    { name: 'field_value', nullable: true, sqlDefault: null },
    { name: 'source', nullable: false, sqlDefault: null },
    { name: 'source_quote', nullable: true, sqlDefault: null },
    { name: 'source_document_id', nullable: true, sqlDefault: null },
    { name: 'confirmed_at', nullable: true, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_angles: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'label', nullable: false, sqlDefault: null },
    { name: 'body', nullable: true, sqlDefault: null },
    { name: 'family', nullable: true, sqlDefault: null },
    { name: 'is_verified', nullable: false, sqlDefault: "false" },
    { name: 'sort_order', nullable: false, sqlDefault: "0" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_hooks: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'angle_id', nullable: true, sqlDefault: null },
    { name: 'body', nullable: false, sqlDefault: null },
    { name: 'outline', nullable: true, sqlDefault: null },
    { name: 'source', nullable: false, sqlDefault: null },
    { name: 'model', nullable: true, sqlDefault: null },
    { name: 'generated_at', nullable: true, sqlDefault: null },
    { name: 'used_at', nullable: true, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_rules: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'body', nullable: false, sqlDefault: null },
    { name: 'is_verified', nullable: false, sqlDefault: "false" },
    { name: 'sort_order', nullable: false, sqlDefault: "0" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  videos: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'kind', nullable: false, sqlDefault: "'contracted'" },
    { name: 'setup', nullable: true, sqlDefault: null },
    { name: 'angle_id', nullable: true, sqlDefault: null },
    { name: 'phase', nullable: false, sqlDefault: "'to_film'" },
    { name: 'script', nullable: true, sqlDefault: null },
    { name: 'blocked_reason', nullable: true, sqlDefault: null },
    { name: 'owed_for_date', nullable: true, sqlDefault: null },
    { name: 'rate_snapshot_cents', nullable: true, sqlDefault: null },
    { name: 'posted_at', nullable: true, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  video_posts: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'video_id', nullable: false, sqlDefault: null },
    { name: 'account_id', nullable: true, sqlDefault: "null" },
    { name: 'platform', nullable: false, sqlDefault: null },
    { name: 'url', nullable: true, sqlDefault: null },
    { name: 'posted_at', nullable: false, sqlDefault: "now()" },
    { name: 'view_count', nullable: true, sqlDefault: null },
    { name: 'view_count_entered_at', nullable: true, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  phase_events: [
    { name: 'id', nullable: false, sqlDefault: null },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'video_id', nullable: false, sqlDefault: null },
    { name: 'from_phase', nullable: true, sqlDefault: null },
    { name: 'to_phase', nullable: false, sqlDefault: null },
    { name: 'session', nullable: true, sqlDefault: null },
    { name: 'work_session_id', nullable: true, sqlDefault: "null" },
    { name: 'occurred_at', nullable: false, sqlDefault: "now()" },
    { name: 'duration_seconds', nullable: true, sqlDefault: null },
    { name: 'client_id', nullable: false, sqlDefault: "gen_random_uuid()" },
  ],
  work_sessions: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'kind', nullable: false, sqlDefault: null },
    { name: 'goal_videos', nullable: false, sqlDefault: null },
    { name: 'planned_minutes', nullable: false, sqlDefault: null },
    { name: 'started_at', nullable: false, sqlDefault: "now()" },
    { name: 'ended_at', nullable: true, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  warmup_events: [
    { name: 'id', nullable: false, sqlDefault: null },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'account_id', nullable: true, sqlDefault: "null" },
    { name: 'minutes', nullable: false, sqlDefault: null },
    { name: 'occurred_at', nullable: false, sqlDefault: "now()" },
    { name: 'client_id', nullable: false, sqlDefault: "gen_random_uuid()" },
  ],
  bonus_tiers: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'label', nullable: false, sqlDefault: null },
    { name: 'threshold_views', nullable: false, sqlDefault: null },
    { name: 'payout_cents', nullable: false, sqlDefault: null },
    { name: 'view_window_days', nullable: true, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  bonus_claims: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'video_id', nullable: false, sqlDefault: null },
    { name: 'bonus_tier_id', nullable: false, sqlDefault: null },
    { name: 'probability', nullable: false, sqlDefault: "0" },
    { name: 'received_cents', nullable: true, sqlDefault: null },
    { name: 'received_at', nullable: true, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  earnings_events: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'video_id', nullable: false, sqlDefault: null },
    { name: 'account_id', nullable: true, sqlDefault: "null" },
    { name: 'platform', nullable: false, sqlDefault: null },
    { name: 'amount_cents', nullable: false, sqlDefault: null },
    { name: 'source', nullable: false, sqlDefault: null },
    { name: 'earned_on', nullable: false, sqlDefault: null },
    { name: 'reverses_id', nullable: true, sqlDefault: "null" },
    { name: 'occurred_at', nullable: false, sqlDefault: "now()" },
  ],
  campaign_payouts: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'due_date', nullable: false, sqlDefault: null },
    { name: 'paid_at', nullable: false, sqlDefault: "now()" },
    { name: 'received_cents', nullable: true, sqlDefault: "null" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  side_income: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'source', nullable: false, sqlDefault: null },
    { name: 'amount_cents', nullable: false, sqlDefault: null },
    { name: 'currency', nullable: false, sqlDefault: null },
    { name: 'earned_on', nullable: false, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  time_estimates: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'setup', nullable: false, sqlDefault: null },
    { name: 'film_minutes', nullable: false, sqlDefault: null },
    { name: 'edit_minutes', nullable: false, sqlDefault: null },
    { name: 'post_minutes', nullable: false, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  user_settings: [
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'setup_switch_minutes', nullable: false, sqlDefault: "10" },
    { name: 'opening_unedited_count', nullable: true, sqlDefault: null },
    { name: 'last_export_at', nullable: true, sqlDefault: null },
    { name: 'student_name', nullable: true, sqlDefault: "null" },
    { name: 'timezone', nullable: true, sqlDefault: "null" },
    { name: 'goal', nullable: true, sqlDefault: "null" },
    { name: 'wish', nullable: true, sqlDefault: "null" },
    { name: 'minutes_per_day', nullable: true, sqlDefault: "null" },
    { name: 'onboarded_at', nullable: true, sqlDefault: "null" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  plan_blocks: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'kind', nullable: false, sqlDefault: null },
    { name: 'weekday', nullable: false, sqlDefault: null },
    { name: 'start_minute', nullable: false, sqlDefault: null },
    { name: 'duration_minutes', nullable: false, sqlDefault: null },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  trybe_videos: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'made_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  ideate_notes: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'account_id', nullable: true, sqlDefault: "null" },
    { name: 'week_start', nullable: false, sqlDefault: null },
    { name: 'body', nullable: false, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  coach_notes: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'author_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: true, sqlDefault: "null" },
    { name: 'post_id', nullable: true, sqlDefault: "null" },
    { name: 'post_url', nullable: true, sqlDefault: "null" },
    { name: 'week_start', nullable: true, sqlDefault: "null" },
    { name: 'body', nullable: false, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
    { name: 'deleted_at', nullable: true, sqlDefault: "null" },
  ],
  batches: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'first_day', nullable: false, sqlDefault: null },
    { name: 'last_day', nullable: false, sqlDefault: null },
    { name: 'ended_at', nullable: true, sqlDefault: "null" },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  batch_marks: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'batch_id', nullable: false, sqlDefault: null },
    { name: 'campaign_id', nullable: false, sqlDefault: null },
    { name: 'stage', nullable: false, sqlDefault: null },
    { name: 'videos', nullable: false, sqlDefault: null },
    { name: 'undoes', nullable: true, sqlDefault: "null" },
    { name: 'made_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  bottlenecks: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'body', nullable: false, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'solved_at', nullable: true, sqlDefault: "null" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  warmup_marks: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'account_id', nullable: false, sqlDefault: null },
    { name: 'step', nullable: false, sqlDefault: null },
    { name: 'done', nullable: false, sqlDefault: null },
    { name: 'made_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  calendar_events: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'title', nullable: false, sqlDefault: null },
    { name: 'color', nullable: false, sqlDefault: null },
    { name: 'weekdays', nullable: true, sqlDefault: "null" },
    { name: 'on_date', nullable: true, sqlDefault: "null" },
    { name: 'start_minute', nullable: false, sqlDefault: null },
    { name: 'duration_minutes', nullable: false, sqlDefault: null },
    { name: 'created_at', nullable: false, sqlDefault: "now()" },
    { name: 'removed_at', nullable: true, sqlDefault: "null" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
  calendar_choices: [
    { name: 'id', nullable: false, sqlDefault: "gen_random_uuid()" },
    { name: 'user_id', nullable: false, sqlDefault: null },
    { name: 'name', nullable: false, sqlDefault: null },
    { name: 'value', nullable: true, sqlDefault: "null" },
    { name: 'made_at', nullable: false, sqlDefault: "now()" },
    { name: 'updated_at', nullable: false, sqlDefault: "now()" },
  ],
}
