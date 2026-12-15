-- UGC production planner - initial schema
-- Money is stored in integer cents everywhere. Never floats.
-- Every table is RLS-protected and scoped to auth.uid().

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type setup_type as enum ('face', 'screen', 'phone', 'notalk');

create type session_type as enum ('film', 'edit', 'post', 'warm_up');

create type account_status as enum ('new', 'warming', 'ready');

create type hook_source as enum ('generated', 'user_entered');

-- The phase chain. Not every campaign uses every phase; the campaign's
-- approval_mode decides which links are in its chain.
create type video_phase as enum (
  'awaiting_brief',            -- brand-scripted campaigns only
  'awaiting_script_approval',  -- script-approval campaigns only
  'to_film',
  'filmed',
  'edited',
  'submitted',
  'approved',
  'posted'
);

create type approval_mode as enum (
  'none',            -- film -> edit -> post
  'video',           -- film -> edit -> submit -> approved -> post
  'script_and_video',
  'brand_scripted'
);

-- What kind of obligation a video represents. Keeps contracted work separate
-- from warm-up and from wider-topic content whose pay status is unresolved.
create type video_kind as enum (
  'contracted',
  'warm_up',
  'wider_topic',
  'no_quota'
);

-- The honesty enum. This is the point of campaign_fields.
create type field_source as enum (
  'documented',         -- read from the brief/contract AND confirmed by the user
  'parsed_unreviewed',  -- extracted by the parser, not yet confirmed. Amber.
  'user_entered',       -- typed by the user, no document backing
  'missing'             -- known to be absent. Renders "not saved yet".
);

create type document_kind as enum ('brief', 'contract', 'other');

-- How often a campaign pays out. 'none' = no payout date saved yet.
create type payout_schedule as enum ('none', 'one_off', 'weekly', 'biweekly', 'monthly');

-- A block on a student's weekly plan: a reserved recording session, an
-- ideate / A-B test / improve session, or the backup day (plan_blocks).
create type plan_block_kind as enum ('record', 'ideate', 'backup');

-- Income he makes outside UGC campaigns, entered by hand (side_income).
create type side_income_source as enum ('detailing', 'media_maxing');
create type currency_code as enum ('USD', 'CAD');

-- Why a row is in the earnings history. 'checkoff' is money earned by ticking
-- a post; 'reversal' takes one back (negative amount, points at the row it
-- undoes). History is only ever appended to.
create type earnings_source as enum ('checkoff', 'reversal');

-- What a batch mark counts (batch_marks): videos planned for the batch, videos
-- filmed, videos edited.
create type batch_stage as enum ('planned', 'filmed', 'edited');

-- How a campaign pays (campaigns.pay_model): a fixed amount per video, per
-- 1,000 views, a share of the brand's ad spend or of the sales (GMV), or a
-- fixed amount per video plus per 1,000 views.
create type pay_model as enum ('base', 'cpm', 'ad_spend', 'gmv', 'base_cpm');

-- What kind of campaign it is (campaigns.kind): media maxing, posted on his
-- own accounts; Trybe, videos sent to the brand with no account at all; base
-- UGC, a fixed amount for every video; or a retainer, a fixed amount a month.
create type campaign_kind as enum ('media_maxing', 'trybe', 'base', 'retainer');

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

