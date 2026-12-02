-- 0031 - what kind of campaign it is: media maxing or Trybe.
--
-- He asked for it: "some brands are Trybe, some are media maxing. If they
-- are Trybe there are no accounts to add."
--
-- Every existing campaign is 'media_maxing' (posted on his own accounts),
-- which is what all of them were until now, so nothing changes until he
-- marks one Trybe.
--
-- Must be applied BEFORE the build that writes this column ships: a campaign
-- pushed with a column the server does not have is refused.
--
-- Re-runnable: the enum is guarded, the column is `if not exists`.

do $$
begin
  create type public.campaign_kind as enum ('media_maxing', 'trybe');
exception
  when duplicate_object then null;
end $$;

alter table public.campaigns add column if not exists kind public.campaign_kind not null default 'media_maxing';
