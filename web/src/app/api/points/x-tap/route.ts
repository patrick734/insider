import { NextResponse } from "next/server";
import { sql } from "@insider/core";
import { HttpError, requireMe } from "@/server/auth";
import { body, handle } from "@/server/http";
import { rateLimit } from "@/server/redis";
import { pinnedPostId, xApiEnabled } from "@/server/x";
import { patchXTasks } from "@/server/x-tasks";
import { PROJECT_X_HANDLE, TRUST_DELAY_MS } from "@/server/points";

const TAPS = { follow: "_", like: "post", repost: "post" } as const;

/**
 * The person tapped Follow, Like or Repost (which open X). Without the X API these can't be checked, so the first tap
 * is recorded and the task counts TRUST_DELAY_MS later. With the X API, "Check my tasks" checks them for real instead.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireMe();
  if (!(await rateLimit(`x-tap:${me.id}`, 30, 600))) throw new HttpError(429, "Slow down a little.");
  const { task } = await body<{ task?: string }>(req);
  if (!task || !(task in TAPS)) throw new HttpError(400, "Unknown task.");
  const [u] = await sql()`select x_user_id, x_tasks from users where id = ${me.id}`;
  if (!u?.x_user_id) throw new HttpError(400, "Link your X account first.");
  if (xApiEnabled()) return NextResponse.json({ ok: true, checkAfterMs: 0 });

  const key = TAPS[task as keyof typeof TAPS] === "_" ? "_" : await pinnedPostId(PROJECT_X_HANDLE);
  if (!key) throw new HttpError(400, "There's no pinned post yet.");
  const field = `${task}_at`;
  const have = (u.x_tasks as Record<string, Record<string, unknown>> | null)?.[key]?.[field];
  if (!have) await patchXTasks(me.id, key, { [field]: Date.now() });
  return NextResponse.json({ ok: true, checkAfterMs: TRUST_DELAY_MS });
});
