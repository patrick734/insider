"use client";

import { NATIVE } from "@insider/core/chain";
import { TIP_DEFAULT } from "@/lib/config";
import Link from "next/link";
import { useState } from "react";
import { parseEther } from "viem";
import type { Post } from "@/lib/types";
import { ago, compact, displayName, eth, pct, profileHref, usd } from "@/lib/format";
import { txError, useSession } from "@/lib/session";
import { Avatar } from "./avatar";
import { Icon } from "./icons";
import { presenceText } from "./presence";

export function PostList({ posts, compactCards = false }: { posts: Post[]; compactCards?: boolean }) {
  return (
    <>
      {posts.map((p) => (
        <PostCard key={p.id} post={p} compactCards={compactCards} />
      ))}
    </>
  );
}

export function PostCard({ post, compactCards = false }: { post: Post; compactCards?: boolean }) {
  const { me, login, send } = useSession();
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);
  const [reposted, setReposted] = useState(post.reposted);
  const [reposts, setReposts] = useState(post.repostCount);
  const [tipWei, setTipWei] = useState(BigInt(post.tipWei));
  const [saved, setSaved] = useState(post.bookmarked);
  const [busy, setBusy] = useState(false);
  const u = post.user;
  // A strong verified record (10+ trades, 60%+ wins over 30 days) makes the call card.
  const trusted = !!u.record && u.record.trades >= 10 && u.record.winRate >= 0.6;

  const toggle = async (what: "like" | "repost" | "bookmark") => {
    if (!me) return login();
    if (what === "bookmark") setSaved(!saved);
    else if (what === "like") {
      setLiked(!liked);
      setLikes((n) => n + (liked ? -1 : 1));
    } else {
      setReposted(!reposted);
      setReposts((n) => n + (reposted ? -1 : 1));
    }
    await fetch(`/api/posts/${post.id}/${what}`, { method: "POST" }).catch(() => {});
  };

  const tip = async () => {
    if (!me) return login();
    if (u.id === me.id) return;
    const amount = window.prompt(`Tip ${displayName(u)} in ${NATIVE}`, TIP_DEFAULT);
    if (!amount) return;
    setBusy(true);
    try {
      const value = parseEther(amount);
      const hash = await send((w) => w.sendTransaction({ account: w.account!, chain: w.chain, to: u.address as `0x${string}`, value }));
      await fetch("/api/tips", { method: "POST", body: JSON.stringify({ txHash: hash, postId: post.id }) });
      setTipWei((t) => t + value);
    } catch (e) {
      alert(txError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="flex gap-2.5 border-b border-line px-4 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
      <Link href={profileHref(u)} className="flex-none">
        <Avatar user={u} size={compactCards ? 36 : 42} on={u.isOfficial || (!!u.pnlWei && BigInt(u.pnlWei) > 10n ** 18n)} />
      </Link>
      <div className="min-w-0 flex-1">
        {post.pinned && <div className="mb-1 text-[12px] text-muted">Pinned</div>}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 leading-tight">
          <Link href={profileHref(u)} className="text-[15px] font-semibold text-text hover:text-text">
            {displayName(u)}
          </Link>
          {u.isOfficial && <span className="rounded-full bg-parchment px-2 text-[11px] font-semibold text-[#000000]">Official</span>}
          <span className="mono text-xs text-muted">
            {u.handle ? `@${u.handle}` : ""} · {ago(post.createdAt)}
          </span>
          {u.pnlWei && (
            <span title="Profit on trades checked on-chain, last 30 days" className="mono rounded-full border border-white/15 px-2 text-[11px] text-accent-soft">
              PnL {eth(u.pnlWei, { sign: true })} ✓
            </span>
          )}
          {post.room && (
            <span className="mono text-xs text-muted">
              in <Link href={`/rooms/${post.room.slug}`}>holders chat</Link>
            </span>
          )}
        </div>
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-normal text-body">
          <RichText text={post.body} />
        </p>

        {post.media.length > 0 && (
          <div className={`mt-3 grid gap-1 ${post.media.length > 1 ? "grid-cols-2" : ""}`}>
            {post.media.map((src) => (
              <a key={src} href={src} target="_blank" rel="noreferrer" className="block overflow-hidden border border-white/10">
                <img src={src} alt="" loading="lazy" className={`w-full object-cover ${post.media.length > 1 ? "aspect-square" : "max-h-[420px]"}`} />
              </a>
            ))}
          </div>
        )}

        {post.trade && (
          <div className={`panel mt-3 px-3.5 py-3 ${trusted ? "trusted" : ""}`}>
            <div className="flex items-center gap-3 sm:gap-3.5">
              <span className={`flex-none rounded px-2 py-0.5 text-[11.5px] font-semibold ${post.trade.side === "sell" ? "border border-white/40 text-text" : "bg-white text-black"}`}>
                {post.trade.side === "sell" ? "Sold" : "Bought"}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="text-sm font-semibold">
                  {eth(post.trade.amountWei)} of ${post.trade.symbol}
                </b>
                <span className="mono text-[11px] text-muted">
                  entry {usd(post.trade.mcUsd)} MC{post.trade.nowMcUsd ? ` · now ${usd(post.trade.nowMcUsd)}` : ""}
                </span>
              </div>
              {post.trade.changePct !== null && (
                <div className="mono flex flex-col items-end gap-0.5">
                  <b className={`text-[16px] ${post.trade.changePct >= 0 ? "text-accent" : "text-[#8F8F8F]"}`}>{pct(post.trade.changePct)}</b>
                  <span className="inline-flex items-center gap-1 text-[10px] text-dim">
                    {post.trade.nowMcUsd && <span className="dot !h-1.5 !w-1.5" />}
                    {post.trade.nowMcUsd ? "Live since call" : "Since call"}
                  </span>
                </div>
              )}
            </div>
            <div className="mono mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-dim">
              <span>{post.trade.txHash ? "Checked on base ✓" : "Recorded at post time"}</span>
              {u.record && u.record.trades > 0 && (
                <span className={trusted ? "text-accent-soft" : ""}>
                  {Math.round(u.record.winRate * 100)}% win rate · {u.record.trades} calls · 30d
                </span>
              )}
            </div>
          </div>
        )}

        {post.live?.isLive && (
          <Link href={`/rooms/${post.live.slug}`} className="mt-3 flex items-center gap-3 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-3 text-text hover:text-text">
            <span className="mono inline-flex items-center gap-1.5 text-[10.5px] font-bold text-accent">
              <span className="dot" />
              Live
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="truncate font-semibold">
                {post.live.title} · {post.live.liveTitle ?? "live now"}
              </b>
              <span className="mono text-[10.5px] text-muted">
                {presenceText(post.live).text} · {post.live.access === "gated" ? "Holders only" : "Open"}
              </span>
            </span>
            <span className="btn btn-on h-[30px] px-3">Join</span>
          </Link>
        )}

        <div className="mono mt-3 flex max-w-[470px] items-center justify-between text-xs text-muted">
          <Link href={`/p/${post.id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-text" aria-label="Replies">
            <Icon name="reply" size={17} />
            {compact(post.replyCount)}
          </Link>
          <button onClick={() => void toggle("repost")} className={`inline-flex items-center gap-1.5 ${reposted ? "text-accent" : "hover:text-text"}`} aria-pressed={reposted} aria-label="Repost">
            <Icon name="repost" size={17} />
            {compact(reposts)}
          </button>
          <button onClick={() => void toggle("like")} className={`inline-flex items-center gap-1.5 ${liked ? "text-accent" : "hover:text-text"}`} aria-pressed={liked} aria-label="Like">
            <Icon name="like" size={17} />
            {compact(likes)}
          </button>
          <button onClick={() => void tip()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-0.5 hover:bg-white/[0.06] hover:text-text">
            Tip{tipWei > 0n ? ` ${eth(tipWei, { symbol: false })}` : ""}
          </button>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <Icon name="views" size={17} />
            {compact(post.viewCount)}
          </span>
          <button onClick={() => void toggle("bookmark")} className={saved ? "text-accent" : "hover:text-text"} aria-pressed={saved} aria-label={saved ? "Remove bookmark" : "Bookmark"}>
            <Icon name="bookmark" size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Post text with #tags linking to search and @handles linking to profiles. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/([#@][A-Za-z0-9_]{2,32})/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Link key={i} href={p.startsWith("#") ? `/explore?q=${encodeURIComponent(p)}` : `/u/${p.slice(1).toLowerCase()}`} className="font-medium text-text underline decoration-white/30 underline-offset-2 hover:decoration-white">
            {p}
          </Link>
        ) : (
          p
        ),
      )}
    </>
  );
}
