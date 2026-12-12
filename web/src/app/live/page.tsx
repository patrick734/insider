import Link from "next/link";
import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { Empty, Main, PageHeader } from "@/components/page";
import { Rail } from "@/components/rail";
import { liveNow } from "@/server/social";
import { displayName } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Live" };

/** People live in their holders chat right now. */
export default async function LivePage() {
  const live = await liveNow(50);
  return (
    <>
      <Main>
        <PageHeader title="Live" sub="People live in their holders chat right now" />
        {live.length === 0 ? (
          <Empty title="Nobody is live right now">Go live from your own holders chat and your key holders get a heads-up here.</Empty>
        ) : (
          live.map((u) => (
            <Link key={u.id} href={`/u/${u.handle ?? u.address}/chat`} className="flex items-center gap-3.5 border-b border-line px-4 py-3.5 text-text hover:bg-white/[0.03] hover:text-text sm:px-5">
              <span className="rounded-full p-[2px] ring-2 ring-white">
                <Avatar user={u} size={46} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate">{displayName(u)}</b>
                <span className="truncate text-[13px] text-soft">{u.liveTitle ?? "Live now"}</span>
              </span>
              <span className="mono rounded-sm bg-white px-1.5 py-0.5 text-[10px] font-bold text-black">LIVE</span>
            </Link>
          ))
        )}
      </Main>
      <Rail />
    </>
  );
}
