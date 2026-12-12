import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "@insider/core";
import { pinnedPostId } from "./x";

/**
 * Points: a public record of what people have done on insider, ranked on a leaderboard. Every point comes from a row
 * in points_events written here on the server after checking the database, never from numbers a browser sends.
 * Points aren't a token and have no cash value.
 */

export const PROJECT_X_HANDLE = process.env.NEXT_PUBLIC_PROJECT_X_HANDLE || "inderdotfam";
/** Anti-sybil rules for X tasks: X account at least 90 days old, a small follower floor. */
export const MIN_X_ACCOUNT_DAYS = 90;
export const MIN_X_FOLLOWERS = 30;

/**
 * Without the X API, follow, like and repost can't be checked, so they count once the person has tapped the button
 * and this long has passed (they're taken on trust). Reply and quote are always checked: the person pastes the link.
 */
export const TRUST_DELAY_MS = 15_000;

/** An invite pays once the friend has linked X and finished this many one-time tasks. */
export const INVITE_POINTS = 100;
export const INVITE_AFTER_TASKS = 3;
/** Most invites one person can be credited for per day. */
export const MAX_INVITES_PER_DAY = 50;

/**
 * Groups: "x" pays once (link and follow); "post" pays once per pinned post, so pinning a new post starts a new round;
 * "app" pays once; "daily" pays once a UTC day. "app" and "daily" are hidden from the page: people just climb the board
 * when they do them.
 */
export type TaskGroup = "x" | "post" | "app" | "daily";
export type TaskAction = "link-x" | "follow-x" | "like" | "reply" | "repost" | "quote";

export const TASKS = [
  { id: "link_x", group: "x", title: "Link your X account", detail: "One insider account per X profile.", points: 50, action: "link-x" },
  { id: "follow_x", group: "x", title: `Follow @${PROJECT_X_HANDLE}`, detail: "Follow us on X.", points: 50, action: "follow-x" },
  { id: "like_post", group: "post", title: "Like the pinned post", detail: "Tap the heart.", points: 20, action: "like" },
  { id: "reply_post", group: "post", title: "Reply to the pinned post", detail: "Reply, then paste the link to your reply.", points: 30, action: "reply" },
  { id: "repost_post", group: "post", title: "Repost the pinned post", detail: "Share it with your followers.", points: 30, action: "repost" },
  { id: "quote_post", group: "post", title: "Quote the pinned post", detail: "Quote it, then paste the link to your post.", points: 50, action: "quote" },
  { id: "profile", group: "app", title: "Finish your profile", detail: "", points: 30 },
  { id: "first_post", group: "app", title: "Write your first post", detail: "", points: 30 },
  { id: "follow_5", group: "app", title: "Follow 5 people", detail: "", points: 30 },
  { id: "buy_key", group: "app", title: "Buy your first key", detail: "", points: 100 },
  { id: "first_holder", group: "app", title: "Get your first holder", detail: "", points: 100 },
  { id: "say_hi", group: "app", title: "Say hi in a holders chat", detail: "", points: 30 },
  { id: "first_swap", group: "app", title: "Make your first coin trade", detail: "", points: 50 },
  { id: "daily_post", group: "daily", title: "Post today", detail: "Any post or reply on insider.", points: 10, href: "/" },
  { id: "daily_key", group: "daily", title: "Trade a key today", detail: "Buy or sell any key.", points: 20, href: "/keys" },
] as const satisfies readonly { id: string; group: TaskGroup; title: string; detail: string; points: number; href?: string; action?: TaskAction }[];

export type TaskId = (typeof TASKS)[number]["id"];
/** What the page shows: only the X tasks. In-app and daily tasks pay without being listed. */
export const VISIBLE_TASKS = TASKS.filter((t) => t.group === "x" || t.group === "post");

const db = () => sql();

const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);
/** The payout period: a UTC day, the pinned post's id, or once ever. */
const periodOf = (t: { group: TaskGroup }, postId: string | null) => (t.group === "daily" ? utcDay() : t.group === "post" ? `post:${postId}` : "once");

export const ipHash = (ip: string | null) => (ip ? createHash("sha256").update(`ip:${ip}:${process.env.SESSION_SECRET ?? ""}`).digest("hex").slice(0, 24) : null);

/** The member's invite code (made on first use). */
export async function codeFor(userId: string): Promise<string> {
  const [have] = await db()`select code from referral_codes where user_id = ${userId}`;
  if (have) return have.code as string;
  for (let i = 0; i < 5; i++) {
    const code = randomBytes(6).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 7);
    if (code.length < 6) continue;
    const [r] = await db()`insert into referral_codes (code, user_id) values (${code}, ${userId}) on conflict do nothing returning code`;
    if (r) return r.code as string;
  }
  throw new Error("Couldn't make an invite code");
}