create table campaigns (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  name              text not null,
  company           text,
  is_active         boolean not null default true,

  approval_mode     approval_mode not null default 'none',
  default_setup     setup_type,

  -- Paid deliverables owed per day. THE source of truth for what a day owes
  -- and what a day is worth.
  --
  -- This was briefly demoted in favour of campaign_accounts.posts_per_day,
  -- and that was wrong: a campaign posting one video to three platforms owes
  -- ONE paid deliverable, not three, and reading the demand off the accounts
  -- made the number of platforms silently multiply both the daily obligation
  -- and the earnings. Accounts say WHERE a deliverable goes; this says HOW
  -- MANY there are. Nothing derives a quota from the account list.
  daily_post_quota  integer not null default 0 check (daily_post_quota >= 0),

  -- Pay cycle. Null cycle_size means paid per post with no cycle.
  pay_per_video_cents integer check (pay_per_video_cents >= 0),
  cycle_size          integer check (cycle_size > 0),

  -- What the campaign really pays a month, when he has told us.
  --
  -- The app estimates a month as pay_per_video_cents x daily_post_quota x 30,
  -- and that is often wrong for a reason no rate can express: Pump.Fun is a
  -- $1,000-3,000 monthly retainer, and Inflow pays out per completed 60-post
  -- cycle rather than per day. So this is his own figure, and where it is set
  -- it replaces the estimate everywhere.
  --
  -- Null means "no correction, use the estimate" - never zero. A campaign he
  -- has not corrected is not a campaign paying nothing.
  --
  -- `default null` on purpose: the generator makes a column optional in the
  -- New* insert types only when it has a default, and without one every
  -- createCampaign call site would have to pass it explicitly.
  monthly_pay_override_cents integer default null check (monthly_pay_override_cents >= 0),

  -- Whether each platform is paid separately for the same video.
  --
  -- The default is false and that is the rule almost everywhere: one video
  -- cross-posted to Instagram, TikTok and YouTube is ONE deliverable earning
  -- once, which is why nothing derives a quota from the account list and why
  -- this app once showed "$105/day" for a campaign paying $35.
  --
  -- But some contracts really do pay per platform - "pump.fun pay lets say 16$
  -- per post and it includes cross posting. So if i post the same video to ig
  -- and tiktok and yt its seperately 16$". That is a fact about the deal, not
  -- a miscount, and the only honest way to hold both is to let the campaign
  -- say which it is.
  --
  -- It changes what a deliverable EARNS and nothing else. The day still owes
  -- daily_post_quota videos, the Post grid still shows one column per
  -- deliverable, and a video is still posted once to each account.
  pays_per_platform boolean not null default false,

  -- Every posted video has to be submitted to the brand as well - Pump.Fun
  -- pays nothing for a post not submitted within two hours. When set, ticking
  -- a post asks him whether he submitted it. Set by him, never inferred.
  needs_submission boolean not null default false,

  -- Where he put this campaign on the Post screen, 0 first. Null means he has
  -- not placed it, and it follows the placed ones in best-pay order - which
  -- is how every campaign starts, and what "sort by best pay" goes back to.
  post_position integer default null check (post_position >= 0),

  -- The cutter app's campaign this one is posted from, so a video the cutter
  -- posts ticks the Post grid by itself (see supabase/functions/cutter-posted).
  -- The cutter keeps its own campaign ids, text, so this is text too. Set by
  -- him, never guessed from a name. Null means this campaign is ticked by hand.
  cutter_campaign_id text default null,

  -- Set when he archives the campaign instead of deleting it. An archived
  -- campaign is inactive (not owed, not paid, off every list) but keeps its
  -- history and can be restored from the Archived view. Null for every other
  -- campaign, including ones deleted for good (is_active false, this null).
  archived_at timestamptz default null,

  -- The views a posted video needs before it counts toward the campaign
  -- ("8 of 12 posted reached 1,000 views") - read from the platforms through
  -- the cutter (cutter_posts.views) into video_posts.view_count. A video
  -- counts once ANY one account it went to reaches it. It changes the count
  -- only, never what a video earns. Null: no minimum, nothing tracked. Set by
  -- him, never guessed.
  min_views integer default null check (min_views is null or min_views > 0),

  -- How the deal pays, at his request: "Base, CPM, % of ad spend or % of GMV,
  -- Base + CPM". 'base' is pay_per_video_cents for every video, the only kind
  -- there was before this column, so every existing campaign is 'base'.
  -- 'cpm' pays cpm_cents for every 1,000 views; 'base_cpm' pays both;
  -- 'ad_spend' and 'gmv' pay share_bps of what the brand spends running the
  -- videos as ads, or of the sales they make.
  --
  -- Only the fixed part is ever money on the screens. What views, ad spend or
  -- sales come to is not known when he ticks a post, so it is never guessed:
  -- a campaign paid that way counts in the totals only through his own month
  -- (monthly_pay_override_cents). The amounts not in use for the kind chosen
  -- are kept, so switching back brings them back, and are never read.
  pay_model pay_model not null default 'base',

  -- "Some brands are Trybe, some are media maxing. If they are Trybe there
  -- are no accounts to add." A Trybe campaign's videos go to the brand, so it
  -- has no accounts, nothing on POST and nothing going out - and is never
  -- told to add accounts. Every campaign before this column posted on his
  -- accounts, so all of them are 'media_maxing'. Set by him, never inferred
  -- from a campaign having no accounts. Base UGC and retainers are posted on
  -- his accounts too; a retainer's pay is monthly_pay_override_cents, never an
  -- estimate from pay_per_video_cents.
  kind campaign_kind not null default 'media_maxing',
  -- What 1,000 views pay, in cents. Null: not saved yet.
  cpm_cents integer default null check (cpm_cents is null or cpm_cents >= 0),
  -- The percentage of ad spend or GMV, in hundredths of a percent (1000 is
  -- 10%), so it is an integer like every amount here. Null: not saved yet.
  share_bps integer default null check (share_bps is null or (share_bps >= 0 and share_bps <= 10000)),

  -- Posts the campaign owes per WEEK. The money side reads this: a week pays
  -- rate x posts_per_week, a day is a seventh of that and a month is 30/7 of
  -- it. daily_post_quota stays beside it as what the Post grid owes on a given
  -- day (the app keeps it at ceil(posts_per_week / 7)); the two are written
  -- together by the data layer, never read as competing sources.
  posts_per_week integer not null default 0 check (posts_per_week >= 0),

  -- When the brand pays out. One-off or recurring from payout_date, which is
  -- the first (or only) payout. Whether a given payout has arrived is a row in
  -- campaign_payouts, not a column here, so each recurrence has its own status.
  payout_schedule payout_schedule not null default 'none',
  payout_date date default null,

  -- Posts made before this app existed. User-entered, never fabricated.
  opening_post_count  integer not null default 0 check (opening_post_count >= 0),

  -- Set true when the source brief has missing sections / conversion damage.
  brief_is_incomplete boolean not null default false,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index on campaigns (user_id) where is_active;

-- Where this campaign actually posts. A video may be cross-posted to each
-- ready account, but is still one contractual deliverable.
--
-- email and password are the login for that one account, kept beside the
-- handle because they are looked up together, at the moment of posting, and
-- because one creator runs several accounts per platform across campaigns.
-- They are stored as typed, in the clear: this is a single-user local-first
-- app whose whole store is already readable to anyone holding the device, and
-- pretending otherwise with reversible obfuscation would be worse than saying
-- so plainly. No document ever states either (NEVER_PARSED_FIELDS).
create table campaign_accounts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  platform      text not null,
  handle        text,
  email         text default null,
  password      text default null,
  -- Retained for existing rows; the campaign's daily_post_quota is what the
  -- app reads. An account does not carry its own quota: see the comment on
  -- campaigns.daily_post_quota.
  posts_per_day integer not null default 0 check (posts_per_day >= 0),
  status        account_status not null default 'new',
  is_active     boolean not null default true,
  -- An account the campaign pays only through view-milestone bonuses, never
  -- per post: ticking it earns nothing and it is not owed. Polsia pays a
  -- retainer for YouTube and Instagram and only a bonus for Facebook. Set by
  -- him, never inferred.
  bonus_only    boolean not null default false,
  -- What one post on THIS account pays, when it differs from the campaign's
  -- pay_per_video_cents. Null means "no rate of its own": the campaign's rate
  -- applies. Setting one on any account makes the campaign pay per platform.
  pay_per_post_cents integer default null check (pay_per_post_cents >= 0),
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (campaign_id, platform)
);

