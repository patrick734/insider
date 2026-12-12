-- Points and tasks (replaces the founder waitlist). A task pays once per period: 'once' for one-time tasks, a UTC day
-- (YYYY-MM-DD) for daily ones. The unique index makes a second payout impossible, however often the check runs.
alter table points_events drop constraint if exists points_events_kind_check;
alter table points_events add constraint points_events_kind_check
  check (kind in ('verified_invite', 'review_hold', 'review_clear', 'perk_granted', 'task'));
alter table points_events add column if not exists task text;
alter table points_events add column if not exists period text;
create unique index if not exists points_events_task_period on points_events (user_id, task, period) where task is not null;

-- "Say hi in a holders chat" looks up a person's own messages.
create index if not exists messages_user on messages (user_id, created_at desc);
