import Link from "next/link";
import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { Empty, Main, PageHeader } from "@/components/page";
import { Rail } from "@/components/rail";
import { KeyTradeRow } from "@/components/key-trade";
import { KeysLaunchBanner } from "@/components/countdown";
import { keyMarket, keyTrades, type KeySort } from "@/server/social";
import { compact, displayName, eth, pct, profileHref } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Keys" };

const TABS: [KeySort | "trades", string][] = [
  ["top", "Top"],
  ["trending", "Trending"],
  ["new", "New"],
  ["trades", "Trades"],
];

/** The keys market: everyone with open keys, by price, 24h volume or newest, plus the live trade tape. */
export default async function KeysPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const want = (await searchParams).tab;
  const tab = TABS.find(([k]) => k === want)?.[0] ?? "top";
  const rows = tab === "trades" ? [] : await keyMarket(tab);
  const tape = tab === "trades" ? await keyTrades(50) : [];
  return (
    <>
      <Main>
        <PageHeader
          title="Keys"
          sub="Hold someone's key to get into their holders chat and share their trading fees"
          tabs={TABS.map(([k, label]) => ({ label, href: k === "top" ? "/keys" : `/keys?tab=${k}`, selected: k === tab }))}
        />
        <KeysLaunchBanner />
        {tab === "trades" ? (
          tape.length ? tape.map((t) => <KeyTradeRow key={t.id} t={t} />) : <Empty title="No key trades yet" />
        ) : rows.length === 0 ? (
          <Empty title="No keys open yet">Open yours from your profile. The first key is yours, and it starts the market.</Empty>
        ) : (
          <div>
            <div className="mono grid grid-cols-[28px_1fr_auto] gap-3 border-b border-line px-4 py-2 text-[10px] text-dim sm:grid-cols-[28px_1fr_90px_80px_90px] sm:px-5">
              <span>#</span>
              <span>Person</span>
              <span className="hidden text-right sm:block">Holders</span>
              <span className="hidden text-right sm:block">24h vol</span>
              <span className="text-right">Key price</span>
            </div>
            {rows.map((r, i) => (
              <Link
                key={r.address}
                href={profileHref(r)}
                className="grid grid-cols-[28px_1fr_auto] items-center gap-3 border-b border-line px-4 py-3 text-text hover:bg-white/[0.03] hover:text-text sm:grid-cols-[28px_1fr_90px_80px_90px] sm:px-5"
              >
                <span className="mono text-xs text-dim">{i + 1}</span>
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar user={r} size={38} />
                  <span className="flex min-w-0 flex-col">
                    <b className="truncate text-[14.5px]">{displayName(r)}</b>
                    <span className="mono truncate text-[11px] text-muted">
                      {r.handle ? `@${r.handle}` : ""} <span className="sm:hidden">· {compact(r.holders)} holders</span>
                    </span>
                  </span>
                </span>
                <span className="mono hidden text-right text-[13px] sm:block">{compact(r.holders)}</span>
                <span className="mono hidden text-right text-[12px] text-soft sm:block">{BigInt(r.vol24hWei) > 0n ? eth(r.vol24hWei) : "—"}</span>
                <span className="flex flex-col items-end">
                  <b className="mono text-[13.5px]">{eth(r.priceWei)}</b>
                  <span className={`mono text-[10.5px] ${r.change24h !== null && r.change24h < 0 ? "text-muted" : "text-soft"}`}>{r.change24h === null ? "new" : pct(r.change24h)}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Main>
      <Rail />
    </>
  );
}
