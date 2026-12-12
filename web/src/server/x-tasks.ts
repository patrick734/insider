import "server-only";
import { sql } from "@insider/core";

/** Merge fields into one entry of users.x_tasks ("_" for account-wide tasks, else a pinned post id). */
export async function patchXTasks(userId: string, key: string, patch: Record<string, unknown>): Promise<void> {
  await sql()`
    update users set x_tasks = x_tasks || jsonb_build_object(${key}::text, coalesce(x_tasks -> ${key}, '{}'::jsonb) || ${sql().json(patch as never)})
    where id = ${userId}`;
}
