"use client";

import { useEffect } from "react";

/** Remember the invite code for 30 days (it credits the inviter when this person signs up), then open the app. */
export function ShareRedirect({ code }: { code: string }) {
  useEffect(() => {
    if (/^[a-z0-9]{6,12}$/.test(code)) document.cookie = `insider_ref=${code}; path=/; max-age=${30 * 86400}; samesite=lax`;
    window.location.replace("/");
  }, [code]);
  return <p className="mono px-6 py-16 text-center text-sm text-muted">Opening insider…</p>;
}
