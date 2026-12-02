-- 0029: warmup_marks - the ticks on a new account's warm-up checklist.
--
-- "Whenever I create an account it needs to be warmed directly." Each new
-- Instagram, TikTok or Facebook account gets the same dated steps, and a tap
-- on one writes a row here. Only ever added: un-ticking is a row with done
-- false, and the latest row for an account's step is its state. It gates
-- nothing - an account can be posted from on the day it is made.
--
-- Per user, owner-only, like every other synced table.
--
-- Re-runnable: the table and index are guarded, the policy is dropped first.

create table if not exists public.warmup_marks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  account_id  uuid not null references public.campaign_accounts(id) on delete cascade,
  step        text not null check (char_length(step) between 1 and 40),
  done        boolean not null,
  made_at     timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists warmup_marks_account_id_made_at_idx on public.warmup_marks (account_id, made_at);

alter table public.warmup_marks enable row level security;
drop policy if exists warmup_marks_owner on public.warmup_marks;
create policy warmup_marks_owner on public.warmup_marks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
