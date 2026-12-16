-- 0034: pausing a student's access.
--
-- He wanted to be able to "pause access to someone - student if he's ghosting
-- me... just pause but not delete his data or anything". A pause is a row per
-- student with the time it started and, once he turns them back on, the time
-- it ended: nothing of theirs is touched, and what happened stays on record.
--
-- Two halves. The planner is local-first, so the student's own app has to show
-- the paused page (src/sync/access.ts, src/components/Paused.tsx), and it asks
-- access_paused() to know. The half that is a lock is here: while a pause is
-- open every table of theirs refuses them, reads and writes, whatever app or
-- version is asking. The Edge Functions refuse them too (requireUser in
-- supabase/functions/_shared/claude.ts).
--
-- The refusal RAISES (PT403) instead of quietly matching no rows, on purpose:
--   * a read that quietly answered nothing would move the device's sync cursor
--     past changes it never saw;
--   * a delete that quietly matched nothing would look done, and drop out of
--     the device's queue;
--   * PT403 is not one of the codes the sync treats as "refused for good"
--     (PERMANENT_CODES in src/sync/supabaseTarget.ts), so an older copy of the
--     app takes a pause for an outage: every change waits in the queue at no
--     cost and goes up when the pause ends. Nothing is lost.
--
-- Server-only, like 0015, 0021 and 0026, so it is not in schema.sql: RLS on
-- with no policies and no grants, read and written by the `coach` Edge
-- Function with the service role, for the owner only, and only ever about an
-- account that came in through an invite link.
--
-- A NEW TABLE the app syncs needs the same policy: call
--   select public.lock_when_paused('the_table');
-- in its own migration. src/data/accessPauses.sql.test.ts fails until it has.
--
-- Re-runnable.

create table if not exists public.access_pauses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  paused_by  uuid references auth.users (id) on delete set null,
  paused_at  timestamptz not null default now(),
  -- Null while the pause is on.
  resumed_at timestamptz
);

-- At most one pause open at a time.
create unique index if not exists access_pauses_one_open
  on public.access_pauses (user_id) where resumed_at is null;

alter table public.access_pauses enable row level security;
revoke all on public.access_pauses from anon, authenticated;
grant select, insert, update on public.access_pauses to service_role;

-- Whether the caller's own access is paused. What the app asks.
create or replace function public.access_paused()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.access_pauses p
    where p.user_id = (select auth.uid()) and p.resumed_at is null
  );
$$;

-- The same question for the policies below: true, or the refusal.
create or replace function public.access_open()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.access_paused() then
    raise exception 'Your access is paused.' using errcode = 'PT403';
  end if;
  return true;
end;
$$;

revoke all on function public.access_paused() from public, anon;
revoke all on function public.access_open() from public, anon;
grant execute on function public.access_paused() to authenticated, service_role;
grant execute on function public.access_open() to authenticated, service_role;

-- Restrictive: on top of "your own rows", never instead of it.
create or replace function public.lock_when_paused(p_table text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if to_regclass(format('public.%I', p_table)) is null then
    return;
  end if;
  if exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = p_table and policyname = p_table || '_not_paused'
  ) then
    return;
  end if;
  execute format(
    'create policy %I on public.%I as restrictive for all to authenticated
       using ((select public.access_open()))
       with check ((select public.access_open()))', p_table || '_not_paused', p_table);
end;
$$;

revoke all on function public.lock_when_paused(text) from public, anon, authenticated;

select public.lock_when_paused(t) from unnest(array[
  'campaigns','campaign_accounts','campaign_documents','campaign_fields','campaign_angles','campaign_hooks',
  'campaign_rules','videos','video_posts','phase_events','work_sessions','warmup_events','bonus_tiers',
  'bonus_claims','earnings_events','campaign_payouts','side_income','plan_blocks','trybe_videos','ideate_notes',
  'coach_notes','batches','batch_marks','bottlenecks','warmup_marks','calendar_events','calendar_choices',
  'time_estimates','user_settings',
  -- Server-only, but a signed-in browser can read its own row's last four.
  'user_ai_keys'
]) as t;
