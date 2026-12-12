import Link from "next/link";
import { getMe } from "@/server/auth";
import { hasAppAccess } from "@/server/access";
import { keyMarket, pulse, trendingTags, whoToFollow } from "@/server/social";
import { compact, displayName, eth, pct, profileHref } from "@/lib/format";
import { SITE } from "@/lib/config";
import { Avatar } from "./avatar";
import { Icon } from "./icons";
import { Pulse } from "./pulse";
import { FollowButton } from "./follow-button";

function Panel({ title, href, live = false, children }: { title: string; href?: string; live?: boolean; children: React.ReactNode }) {
  return (
    <section className="panel">
      <header className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
        <span className="label inline-flex items-center gap-2">
          {live && <span className="dot" />}
          {title}
        </span>
        {href && (
          <Link href={href} className="mono text-[11px]">
            All →
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** Desktop right column: search, trending topics, the live pulse, top keys and who to follow. */
export async function Rail() {
  const me = await getMe();
  // Waitlist-first: people without app access don't get links into the app.
  if (!(await hasAppAccess(me))) return null;
  const [tags, items, top, suggest] = await Promise.all([trendingTags(5), pulse(6), keyMarket("trending", 5), whoToFollow(me?.id ?? null, 3)]);
  return (
    <aside aria-label="Trending" className="sticky top-0 hidden h-dvh w-[340px] flex-none flex-col gap-4 overflow-y-auto py-4 pl-6 pr-5 xl:flex [&>*]:flex-none">
      <form action="/explore" className="panel flex h-[42px] items-center gap-2.5 px-3.5">
        <span className="text-muted">
          <Icon name="search" size={16} />
        </span>
        <input name="q" placeholder="Search people, posts, #tags" aria-label="Search" className="mono min-w-0 flex-1 bg-transparent text-xs outline-none" />
      </form>

      <Panel title="Trending">
        {tags.length === 0 && <p className="px-3.5 py-4 text-sm text-muted">No #tags in the last few days. Start one.</p>}
        {tags.map((t) => (
          <Link key={t.tag} href={`/explore?q=${encodeURIComponent(`#${t.tag}`)}`} className="block border-t border-white/10 px-3.5 py-2.5 text-text first-of-type:border-t-0 hover:bg-white/[0.03] hover:text-text">
            <b className="block text-[14px]">#{t.tag}</b>
            <span className="mono text-[10.5px] text-muted">
              {t.posts} post{t.posts === 1 ? "" : "s"}
            </span>
          </Link>
        ))}
      </Panel>

      <Panel title="Live pulse" href="/keys?tab=trades" live>
        <Pulse initial={items} />
      </Panel>

      <Panel title="Top keys" href="/keys?tab=trending">
        {top.length === 0 && <p className="px-3.5 py-4 text-sm text-muted">No keys open yet.</p>}
        {top.map((k) => (
          <Link key={k.address} href={profileHref(k)} className="flex items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 text-text first-of-type:border-t-0 hover:bg-white/[0.03] hover:text-text">
            <Avatar user={k} size={32} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="truncate text-[13.5px]">{displayName(k)}</b>
              <span className="mono truncate text-[10.5px] text-muted">{compact(k.holders)} holders</span>
            </span>
            <span className="flex flex-col items-end">
              <b className="mono text-[12.5px]">{eth(k.priceWei)}</b>
              <span className="mono text-[10px] text-muted">{k.change24h === null ? "new" : pct(k.change24h)}</span>
            </span>
          </Link>
        ))}
      </Panel>

      {suggest.length > 0 && (
        <Panel title="Who to follow" href="/explore?tab=users">
          {suggest.map((u) => (
            <div key={u.id} className="flex items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 first-of-type:border-t-0">
              <Link href={profileHref(u)} className="flex min-w-0 flex-1 items-center gap-2.5 text-text hover:text-text">
                <Avatar user={u} size={32} />
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-[13.5px]">{displayName(u)}</b>
                  <span className="mono truncate text-[10.5px] text-muted">
                    @{u.handle} · {compact(u.followers)} followers
                  </span>
                </span>
              </Link>
              <FollowButton userId={u.id} />
            </div>
          ))}
        </Panel>
      )}

      <p className="mono text-[10.5px] leading-relaxed text-dim">
        <Link href="/terms" className="text-dim">Terms</Link> · <Link href="/privacy" className="text-dim">Privacy</Link> · {SITE.name} · Built on Elysium
      </p>
    </aside>
  );
}