/** A brand-new account that arrived through an invite link: remember who invited them. It pays later (see creditInvite). */
export async function recordInvite(userId: string, refCode: string | null, ip: string | null): Promise<void> {
  await db()`update users set signup_ip_hash = coalesce(signup_ip_hash, ${ipHash(ip)}) where id = ${userId}`;
  if (!refCode || !/^[a-z0-9]{6,12}$/.test(refCode)) return;
  const [c] = await db()`select user_id from referral_codes where code = ${refCode} and active`;
  if (!c || String(c.user_id) === userId) return;
  await db()`update users set invited_by = coalesce(invited_by, ${c.user_id}) where id = ${userId}`;
  await db()`insert into referrals (referrer_id, invitee_id, code) values (${c.user_id}, ${userId}, ${refCode}) on conflict (invitee_id) do nothing`;
}

/** Which tasks this person has done, checked against the database (for daily tasks: done today, UTC). */
async function taskState(userId: string, postId: string | null): Promise<Record<TaskId, boolean>> {
  const now = new Date();
  // Tapped (not checkable without the X API) at least TRUST_DELAY_MS ago.
  const tappedBy = now.getTime() - TRUST_DELAY_MS;
  const pid = postId ?? "";
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [r] = await db()`
    select
      (u.x_user_id is not null) as link_x,
      (u.follow_state = 'verified' or coalesce((u.x_tasks -> '_' ->> 'follow_at')::bigint <= ${tappedBy}, false)) as follow_x,
      (coalesce(u.name, '') <> '' and u.avatar_url is not null and coalesce(u.bio, '') <> '') as profile,
      exists (select 1 from posts p where p.user_id = u.id and p.deleted_at is null) as first_post,
      ((select count(*) from follows f where f.follower_id = u.id) >= 5) as follow_5,
      exists (select 1 from key_trades t where t.trader = u.address and t.is_buy) as buy_key,
      exists (select 1 from key_balances b where b.subject = u.address and b.holder <> u.address and b.balance > 0) as first_holder,
      exists (select 1 from messages m join rooms r on r.id = m.room_id
              where m.user_id = u.id and m.kind = 'text' and m.deleted_at is null and r.host_id <> u.id) as say_hi,
      exists (select 1 from swaps s where s.user_id = u.id and s.status = 'confirmed') as first_swap,
      exists (select 1 from posts p where p.user_id = u.id and p.deleted_at is null and p.created_at >= ${dayStart}) as daily_post,
      exists (select 1 from key_trades t where t.trader = u.address and t.block_time >= ${dayStart}) as daily_key,
      (coalesce((u.x_tasks -> ${pid} ->> 'like')::boolean, false) or coalesce((u.x_tasks -> ${pid} ->> 'like_at')::bigint <= ${tappedBy}, false)) as like_post,
      coalesce((u.x_tasks -> ${pid} ->> 'reply')::boolean, false) as reply_post,
      (coalesce((u.x_tasks -> ${pid} ->> 'repost')::boolean, false) or coalesce((u.x_tasks -> ${pid} ->> 'repost_at')::bigint <= ${tappedBy}, false)) as repost_post,
      coalesce((u.x_tasks -> ${pid} ->> 'quote')::boolean, false) as quote_post
    from users u where u.id = ${userId}`;
  return Object.fromEntries(TASKS.map((t) => [t.id, Boolean(r?.[t.id])])) as Record<TaskId, boolean>;
}

/**
 * Pay every task that's done and not yet paid for this period (the unique index makes repeats a no-op), then pay the
 * inviter if this person has now earned it. Safe to call on every visit.
 */
export async function syncTasks(userId: string): Promise<void> {
  const postId = await pinnedPostId(PROJECT_X_HANDLE);
  const state = await taskState(userId, postId);
  for (const t of TASKS) {
    if (!state[t.id] || (t.group === "post" && !postId)) continue;
    await db()`
      insert into points_events (user_id, kind, points, task, period)
      values (${userId}, 'task', ${t.points}, ${t.id}, ${periodOf(t, postId)})
      on conflict (user_id, task, period) where task is not null do nothing`;
  }
  await creditInvite(userId);
}

/**
 * Pay the inviter once their friend has linked X and finished INVITE_AFTER_TASKS one-time tasks, unless it looks like a
 * self-invite (same network as the inviter) or the inviter hit the daily cap.
 */
