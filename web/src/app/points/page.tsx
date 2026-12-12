import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Corners, Main, Section } from "@/components/page";
import { Rail } from "@/components/rail";
import { PointsClient } from "@/components/points-client";
import { getMe } from "@/server/auth";
import { INVITE_AFTER_TASKS, INVITE_POINTS, PROJECT_X_HANDLE, VISIBLE_TASKS, leaderboard, pointsMe, syncTasks } from "@/server/points";
import { SITE } from "@/lib/config";
import { displayName } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Points", description: `Finish tasks on ${SITE.name}, invite friends and climb the leaderboard.` };

export default async function PointsPage() {
  const me = await getMe();
  // Pay anything finished since the last visit before showing the numbers.
  if (me) await syncTasks(me.id).catch((e) => console.warn("[points] sync failed", e));
  const [board, mine] = await Promise.all([leaderboard(25), me ? pointsMe(me.id) : Promise.resolve(null)]);
  // Further down than the top 25: show your own row under the board.
  const youBelow = me && mine?.rank && !board.some((r) => r.id === me.id) ? { ...me, rank: mine.rank, points: mine.points } : null;
  // The hidden in-app tasks never reach the browser: people just climb the board when they do them.
  const tasks = VISIBLE_TASKS.map((t) => ({ ...t }));
  const total = tasks.filter((t) => t.group !== "daily").reduce((n, t) => n + t.points, 0);

  return (
    <>
      <Main>
        <section className="relative overflow-hidden border-b border-line px-4 pb-7 pt-9 sm:px-6">
          <div className="art pointer-events-none absolute inset-0 opacity-50" style={{ ["--x" as string]: "80%", ["--y" as string]: "20%" }} />
          <div className="relative">
            <span className="label">Points</span>
            <h1 className="serif mt-3 max-w-xl text-[36px] leading-[1.05] sm:text-[48px]">Do the work. Climb the board.</h1>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-soft">
              Follow, like, reply, repost, quote. Show up every day and bring friends. The X tasks alone are worth {total} points, and being active on insider moves you up too.
            </p>
            {mine && (
              <div className="panel mt-6 grid max-w-md grid-cols-3 p-4">
                <Corners />
                {[
                  ["Your points", mine.points.toLocaleString("en-US")],
                  ["Rank", mine.rank ? `#${mine.rank}` : "—"],
                  ["Invites paid", String(mine.invitesPaid)],
                ].map(([k, v]) => (
                  <span key={k} className="flex flex-col">
                    <span className="mono text-[10.5px] text-muted">{k}</span>
                    <b className="serif mt-1 text-[30px] leading-none text-parchment">{v}</b>
                  </span>
                ))}
              </div>
            )}
            <p className="mono mt-4 max-w-lg text-[11px] leading-relaxed text-muted">
              Points are a record of what you&apos;ve done here. They aren&apos;t a token, can&apos;t be sold and have no cash value. <Link href="/terms#points" className="underline decoration-white/30 underline-offset-2">Rules</Link>
            </p>
          </div>
        </section>

        <PointsClient initial={mine} tasks={tasks} projectX={PROJECT_X_HANDLE} siteUrl={SITE.url} invitePoints={INVITE_POINTS} inviteAfter={INVITE_AFTER_TASKS} />

        <Section label="Leaderboard">
          {board.length === 0 ? (
            <p className="px-5 pb-8 text-sm text-muted">Nobody has points yet. Finish a task to take #1.</p>
          ) : (
            <ol className="border-t border-line pb-6">
              {board.map((r) => {
                const you = me && r.id === me.id;
                return (
                  <li key={r.id} className={`flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5 ${you ? "bg-white/[0.05]" : ""}`}>
                    <span className={`mono grid h-7 w-7 flex-none place-items-center text-[11px] font-bold ${r.rank === 1 ? "bg-[#FFFFFF] text-black" : r.rank === 2 ? "bg-[#D4D4D4] text-black" : r.rank === 3 ? "bg-[#8F8F8F] text-black" : "text-dim"}`}>{r.rank}</span>
                    <Link href={`/u/${r.handle ?? r.address}`} className="flex min-w-0 flex-1 items-center gap-3 text-text hover:text-text">
                      <Avatar user={r} size={34} />
                      <span className="flex min-w-0 flex-col">
                        <b className="truncate">
                          {displayName(r)}
                          {you ? <span className="mono ml-2 text-[10px] font-normal text-muted">You</span> : null}
                        </b>
                        <span className="mono truncate text-[11px] text-muted">{r.handle ? `@${r.handle}` : r.xHandle ? `@${r.xHandle} on X` : ""}</span>
                      </span>
                    </Link>
                    <b className="mono text-[14px]">{r.points.toLocaleString("en-US")}</b>
                  </li>
                );
              })}
            </ol>
          )}
          {youBelow && (
            <div className="-mt-6 flex items-center gap-3 border-b border-line bg-white/[0.05] px-4 py-3 sm:px-5">
              <span className="mono grid h-7 min-w-7 flex-none place-items-center px-1 text-[11px] font-bold text-dim">{youBelow.rank}</span>
              <Avatar user={youBelow} size={34} />
              <b className="min-w-0 flex-1 truncate">
                {displayName(youBelow)}
                <span className="mono ml-2 text-[10px] font-normal text-muted">You</span>
              </b>
              <b className="mono text-[14px]">{youBelow.points.toLocaleString("en-US")}</b>
            </div>
          )}
          <div className="h-6" />
        </Section>
      </Main>
      <Rail />
    </>
  );
}
