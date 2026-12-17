# CLAUDE.md

Working agreements for this repository. Read this and `docs/SPEC.md` before
writing any code. Re-read both when you are unsure; do not work from memory of
an earlier session.

## What this is

A UGC content planner that started as one creator's tool and is now **a system
for his UGC students** - he uses it too. A student (and he) records in batches
on three fixed days a week at a reserved time, starting each session with
Trybe videos (videos sent to brands, no account to create: a timer, as many as
you can), then base UGC - media maxing on the third day - and spends 2 to 4
hours on other days ideating. The onboarding quiz (`/start`) sets that week up
and makes the account at the end; see `src/data/weeklyPlan.ts`.

Five tabs:

- **TODAY** (`src/screens/Now.tsx`), top to bottom as he ordered it:
  Bottlenecks ("at the top I can also log all my bottle necks that I need to
  focus on" - one line to add, a tap to solve; solved ones are kept, dated,
  behind "3 solved" - `Bottlenecks.tsx`, `bottlenecks`), the week
  as a calendar with a red now line and his own things on it (below), the
  warm-up card (right under the calendar and always there, "a little bit more
  visible for the students to actually find it": "4 to do today", or "Choose
  your accounts" - opens `/warmup`, `WarmupCard.tsx`), the
  batch line ("put it on top of going
  out": one line, "Plan a batch" or "84 of 297 edited", that opens `/batch` -
  `BatchLine.tsx`; the list itself is never on TODAY), "Going out" (by campaign: videos out or
  scheduled today or this week against what it owes, "3 of 4", as small
  tiles two or three across - he found one row per campaign "too long
  vertically" - tap one for its videos, one line each, under its row; read
  only - `GoingOut.tsx`, `src/data/goingOut.ts`), Notes (every note he put
  in for each campaign - its IDEATE notes and its campaign page Notes box -
  as tiles like Going out's, "visible without making a long list"; tap one
  for all its notes in full under its row; read only - `CampaignNotes.tsx`;
  hidden until a campaign has a note), today's
  sessions, the Trybe timer with "+1 video" (`trybe_videos`; counted today,
  this week and this month, from the rows), a countdown "Used for warm-ups", and one "Hook
  generation" button (`/hooks`, `Hooks.tsx`). No posts row.
  **The calendar is also his own** (`MyWeek.tsx`, `src/data/calendar.ts`), at
  his request: "make it so people can add their own stuff inside of the
  planner's calendar, that they can also change colors and customize it
  more." A tap on an empty time (or Add) adds something - a name, every week
  on the days picked or just once on a date, from / to, any colour; a tap on
  it changes or removes it (`calendar_events`; removing dates the row). The
  arrows go to other weeks, for the dated ones. Customize, or a tap on a
  session, sets the colours of Trybe, Base UGC, Media maxing, Ideate and
  Backup, the hours shown (never hiding something outside them) and whether
  the columns start on Sunday or Monday (`calendar_choices`, only ever added;
  null is the usual look). His own things are never sessions: they block
  nothing, are counted nowhere, are not in today's Sessions, and show only
  faintly behind the week while it is placed in `/start`. "Edit my week" is
  still where sessions are placed. Colours he picks here are his, not states.
- **POST** (`Posting.tsx`): "X of Y posts done today" and the tick grid.
  Between each campaign's name and its Analytics button, what the cutter (or
  Postiz) has going out for it today and when - "1 posted · 9:04 am",
  "1 scheduled · 6:00 pm" (`LinedUpToday.tsx`, `videosByCampaign` in
  `goingOut.ts`). Read only, beside the name, never on a box.
  **Money here is optional**, at his request: "Show money on POST" in SETUP
  (`src/postMoney.ts`, on unless turned off, kept per device like the sound)
  takes every amount off the tab - Made today, the side income under it, what
  each campaign and account pays - and moves the sound button up beside the
  count. It only hides: ticks still earn, and CAMPAIGNS is unchanged. Any new
  amount on POST has to respect it.
  **With Postiz it is one box per video** ("if there is 2 videos to do, only
  have 2 buttons and the logos of the platforms it gets posted to"): a box
  per deliverable with the logos of the accounts it is owed on, one tap ticks
  all of them and the next takes them down (`VideoBoxes`, `markSlot` /
  `unmarkSlot` in `posting.ts`). On by itself once a Postiz key is known on
  the device, and "One box per video on POST" in SETUP overrides it
  (`src/postOneBox.ts`, per device). No Check all then; bonus-only accounts
  keep their own boxes. Every tick is still the same `markPosted`.
- **Batch** (`/batch`, `Batch.tsx`, `src/data/batch.ts`): the days he records
  for in one go, at his request ("it's Monday and I want my batch done by
  Sunday... it says do x amount of vids for each campaign and a little
  tracker"). Set the rules - today or tomorrow, done by a day (a week by
  default), a number per campaign worked out from `posts_per_week` (seven
  days in a row are exactly the week), Nansen left out for him (made with the
  cutter's Batch tab, `OWNER_LEFT_OUT_OF_BATCH`), a 0 kept from the last
  batch - then "+1 filmed" / "+1 edited" per campaign, or a whole amount from
  More, and one Undo. Every number is a `batch_marks` row, only ever added
  (undo is a mark naming the press). It is **not** the removed FILM console
  or EDIT backlog coming back: it is his own new request, and the one place
  filmed and edited are counted. It never touches a video, a POST box or the
  money, and never reads the cutter.
- **Warm-up** (`/warmup`, `Warmup.tsx`, `src/data/warmupChecklist.ts`): a
  checklist for a new Instagram, TikTok or Facebook account, at his
  request ("whenever I create an account it needs to be warmed directly and
  it could be a system implemented in the planner"). **He picks the accounts,
  and can pick again** ("I want to choose the accounts I want to warm up...
  some accounts don't need warmup, and it's annoying to remove all of them"):
  nothing is ever put on the list for him. "Choose accounts"
  (`WarmupChooser.tsx`) is the whole page while nothing is picked and a sheet
  after that; what was ticked on an account he drops is kept, and a finished
  one can be picked again. A campaign's Accounts also link here ("Warm up an
  account"). Counted from the day the
  account was picked: set up on day 1 (profile, added to Postiz as early as
  the platform allows - "ADD ACCOUNTS TO POSTIZ ASAP" - status screen clean,
  countries only if the brief checks them), a 15-30 minute scroll session on days 1 and
  2, a warm-up post on day 3, the first brand video once the account is ready,
  "are the first videos being shown" two days after that, and a verdict on day
  14. The warm-up post is his ("on day 3 do a warm up post, if it performs
  good -> account ready, if not do another warm up post"): ticked when it is
  up, then "Did it do well?" - Yes makes the account ready, No adds another
  one; optional once a brand video is out. One section per account, one line per
  step, one tap to tick; what a step means, how to do it in numbered steps
  ("add context on... how to do a creator account") and where it is in the
  platform's app open on a tap on its name. Every tick is a `warmup_marks` row, only ever added
  (an un-tick is a row with `done` false; the latest row is the state), and so
  is picking one (`picked`). It comes from his framework checked
  against research (`reports/Social account warm up framework.md`), and two
  things from that are deliberate: there is **no "warm-up post must hit
  1,000" test** (a normal new account's video lands in the low hundreds, so
  that test failed working accounts - whether a warm-up post did well is his
  answer, never a number the app checks), and it **gates nothing** - `canPostFrom` is still
  always true and POST never reads it. No platform publishes a warm-up
  period; the app must not present these steps as a platform rule.
- **CAMPAIGNS** (`Campaigns.tsx`, `NewCampaign.tsx`, `Campaign.tsx`): a
  campaign is typed in on one page - name, pay per video, videos a day,
  minimum views, platforms and accounts. High-quality campaigns (a minimum view
  count) are listed first, because they are recorded first. Money sits at the
  bottom of the list; there is no Money tab.
- **IDEATE** (`Ideate.tsx`, `IdeateBoard.tsx`): "All campaigns" first (less
  his personal brand, Instagram @ziadtps, at his request - `LEFT_OUT_OF_ALL`
  in `ideate.ts`; it still shows under its own campaign) - videos
  out, total / average / median views, 1K+ and 10K+ hit rates, best videos,
  by campaign, by platform, by day - then one campaign at a time: the same
  figures, "What's working" for that campaign only (best and weakest), by
  account, its videos as a grid of previews (tap opens the post on
  Instagram), "Notes from Ziad" (`coach_notes`, read only, pulled) and "Your
  notes" (`ideate_notes`). Unread views are never counted as zero. Videos and
  views come from the `postiz-posts` function (`src/sync/postizPosts.ts`): a
  key the silence cutter also posts with is answered from the cutter's own
  records (`cutter_posts` - every video, its campaign, links, the video file
  as its preview, the cutter's view readings; no Postiz request), any other
  key from Postiz (30 requests an hour, so views are kept server-side in
  `postiz_posts` and read a few at a time). Which campaign a video belongs
  to is one rule for IDEATE and Going out: `src/data/postHome.ts` - a cutter
  campaign the planner has no campaign for still shows, under its own name.
- **Coach** (`/coach`, `Coach.tsx`, owner only through the `coach` function):
  his students, each one's IDEATE, and notes to them. Notes he deletes are
  dated (`deleted_at`), never removed - pulls never delete rows.
  **He can pause a student's access** ("if he's ghosting me... just pause but
  not delete his data or anything"): "Pause access" on their page asks once,
  "Resume access" is one tap, and a pause is a dated row (`access_pauses`,
  migration 0034). While it is open the student's app is one page, "Your
  access is paused" (`Paused.tsx`, `src/sync/access.ts`, remembered on the
  device), and the database refuses every table of theirs. Nothing is deleted
  on either side, and what they had not sent yet waits in the outbox: the
  refusal is an error the sync reads as an outage (PT403), never an empty
  answer. Not knowing - offline, no migration - never locks anyone out.
- **SETUP** (`Settings.tsx`).

> Removed at his request and not to be rebuilt: the planner that packed his
> evening ("Do not rebuild a planner"), the FILM console and its goal, the
> EDIT backlog, the SHOOT teleprompter, the dictated to-do list, warm-up
> tracking per account (accounts are ready from the start - `canPostFrom` is
> always true), brief and contract upload and the parser review screen
> ("remove the brief/contract upload"), and the Money tab. The work clock and
> streak went with the old home screen.
>
> The warm-up checklist (`/warmup`) is **not** the removed warm-up tracking
> coming back. What was removed is the per-account warm-up queue on TODAY and
> the `status` that held an account off the Post tab; the checklist is his
> own later request, holds nothing back, and leaves `status` unread.

## Stack - locked, do not substitute

- Vite + React + TypeScript
- Tailwind for styling
- `vite-plugin-pwa` for installability and offline
- Dexie (IndexedDB) for the local store
- Supabase (Postgres + Auth) for sync - **live**, project `uykuoibqdxmpbbrsmyad`
- Netlify for hosting - live at https://ugc-planner.netlify.app, see
  `docs/DEPLOY.md`

Do not add a state management library, a component library, an ORM, or an
analytics dependency. If you think one is needed, say so and stop.

## How persistence works

- `docs/schema.sql` is the authoritative shape. Mirror it exactly in the local
  store: same table names, same column names, same enums, same constraints
  enforced in code where IndexedDB cannot enforce them.
- All persistence goes through the `DataAdapter` interface, implemented by
  `LocalAdapter` over Dexie.
- **There is no SupabaseAdapter and there should not be.** Sync pushes *rows*;
  `DataAdapter` is an interface of *intents* (`advanceVideoPhase`,
  `confirmCampaignField`), and implementing those against Postgres would put
  the phase chain, the rate snapshot rule and the provenance rules on the
  server as a second copy free to drift from `src/data`. The remote side is
  `SyncTarget` in `src/sync`, row-level on purpose. See `docs/SYNC.md`.
- No component imports Dexie or `supabase-js` directly. Ever.
- Adding a table touches about ten files in a fixed order. The list is in
  `docs/migrations/README.md`; follow it rather than guessing.

## Non-negotiables

**Local-first.** Every write lands locally and returns immediately, then syncs
in the background through an outbox queue. No user action ever waits on a
network round trip. He taps "posted" on a phone with bad signal, in a hurry. If
that tap spins, the app is broken.

**Every write enqueues.** A write that lands locally and is not queued never
reaches the server, and nothing will ever notice: this was true of
`phase_events` for months and the entire history log silently stayed on one
device. Rows written inside a Dexie `upgrade()` bypass the queue by
construction - `backfillOutbox` exists for exactly that.

**Money is integer cents.** Never floats. Never a currency library.

**History is append-only.** `phase_events` and `earnings_events` are inserted
into and read from, never updated or deleted. Un-ticking a post appends a
reversal to `earnings_events`; it never edits or removes the original row. Anything countable is counted from it at query time -
how many videos an evening produced, how many warm-up sessions an account has
had - rather than kept as a number somewhere that can drift from the log that
explains it.

**Never invent campaign data.** No pay rate, quota, handle, submission URL,
angle, hook or rule may be written unless it came from the user, from an
uploaded document, or from a generator that says what wrote it. Missing values
render "not saved yet". A plausible guess is worse than a blank.

**Generated text says it was generated.** `campaign_hooks.source` is
`generated` or `user_entered`, and check constraints in both directions stop
one being mistaken for the other. A generated hook must name the model that
wrote it.

**Blue is the brand; every other colour is a state.** green = posted, bright
white = do this now, grey = later, amber = past the window you set or an
unconfirmed parsed field, red = blocked with the reason in plain words. The
deck's blue (`brand`, #86A8FF, and the #6585F5 -> #1D40C2 gradient) is the
look itself - the main button, the tab you are on, a section's caption - and
never means a state. No badges for anything that is not a state. One red is
not a state: the week calendar's now line (today's column, at the current
time) is red because he asked for "a little red line". And inside the calendar
only, sessions and people's own things take whatever colour they picked.

## Look and motion

**Every screen is in the UGC Roadmap look - the onboarding quiz's.** He asked
for it: "make the planner the same exact UI as it was with the quiz". It is his
sales-call deck brought up to date (spec: the cutter repo's
`docs/UGC_ROADMAP_STYLE.md`): near-black #0A0B0E with the deck's blue glow and
a faint dot grid behind the top of each screen, the UGC Roadmap logo top-left,
spaced blue capitals (`.kicker`) over bold cream titles (`.display`, #F4F3EF),
grey body text (#B9BCC4), flat sections under a hairline
(`Card` / `CARD_CLASS`), one blue gradient pill for the main action
(`buttonClass('now')`), quiet outlined pills for the rest, inputs that turn
blue on focus. Big tabular numbers are still each screen's headline
(`.numeric`, in the system face). It replaced the "instrument" look (pitch
black). That one had no cards either, but this is not it coming back: the
ground, the glow, the blue and the titles stay the deck's.

**No cards, and one page width.** "No more cards how i dont like em": a section
is flat - no box, no background, no rounded corners, no shadow, at most a
hairline above it. `CARD_CLASS` keeps its name and is only that hairline;
under a `SectionLabel`, which already draws one, a section needs nothing. A
cell of a grid (a campaign, a term of the deal) is a hairline down its left
side, blue when it is open (`TILE_CLASS`, `TILE_ON_CLASS`).

Every screen, the header and the strips share one page: 64rem, centered, the
same on every tab so nothing jumps. It comes from the side space alone
(`--spacing-gutter`, `px-gutter`: 1rem on a phone, growing with the window),
so a section is `w-full` and never sets a page width of its own, and a piece
that runs to the edges pulls out by `-mx-gutter`. Full browser width was tried
at his request and did not last: "the whole screen feels extremely stretched
... things are just not proportional and the dimensions don't make sense".
Keep things that belong together close: on a wide screen (`wide:`) pair short
sections side by side rather than stretching one (TODAY's timers, the money on
CAMPAIGNS, a batch row), three or four tiles across, a text box at
`sm:max-w-xl`, a main button at `sm:max-w-md`.

Still boxes, because they are things to tap or type in or they float over the
page: tick boxes, pills, inputs, the calendar's events, `Sheet`, the Post
toast. The five tabs sit together in the middle of their bar, which does run
the full width. The brand pages (`roadmap.tsx`: the welcome and the quiz) have
their own centered page.

**POST is a split view**, the one he picked of three ("B is good"): from 1100px
wide (`wide:`) the day's count, its bar and the money hold still in a column on
the left while the campaigns scroll on the right; narrower, they stack. It has
no line of instructions under its title - he had "Tick each platform as it goes
up" removed.

- Build from `src/components/ui.tsx` (screen headers, section labels, flat
  sections, buttons, disclosures, action tiles, state dots) and `styles.ts`
  (button, input, section and tile classes, the `Tone` type). Do not re-type
  long class strings per screen. Full-page brand pages (the welcome and the
  quiz at `/start`) use `src/components/roadmap.tsx`, the same look with its own page frame.
- Motion is three springs in `src/motion.ts`, installed as CSS `linear()`
  easings (`.press`, `.pop-in`, `.settle-in`, `.draw-check`) and `useSpring`
  for numbers that roll. No animation library. Nothing loops except a running
  timer, and everything is off under reduced motion. No celebration bursts.
- Icons are hand-drawn inline SVG in `src/components/icons.tsx`, one stroke
  weight, `currentColor`. No icon font, no package. Platform glyphs never go
  inside a fixed-width slot that holds a name - that is how "Instagram" became
  "Insta...".
- No sounds beyond the Post till and the warm-up chime.

## The model

**A video is one deliverable, posted to every account.** Inflow's contract says
one piece of content on TikTok and Instagram is *one* deliverable, and he
confirmed the same for Vertus.

**The quota lives on the campaign; platforms are destinations.**
`campaigns.posts_per_week` is the only source of how much a week owes and what
it pays (week = deliverable value x posts per week; a day is a seventh, a
month 30/7 of a week). `daily_post_quota` is what the Post grid owes on a day
and is always `ceil(posts_per_week / 7)`, written together with it by the data
layer. (It used to be the only source, per day; the weekly rate replaced it at
his request, with existing campaigns migrated per-day x 7.) Nothing derives
either from the account list. This is not a detail: when
demand was read off the accounts, adding YouTube to a campaign owing one video
a day silently changed both the obligation and the earnings, and the screens
showed "$105/day" and "19 of 6 posted" as a result. Platforms say *where* a
deliverable goes, never *how many* there are.

**How a campaign pays is one of five kinds** (`campaigns.pay_model`, at his
request): Base (`pay_per_video_cents` for every video - every campaign before
this), CPM (`cpm_cents` per 1,000 views), % of ad spend or % of GMV
(`share_bps`, hundredths of a percent), and Base + CPM. It is picked only
when a campaign is created ("just add it in the campaign creation... not
everywhere"): the New campaign form asks it, each kind with a little "i"
saying what it means (`PayModelPicker.tsx`, words in
`src/data/payModel.ts`); the campaign page has no picker and shows only the
amount boxes for the kind picked. Only the fixed part is ever money the app works out:
a tick on a CPM or share deal earns nothing in `earnings_events`, and what
views, ad spend or sales come to is never guessed - it is said beside the
figures ("plus $2.00 CPM", "Not counted: ...") and counts in the totals only
through his own month. Every money calculation reads the per-video rate
through `baseRateCents`.

**A campaign is media maxing, Trybe, base UGC or a retainer**
(`campaigns.kind`, at his request: "if they are Trybe there are no accounts to
add", then "what about base and what about retainer?"). All but Trybe are
posted on his accounts. Base UGC offers only the pay types with a fixed amount
per video (Base, Base + CPM). A retainer asks what a month pays, saved as
`monthly_pay_override_cents`, and is never estimated from a rate; its
`pay_per_video_cents` is only what a tick on POST counts for ("A tick counts"
on its page), empty until he types it. A Trybe campaign's videos go to
the brand: the New campaign form asks no platforms or logins for it, and it
is never told to add accounts, is not on POST and owes nothing under Going
out (`src/data/campaignKind.ts`). He sets the kind - at creation, or with
"Kind of campaign" in a campaign's More - and a campaign with no accounts is
never taken to be Trybe.

**The Post screen is a grid, not a list of videos.** Rows are the campaign's
accounts, columns are the deliverables owed today (`src/data/posting.ts`).
Ticking a box records a `video_post`; ticking three platforms for the same
column records three destinations against the *same* video, so it is earned
once. A deliverable counts as posted the first time it goes out anywhere, and
stops counting only when its last destination is removed. With one box per
video (Postiz, above) the column is drawn as one box with its logos, and a tap
ticks every row of it - the same writes, so the same rules.

**He ticks every Post box himself.** Ticking is the moment he earns the money
on screen, and that is the point of the screen for him. The cutter bridge -
which ticked boxes when the silence cutter posted, painted Postiz-scheduled
posts as blue boxes, suggested cutter links and fed the views tracker - was
removed at his request: "Don't make it so when I post something on my cutter,
it changes it here, because it kind of ruins the whole fun and the whole
purpose of it. I want to check everything myself." Do not rebuild anything
that ticks, schedules or marks Post boxes without his tap. Making his own
ticking faster is welcome: each campaign has a "Check all" button
(`markAllOwed`) that ticks every open owed box through the same `markPosted`
a tap uses. `campaigns.cutter_campaign_id` and `min_views` stay in the schema;
the first is read by the Postiz channel list when archiving and by Analytics,
the second is a term of the deal shown on the campaign page.

**Views are read, never acted on.** Each campaign on Post has an Analytics
button (owner only) that reads the cutter's own per-post view readings through
`cutter-posted` and shows the month's views and each account's last 24 hours,
flagged under 100, 200 or 500 (`src/data/campaignViews.ts`,
`src/screens/CampaignAnalytics.tsx`). It writes nothing and ticks nothing.
The cutter is shared with Jake (one login, each posting through his own
Postiz key), so a cutter campaign holds both their posts: only accounts that
match one of his saved handles exactly, on the same platform, are counted
(`mineFor`) - never "the only account on that platform", which once put
Jake's posts on his accounts.

**Posting is never gated on filming.** He films on his phone, edits elsewhere
and posts things this app never saw. A tick with no video behind it creates
one. "Nothing ready to post" was the app telling him his own work did not
happen, and it must not come back in any form.

**One phase chain: `to_film → filmed → edited → posted`.** It used to branch on
`approval_mode` through `submitted` and `approved`, and nothing in the app
could move a video into either, so videos stopped dead after editing and the
ledger never moved. A brand's approval happens in SideShift and WhatsApp and
the app is never told about it, so it is not modelled as a phase. The
`video_phase` enum keeps all eight values - Postgres cannot drop one, and doing
it the long way rewrites the append-only history.

**Accounts, not handles.** Where a campaign posts is a row with a platform, a
handle, an email and a password, ready from the start (the old warm-up
`status` column stays in the schema and gates nothing). Handles were never
a claim about a document, so they were never really campaign fields - and a
login belongs to one account, not to a campaign: he runs a different account
per platform. Platforms are picked from a list (`KNOWN_PLATFORMS`), because
free text produced a real row called "Instagram & Youtube" that no handle
could describe. `campaign_accounts.posts_per_day` is legacy and unread.

**Angles are optional context, never something to maintain.** Nothing asks him
to create one, there is no angles UI, and hook generation works identically
with none, one or many. Where they exist they are extra context and a family
to rotate.

## Acceptance checks

Run these before declaring anything done.

- Marking a post is one tap. The box turns green and **stays in place**. Rows
  and boxes must never reorder or disappear under the user's thumb.
- A campaign owing one post a day across three platforms shows ONE campaign,
  THREE boxes (one box with three logos, with one box per video), and pays
  rate x 1 - never rate x 3.
- Every box can be ticked with nothing filmed in the app, and the day's owed
  count can always be filled by hand.
- The posted count can never exceed what was actually posted: it counts
  deliverables with a post today, not phase changes.
- A video can get from `to_film` all the way to `posted`, and posting it
  snapshots the rate.
- Hook generation works with no angles, and builds from the campaign's
  "Product & hook ideas" box.
- A campaign typed in with only a name and its videos a day still saves, with
  everything else reading "not saved yet".
- A generated hook is never presented as one he wrote.
- Turn the network off: the app loads, every screen works, every write persists.
- Sign in: rows actually arrive on the server. Check by querying it, not by
  trusting the absence of an error.

## When you are stuck or the spec is silent

Stop and ask. Do not invent a rule, a rate, or a piece of campaign content to
fill a gap. Listing what you could not determine is a correct answer; guessing
is not.
