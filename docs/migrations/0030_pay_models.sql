-- 0030 - how a campaign pays: Base, CPM, % of ad spend, % of GMV, Base + CPM.
--
-- He asked for it: "put new ways to get paid inside of the planner. There is
-- Base, CPM, % of ad spend or % of GMV, Base + CPM."
--
-- Every existing campaign is 'base' (pay_per_video_cents for every video),
-- which is how all of them were paid until now, so nothing changes until he
-- picks another kind. cpm_cents and share_bps start empty: "not saved yet".
--
-- Must be applied BEFORE the build that writes these columns ships: a
-- campaign pushed with a column the server does not have is refused.
--
-- Re-runnable: the enum is guarded, each column is `if not exists` with its
-- check inside the same clause.

do $$
begin
  create type public.pay_model as enum ('base', 'cpm', 'ad_spend', 'gmv', 'base_cpm');
exception
  when duplicate_object then null;
end $$;

alter table public.campaigns add column if not exists pay_model public.pay_model not null default 'base';
alter table public.campaigns add column if not exists cpm_cents integer default null check (cpm_cents is null or cpm_cents >= 0);
alter table public.campaigns add column if not exists share_bps integer default null check (share_bps is null or (share_bps >= 0 and share_bps <= 10000));