create index on campaign_accounts (campaign_id);
create index on campaign_accounts (user_id, status);

-- Raw uploaded documents. Kept forever so the brief page renders the real thing.
create table campaign_documents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  kind         document_kind not null,
  filename     text,
  raw_text     text not null,
  uploaded_at  timestamptz not null default now()
);

create index on campaign_documents (campaign_id);

-- Every extracted or entered value, with its provenance attached.
-- A pay rate that came from the parser is structurally a different row from
-- one the user confirmed. UI cannot collapse them by accident.
create table campaign_fields (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  field_key     text not null,          -- 'submission_url', 'handle_tiktok', ...
  field_value   text,
  source        field_source not null,
  -- The exact substring the parser claims this came from. Validated against
  -- the document text before insert; anything unverifiable is stored 'missing'.
  source_quote  text,
  source_document_id uuid references campaign_documents(id) on delete set null,
  confirmed_at  timestamptz,
  updated_at    timestamptz not null default now(),

  unique (campaign_id, field_key),

  -- A parsed field is by definition unconfirmed.
  constraint parsed_is_unconfirmed
    check (source <> 'parsed_unreviewed' or confirmed_at is null),
  -- A documented field must have been confirmed and must cite its source.
  constraint documented_needs_proof
    check (source <> 'documented'
           or (confirmed_at is not null and source_quote is not null)),
  -- A missing field holds no value.
  constraint missing_is_empty
    check (source <> 'missing' or field_value is null)
);

create index on campaign_fields (campaign_id);

