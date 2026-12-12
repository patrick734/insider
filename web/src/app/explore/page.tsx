import Link from "next/link";
import type { Metadata } from "next";
import { Avatar, CoinTile } from "@/components/avatar";
import { Presence } from "@/components/presence";
import { HotChip, Sparkline, heatProps } from "@/components/sparkline";
import { ChainChip, Corners, Empty, Main, PageHeader, Section, Tabs } from "@/components/page";
import { Rail } from "@/components/rail";
import { WatchButton } from "@/components/watch-button";
import { Icon } from "@/components/icons";
import { getMe } from "@/server/auth";
import { coins, postsByIds, topEarners, users } from "@/server/queries";
import { PostList } from "@/components/post";
import { compact, displayName, eth, pct, profileHref } from "@/lib/format";
import { keyMarket } from "@/server/social";
import { sql } from "@insider/core";
import { SITE } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explore" };

const TABS = [
  ["explore", "Explore"],
  ["perps", "Perps"],
  ["preds", "Preds"],
  ["tokens", "Tokens"],
  ["users", "Users"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function Explore({ searchParams }: { searchParams: Promise<{ tab?: string; sort?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "explore") as Tab;
  return (
    <>
      <Main>
        <PageHeader title="Explore" right={<ChainChip />} tabs={TABS.map(([k, label]) => ({ label, href: k === "explore" ? "/explore" : `/explore?tab=${k}`, selected: k === tab }))} />
        <form action="/explore" className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-5 xl:hidden">
          <span className="text-muted">
            <Icon name="search" size={16} />
          </span>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search people, posts, #tags" aria-label="Search" className="mono min-w-0 flex-1 bg-transparent text-xs outline-none" />
        </form>
        {sp.q ? <SearchResults q={sp.q} /> : null}
        {!sp.q && tab === "explore" && <ExploreTab />}
        {!sp.q && tab === "perps" && <ComingSoon what="Perps" line="Trade perpetuals from the feed, with the people you follow earning on the volume they bring." />}
        {!sp.q && tab === "preds" && <ComingSoon what="Predictions" line="Up-or-down rounds and market questions, settled on-chain, right next to the posts." />}
        {!sp.q && tab === "tokens" && <TokensTab />}
        {!sp.q && tab === "users" && <UsersTab sort={sp.sort === "new" ? "new" : sp.sort === "earners" ? "earners" : "top"} />}
      </Main>
      <Rail />
    </>
  );
}

function ComingSoon({ what, line }: { what: string; line: string }) {
  return (
    <div className="p-4 sm:p-5">
      <div className="panel art flex min-h-[260px] flex-col justify-end p-6" style={{ ["--x" as string]: "75%", ["--y" as string]: "25%" }}>
        <Corners />
        <span className="label">Coming soon</span>
        <h2 className="serif mt-2 text-4xl">{what}</h2>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-soft">{line}</p>
      </div>
    </div>
  );
}

async function ExploreTab() {
  const [earners, keys] = await Promise.all([topEarners("7d", 6), keyMarket("trending", 6)]);
  return (
    <>
      <Section label="Top earners · verified PnL · 7d" right={<Link href="/explore?tab=users&sort=earners" className="mono text-[11px]">Leaderboard →</Link>}>
        {earners.length === 0 ? (
          <Empty title="No verified trades yet" />
        ) : (
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 sm:grid sm:grid-cols-3 sm:px-5">
            {earners.map((e) => (
              <Link key={e.id} href={profileHref(e)} className="panel flex w-[160px] flex-none flex-col gap-2 p-3.5 text-text hover:text-text sm:w-auto">
                <span className="mono absolute right-3 top-2.5 text-[11px] text-dim">#{e.rank}</span>
                <span className="flex items-center gap-2.5">
                  <Avatar user={e} size={34} on={e.rank === 1} />
                  <span className="flex min-w-0 flex-col">
                    <b className="truncate font-semibold">{displayName(e)}</b>
                    <span className="mono truncate text-[11px] text-muted">@{e.handle}</span>
                  </span>
                </span>
                <b className="mono text-[22px] text-accent">{eth(e.pnlWei, { sign: true })}</b>
                <span className="mono text-[10.5px] text-muted">
                  {Math.round(e.winRate * 100)}% win rate · {e.trades} trades
                </span>
                <span className="flex items-center justify-between border-t border-white/10 pt-2">
                  <span className="mono text-[11px] text-accent-soft">{e.keySupply ? `${e.keySupply} keys` : "No keys yet"}</span>
                  <span className="btn btn-on h-[26px] px-2.5 text-[10px]">{e.keySupply ? "Buy key" : "View"}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Section>
      <Section label="Trending keys · 24h" right={<Link href="/keys?tab=trending" className="mono text-[11px]">All keys →</Link>}>
        {keys.length === 0 ? (
          <Empty title="No keys open yet" />
        ) : (
          <div className="grid gap-2.5 px-4 sm:grid-cols-2 sm:px-5">
            {keys.map((k) => (
              <Link key={k.address} href={profileHref(k)} className="panel flex items-center gap-3 p-3.5 text-text hover:text-text">
                <Avatar user={k} size={40} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate">{displayName(k)}</b>
                  <span className="mono truncate text-[11px] text-muted">
                    {compact(k.holders)} holders · {k.trades24h} trades today
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <b className="mono text-[13.5px]">{eth(k.priceWei)}</b>
                  <span className="mono text-[10.5px] text-muted">{k.change24h === null ? "new" : pct(k.change24h)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Section>
      <div className="h-6" />
    </>
  );
}

async function TokensTab() {
  const me = await getMe();
  const [list, watched] = await Promise.all([
    coins(),
    me
      ? sql()`select i.coin_address from watchlists w join watchlist_items i on i.watchlist_id = w.id where w.owner_id = ${me.id} and w.room_id is null`
      : Promise.resolve([]),
  ]);
  const watching = new Set(watched.map((r) => r.coin_address as string));
  return (
    <>
      <div className="p-4 sm:p-5">
        <div className="panel art flex items-center justify-between gap-4 p-4" style={{ ["--x" as string]: "85%", ["--y" as string]: "50%" }}>
          <div>
            <span className="label text-[10px]">Launch a coin</span>
            <p className="mt-1 font-bold">Launch a coin straight from your profile.</p>
            <p className="mono mt-1 text-[11px] text-muted">Coming later. For now, launch on Montra and link the coin to your holders chat.</p>
          </div>
          <Link href="/keys" className="btn btn-on flex-none">
            See keys
          </Link>
        </div>
      </div>
      <div className="flex items-center gap-2 px-4 pb-3 sm:px-5">
        <span className="chip chip-on">All</span>
        <span className="chip">Elysium</span>
      </div>
      {list.length === 0 ? (
        <Empty title="No coins linked yet" />
      ) : (
        <div className="divide-line border-t border-line">
          {list.map((c) => (
            <div key={c.address} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <CoinTile symbol={c.symbol} size={38} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="font-semibold">${c.symbol}</b>
                <span className="mono truncate text-[11px] text-muted">
                  {c.name} · {compact(c.holders)} holders
                </span>
              </span>
              <WatchButton coin={c.address} watching={watching.has(c.address)} />
              {c.room ? (
                <Link href={`/rooms/${c.room.slug}`} className="btn btn-off h-[30px] px-3 text-[10px]">
                  {c.room.online > 0 ? `Room · ${c.room.online} online` : "Room"}
                </Link>
              ) : (
                <span className="mono text-[10.5px] text-dim">No room</span>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

async function UsersTab({ sort }: { sort: "top" | "new" | "earners" }) {
  const sub = (
    <Tabs
      stretch
      className="border-b border-line"
      tabs={[
        { label: "Top", href: "/explore?tab=users", selected: sort === "top" },
        { label: "Earners", href: "/explore?tab=users&sort=earners", selected: sort === "earners" },
        { label: "New", href: "/explore?tab=users&sort=new", selected: sort === "new" },
      ]}
    />
  );
  if (sort === "earners") {
    const list = await topEarners("30d", 50);
    return (
      <>
        {sub}
        <p className="mono px-4 pb-2 pt-4 text-[11px] text-muted sm:px-5">Profit on trades checked on-chain, last 30 days.</p>
        <div className="divide-line">
          {list.map((e) => (
            <Link key={e.id} href={profileHref(e)} className="flex items-center gap-3 px-4 py-3 text-text hover:text-text sm:px-5">
              <span className="mono w-6 text-[11px] text-dim">{e.rank}</span>
              <Avatar user={e} size={40} on={e.rank <= 3} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate font-semibold">{displayName(e)}</b>
                <span className="mono truncate text-[11px] text-muted">
                  @{e.handle} · {Math.round(e.winRate * 100)}% win rate
                </span>
              </span>
              <b className="mono text-accent">{eth(e.pnlWei, { sign: true })}</b>
            </Link>
          ))}
        </div>
      </>
    );
  }
  const list = await users(sort === "new" ? "new" : "top");
  return (
    <>
      {sub}
      <p className="mono px-4 pb-2 pt-4 text-[11px] text-muted sm:px-5">{sort === "new" ? `Newest people on ${SITE.name}.` : "People with the most key holders."}</p>
      <div className="divide-line">
        {list.map((u) => (
          <Link key={u.id} href={profileHref(u)} className="flex items-center gap-3 px-4 py-3 text-text hover:text-text sm:px-5">
            <Avatar user={u} size={40} on={u.isOfficial} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="truncate font-semibold">{displayName(u)}</b>
              <span className="mono truncate text-[11px] text-muted">
                @{u.handle} · {compact(u.followers)} followers
              </span>
            </span>
            <span className="mono flex flex-col items-end text-[11px]">
              <b className="text-text">{u.keySupply}</b>
              <span className="text-dim">Keys</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

async function SearchResults({ q }: { q: string }) {
  const clean = q.replace(/[%_]/g, "").trim().slice(0, 40);
  const like = `%${clean.replace(/^[#@]/, "")}%`;
  const me = await getMe();
  const [people, posts] = await Promise.all([
    clean.startsWith("#") ? Promise.resolve([]) : sql()`select id, address, handle, name, avatar_url from users where handle ilike ${like} or name ilike ${like} order by handle limit 12`,
    sql()`select id from posts where deleted_at is null and reply_to_id is null and body ilike ${`%${clean}%`} order by id desc limit 30`,
  ]);
  const found = posts.length ? await postsByIds(posts.map((p) => String(p.id)), me?.id ?? null) : [];
  return (
    <>
      <Section label={`Results for "${clean}"`} />
      {people.map((u) => {
        const user = { id: String(u.id), address: u.address as string, handle: (u.handle as string) ?? null, name: (u.name as string) ?? null, avatarUrl: (u.avatar_url as string) ?? null };
        return (
          <Link key={user.id} href={profileHref(user)} className="flex items-center gap-3 border-t border-line px-4 py-3 text-text hover:text-text sm:px-5">
            <Avatar user={user} size={38} />
            <b>{displayName(user)}</b>
            <span className="mono text-[11px] text-muted">@{user.handle}</span>
          </Link>
        );
      })}
      {found.length > 0 && <PostList posts={found} />}
      {people.length + found.length === 0 && <Empty title="Nothing matched" />}
    </>
  );
}
