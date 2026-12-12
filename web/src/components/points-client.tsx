"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { PRIVY_APP_ID } from "@/lib/config";
import { CopyButton } from "./copy-button";

export type TaskView = { id: string; group: "x" | "post" | "daily"; title: string; detail: string; points: number; href?: string; action?: "link-x" | "follow-x" | "like" | "reply" | "repost" | "quote" };
export type PointsView = {
  points: number;
  rank: number | null;
  code: string;
  xHandle: string | null;
  followState: "none" | "pending" | "verified";
  done: string[];
  postId: string | null;
  invitesPaid: number;
  invitesWaiting: number;
};

/** Your tasks (with what's done), the buttons that do them, and your invite link. */
export function PointsClient({
  initial,
  tasks,
  projectX,
  siteUrl,
  invitePoints,
  inviteAfter,
}: {
  initial: PointsView | null;
  tasks: TaskView[];
  projectX: string;
  siteUrl: string;
  invitePoints: number;
  inviteAfter: number;
}) {
  const { me, login, x, signingIn } = useSession();
  const router = useRouter();
  const [p, setP] = useState<PointsView | null>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tapped, setTapped] = useState<Set<string>>(new Set());
  const [links, setLinks] = useState<Record<string, string>>({});
  const done = new Set(p?.done ?? []);

  const call = async (key: string, path: string, body?: unknown) => {
    setBusy(key);
    setMsg(null);
    const r = await fetch(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return setMsg(j.error ?? "Something went wrong.");
    const before = p?.points ?? 0;
    setP(j);
    setMsg(j.message ?? (j.points > before ? `+${j.points - before} points` : "Nothing new yet. Finish a task, then check again."));
    router.refresh();
  };
  const recordX = async () => call("link_x", "/api/points/x", PRIVY_APP_ID ? await x.getTokens() : {});
  const postId = p?.postId ?? null;
  const postUrl = postId ? `https://x.com/${projectX}/status/${postId}` : null;
  // Follow, like, repost: tell the server about the tap. Without the X API they count a few seconds later, so check
  // back automatically; with it, "Check my tasks" asks X.
  const tap = async (task: "follow" | "like" | "repost") => {
    if (!p?.xHandle) return setMsg("Link your X account first.");
    const r = await fetch("/api/points/x-tap", { method: "POST", body: JSON.stringify({ task }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(j.error ?? "Something went wrong.");
    setTapped((s) => new Set(s).add(task));
    if (j.checkAfterMs > 0) {
      setMsg("Do it on X, then come back. Counting in a few seconds…");
      setTimeout(() => void call("sync", "/api/points/sync"), j.checkAfterMs + 1500);
    } else setMsg("Done on X? Tap Check my tasks.");
  };
  const onX = (href: string, label: string, task?: "follow" | "like" | "repost") => (
    <a href={href} target="_blank" rel="noreferrer" onClick={task ? () => void tap(task) : undefined} className="btn btn-off h-8 px-3 text-[10.5px]">
      {tapped.has(task ?? "") ? "Again" : label} ↗
    </a>
  );
  // Reply, quote: paste the link to your post; the server checks it's yours and points at the pinned post.
  const proof = (task: "reply" | "quote") => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void call(`proof_${task}`, "/api/points/x-proof", { task, url: links[task] ?? "" });
      }}
      className="mt-2 flex max-w-sm gap-1.5"
    >
      <input
        value={links[task] ?? ""}
        onChange={(e) => setLinks((l) => ({ ...l, [task]: e.target.value }))}
        placeholder={`Paste the link to your ${task}`}
        aria-label={`Link to your ${task}`}
        className="input mono h-8 min-w-0 flex-1 text-[11px]"
      />
      <button disabled={!!busy || !(links[task] ?? "").trim()} className="btn btn-on h-8 px-3 text-[10.5px]">
        {busy === `proof_${task}` ? "Checking…" : "Verify"}
      </button>
    </form>
  );

  const actionFor = (t: TaskView) => {
    if (!me) return null;
    if (t.action === "link-x")
      return x.username ? (
        <button disabled={!!busy} onClick={() => void recordX()} className="btn btn-on h-8 px-3 text-[10.5px]">
          {busy === "link_x" ? "Checking…" : `Confirm @${x.username}`}
        </button>
      ) : (
        <button onClick={x.link} className="btn btn-on h-8 px-3 text-[10.5px]">
          Link X
        </button>
      );
    if (t.action === "follow-x") return onX(`https://x.com/intent/follow?screen_name=${projectX}`, "Follow", "follow");
    if (t.group === "post" && !postId) return <span className="mono text-[10.5px] text-dim">Soon</span>;
    if (t.action === "like") return onX(`https://x.com/intent/like?tweet_id=${postId}`, "Like", "like");
    if (t.action === "reply") return onX(`https://x.com/intent/tweet?in_reply_to=${postId}`, "Reply");
    if (t.action === "repost") return onX(`https://x.com/intent/retweet?tweet_id=${postId}`, "Repost", "repost");
    if (t.action === "quote") return onX(`https://x.com/intent/tweet?url=${encodeURIComponent(postUrl ?? "")}`, "Quote");
    if (t.href)
      return (
        <Link href={t.href} className="btn btn-off h-8 px-3 text-[10.5px]">
          Go
        </Link>
      );
    return null;
  };

  const group = (...g: TaskView["group"][]) => tasks.filter((t) => g.includes(t.group));
  const list = (items: TaskView[]) => (
    <ol className="border-t border-line">
      {items.map((t) => {
        const ok = done.has(t.id);
        return (
          <li key={t.id} className="flex items-center gap-3.5 border-b border-line px-4 py-3.5 sm:px-5">
            <span aria-hidden className={`grid h-6 w-6 flex-none place-items-center rounded-full text-[11px] font-bold ${ok ? "bg-text text-black" : "border border-white/25"}`}>
              {ok ? "✓" : ""}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className={`text-[14.5px] ${ok ? "text-muted line-through decoration-white/30" : ""}`}>{t.title}</b>
              <span className="text-[12.5px] text-muted">{t.detail}</span>
              {!ok && me && <span className="mt-2 flex sm:hidden">{actionFor(t)}</span>}
              {!ok && me && postId && (t.action === "reply" || t.action === "quote") && proof(t.action)}
            </span>
            <span className={`mono w-14 flex-none text-right text-[12px] ${ok ? "text-dim" : "text-text"}`}>+{t.points}</span>
            <span className="hidden w-[150px] flex-none justify-end sm:flex">{ok ? <span className="mono text-[10.5px] text-dim">Done</span> : actionFor(t)}</span>
          </li>
        );
      })}
    </ol>
  );
  const link = p ? `${siteUrl}/s/${p.code}` : "";
  const shareText = `I'm on @${projectX}: SocialFi on Elysium. Every profile has a key, every key opens a holders chat.`;
  const xTasks = group("x", "post");
  const xDone = xTasks.filter((t) => done.has(t.id)).length;
  // One check for everything: with X linked it also checks X (follow and the pinned post); otherwise just this site.
  const check = () => (p?.xHandle ? call("sync", "/api/points/verify-x") : call("sync", "/api/points/sync"));

  return (
    <>
      {!me ? (
        <div className="border-b border-line px-4 py-5 sm:px-6">
          <button onClick={login} disabled={signingIn} className="btn btn-on h-11 px-6 text-[12.5px]">
            {signingIn ? "Signing you in…" : "Sign in to start earning"}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-6">
          <button disabled={!!busy} onClick={() => void check()} className="btn btn-off h-9 px-4 text-[11px]">
            {busy === "sync" ? "Checking…" : "Check my tasks"}
          </button>
          {msg && <span className="mono text-[11.5px] text-soft">{msg}</span>}
        </div>
      )}

      <section className="pb-6 pt-5">
        <div className="flex items-baseline justify-between px-4 pb-3 sm:px-5">
          <span className="label">On X</span>
          <span className="mono text-[11px] text-muted">
            {xDone}/{xTasks.length} done
          </span>
        </div>
        {postUrl && (
          <a href={postUrl} target="_blank" rel="noreferrer" className="mx-4 mb-3 flex items-center justify-between border border-white/15 px-3.5 py-2.5 text-[13px] text-soft hover:text-text sm:mx-5">
            <span>
              Pinned post by <b className="text-text">@{projectX}</b>
            </span>
            <span className="mono text-[11px]">Open ↗</span>
          </a>
        )}
        {list(xTasks)}
        {me && <p className="mono px-4 pt-3 text-[11px] text-muted sm:px-5">Done something on X? Tap Check my tasks. A new pinned post means a new round.</p>}
      </section>

      <section id="invite" className="scroll-mt-16 border-t border-line px-4 pb-8 pt-5 sm:px-5">
        <span className="label">Invite friends</span>
        <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-soft">
          <b className="text-text">+{invitePoints}</b> for each friend who joins through your link, links X and finishes {inviteAfter} tasks. Sign-ups from your own network don&apos;t count.
        </p>
        {me && p ? (
          <div className="mt-4 space-y-3">
            <div className="flex max-w-lg gap-2">
              <input readOnly value={link} aria-label="Your invite link" className="input mono min-w-0 flex-1 text-xs" />
              <CopyButton text={link} />
            </div>
            <a href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer" className="btn btn-off h-9 px-4 text-[11px]">
              Post on X ↗
            </a>
            <div className="mono flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[11.5px] text-muted">
              <span>
                <b className="text-text">{p.invitesPaid}</b> paid
              </span>
              <span>
                <b className="text-text">{p.invitesWaiting}</b> still getting started
              </span>
            </div>
          </div>
        ) : (
          <p className="mono mt-3 text-[11px] text-dim">Sign in to get your link.</p>
        )}
      </section>
    </>
  );
}
