import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar, CoinTile } from "@/components/avatar";
import { Presence } from "@/components/presence";
import { Corners, Empty, Main, Tabs } from "@/components/page";
import { Rail } from "@/components/rail";
import { PostList } from "@/components/post";
import { ProfileActions } from "@/components/profile-actions";
import { getMe } from "@/server/auth";
import { postsByUser, profile } from "@/server/queries";
import { ago, compact, displayName, eth, pct, shortAddr, usd } from "@/lib/format";
import type { Post } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const p = await profile((await params).handle, null);
  return p ? { title: displayName(p), description: p.bio ?? undefined } : {};
}

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { handle } = await params;
  const me = await getMe();
  const p = await profile(handle, me?.id ?? null);
  if (!p) notFound();
  const want = (await searchParams).tab;
  const tab = (["posts", "calls", "rooms"] as const).find((t) => t === want) ?? "posts";
  const posts = tab === "rooms" ? [] : await postsByUser(p.id, me?.id ?? null, tab);
  const base = `/u/${p.handle ?? p.address}`;
  const isMe = me?.id === p.id;
  const mainRoom = p.rooms[0];
  return (
    <>
      <Main>
        <header className="sticky top-[52px] z-20 flex items-center gap-3.5 border-b border-white/10 bg-black/60 px-4 py-2.5 backdrop-blur-md sm:px-5 lg:top-0">
          <Link href="/" aria-label="Back" className="mono text-base text-text">
            ←
          </Link>
          <span className="flex flex-col">
            <b className="text-[17px]">{displayName(p)}</b>
            <span className="mono text-[11px] text-muted">{p.keyHolders} key holders</span>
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
            <ProfileActions profile={p} isMe={isMe} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <b className="text-[22px] font-bold">{displayName(p)}</b>
            {p.isOfficial && <span className="rounded-full bg-parchment px-2 py-0.5 text-[11px] font-semibold text-[#17130b]">Official</span>}
            {p.pnl && <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11.5px] text-accent-soft">PnL verified ✓</span>}
          </div>
          <span className="mono text-xs text-muted">
            {p.handle ? `@${p.handle}` : shortAddr(p.address)}
            {mainRoom && (
              <>
                {" "}
                · host of the <Link href={`/rooms/${mainRoom.slug}`}>{mainRoom.title}</Link>
              </>
            )}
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
          {/* Key holders lead: they're the people paying to be in this person's room. */}
          <div className="mt-3.5 flex flex-wrap items-end gap-x-6 gap-y-2">
            <span className="flex items-baseline gap-2">
              <b className="serif text-[28px] leading-none text-parchment">{compact(p.keyHolders)}</b>
              <span className="text-[13px] text-soft">key holders</span>
            </span>
            <span className="mono flex flex-wrap gap-x-[18px] gap-y-1 pb-0.5 text-xs text-muted">
              <span>
                <b className="text-text">{compact(p.followers)}</b> Followers
              </span>
              <span>
                <b className="text-text">{compact(p.following)}</b> Following
              </span>
              <span>
                <b className="text-text">{p.rooms.length}</b> Rooms
              </span>
            </span>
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
        <Tabs
          className="border-b border-white/10"
          tabs={[
            { label: "Posts", href: base, selected: tab === "posts" },
            { label: "Calls", href: `${base}?tab=calls`, selected: tab === "calls" },
            { label: "Rooms", href: `${base}?tab=rooms`, selected: tab === "rooms" },
          ]}
        />
        {tab === "rooms" ? (
          p.rooms.length ? (
            <div className="divide-line">
              {p.rooms.map((r) => (
                <Link key={r.id} href={`/rooms/${r.slug}`} className="flex items-center gap-3 px-4 py-3.5 text-text hover:text-text sm:px-5">
                  <CoinTile symbol={r.coinSymbol ?? r.slug} size={42} on={r.isLive} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b>{r.title}</b>
                    <span className="mono text-[11px] text-muted">{r.access === "gated" ? "Holders only" : "Open"}</span>
                  </span>
                  <Presence room={r} className="text-[11px]" />
                </Link>
              ))}
            </div>
          ) : (
            <Empty title="No rooms yet" />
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
                    <span className={t.side === "sell" ? "text-[#ff8cc3]" : "text-accent"}>{t.side === "sell" ? "Sold" : "Bought"}</span> <b className="text-text">${t.symbol}</b>
                  </td>
                  <td className="px-3 py-2.5 text-soft">{usd(t.mcUsd)}</td>
                  <td className="px-3 py-2.5 text-soft">{t.nowMcUsd ? usd(t.nowMcUsd) : "—"}</td>
                  <td className={`px-3 py-2.5 text-right font-bold ${t.changePct !== null && t.changePct < 0 ? "text-[#ff6fb4]" : "text-accent"}`}>{pct(t.changePct)}</td>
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
