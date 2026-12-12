"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PulseItem } from "@/server/social";
import { ago, displayName, eth, profileHref } from "@/lib/format";
import { Avatar } from "./avatar";

const tag = (u: { handle: string | null; name: string | null; address: string }) => (u.handle ? `@${u.handle}` : displayName(u));

/** Key trades and new members as they happen, refreshed every 15 seconds while the tab is visible. */
export function Pulse({ initial }: { initial: PulseItem[] }) {
  const [items, setItems] = useState(initial);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/pulse")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.items && setItems(j.items))
        .catch(() => {});
    };
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  if (!items.length) return <p className="px-3.5 py-4 text-sm text-muted">Quiet for now. Key trades show up here live.</p>;
  return (
    <ul>
      {items.map((i) =>
        i.kind === "trade" ? (
          <li key={`t${i.trade.id}`} className="flex items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 first:border-t-0">
            <Link href={i.trade.trader.id ? profileHref(i.trade.trader) : "/keys?tab=trades"} className="flex-none">
              <Avatar user={i.trade.trader} size={30} />
            </Link>
            <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-soft">
              <b className="text-text">{tag(i.trade.trader)}</b> {i.trade.side === "buy" ? "bought" : "sold"} {i.trade.amount} of{" "}
              <Link href={i.trade.subject.id ? profileHref(i.trade.subject) : "/keys"} className="font-semibold text-text">
                {i.trade.trader.address === i.trade.subject.address ? "their own" : tag(i.trade.subject)}
              </Link>
              <span className="mono mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted">
                <span className={i.trade.side === "buy" ? "rounded-sm bg-white px-1 font-semibold text-black" : "rounded-sm border border-white/25 px-1"}>{i.trade.side === "buy" ? "Buy" : "Sell"}</span>
                {eth(i.trade.ethWei)}
              </span>
            </span>
            <span suppressHydrationWarning className="mono flex-none text-[10px] text-dim">{ago(i.trade.at)}</span>
          </li>
        ) : (
          <li key={`j${i.user.id}`} className="flex items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 first:border-t-0">
            <Link href={profileHref(i.user)} className="flex-none">
              <Avatar user={i.user} size={30} />
            </Link>
            <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-soft">
              <Link href={profileHref(i.user)} className="font-semibold text-text">
                {displayName(i.user)}
              </Link>{" "}
              joined
              <span className="mono mt-0.5 block text-[10.5px] text-muted">{tag(i.user)}</span>
            </span>
            <span suppressHydrationWarning className="mono flex-none text-[10px] text-dim">{ago(i.at)}</span>
          </li>
        ),
      )}
    </ul>
  );
}
