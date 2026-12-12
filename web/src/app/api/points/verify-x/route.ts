import { NextResponse } from "next/server";
import { sql } from "@insider/core";
import { HttpError, requireMe } from "@/server/auth";
import { handle } from "@/server/http";
import { rateLimit } from "@/server/redis";
import { demoLoginEnabled } from "@/server/demo";
import { checkEngagement, checkX, pinnedPostId, xApiEnabled } from "@/server/x";
import { patchXTasks } from "@/server/x-tasks";
import { MIN_X_ACCOUNT_DAYS, MIN_X_FOLLOWERS, PROJECT_X_HANDLE, pointsMe, syncTasks } from "@/server/points";

/**
 * Check the X tasks: the follow, then what this X account did with the pinned post (like, reply, repost, quote).
 * Accounts under the age or follower floor don't earn X tasks. What's found is kept (a later unlike doesn't take it
 * back), then the tasks are paid.
 */
export const POST = handle(async () => {
  const me = await requireMe();
  if (!(await rateLimit(`verify-x:${me.id}`, 10, 600))) throw new HttpError(429, "Too many checks. Try again in a few minutes.");
  const [u] = await sql()`select x_user_id from users where id = ${me.id}`;
  if (!u?.x_user_id) throw new HttpError(400, "Link your X account first.");
  const xId = String(u.x_user_id);
  const postId = await pinnedPostId(PROJECT_X_HANDLE);
  const found: Record<string, boolean> = {};
  let message: string | null = null;

  if (demoLoginEnabled()) {
    // Demo: no X API, so everything counts straight away (sample data only).
    await sql()`update users set follow_state = 'verified', verified_at = coalesce(verified_at, now()) where id = ${me.id}`;
    Object.assign(found, { like: true, reply: true, repost: true, quote: true });
  } else if (xApiEnabled()) {
    const check = await checkX(xId, PROJECT_X_HANDLE, MIN_X_ACCOUNT_DAYS, MIN_X_FOLLOWERS);
    await sql()`update users set x_followers = coalesce(${check.followers ?? null}, x_followers), x_created_at = coalesce(${check.createdAt ?? null}, x_created_at) where id = ${me.id}`;
    if (check.status === "verified") await sql()`update users set follow_state = 'verified', verified_at = coalesce(verified_at, now()) where id = ${me.id}`;
    else await sql()`update users set follow_state = 'pending' where id = ${me.id} and follow_state = 'none'`;
    message = check.reason ?? null;
    if (check.eligible && postId) {
      const e = await checkEngagement(xId, postId);
      if (!e) message ??= "Couldn't reach X right now. Try again in a minute.";
      else for (const [k, v] of Object.entries(e)) if (v) found[k] = true;
    }
  }
  // Without the X API there's nothing to ask X: taps and pasted links already did the work, so this just pays them.
  if (postId && Object.keys(found).length > 0) await patchXTasks(me.id, postId, found);

  const before = (await pointsMe(me.id)).points;
  await syncTasks(me.id);
  const after = await pointsMe(me.id);
  if (!message) message = after.points > before ? `+${after.points - before} points` : "Nothing new yet. Do a task, wait a moment, then check again.";
  return NextResponse.json({ ...after, message });
});