-- Angles, hooks, structure notes. is_verified false = came from somewhere
-- other than the campaign's own documents (e.g. a skill file) and must be
-- displayed separately rather than merged into the documented list.
create table campaign_angles (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  label        text not null,
  body         text,
  family       text,                    -- e.g. 'fear' / 'greed'
  is_verified  boolean not null default false,
  sort_order   integer not null default 0,
  updated_at   timestamptz not null default now()
);

create index on campaign_angles (campaign_id);

-- A usable opening and optional beats. Unlike campaign_fields, this is
-- authored text and carries who/what generated it rather than a source quote.
create table campaign_hooks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  angle_id      uuid references campaign_angles(id) on delete set null,
  body          text not null,
  outline       text,
  source        hook_source not null,
  model         text,
  generated_at  timestamptz,
  used_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint generated_names_its_model
    check (source <> 'generated' or (model is not null and generated_at is not null)),
  constraint user_entered_has_no_model
    check (source <> 'user_entered' or (model is null and generated_at is null))
);

create index on campaign_hooks (campaign_id, used_at);

-- The never-do list. Rendered in red.
create table campaign_rules (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  body         text not null,
  is_verified  boolean not null default false,
  sort_order   integer not null default 0,
  updated_at   timestamptz not null default now()
);

create index on campaign_rules (campaign_id);

-- ---------------------------------------------------------------------------
-- Videos
-- ---------------------------------------------------------------------------

create table videos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  campaign_id   uuid not null references campaigns(id) on delete cascade,

  kind          video_kind not null default 'contracted',
  setup         setup_type,
  angle_id      uuid references campaign_angles(id) on delete set null,

  -- Denormalized current phase so the NOW screen is one fast query.
  -- phase_events remains the authoritative history.
  phase         video_phase not null default 'to_film',

  script        text,

  -- Blocked is orthogonal to phase: a missing handle blocks posting, not filming.
  blocked_reason text,

  -- The day this video is owed for. Null for supply built ahead of demand.
  owed_for_date date,

  -- RATE SNAPSHOT. Written when the video reaches 'posted'. If the campaign's
  -- rate changes later, already-posted videos keep the rate they earned at.
  -- This is what makes the ledger non-rewritable.
  --
  -- Null means UNPRICED, not free. A campaign whose rate has not been confirmed
  -- yet still has to let its videos be posted - a missing detail must never
  -- hide work that could be done right now - and writing 0 there would put a
  -- fabricated "earned nothing" into the ledger.
  rate_snapshot_cents integer check (rate_snapshot_cents >= 0),
  posted_at     timestamptz,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- Posted implies a timestamp. It does NOT imply a rate.
  --
  -- This was posted_is_priced, which also required rate_snapshot_cents. That
  -- forced an unpriced post to snapshot 0, which reads as "earned nothing"
  -- when the truth is "no rate confirmed yet" - a fabricated figure in the one
  -- table that must never carry one. Null now means unpriced.
  --
  -- Phase 7 owes three things because of this: exclude unpriced videos from
  -- the DOCUMENTED base-earned figure, show their count in amber, and backfill
  -- the snapshot onto exactly those videos - no others - once the campaign's
  -- rate is confirmed.
  constraint posted_is_timestamped
    check (phase <> 'posted' or posted_at is not null)
);

create index on videos (user_id, phase);
create index on videos (campaign_id, phase);
create index on videos (owed_for_date);

-- Where a video went live. One video, possibly two platforms, still one
-- deliverable - which is contractual for Inflow.
create table video_posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  video_id    uuid not null references videos(id) on delete cascade,
  account_id  uuid default null references campaign_accounts(id) on delete set null,
  platform    text not null,
  url         text,
  posted_at   timestamptz not null default now(),
  view_count  integer check (view_count >= 0),
  view_count_entered_at timestamptz,
  updated_at  timestamptz not null default now(),

  unique (video_id, platform),
  unique (video_id, account_id)
);

create index on video_posts (video_id);

-- ---------------------------------------------------------------------------
-- History. Append-only.
-- ---------------------------------------------------------------------------

-- Every phase transition. This is the only source of MEASURED timings, and it
-- is the reason history cannot be fabricated: it can be appended to, not edited.
create table phase_events (
  id           bigserial primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  video_id     uuid not null references videos(id) on delete cascade,
  from_phase   video_phase,
  to_phase     video_phase not null,
  session      session_type,
  work_session_id uuid default null,
  occurred_at  timestamptz not null default now(),
  -- Wall-clock seconds spent in the previous phase, when measurable.
  duration_seconds integer check (duration_seconds >= 0),

  -- Client-generated idempotency key.
  --
  -- `id` is a server sequence, so it means nothing until the row reaches the
  -- server: a push carries no id and lets the server assign one. That makes a
  -- push non-idempotent on its own - if it succeeds but the response is lost,
  -- the retry inserts the same event a second time, and duplicated events
  -- corrupt the MEASURED timings this log is the only source of.
  --
  -- The client mints this before the write lands locally, so a retry hits the
  -- unique constraint below and is treated as already applied.
  client_id    uuid not null default gen_random_uuid(),

  unique (user_id, client_id)
);

