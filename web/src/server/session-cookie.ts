import "server-only";
import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, SESSION_DAYS, signSession, sql } from "@insider/core";
import { recordInvite } from "./points";

export async function setSessionCookie(uid: string, addr: string) {
  const token = await signSession({ uid, addr });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

/**
 * Sign in a wallet address that has been proven (by a signature or a Privy token): create the account if new, credit
 * who invited a brand-new account that arrived through an invite link (it pays once they get going), and set the session cookie.
 */
export async function startSession(addr: string) {
  const [u] = await sql()`insert into users (address) values (${addr}) on conflict (address) do update set address = excluded.address returning id, (xmax = 0) as created`;
  if (u.created) {
    const ref = (await cookies()).get("insider_ref")?.value ?? null;
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
    await recordInvite(String(u.id), ref, ip);
  }
  await setSessionCookie(String(u.id), addr);
}
