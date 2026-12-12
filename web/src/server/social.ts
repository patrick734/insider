import "server-only";
import { sql } from "@insider/core";
import type { UserLite } from "@/lib/types";
import { priceAt } from "@/lib/curve";
import { USER_COLUMNS, iso, toUser } from "./rows";

/**
 * People-first reads: every person has keys, so the market, the trade stream and the side panels are about people.
 */
const db = () => sql();
const U = () => db().unsafe(USER_COLUMNS);
const PNL_JOIN = () => db().unsafe("left join pnl_stats p on p.user_id = u.id and p.period = '30d'");

// ================================================================ keys market

export type KeyRow = UserLite & {
  supply: number;
  /** Price of the next key, in wei. */
  priceWei: string;
  holders: number;
  vol24hWei: string;
  trades24h: number;
  /** Change in the next-key price over 24h, in percent; null for markets opened in the last day. */
  change24h: number | null;
  openedAt: string;
};

export type KeySort = "top" | "trending" | "new";

/** Everyone whose keys are open, with price, holders, 24h volume and 24h price change. */
export async function keyMarket(sort: KeySort = "top", limit = 50): Promise<KeyRow[]> {
  const order =
    sort === "trending" ? db()`order by vol desc, km.supply desc` : sort === "new" ? db()`order by km.created_at desc` : db()`order by km.supply desc, vol desc`;
  const rows = await db()`
    select ${U()}, km.supply, km.created_at,
      (select count(*) from key_balances kb where kb.subject = km.subject and kb.balance > 0)::int as holders,
      coalesce(t.vol, 0) as vol, coalesce(t.n, 0)::int as n, coalesce(t.net, 0)::int as net
    from key_markets km
    join users u on u.address = km.subject
    ${PNL_JOIN()}
    left join lateral (
      select sum(eth_wei) as vol, count(*) as n, sum(case when is_buy then amount else -amount end) as net
      from key_trades kt where kt.subject = km.subject and kt.block_time > now() - interval '1 day'
    ) t on true
    where km.supply > 0
    ${order}
    limit ${limit}`;
  return rows.map((r) => {
    const supply = Number(r.supply);
    const before = supply - Number(r.net);
    const now = priceAt(BigInt(supply));
    const opened = new Date(r.created_at as string).getTime() > Date.now() - 86_400_000;
    const then = before > 0 ? priceAt(BigInt(before)) : null;
    return {
      ...toUser(r),
      supply,
      priceWei: now.toString(),
      holders: Number(r.holders),
      vol24hWei: String(r.vol),
      trades24h: Number(r.n),
      change24h: !opened && then ? (Number(now - then) / Number(then)) * 100 : null,
      openedAt: iso(r.created_at),
    };
  });
}

// ================================================================ trade stream

export type KeyTradeItem = {
  id: string;
  txHash: string;
  side: "buy" | "sell";
  amount: number;
  ethWei: string;
  supply: number;
  at: string;
  trader: UserLite;
  subject: UserLite;
};

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const anon = (address: string): UserLite => ({ id: "", address, handle: null, name: short(address), avatarUrl: null, isOfficial: false, pnlWei: null });

/** Key buys and sells across everyone, newest first. `before` is an "<block>:<log>" cursor. */
export async function keyTrades(limit = 30, before?: string, subject?: string): Promise<KeyTradeItem[]> {
  const [b, l] = (before ?? "").split(":").map(Number);
  const cursor = Number.isFinite(b) && Number.isFinite(l) && before ? db()`and (kt.block_number, kt.log_index) < (${b}, ${l})` : db()``;
  const only = subject ? db()`and kt.subject = ${subject.toLowerCase()}` : db()``;
  const rows = await db()`
    select kt.tx_hash, kt.log_index, kt.block_number, kt.is_buy, kt.amount, kt.eth_wei, kt.supply, kt.block_time, kt.trader, kt.subject,
      t.id as t_id, t.address as t_address, t.handle as t_handle, t.name as t_name, t.avatar_url as t_avatar, t.is_official as t_official,
      s.id as s_id, s.address as s_address, s.handle as s_handle, s.name as s_name, s.avatar_url as s_avatar, s.is_official as s_official
    from key_trades kt
    left join users t on t.address = kt.trader
    left join users s on s.address = kt.subject
    where true ${only} ${cursor}
    order by kt.block_number desc, kt.log_index desc
    limit ${limit}`;
  return rows.map((r) => ({
    id: `${r.block_number}:${r.log_index}`,
    txHash: r.tx_hash as string,
    side: r.is_buy ? "buy" : "sell",
    amount: Number(r.amount),
    ethWei: String(r.eth_wei),
    supply: Number(r.supply),
    at: iso(r.block_time),
    trader: r.t_id ? { ...toUser(r, "t_"), pnlWei: null } : anon(r.trader as string),
    subject: r.s_id ? { ...toUser(r, "s_"), pnlWei: null } : anon(r.subject as string),
  }));
}

// ================================================================ side panels

export type PulseItem = { kind: "trade"; trade: KeyTradeItem } | { kind: "joined"; user: UserLite; at: string };

/** The live pulse: key trades and people who just joined, merged by time. */
export async function pulse(limit = 8): Promise<PulseItem[]> {
  const [trades, joined] = await Promise.all([
    keyTrades(limit),
    db()`
      select ${U()}, u.onboarded_at from users u ${PNL_JOIN()}
      where u.onboarded_at is not null and u.handle is not null order by u.onboarded_at desc limit ${limit}`,
  ]);
  const items: PulseItem[] = [
    ...trades.map((t) => ({ kind: "trade" as const, trade: t })),
    ...joined.map((r) => ({ kind: "joined" as const, user: toUser(r), at: iso(r.onboarded_at) })),
  ];
  const at = (i: PulseItem) => new Date(i.kind === "trade" ? i.trade.at : i.at).getTime();
  return items.sort((a, b) => at(b) - at(a)).slice(0, limit);
}

