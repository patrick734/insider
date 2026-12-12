import Link from "next/link";
import { Composer } from "@/components/composer";
import { PostList } from "@/components/post";
import { ChainChip, Empty, Main, PageHeader } from "@/components/page";
import { Rail } from "@/components/rail";
import { Avatar } from "@/components/avatar";
import { KeyTradeRow } from "@/components/key-trade";
import { getMe } from "@/server/auth";
import { feed } from "@/server/queries";
import { keyTrades, liveNow } from "@/server/social";
import { displayName } from "@/lib/format";
import { sql } from "@insider/core";
import type { Post } from "@/lib/types";
import type { KeyTradeItem } from "@/server/social";

export const dynamic = "force-dynamic";

const TABS = [
  ["for-you", "For you"],
  ["following", "Following"],
  ["trades", "Trades"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string; compose?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "for-you") as Tab;
  const me = await getMe();
  const [posts, trades, calls, live, myRoom] = await Promise.all([
    tab === "trades" ? Promise.resolve([] as Post[]) : feed(me?.id ?? null, tab),
    tab === "trades" ? keyTrades(40) : Promise.resolve([] as KeyTradeItem[]),
    tab === "trades" ? feed(me?.id ?? null, "latest").then((p) => p.filter((x) => x.trade)) : Promise.resolve([] as Post[]),
    liveNow(12),
    me ? sql()`select id, title from rooms where host_id = ${me.id} order by id limit 1` : [],
  ]);
  return (
    <>
      <Main>
        <PageHeader title="Home" right={<ChainChip />} tabs={TABS.map(([k, label]) => ({ label, href: k === "for-you" ? "/" : `/?tab=${k}`, selected: k === tab }))} />
        {live.length > 0 && (
          <section aria-label="Live now" className="no-scrollbar flex gap-4 overflow-x-auto border-b border-line px-4 py-3.5 sm:px-5">
            {live.map((u) => (
              <Link key={u.id} href={`/u/${u.handle ?? u.address}/chat`} className="flex w-[64px] flex-none flex-col items-center gap-1.5 text-text hover:text-text" title={u.liveTitle ?? undefined}>
                <span className="relative rounded-full p-[2px] ring-2 ring-white">
                  <Avatar user={u} size={52} />
                  <span className="mono absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm bg-white px-1 text-[8.5px] font-bold text-black">LIVE</span>
                </span>
                <span className="w-full truncate text-center text-[11px] text-soft">{displayName(u)}</span>
              </Link>
            ))}
          </section>
        )}
        {tab !== "trades" && <Composer rooms={myRoom.map((r) => ({ id: String(r.id), title: `Everyone + ${r.title as string}` }))} autoFocus={sp.compose === "1"} />}
        {tab === "trades" ? (
          <TradesFeed trades={trades} calls={calls} />
        ) : posts.length === 0 ? (
          <Empty title={tab === "following" ? "Nothing from people you follow yet" : "No posts yet"}>
            {tab === "following" ? "Follow people from Explore or the Keys page, and their posts show up here." : "Be the first: post above."}
          </Empty>
        ) : (
          <PostList posts={posts} />
        )}
      </Main>
      <Rail />
    </>
  );
}

/** Key trades and coin calls, merged newest first. */
function TradesFeed({ trades, calls }: { trades: KeyTradeItem[]; calls: Post[] }) {
  const items = [
    ...trades.map((t) => ({ at: new Date(t.at).getTime(), key: `k${t.id}`, el: <KeyTradeRow t={t} /> })),
    ...calls.map((p) => ({ at: new Date(p.createdAt).getTime(), key: `p${p.id}`, el: <PostList posts={[p]} /> })),
  ].sort((a, b) => b.at - a.at);
  if (!items.length) return <Empty title="No trades yet">Key buys and sells and coin calls show up here as they happen.</Empty>;
  return (
    <>
      {items.map((i) => (
        <div key={i.key}>{i.el}</div>
      ))}
    </>
  );
}