async function creditInvite(inviteeId: string): Promise<void> {
  const starters = TASKS.filter((t) => t.group !== "daily").map((t) => t.id as string);
  const [s] = await db()`
    select count(*)::int as n, bool_or(task = 'link_x') as x from points_events
    where user_id = ${inviteeId} and kind = 'task' and task = any(${starters})`;
  if (!s?.x || Number(s.n) < INVITE_AFTER_TASKS) return;
  await db().begin(async (tx) => {
    const [ref] = await tx`
      select r.id, r.referrer_id, ru.signup_ip_hash as referrer_ip, iu.signup_ip_hash as invitee_ip
      from referrals r join users ru on ru.id = r.referrer_id join users iu on iu.id = r.invitee_id
      where r.invitee_id = ${inviteeId} and r.state = 'signed_up' for update of r`;
    if (!ref) return;
    const sameIp = ref.referrer_ip && ref.invitee_ip && ref.referrer_ip === ref.invitee_ip;
    const [{ today }] = await tx`select count(*)::int as today from referrals where referrer_id = ${ref.referrer_id} and state = 'verified' and verified_at > now() - interval '1 day'`;
    if (sameIp || Number(today) >= MAX_INVITES_PER_DAY) {
      await tx`update referrals set state = 'rejected', note = ${sameIp ? "same network as inviter" : "daily cap"} where id = ${ref.id}`;
      return;
    }
    await tx`update referrals set state = 'verified', verified_at = now() where id = ${ref.id}`;
    await tx`insert into points_events (user_id, kind, points, ref_id) values (${ref.referrer_id}, 'verified_invite', ${INVITE_POINTS}, ${ref.id})`;
  });
}

export type LeaderRow = { rank: number; id: string; handle: string | null; name: string | null; address: string; avatarUrl: string | null; xHandle: string | null; points: number };

/** Everyone with points, most first (ties: whoever got there first). */
export async function leaderboard(limit = 50): Promise<LeaderRow[]> {
  const rows = await db()`
    select u.id, u.handle, u.name, u.address, u.avatar_url, u.x_handle, sum(e.points)::int as points
    from points_events e join users u on u.id = e.user_id
    group by u.id having sum(e.points) > 0
    order by points desc, max(e.created_at) asc limit ${limit}`;
  return rows.map((r, i) => ({
    rank: i + 1,
    id: String(r.id),
    handle: (r.handle as string) ?? null,
    name: (r.name as string) ?? null,
    address: r.address as string,
    avatarUrl: (r.avatar_url as string) ?? null,
    xHandle: (r.x_handle as string) ?? null,
    points: Number(r.points),
  }));
}

export type PointsMe = {
  points: number;
  rank: number | null;
  code: string;
  xHandle: string | null;
  followState: "none" | "pending" | "verified";
  /** Task ids paid for their current period (one-time: ever; pinned post: this post; daily: today). */
  done: string[];
  /** The pinned post the X tasks are about (null until there is one). */
  postId: string | null;
  invitesPaid: number;
  invitesWaiting: number;
};

export async function pointsMe(userId: string): Promise<PointsMe> {
  const code = await codeFor(userId);
  const [u] = await db()`
    select u.x_handle, u.follow_state,
      (select coalesce(sum(points), 0) from points_events e where e.user_id = u.id)::int as points,
      (select count(*) from referrals r where r.referrer_id = u.id and r.state = 'verified')::int as paid,
      (select count(*) from referrals r where r.referrer_id = u.id and r.state = 'signed_up')::int as waiting
    from users u where u.id = ${userId}`;
  const postId = await pinnedPostId(PROJECT_X_HANDLE);
  const paid = await db()`select task from points_events where user_id = ${userId} and task is not null and (period = 'once' or period = ${utcDay()} or period = ${`post:${postId}`})`;
  let rank: number | null = null;
  if (Number(u?.points ?? 0) > 0) {
    const [r] = await db()`select count(*)::int + 1 as rank from (select user_id, sum(points) as p from points_events group by user_id) s where s.p > ${Number(u.points)}`;
    rank = Number(r.rank);
  }
  return {
    points: Number(u?.points ?? 0),
    rank,
    code,
    xHandle: (u?.x_handle as string) ?? null,
    followState: (u?.follow_state as PointsMe["followState"]) ?? "none",
    done: paid.map((p) => p.task as string),
    postId,
    invitesPaid: Number(u?.paid ?? 0),
    invitesWaiting: Number(u?.waiting ?? 0),
  };
}
