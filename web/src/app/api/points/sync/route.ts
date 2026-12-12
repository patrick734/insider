import { NextResponse } from "next/server";
import { HttpError, requireMe } from "@/server/auth";
import { handle } from "@/server/http";
import { rateLimit } from "@/server/redis";
import { pointsMe, syncTasks } from "@/server/points";

/** Re-check your tasks and pay anything newly done. */
export const POST = handle(async () => {
  const me = await requireMe();
  if (!(await rateLimit(`points-sync:${me.id}`, 30, 600))) throw new HttpError(429, "Too many checks. Try again in a few minutes.");
  await syncTasks(me.id);
  return NextResponse.json(await pointsMe(me.id));
});