create index on phase_events (video_id, occurred_at);
create index on phase_events (user_id, to_phase, occurred_at);

-- One deliberate sitting. Progress is derived from phase_events, never
-- cached here, so it cannot drift away from the history that explains it.
create table work_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  campaign_id     uuid not null references campaigns(id) on delete cascade,
  kind            session_type not null,
  goal_videos     integer not null check (goal_videos > 0),
  planned_minutes integer not null check (planned_minutes > 0),
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint ends_after_it_starts check (ended_at is null or ended_at >= started_at)
);

alter table phase_events
  add constraint phase_events_work_session_id_fkey
  foreign key (work_session_id) references work_sessions(id) on delete set null;

create index on work_sessions (campaign_id, started_at);
create index on work_sessions (user_id, started_at);

-- Every completed account warm-up session. Append-only, same reasoning as
-- phase_events: "warmed up twice" is a count taken from this log at query
-- time, never a mutable number on the campaign row, so it cannot be nudged
-- back down by an edit and cannot double-count a retried push.
create table warmup_events (
  id           bigserial primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  account_id   uuid default null references campaign_accounts(id) on delete cascade,
  -- How long this warm-up session ran. The session window he chose, not a guess.
  minutes      integer not null check (minutes > 0),
  occurred_at  timestamptz not null default now(),

  -- Same idempotency key as phase_events.client_id, for the same reason: a
  -- retried push must not double up a completed warm-up.
  client_id    uuid not null default gen_random_uuid(),

  unique (user_id, client_id)
);

create index on warmup_events (campaign_id, occurred_at);
create index on warmup_events (account_id, occurred_at);

-- ---------------------------------------------------------------------------
-- Money. Three numbers that must never be summed.
-- ---------------------------------------------------------------------------

create table bonus_tiers (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  label         text not null,
  threshold_views integer not null check (threshold_views > 0),
  payout_cents  integer not null check (payout_cents >= 0),
  -- Views only count within this many days of upload, per contract.
  view_window_days integer,
  updated_at    timestamptz not null default now(),

  unique (campaign_id, threshold_views)
);

create table bonus_claims (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  video_id      uuid not null references videos(id) on delete cascade,
  bonus_tier_id uuid not null references bonus_tiers(id) on delete cascade,

  -- EXPECTED: the user's own typed probability. Defaults to zero so the
  -- expected column reads $0 until they judge it. Never inferred.
  probability   numeric(3,2) not null default 0
                check (probability >= 0 and probability <= 1),

  -- USER ENTERED: only what was actually logged as received.
  received_cents integer check (received_cents >= 0),
  received_at    timestamptz,
  updated_at    timestamptz not null default now(),

  unique (video_id, bonus_tier_id),
  constraint received_needs_date
    check (received_cents is null or received_at is not null)
);

create index on bonus_claims (video_id);

-- ---------------------------------------------------------------------------
-- Earnings history. Append-only.
-- ---------------------------------------------------------------------------

-- Money earned, one row per event, from 2026-10-01 on. Ticking a post appends
-- a 'checkoff' for what it paid at that moment; un-ticking appends a
-- 'reversal' for the same amount, negative, pointing back at it. Nothing is
-- ever updated or deleted, so a rate changed next month or a box unticked
-- tomorrow cannot rewrite what a past day earned. Totals are sums over this
-- table at query time.
--
-- amount_cents is signed. A post with no rate yet writes no row at all:
-- unpriced is not zero.
create table earnings_events (
  -- Minted by the client, so a retried push hits the primary key and is
  -- recognised rather than inserted twice, and so reverses_id means the same
  -- thing on every device.
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  campaign_id    uuid not null references campaigns(id) on delete cascade,
  -- Which post earned it. Kept as plain ids rather than foreign keys: an
  -- unticked post deletes its video_posts row, and the history must outlive it.
  video_id       uuid not null,
  account_id     uuid default null,
  platform       text not null,
  amount_cents   integer not null,
  source         earnings_source not null,
  -- The local calendar day the money belongs to, as the app saw it.
  earned_on      date not null,
  -- For a reversal, the checkoff it undoes.
  reverses_id    uuid default null references earnings_events(id),
  occurred_at    timestamptz not null default now(),

  constraint checkoff_is_not_negative check (source <> 'checkoff' or amount_cents >= 0),
  constraint reversal_is_not_positive check (source <> 'reversal' or amount_cents <= 0),
  constraint reversal_names_its_checkoff check (source <> 'reversal' or reverses_id is not null)
);

