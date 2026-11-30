-- 0027: batches - the days he records for in one go, and every number in them.
--
-- He asked for it: "it's Monday and I want my batch to be done by Sunday so I
-- record again Monday, it says do x amount of vids for each campaign and a
-- little tracker for all of them... when I press finished filming it goes to
-- editing and then it's done."
--
-- batches is one row per batch: the days it covers, and ended_at when he ends
-- it early. batch_marks is every number in it, one row per press, only ever
-- added to: 'planned' (how many videos a campaign has in the batch - 0 when he
-- left it out - and any later change to that), 'filmed' and 'edited'. A
-- campaign's figures are the sums, counted when read, never stored. Undo is a
-- further row with the opposite sign naming the press it takes back. Nothing
-- here touches videos, POST or the money.
--
-- Both are per user, owner-only, like every other synced table.
--
-- Re-runnable: the enum, tables and indexes are guarded, the policies are
-- dropped first.

do $$
begin
  create type public.batch_stage as enum ('planned', 'filmed', 'edited');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.batches (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  first_day   date not null,
  last_day    date not null,
  ended_at    timestamptz default null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint batch_days_in_order check (last_day >= first_day)
);

create index if not exists batches_user_id_created_at_idx on public.batches (user_id, created_at);

alter table public.batches enable row level security;
drop policy if exists batches_owner on public.batches;
create policy batches_owner on public.batches for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.batch_marks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  batch_id    uuid not null references public.batches(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  stage       public.batch_stage not null,
  videos      integer not null,
  undoes      uuid default null references public.batch_marks(id) on delete cascade,
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint batch_mark_sign check (
    case
      when undoes is not null then videos < 0
      when stage = 'planned' then true
      else videos > 0
    end
  )
);

create index if not exists batch_marks_batch_id_idx on public.batch_marks (batch_id);
create index if not exists batch_marks_campaign_id_idx on public.batch_marks (campaign_id);

alter table public.batch_marks enable row level security;
drop policy if exists batch_marks_owner on public.batch_marks;
create policy batch_marks_owner on public.batch_marks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
