-- X tasks on the project's pinned post (like, reply, repost, quote), as last checked through the X API, keyed by post id:
-- { "<post id>": { "like": true, "reply": false, ... } }. A new pinned post starts a fresh round.
alter table users add column if not exists x_tasks jsonb not null default '{}'::jsonb;
