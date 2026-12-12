"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/lib/session";
import { PRIVY_APP_ID } from "@/lib/config";
import { CopyButton } from "./copy-button";

export type TaskView = { id: string; group: "start" | "daily"; title: string; detail: string; points: number; href?: string; action?: "link-x" | "follow-x" };
export type PointsView = {
  points: number;
  rank: number | null;
  code: string;
  xHandle: string | null;
  followState: "none" | "pending" | "verified";
  done: string[];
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
    if (t.action === "follow-x")
      return (
        <span className="flex gap-1.5">
          <a href={`https://x.com/intent/follow?screen_name=${projectX}`} target="_blank" rel="noreferrer" className="btn btn-off h-8 px-3 text-[10.5px]">
            Follow ↗
          </a>
          <button disabled={!!busy || !p?.xHandle} title={p?.xHandle ? undefined : "Link X first"} onClick={() => void call("follow_x", "/api/points/verify-follow")} className="btn btn-on h-8 px-3 text-[10.5px]">
            {busy === "follow_x" ? "Checking…" : "Check"}
          </button>
        </span>
      );
    if (t.href)
      return (
        <Link href={t.href} className="btn btn-off h-8 px-3 text-[10.5px]">
          Go
        </Link>
      );
    return null;
  };

  const group = (g: "start" | "daily") => tasks.filter((t) => t.group === g);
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
  const start = group("start");
  const startDone = start.filter((t) => done.has(t.id)).length;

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
          <button disabled={!!busy} onClick={() => void call("sync", "/api/points/sync")} className="btn btn-off h-9 px-4 text-[11px]">
            {busy === "sync" ? "Checking…" : "Check my tasks"}
          </button>
          {msg && <span className="mono text-[11.5px] text-soft">{msg}</span>}
        </div>
      )}

      <section className="pb-6 pt-5">
        <div className="flex items-baseline justify-between px-4 pb-3 sm:px-5">
          <span className="label">Get started</span>
          <span className="mono text-[11px] text-muted">
            {startDone}/{start.length} done
          </span>
        </div>
        {list(start)}
      </section>

      <section className="pb-6">
        <div className="flex items-baseline justify-between px-4 pb-3 sm:px-5">
          <span className="label">Every day</span>
          <span className="mono text-[11px] text-muted">Resets 00:00 UTC</span>
        </div>
        {list(group("daily"))}
      </section>

      <section id="invite" className="scroll-mt-16 border-t border-line px-4 pb-8 pt-5 sm:px-5">
        <span className="label">Invite friends</span>
        <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-soft">
          <b className="text-text">+{invitePoints}</b> for each friend who joins through your link, links X and finishes {inviteAfter} starter tasks. Sign-ups from your own network don&apos;t count.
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
