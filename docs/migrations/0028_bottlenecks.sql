-- 0028: bottlenecks - what is holding him back, typed at the top of TODAY.
--
-- "Log all my bottle necks that I need to focus on." One line each, his own
-- words. Solving one sets solved_at and takes it off TODAY's list; it is
-- kept, so it can be brought back, and never deleted.
--
-- Per user, owner-only, like every other synced table.
--
-- Re-runnable: the table and index are guarded, the policy is dropped first.

create table if not exists public.bottlenecks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now(),
  solved_at   timestamptz default null,
  updated_at  timestamptz not null default now()
);

create index if not exists bottlenecks_user_id_created_at_idx on public.bottlenecks (user_id, created_at);

alter table public.bottlenecks enable row level security;
drop policy if exists bottlenecks_owner on public.bottlenecks;
create policy bottlenecks_owner on public.bottlenecks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