create index on earnings_events (user_id, earned_on);
create index on earnings_events (campaign_id, earned_on);
create index on earnings_events (video_id, account_id);

-- Payouts that have arrived. A campaign's payout_schedule says when one is
-- due; a row here says that the one due on due_date was paid. Pending is the
-- absence of a row.
create table campaign_payouts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  campaign_id    uuid not null references campaigns(id) on delete cascade,
  due_date       date not null,
  paid_at        timestamptz not null default now(),
  -- What actually arrived, when he says. Never inferred.
  received_cents integer default null check (received_cents >= 0),
  updated_at     timestamptz not null default now(),

  unique (campaign_id, due_date)
);

create index on campaign_payouts (campaign_id);

-- What he made outside UGC campaigns on a day - a detailing client, media
-- maxing work - typed in himself, one row per amount, in the currency he was
-- paid in. It is added into the Post screen's "Made today". Only the owner is
-- shown the screen that writes it; the table is per user like every other.
-- A mistaken entry is deleted, not reversed: this is his own note of money
-- received, not the campaign earnings ledger.
create table side_income (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  source       side_income_source not null,
  amount_cents integer not null check (amount_cents > 0),
  currency     currency_code not null,
  earned_on    date not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index on side_income (user_id, earned_on);

-- ---------------------------------------------------------------------------
-- Settings and estimates
-- ---------------------------------------------------------------------------

-- Editable EST times per setup. MEASURED values are derived from phase_events
-- at query time once there are 2+ samples; they are never written here.
create table time_estimates (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  setup         setup_type not null,
  film_minutes  integer not null check (film_minutes > 0),
  edit_minutes  integer not null check (edit_minutes > 0),
  post_minutes  integer not null check (post_minutes > 0),
  updated_at    timestamptz not null default now(),

  unique (user_id, setup)
);

create table user_settings (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  setup_switch_minutes   integer not null default 10 check (setup_switch_minutes >= 0),
  -- Filmed-but-unedited count carried in from before the app existed.
  -- Ships null on purpose: the user fills it, we never guess.
  opening_unedited_count integer check (opening_unedited_count >= 0),
  last_export_at         timestamptz,
  -- The onboarding quiz. Everyone answers it once - him included - and the
  -- planner sends them to it until onboarded_at is set. Typed by the person,
  -- never inferred.
  student_name           text default null,
  timezone               text default null,
  goal                   text default null,
  wish                   text default null,
  -- How long each of the three recording days runs: 1h, 1.5h, 2h or 3h.
  minutes_per_day        integer default null check (minutes_per_day in (60, 90, 120, 180)),
  onboarded_at           timestamptz default null,
  updated_at             timestamptz not null default now()
);

-- His week, as he placed it on the calendar: three recording sessions at a
-- reserved time, the days he ideates and A/B tests, and an optional backup
-- day. What a recording session holds (Trybe videos, base UGC, media maxing)
-- is worked out by fixed rules from minutes_per_day, never stored.
create table plan_blocks (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  kind             plan_block_kind not null,
  -- 0 = Monday ... 6 = Sunday.
  weekday          integer not null check (weekday between 0 and 6),
  -- Minutes after midnight, in his own time zone.
  start_minute     integer not null check (start_minute between 0 and 1439),
  duration_minutes integer not null check (duration_minutes > 0 and duration_minutes <= 720),
  updated_at       timestamptz not null default now()
);

create index on plan_blocks (user_id);

-- One row per Trybe video he made - a video sent to a brand, with no account
-- to create. On the Today screen he runs a one-hour Trybe timer and taps
-- "+1 video" for each one. How many a day or a week made is counted from
-- these rows when asked, never stored. A row is inserted and never updated;
-- it is deleted only to undo a mistaken tap.
create table trybe_videos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  made_at    timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on trybe_videos (user_id, made_at);

-- What he wrote in an ideate session about one account's posts in a week, for
-- the next recording. account_id null is a note about the campaign as a
-- whole. week_start is the Sunday that starts the week (the app's weeks start
-- on Sunday). Typed by him; edited and deleted freely.
create table ideate_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  account_id  uuid default null references campaign_accounts(id) on delete cascade,
  -- extract(dow) is 0 on a Sunday.
  week_start  date not null check (extract(dow from week_start) = 0),
  body        text not null check (char_length(body) between 1 and 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index on ideate_notes (user_id, week_start);
create index on ideate_notes (campaign_id, week_start);
create index on ideate_notes (account_id);

-- A note from the coach to one student ("notes from Ziad"). Written only by
-- the server - the `coach` Edge Function, with the service role - and read by
-- the student through the ordinary sync pull. The planner never writes it
-- (PULL_ONLY_TABLES in src/data/local/db.ts), and RLS gives the browser a
-- SELECT policy and nothing else; see below. campaign_id null is a note not
-- about one campaign; post_id and post_url are set when it is about one video
-- (a Postiz post id and its live link); week_start, when set, is the Sunday
-- that starts the week it is about. The pull reads by updated_at, so an edit
-- must set it.
create table coach_notes (
  id          uuid primary key default gen_random_uuid(),
  -- The student it is for.
  user_id     uuid not null references auth.users(id) on delete cascade,
  -- The coach who wrote it.
  author_id   uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid default null references campaigns(id) on delete cascade,
  post_id     text default null,
  post_url    text default null,
  -- extract(dow) is 0 on a Sunday.
  week_start  date default null check (week_start is null or extract(dow from week_start) = 0),
  body        text not null check (char_length(body) between 1 and 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Set when the coach deletes it: pulls never remove rows, so deletion has
  -- to arrive as an edit (docs/migrations/0025_coach_notes.sql).
  deleted_at  timestamptz default null
);

create index on coach_notes (user_id, updated_at);
create index on coach_notes (campaign_id);

-- A batch: the days he records for in one go. "It's Monday and I want my
-- batch to be done by Sunday, so I record again Monday." first_day and
-- last_day are the days it covers; it is open until ended_at is set or its
-- last day has passed. How many videos it holds, and how many are filmed and
-- edited, are never stored here: they are counted from batch_marks.
create table batches (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  first_day   date not null,
  last_day    date not null,
  -- Set when he ends it early. One past its last day is over without it.
  ended_at    timestamptz default null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint batch_days_in_order check (last_day >= first_day)
);

create index on batches (user_id, created_at);

-- Every number in a batch, one row per press, only ever added to. 'planned'
-- rows are how many videos a campaign has in the batch (one per campaign at
-- the start, 0 when he left it out, then a signed change whenever he changes
-- the number); 'filmed' and 'edited' rows are his "+1" and "finished" presses.
-- A campaign's figures are the sums. Undo is a further row with the opposite
-- sign that names the press it takes back (undoes): pulls never remove rows,
-- so a delete would leave the press counted on his other devices. Nothing here
-- is a video row: the batch never touches videos, POST or the money.
create table batch_marks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  batch_id    uuid not null references batches(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  stage       batch_stage not null,
  videos      integer not null,
  undoes      uuid default null references batch_marks(id) on delete cascade,
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- A press adds videos; an undo takes them back; a planned row is any change,
  -- 0 included (left out of the batch).
  constraint batch_mark_sign check (
    case
      when undoes is not null then videos < 0
      when stage = 'planned' then true
      else videos > 0
    end
  )
);

create index on batch_marks (batch_id);
create index on batch_marks (campaign_id);

-- What is holding him back, typed at the top of TODAY: "log all my bottle
-- necks that I need to focus on". One line each, his own words. Solving one
-- dates it (solved_at) and takes it off the list; it is kept, so it can be
-- brought back, and never deleted.
create table bottlenecks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now(),
  solved_at   timestamptz default null,
  updated_at  timestamptz not null default now()
);

create index on bottlenecks (user_id, created_at);

-- One tick on an account's warm-up checklist (/warmup). "Whenever I create
-- an account it needs to be warmed directly": each Instagram, TikTok or
-- Facebook account he picks gets the same dated steps
-- (src/data/warmupChecklist.ts), and a tap on one writes a row here. So does
-- picking the account, or dropping it: the step 'picked'. Only ever added - un-ticking is a row
-- with done false - so the latest row for an account's step is its state and
-- two devices can never disagree about a row. It gates nothing: an account
-- can be posted from on the day it is made.
create table warmup_marks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  account_id  uuid not null references campaign_accounts(id) on delete cascade,
  -- The step's key. Text, not an enum: the checklist can gain a step without
  -- a migration, and a key the app no longer knows is simply not shown.
  step        text not null check (char_length(step) between 1 and 40),
  done        boolean not null,
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index on warmup_marks (account_id, made_at);

-- One thing he put on TODAY's calendar himself - a class, a shift, the gym, a
-- dentist. "Make it so people can add their own stuff inside of the planner's
-- calendar, that they can also change colors." Either every week on the days
-- in `weekdays`, or once on `on_date`. It is his, not the plan's: it is not a
-- session, it blocks nothing and nothing is counted from it. Removing one
-- dates it, because a pull never deletes rows on the other device.
create table calendar_events (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 80),
  -- Any colour he likes, so a value and not an enum.
  color             text not null check (color ~ '^#[0-9a-f]{6}$'),
  -- One bit a day, 1 = Monday ... 64 = Sunday: plan_blocks.weekday as a set.
  weekdays          integer default null check (weekdays between 1 and 127),
  on_date           date default null,
  start_minute      integer not null check (start_minute between 0 and 1439),
  duration_minutes  integer not null check (duration_minutes > 0),
  created_at        timestamptz not null default now(),
  removed_at        timestamptz default null,
  updated_at        timestamptz not null default now(),
  constraint calendar_event_when check ((weekdays is null) <> (on_date is null)),
  constraint calendar_event_ends_by_midnight check (start_minute + duration_minutes <= 1440)
);

create index on calendar_events (user_id);

-- How he set the calendar up: a session's colour, the hours shown, the first
-- day of the week (src/data/calendar.ts). Only ever added, like warmup_marks:
-- the latest row for a name is the choice, so two devices can never disagree
-- about a row. A null value is the usual look.
create table calendar_choices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  -- Text, not an enum: a new choice needs no migration.
  name        text not null check (char_length(name) between 1 and 40),
  value       text default null check (char_length(value) between 1 and 40),
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index on calendar_choices (user_id, made_at);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table campaigns          enable row level security;
alter table campaign_accounts  enable row level security;
alter table campaign_documents enable row level security;
alter table campaign_fields    enable row level security;
alter table campaign_angles    enable row level security;
alter table campaign_hooks     enable row level security;
alter table campaign_rules     enable row level security;
alter table videos             enable row level security;
alter table video_posts        enable row level security;
alter table phase_events       enable row level security;
alter table work_sessions      enable row level security;
alter table warmup_events      enable row level security;
alter table bonus_tiers        enable row level security;
alter table bonus_claims       enable row level security;
alter table earnings_events    enable row level security;
alter table campaign_payouts   enable row level security;
alter table side_income        enable row level security;
alter table plan_blocks        enable row level security;
alter table trybe_videos       enable row level security;
alter table ideate_notes       enable row level security;
alter table coach_notes        enable row level security;
alter table batches            enable row level security;
alter table batch_marks        enable row level security;
alter table bottlenecks        enable row level security;
alter table warmup_marks       enable row level security;
alter table calendar_events    enable row level security;
alter table calendar_choices   enable row level security;
alter table time_estimates     enable row level security;
alter table user_settings      enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'campaigns','campaign_accounts','campaign_documents','campaign_fields','campaign_angles','campaign_hooks',
    'campaign_rules','videos','video_posts','bonus_tiers','bonus_claims',
    'time_estimates','work_sessions','campaign_payouts','side_income','plan_blocks',
    'trybe_videos','ideate_notes','batches','batch_marks','bottlenecks','warmup_marks',
    'calendar_events','calendar_choices'
  ]
  loop
    execute format(
      'create policy %I_owner on %I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t || '_owner', t);
  end loop;
end $$;

create policy user_settings_owner on user_settings for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- coach_notes is NOT in the owner loop above, on purpose: the student it is
-- for can read it, and nobody can write it through the API. The coach function
-- writes it with the service role. No insert, update or delete policy.
create policy coach_notes_read on coach_notes for select to authenticated
  using (user_id = (select auth.uid()));

-- phase_events is append-only: readable and insertable, never updated or deleted.
create policy phase_events_read on phase_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy phase_events_append on phase_events for insert to authenticated
  with check (user_id = (select auth.uid()));

-- warmup_events is append-only in exactly the same way.
create policy warmup_events_read on warmup_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy warmup_events_append on warmup_events for insert to authenticated
  with check (user_id = (select auth.uid()));

-- earnings_events is append-only in exactly the same way.
create policy earnings_events_read on earnings_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy earnings_events_append on earnings_events for insert to authenticated
  with check (user_id = (select auth.uid()));
