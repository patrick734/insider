import Link from "next/link";
import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { Empty, Main, PageHeader } from "@/components/page";
import { Rail } from "@/components/rail";
import { Icon } from "@/components/icons";
import { articles } from "@/server/queries";
import { ago, compact, displayName, eth, tagLabel } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Articles" };

/** Stable art position per article, so each cover looks different but never changes. */
const art = (id: string, i: number) => ({ ["--x" as string]: `${[20, 75, 40, 85, 55][(Number(id) + i) % 5]}%`, ["--y" as string]: `${[30, 20, 80, 60, 10][Number(id) % 5]}%`, ["--a" as string]: `${30 + (Number(id) % 6) * 25}deg` });

export default async function Articles() {
  const list = await articles(30);
  const [feat, ...rest] = list;
  return (
    <>
      <Main>
        <PageHeader
          title="Articles"
          right={
            <Link href="/articles/new" className="btn btn-on">
              <Icon name="pen" size={14} />
              Write
            </Link>
          }
        />
        {!feat && <Empty title="No articles yet">Hosts write here about how they run rooms, price keys and read the market.</Empty>}
        {feat && (
          <article className="border-b border-line px-4 py-4 sm:px-5">
            <Link href={`/articles/${feat.id}`} className="art relative block h-[180px] overflow-hidden rounded-lg border border-white/12 sm:h-[230px]" style={art(feat.id, 0)}>
              <span className="absolute left-4 top-3.5 rounded-full bg-black/55 px-2.5 py-1 text-[12px] text-soft backdrop-blur-sm">Featured</span>
            </Link>
            <span className="mt-3.5 block text-[12.5px] text-accent-soft">{tagLabel(feat.tag)}</span>
            <Link href={`/articles/${feat.id}`} className="text-text hover:text-text">
              <h2 className="serif mt-1 text-[26px] leading-tight sm:text-[30px]">{feat.title}</h2>
            </Link>
            {feat.dek && <p className="mt-2 text-[15px] leading-relaxed text-soft">{feat.dek}</p>}
            <div className="mono mt-3.5 flex items-center gap-2.5 text-[11.5px] text-muted">
              <Avatar user={feat.user} size={28} on />
              <b className="font-sans text-sm font-semibold text-text">{displayName(feat.user)}</b>@{feat.user.handle} · {ago(feat.publishedAt)}
              <span className="flex-1" />
              ♥ {compact(feat.likeCount)}
              {BigInt(feat.tipWei) > 0n && <span className="border border-white/15 px-2 py-0.5 text-accent-soft">Ξ {eth(feat.tipWei, { symbol: false })}</span>}
            </div>
          </article>
        )}
        {rest.map((a, i) => (
          <Link key={a.id} href={`/articles/${a.id}`} className="flex gap-4 border-b border-line px-4 py-4 text-text hover:text-text sm:px-5">
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="mono flex items-center gap-2 text-[11px] text-muted">
                <Avatar user={a.user} size={22} />
                {displayName(a.user)} · {ago(a.publishedAt)}
              </span>
              <b className="serif text-[19px] font-normal leading-snug">{a.title}</b>
              {a.dek && <span className="line-clamp-2 text-sm leading-normal text-soft">{a.dek}</span>}
              <span className="text-[12px] text-muted">
                {tagLabel(a.tag)} · ♥ {compact(a.likeCount)}
              </span>
            </span>
            <span className="art relative h-[84px] w-[110px] flex-none overflow-hidden rounded-md border border-white/12 sm:h-[104px] sm:w-[150px]" style={art(a.id, i + 1)} />
          </Link>
        ))}
      </Main>
      <Rail />
    </>
  );
}
