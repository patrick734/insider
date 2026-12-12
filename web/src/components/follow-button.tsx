"use client";

import { useState } from "react";
import { useSession } from "@/lib/session";

/** A small follow / following toggle. */
export function FollowButton({ userId, initial = false }: { userId: string; initial?: boolean }) {
  const { me, login } = useSession();
  const [on, setOn] = useState(initial);
  const toggle = async () => {
    if (!me) return login();
    setOn(!on);
    const r = await fetch(`/api/follow/${userId}`, { method: "POST" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (j && typeof j.following === "boolean") setOn(j.following);
    else setOn(on);
  };
  return (
    <button onClick={() => void toggle()} className={`btn h-8 flex-none px-3 text-[11px] ${on ? "btn-off" : "btn-on"}`}>
      {on ? "Following" : "Follow"}
    </button>
  );
}
