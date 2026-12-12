import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { KeyTradeRow } from "@/components/key-trade";
import { Corners, Empty, Main, Tabs } from "@/components/page";
import { Rail } from "@/components/rail";
import { PostList } from "@/components/post";
import { ProfileActions } from "@/components/profile-actions";
import { getMe } from "@/server/auth";
import { postsByUser, profile } from "@/server/queries";
import { holdersOf, holdingsOf, keyTrades, type KeyHolding } from "@/server/social";
import { priceAt } from "@/lib/curve";
import { ago, compact, displayName, eth, pct, profileHref, shortAddr, usd } from "@/lib/format";
import type { Post } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const p = await profile((await params).handle, null);
  return p ? { title: displayName(p), description: p.bio ?? undefined } : {};
}

const TABS = [
  ["posts", "Posts"],
  ["calls", "Calls"],
  ["trades", "Key trades"],
  ["holders", "Holders"],
  ["holding", "Holding"],
] as const;

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string; keys?: string }> }) {
  const { handle } = await params;
  const sp = await searchParams;
  const me = await getMe();
  const p = await profile(handle, me?.id ?? null);
  if (!p) notFound();
  const tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "posts";
  const [posts, trades, people] = await Promise.all([
    tab === "posts" || tab === "calls" ? postsByUser(p.id, me?.id ?? null, tab) : Promise.resolve([] as Post[]),
    tab === "trades" ? keyTrades(50, undefined, p.address) : Promise.resolve([]),
    tab === "holders" ? holdersOf(p.address) : tab === "holding" ? holdingsOf(p.address) : Promise.resolve([] as KeyHolding[]),
  ]);
  const base = `/u/${p.handle ?? p.address}`;
  const isMe = me?.id === p.id;
  const canChat = isMe || p.viewerKeys > 0;
  return (
    <>
      <Main>
        <header className="sticky top-[52px] z-20 flex items-center gap-3.5 border-b border-white/10 bg-black/60 px-4 py-2.5 backdrop-blur-md sm:px-5 lg:top-0">
          <Link href="/" aria-label="Back" className="mono text-base text-text">
            ←
          </Link>
          <span className="flex flex-col">
            <b className="text-[17px]">{displayName(p)}</b>
            <span className="mono text-[11px] text-muted">{p.keyHolders} key holders · {p.followers} followers</span>
          </span>
        </header>
        <div className="art relative h-[128px] border-b border-white/15 sm:h-[170px]" style={{ ["--x" as string]: "78%", ["--y" as string]: "30%" }}>
          {p.bannerUrl && <img src={p.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  </div>
        <section className="border-b border-line px-4 pb-4 sm:px-5">
          <div className="-mt-9 flex flex-col gap-3 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <span className="relative z-10 self-start rounded-full border-4 border-black">
              <Avatar user={p} size={88} on />
            </span>
            <ProfileActions profile={p} isMe={isMe} openKeys={sp.keys === "1"} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <b className="text-[22px] font-bold">{displayName(p)}</b>
            {p.isOfficial && <span className="rounded-full bg-parchment px-2 py-0.5 text-[11px] font-semibold text-[#000000]">Official</span>}
            {p.pnl && <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11.5px] text-accent-soft">PnL verified ✓</span>}
          </div>
          <span className="mono text-xs text-muted">
            {p.handle ? `@${p.handle}` : shortAddr(p.address)}
            {p.xHandle && (
              <>
                {" "}
                ·{" "}
                <a href={`https://x.com/${p.xHandle}`} target="_blank" rel="noreferrer">
                  x.com/{p.xHandle}
                </a>
                {p.xFollowers != null && <span className="text-muted"> · {compact(p.xFollowers)} followers on X</span>}
              </>
            )}
          </span>
          {p.bio && <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-body">{p.bio}</p>}
          <span className="mono mt-3 flex flex-wrap gap-x-[18px] gap-y-1 text-xs text-muted">
            <span>
              <b className="text-text">{compact(p.following)}</b> Following
            </span>
            <span>
              <b className="text-text">{compact(p.followers)}</b> Followers
            </span>
          </span>
          {/* Their keys: price, holders, what the viewer holds, and the way into their holders chat. */}
          <div className="panel mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5">
            <Corners />
            <span className="flex flex-col">
              <span className="mono text-[10px] text-muted">Key price</span>
              <b className="mono mt-1 text-[19px]">{p.keySupply > 0 ? eth(priceAt(BigInt(p.keySupply))) : "Not open"}</b>
            </span>
            <span className="flex flex-col">
              <span className="mono text-[10px] text-muted">Holders</span>
              <b className="mono mt-1 text-[19px]">{compact(p.keyHolders)}</b>
            </span>
            <span className="flex flex-col">
              <span className="mono text-[10px] text-muted">Keys out</span>
              <b className="mono mt-1 text-[19px]">{compact(p.keySupply)}</b>
            </span>
            {!isMe && p.viewerKeys > 0 && (
              <span className="flex flex-col">
                <span className="mono text-[10px] text-muted">You hold</span>
                <b className="mono mt-1 text-[19px]">{p.viewerKeys}</b>
              </span>
            )}
            <Link href={`${base}/chat`} className={`btn ml-auto h-10 px-4 ${canChat ? "btn-on" : "btn-off"}`}>
              {canChat ? "Holders chat →" : "Holders chat · key needed"}
            </Link>
          </div>
          {p.pnl && (
            <div className="panel mt-4 grid grid-cols-2 sm:grid-cols-4">
              <Corners />
              {[
                ["PnL · 30d", eth(p.pnl.pnlWei, { sign: true }), "text-accent"],
                ["Win rate", `${Math.round(p.pnl.winRate * 100)}%`, ""],
                ["Trades", String(p.pnl.trades), ""],
                ["Best call", p.pnl.bestCoin ? `$${p.pnl.bestCoin} ${p.pnl.bestPct !== null ? `+${Math.round(p.pnl.bestPct)}%` : ""}` : "—", "text-[15px]"],
              ].map(([k, v, c]) => (
                <div key={k} className="border-l border-t border-white/10 px-3.5 py-3 sm:border-t-0">
                  <span className="mono text-[10px] text-muted">{k}</span>
                  <b className={`mono mt-1.5 block text-lg ${c}`}>{v}</b>
                </div>
              ))}
            </div>
          )}
        </section>
        <Tabs className="border-b border-white/10" tabs={TABS.map(([t, label]) => ({ label, href: t === "posts" ? base : `${base}?tab=${t}`, selected: t === tab }))} />
        {tab === "trades" ? (
          trades.length ? trades.map((t) => <KeyTradeRow key={t.id} t={t} />) : <Empty title="No key trades yet" />
        ) : tab === "holders" || tab === "holding" ? (
          people.length ? (
            people.map((h) => (
              <Link key={h.address} href={h.id ? profileHref(h) : "#"} className="flex items-center gap-3 border-b border-line px-4 py-3 text-text hover:bg-white/[0.03] hover:text-text sm:px-5">
                <Avatar user={h} size={38} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate">{displayName(h)}</b>
                  <span className="mono truncate text-[11px] text-muted">{h.handle ? `@${h.handle}` : shortAddr(h.address)}</span>
                </span>
                <span className="flex flex-col items-end">
                  <b className="mono text-[13px]">
                    {h.balance} key{h.balance === 1 ? "" : "s"}
                  </b>
                  {tab === "holding" && <span className="mono text-[10.5px] text-muted">{eth(h.priceWei)} each</span>}
                </span>
              </Link>
            ))
          ) : (
            <Empty title={tab === "holders" ? "No holders yet" : "Not holding any keys yet"} />
          )
        ) : posts.length ? (
          <>
            {tab === "calls" && <Receipts posts={posts} />}
            <PostList posts={posts} />
          </>
        ) : (
          <Empty title={tab === "calls" ? "No calls yet" : "No posts yet"} />
        )}
      </Main>
      <Rail />
    </>
  );
}

/** Every call at a glance: entry, now, change since the call. Verified PnL in table form. */
function Receipts({ posts }: { posts: Post[] }) {
  const calls = posts.filter((p) => p.trade);
  if (!calls.length) return null;
  const changes = calls.map((c) => c.trade!.changePct).filter((x): x is number => x !== null);
  const avg = changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : null;
  const hits = changes.filter((x) => x > 0).length;
  return (
    <section className="border-b border-line px-4 py-4 sm:px-5">
      <div className="flex items-baseline justify-between">
        <span className="label">Receipts</span>
        <span className="mono text-[11px] text-muted">
          {hits}/{changes.length} in profit{avg !== null ? ` · avg ${pct(avg)}` : ""}
        </span>
      </div>
      <div className="panel mt-2.5 overflow-x-auto">
        <table className="mono w-full text-[12px]">
          <thead>
            <tr className="text-left text-[10px] text-dim">
              <th className="px-3 py-2 font-normal">Call</th>
              <th className="px-3 py-2 font-normal">Entry MC</th>
              <th className="px-3 py-2 font-normal">Now</th>
              <th className="px-3 py-2 text-right font-normal">Since call</th>
              <th className="px-3 py-2 text-right font-normal">When</th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c) => {
              const t = c.trade!;
              return (
                <tr key={c.id} className="border-t border-white/10">
                  <td className="px-3 py-2.5">
                    <span className={t.side === "sell" ? "text-[#8F8F8F]" : "text-accent"}>{t.side === "sell" ? "Sold" : "Bought"}</span> <b className="text-text">${t.symbol}</b>
                  </td>
                  <td className="px-3 py-2.5 text-soft">{usd(t.mcUsd)}</td>
                  <td className="px-3 py-2.5 text-soft">{t.nowMcUsd ? usd(t.nowMcUsd) : "—"}</td>
                  <td className={`px-3 py-2.5 text-right font-bold ${t.changePct !== null && t.changePct < 0 ? "text-[#8F8F8F]" : "text-accent"}`}>{pct(t.changePct)}</td>
                  <td className="px-3 py-2.5 text-right text-dim">{ago(c.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
