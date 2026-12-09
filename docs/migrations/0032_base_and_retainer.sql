-- 0032 - two more kinds of campaign: base UGC and retainer.
--
-- He asked for them: "the only 2 choices are media maxing and Trybe, what
-- about base and what about retainer?"
--
-- Only adds the two values. No campaign changes: every one keeps the kind it
-- has until he picks another.
--
-- Must be applied BEFORE the build that offers them ships: a campaign pushed
-- with a kind the server does not know is refused.
--
-- Re-runnable: both are `if not exists`.

alter type public.campaign_kind add value if not exists 'base';
alter type public.campaign_kind add value if not exists 'retainer';
