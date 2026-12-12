"use client";

import { useEffect, useState } from "react";
import { KEYS_OPEN_AT } from "@/lib/config";

/**
 * Milliseconds until key trading opens, ticking every second. Null before the first tick in the browser (so the server
 * and browser render the same thing), and 0 once it's open or when no opening time is set.
 */
export function useKeysCountdown(): number | null {
  const [left, setLeft] = useState<number | null>(KEYS_OPEN_AT ? null : 0);
  useEffect(() => {
    if (!KEYS_OPEN_AT) return;
    const tick = () => setLeft(Math.max(0, KEYS_OPEN_AT! - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return left;
}

/** True once key trading is open (false while the countdown is still loading, so buttons never flash on). */
export function useKeysOpen(): boolean {
  return useKeysCountdown() === 0;
}

const parts = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return [
    ["days", Math.floor(s / 86400)],
    ["hrs", Math.floor((s % 86400) / 3600)],
    ["min", Math.floor((s % 3600) / 60)],
    ["sec", s % 60],
  ] as const;
};

/** "Thu 7 Jan, 16:00 UTC" */
export const opensLabel = () =>
  KEYS_OPEN_AT
    ? `${new Date(KEYS_OPEN_AT).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).replace(",", "").replace(/ (\d\d:\d\d)$/, ", $1")} UTC`
    : "";

/** Short form for tight spots: "25d 4h", "4h 12m", "12m 5s". */
export function shortLeft(ms: number): string {
  const [[, d], [, h], [, m], [, s]] = parts(ms);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

/** The big countdown: four boxed numbers (days, hours, minutes, seconds) and when it opens. */
export function KeysCountdown({ size = "lg", title = "Key trading opens in" }: { size?: "lg" | "sm"; title?: string }) {
  const left = useKeysCountdown();
  if (left === 0) return null;
  const big = size === "lg";
  return (
    <div>
      <span className="label block">{title}</span>
      <div className={`mt-2.5 grid grid-cols-4 ${big ? "max-w-md gap-2" : "gap-1.5"}`}>
        {parts(left ?? 0).map(([k, v]) => (
          <span key={k} className={`flex flex-col items-center border border-white/15 bg-black/40 ${big ? "py-3" : "py-2"}`}>
            <b className={`serif tabular-nums leading-none text-parchment ${big ? "text-[40px] sm:text-[48px]" : "text-[26px]"}`} suppressHydrationWarning>
              {left === null ? "––" : String(v).padStart(2, "0")}
            </b>
            <span className="mono mt-1.5 text-[9.5px] uppercase tracking-[0.18em] text-muted">{k}</span>
          </span>
        ))}
      </div>
      <span className="mono mt-2.5 block text-[11px] text-muted">{opensLabel()}</span>
    </div>
  );
}

/** Top of the Keys page before launch: the big countdown and what to do meanwhile. */
export function KeysLaunchBanner() {
  const left = useKeysCountdown();
  if (left === 0) return null;
  return (
    <section className="border-b border-line px-4 py-6 sm:px-6">
      <KeysCountdown />
      <p className="mt-4 max-w-md text-[14px] leading-relaxed text-soft">
        Everyone&apos;s keys open at the same moment. Until then, get ready and climb the board on{" "}
        <a href="/points" className="text-text underline decoration-white/30 underline-offset-2">
          Points
        </a>
        .
      </p>
    </section>
  );
}

/** The side menu's keys card: a short countdown before launch, the usual pitch after. */
export function KeysPromo() {
  const left = useKeysCountdown();
  if (left === 0)
    return (
      <>
        <span className="label block text-[10px]">Your keys</span>
        <span className="mt-1 block text-[13.5px] font-semibold text-text">Open your keys. Earn on every trade.</span>
      </>
    );
  return (
    <>
      <span className="label block text-[10px]">Key trading opens in</span>
      <span className="mono mt-1 block text-[15px] font-semibold tabular-nums text-text" suppressHydrationWarning>
        {left === null ? "…" : shortLeft(left)}
      </span>
    </>
  );
}
