import Link from "next/link";
import { SITE } from "@/lib/config";
import { LogoMark, Wordmark } from "./icons";

type FooterLink = { label: string; href: string; tag?: string; external?: boolean };

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Insider",
    links: [
      { label: "Explore", href: "/explore" },
      { label: "Keys", href: "/keys" },
      { label: "Live", href: "/live" },
      { label: "Articles", href: "/articles" },
      { label: "Announcements", href: "/announcements" },
      { label: "Leaderboard", href: "/explore?tab=users" },
    ],
  },
  {
    title: "Your account",
    links: [
      { label: "Wallet", href: "/wallet" },
      { label: "Keys portfolio", href: "/wallet?tab=keys" },
      { label: "Watchlist", href: "/watchlist" },
      { label: "Bookmarks", href: "/bookmarks" },
      { label: "Settings", href: "/settings" },
    ],
  },
  {
    title: "Earn",
    links: [
      { label: "Open your keys", href: "/host" },
      { label: "Points & tasks", href: "/points" },
      { label: "Invite friends", href: "/points#invite" },
      { label: "Fee discounts", href: "/fees" },
      { label: "Launch a coin", href: "/launch", tag: "Later" },
    ],
  },
  {
    title: "About",
    links: [
      { label: `@${SITE.xHandle} on X`, href: `https://x.com/${SITE.xHandle}`, external: true },
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
    ],
  },
];

/** The site footer: the scene, the brand, and every page worth finding. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative isolate overflow-hidden pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
      {/* Sanford R. Gifford, "Mist Rising at Sunset in the Catskills" (c. 1861), Art Institute of Chicago, public domain (CC0). */}
      <div className="absolute inset-0 -z-10 bg-[url('/art/dusk-gifford-catskills.webp')] bg-cover bg-[center_62%]" aria-hidden="true" />
      <div className="absolute inset-0 -z-10 bg-black/45" aria-hidden="true" />
      <div className="absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-black to-transparent" aria-hidden="true" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/60 via-black/20 to-transparent" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1320px] px-5 pb-7 pt-16 sm:px-8 sm:pt-24">
        <div className="grid gap-x-8 gap-y-10 md:grid-cols-[minmax(0,1.35fr)_repeat(4,minmax(0,1fr))]">
          <div className="max-w-[300px]">
            <Link href="/" aria-label={`${SITE.name} home`} className="inline-flex items-center gap-2.5 text-text hover:text-text">
              <LogoMark size={28} />
              <Wordmark size={14} />
            </Link>
            <p className="mt-4 text-[13px] leading-relaxed text-white/75">{SITE.tagline} Post, hold the keys of people you rate, and trade the coins you follow.</p>
            <a href={`https://x.com/${SITE.xHandle}`} target="_blank" rel="noreferrer" className="mt-5 inline-block text-[13px] text-white/90 hover:text-white">
              @{SITE.xHandle} on X ↗
            </a>
          </div>
          <nav aria-label="Footer" className="col-span-full grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-4 md:col-span-4 md:col-start-2">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <span className="block text-[12.5px] text-white/45">{c.title}</span>
                <ul className="mt-4 space-y-3">
                  {c.links.map((l) => (
                    <li key={l.label}>
                      {l.external ? (
                        <a href={l.href} target="_blank" rel="noreferrer" className="text-[13.5px] text-white/80 hover:text-white">
                          {l.label} ↗
                        </a>
                      ) : (
                        <Link href={l.href} className="text-[13.5px] text-white/80 hover:text-white">
                          {l.label}
                          {l.tag && <span className="ml-1.5 text-[11px] text-white/40">{l.tag}</span>}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-20 flex flex-col gap-2 border-t border-white/15 pt-5 sm:mt-32 sm:flex-row sm:items-end sm:justify-between">
          <span className="text-[11.5px] leading-relaxed text-white/55">
            {SITE.name} · Built on Elysium · Keys and trades settle on-chain
            <span className="block text-white/35">Art: Katsushika Hokusai, Under the Wave off Kanagawa (1830/33); Sanford R. Gifford, Mist Rising at Sunset in the Catskills (c. 1861). Art Institute of Chicago, public domain.</span>
          </span>
          <span className="flex-none text-[11.5px] text-white/55">
            © {year} {SITE.name}
          </span>
        </div>
      </div>
    </footer>
  );
}