/** #tags used most in the last three days, with how many posts used each. */
export async function trendingTags(limit = 5): Promise<{ tag: string; posts: number }[]> {
  const rows = await db()`
    select lower(m[1]) as tag, count(distinct po.id)::int as posts
    from posts po, regexp_matches(po.body, '#([A-Za-z][A-Za-z0-9_]{1,31})', 'g') as m
    where po.deleted_at is null and po.created_at > now() - interval '3 days'
    group by 1 order by 2 desc, 1 limit ${limit}`;
  return rows.map((r) => ({ tag: r.tag as string, posts: Number(r.posts) }));
}

/** People the viewer doesn't follow yet, most-held keys first, then most-followed. */
export async function whoToFollow(viewerId: string | null, limit = 4): Promise<(UserLite & { followers: number; holders: number })[]> {
  const v = viewerId ?? "0";
  const rows = await db()`
    select ${U()},
      (select count(*) from follows f where f.followee_id = u.id)::int as followers,
      (select count(*) from key_balances kb where kb.subject = u.address and kb.balance > 0)::int as holders
    from users u ${PNL_JOIN()}
    where u.handle is not null and u.id <> ${v}
      and not exists (select 1 from follows f where f.follower_id = ${v} and f.followee_id = u.id)
    order by holders desc, followers desc, u.id desc
    limit ${limit}`;
  return rows.map((r) => ({ ...toUser(r), followers: Number(r.followers), holders: Number(r.holders) }));
}

/** People live in their holders chat right now. */
export async function liveNow(limit = 12): Promise<(UserLite & { slug: string; liveTitle: string | null })[]> {
  const rows = await db()`
    select ${U()}, r.slug, r.live_title from rooms r join users u on u.id = r.host_id ${PNL_JOIN()}
    where r.is_live order by r.id desc limit ${limit}`;
  return rows.map((r) => ({ ...toUser(r), slug: r.slug as string, liveTitle: (r.live_title as string) ?? null }));
}

// ================================================================ holders chat

/**
 * A person's holders chat: the first room they host, made on first use. Their key holders (and, if they set one,
 * holders of their coin) get in; there's no separate "create a room" step.
 */
export async function personalRoomSlug(user: { id: string; handle: string | null; name: string | null }): Promise<string> {
  const [have] = await db()`select slug from rooms where host_id = ${user.id} order by id limit 1`;
  if (have) return have.slug as string;
  const base = (user.handle ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32);
  const candidates = [base.length >= 2 ? base : null, `u-${user.id}`].filter((s): s is string => Boolean(s));
  const title = `${(user.name || user.handle || "Holders").slice(0, 48)} · holders`;
  for (const slug of candidates) {
    const made = await db().begin(async (tx) => {
      const [r] = await tx`insert into rooms (host_id, slug, title, access) values (${user.id}, ${slug}, ${title}, 'gated') on conflict (slug) do nothing returning id`;
      if (!r) return null;
      await tx`insert into room_members (room_id, user_id, role) values (${r.id}, ${user.id}, 'host') on conflict do nothing`;
      return slug;
    });
    if (made) return made;
  }
  // Two first visits at once: the other one made it.
  const [again] = await db()`select slug from rooms where host_id = ${user.id} order by id limit 1`;
  if (again) return again.slug as string;
  throw new Error("Couldn't open a holders chat.");
}

// ================================================================ profile lists

export type KeyHolding = UserLite & { balance: number; supply: number; priceWei: string };

/** Who holds a person's keys, biggest first. */
export async function holdersOf(subject: string, limit = 100): Promise<KeyHolding[]> {
  const rows = await db()`
    select kb.holder, kb.balance, km.supply, u.id as u_id, u.address as u_address, u.handle as u_handle, u.name as u_name,
      u.avatar_url as u_avatar, u.is_official as u_official
    from key_balances kb join key_markets km on km.subject = kb.subject left join users u on u.address = kb.holder
    where kb.subject = ${subject.toLowerCase()} and kb.balance > 0 order by kb.balance desc limit ${limit}`;
  return rows.map((r) => ({
    ...(r.u_id ? { ...toUser(r), pnlWei: null } : anon(r.holder as string)),
    balance: Number(r.balance),
    supply: Number(r.supply),
    priceWei: priceAt(BigInt(Number(r.supply))).toString(),
  }));
}

/** Whose keys a person holds, with each key's current price. */
export async function holdingsOf(holder: string, limit = 100): Promise<KeyHolding[]> {
  const rows = await db()`
    select kb.subject, kb.balance, km.supply, u.id as u_id, u.address as u_address, u.handle as u_handle, u.name as u_name,
      u.avatar_url as u_avatar, u.is_official as u_official
    from key_balances kb join key_markets km on km.subject = kb.subject left join users u on u.address = kb.subject
    where kb.holder = ${holder.toLowerCase()} and kb.balance > 0 order by km.supply desc limit ${limit}`;
  return rows.map((r) => ({
    ...(r.u_id ? { ...toUser(r), pnlWei: null } : anon(r.subject as string)),
    balance: Number(r.balance),
    supply: Number(r.supply),
    priceWei: priceAt(BigInt(Number(r.supply))).toString(),
  }));
}
