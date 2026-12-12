import Link from "next/link";
import { explorerTx } from "@insider/core/chain";
import type { KeyTradeItem } from "@/server/social";
import { ago, displayName, eth, profileHref } from "@/lib/format";
import { Avatar } from "./avatar";

const who = (u: KeyTradeItem["trader"]) => (u.handle ? `@${u.handle}` : displayName(u));

/** One key trade in a feed: who bought or sold whose keys, how many, for how much. */
export function KeyTradeRow({ t, compact = false }: { t: KeyTradeItem; compact?: boolean }) {
  const self = t.trader.address === t.subject.address;
  const href = t.subject.id ? profileHref(t.subject) : explorerTx(t.txHash);
  return (
    <article className={`flex gap-3 border-b border-line ${compact ? "px-3.5 py-2.5" : "px-4 py-3.5 sm:px-5"}`}>
      <Link href={t.trader.id ? profileHref(t.trader) : explorerTx(t.txHash)} className="relative flex-none text-text hover:text-text">
        <Avatar user={t.trader} size={compact ? 32 : 40} />
        {!self && (
          <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-black">
            <Avatar user={t.subject} size={compact ? 16 : 20} />
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <p className={`${compact ? "text-[13px]" : "text-[14.5px]"} leading-snug text-body`}>
          <b className="text-text">{who(t.trader)}</b> {t.side === "buy" ? "bought" : "sold"} {t.amount}{" "}
          {self ? (
            <>of their own key{t.amount === 1 ? "" : "s"}</>
          ) : (
            <>
              of{" "}
              <Link href={href} className="font-semibold text-text">
                {who(t.subject)}
              </Link>
              &apos;s key{t.amount === 1 ? "" : "s"}
            </>
          )}
        </p>
        <span className="mono mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
          <span className={t.side === "buy" ? "rounded-sm bg-white px-1.5 font-semibold text-black" : "rounded-sm border border-white/25 px-1.5 text-soft"}>{t.side === "buy" ? "Buy" : "Sell"}</span>
          <span className="text-soft">{eth(t.ethWei)}</span>
          <span>· {t.supply} keys out</span>
          <a href={explorerTx(t.txHash)} target="_blank" rel="noreferrer" className="text-dim">
            · {ago(t.at)}
          </a>
        </span>
      </div>
    </article>
  );
}
