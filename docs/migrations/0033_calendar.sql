-- 0033: calendar_events, calendar_choices - his own things on the calendar,
-- and how it looks.
--
-- "Make it so people can add their own stuff inside of the planner's
-- calendar, that they can also change colors and customize it more."
--
-- calendar_events: one thing he put on TODAY's calendar himself - a class, a
-- shift, the gym, a dentist - every week on the days he picked, or once on a
-- date. Removing one dates it (removed_at); the row is kept, because a pull
-- never deletes rows on the other device.
--
-- calendar_choices: how he set the calendar up (a session's colour, the hours
-- shown, the first day of the week). Only ever added: the latest row for a
-- name is the choice, and a null value is the usual look.
--
-- Per user, owner-only, like every other synced table.
--
-- Re-runnable: tables and indexes are guarded, the policies are dropped first.

create table if not exists public.calendar_events (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 80),
  color             text not null check (color ~ '^#[0-9a-f]{6}$'),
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

create index if not exists calendar_events_user_id_idx on public.calendar_events (user_id);

create table if not exists public.calendar_choices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  value       text default null check (char_length(value) between 1 and 40),
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists calendar_choices_user_id_made_at_idx on public.calendar_choices (user_id, made_at);

alter table public.calendar_events enable row level security;
drop policy if exists calendar_events_owner on public.calendar_events;
create policy calendar_events_owner on public.calendar_events for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.calendar_choices enable row level security;
drop policy if exists calendar_choices_owner on public.calendar_choices;
create policy calendar_choices_owner on public.calendar_choices for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
