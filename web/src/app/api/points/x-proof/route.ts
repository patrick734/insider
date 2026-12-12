import { NextResponse } from "next/server";
import { sql } from "@insider/core";
import { HttpError, requireMe } from "@/server/auth";
import { body, handle } from "@/server/http";
import { rateLimit } from "@/server/redis";
import { pinnedPostId, postIdFrom, publicPost } from "@/server/x";
import { patchXTasks } from "@/server/x-tasks";
import { PROJECT_X_HANDLE, pointsMe, syncTasks } from "@/server/points";

/**
 * Reply and quote: the person pastes the link to their post. It must be from their linked X account and reply to (or
 * quote) the pinned post. Checked through X's public embed data, so no X API plan is needed.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireMe();
  if (!(await rateLimit(`x-proof:${me.id}`, 20, 600))) throw new HttpError(429, "Too many checks. Try again in a few minutes.");
  const { task, url } = await body<{ task?: string; url?: string }>(req);
  if (task !== "reply" && task !== "quote") throw new HttpError(400, "Unknown task.");
  const id = postIdFrom(String(url ?? ""));
  if (!id) throw new HttpError(400, "Paste the link to your post on X (it looks like x.com/you/status/123…).");
  const [u] = await sql()`select x_user_id, x_handle from users where id = ${me.id}`;
  if (!u?.x_user_id) throw new HttpError(400, "Link your X account first.");
  const pinned = await pinnedPostId(PROJECT_X_HANDLE);
  if (!pinned) throw new HttpError(400, "There's no pinned post yet.");

  const post = await publicPost(id);
  if (!post) throw new HttpError(400, "Couldn't open that post. Check it's public and the link is right, then try again in a minute.");
  const mine = (post.authorId && post.authorId === String(u.x_user_id)) || (post.authorHandle && u.x_handle && post.authorHandle.toLowerCase() === String(u.x_handle).toLowerCase());
  if (!mine) throw new HttpError(400, `That post isn't from your linked X account${u.x_handle ? ` (@${u.x_handle})` : ""}.`);
  const ok = task === "reply" ? post.replyTo === pinned : post.quotes === pinned;
  if (!ok) throw new HttpError(400, task === "reply" ? "That post isn't a reply to the pinned post." : "That post doesn't quote the pinned post.");

  await patchXTasks(me.id, pinned, { [task]: true });
  const before = (await pointsMe(me.id)).points;
  await syncTasks(me.id);
  const after = await pointsMe(me.id);
  return NextResponse.json({ ...after, message: after.points > before ? `+${after.points - before} points` : "Already counted." });
});
