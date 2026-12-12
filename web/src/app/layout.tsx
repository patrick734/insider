import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { RefCapture } from "@/components/ref-capture";
import { OnboardingGate } from "@/components/onboarding-gate";
import { MobileChrome, SideNav } from "@/components/nav";
import { LogoMark, Wordmark } from "@/components/icons";
import { SiteFooter } from "@/components/footer";
import { TopScene } from "@/components/top-scene";
import { getMe } from "@/server/auth";
import { unreadCounts } from "@/server/queries";
import { SITE } from "@/lib/config";
import { demoLoginEnabled } from "@/server/demo";
import { foundersLeft } from "@/server/waitlist";
import { hasAppAccess, isPublicPath, waitlistMode } from "@/server/access";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const newsreader = Newsreader({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], variable: "--font-newsreader" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: SITE.tagline,
  openGraph: { title: SITE.name, description: SITE.tagline, siteName: SITE.domain },
};

export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe().catch(() => null);
  const counts = me ? await unreadCounts(me.id).catch(() => ({ notifications: 0, messages: 0 })) : { notifications: 0, messages: 0 };
  const left = await foundersLeft().catch(() => 200);
  // Waitlist-first launch: everything but the waitlist (and terms/privacy) needs access.
  const path = (await headers()).get("x-pathname") ?? "/";
  const gated = waitlistMode() && !isPublicPath(path) && !(await hasAppAccess(me));
  if (gated) redirect("/waitlist");
  const appOpen = !waitlistMode() || (await hasAppAccess(me));
  // Inside a room or a chat the composer owns the bottom of the screen, so no footer there.
  const immersive = /^\/rooms\/[^/]+$/.test(path) || /^\/messages\/[^/]+$/.test(path);
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} ${jetbrains.variable}`}>
      <body className="relative isolate">
        <TopScene />
        <Providers me={me}>
          {demoLoginEnabled() && (
            <div className="bg-parchment px-4 py-1 text-center text-[12px] font-medium text-[#000000]">Demo · sample data<span className="hidden sm:inline"> · sign in as any sample account</span></div>
          )}
          <RefCapture />
          {appOpen ? (
            <>
              <OnboardingGate />
              <MobileChrome counts={counts} foundersLeft={left} waitlist={waitlistMode()} />
              <div className="mx-auto flex w-full max-w-[1320px] items-start">
                <div className="hidden flex-none border-r border-white/10 bg-black/30 lg:block">
                  <SideNav counts={counts} foundersLeft={left} waitlist={waitlistMode()} />
                </div>
                {children}
              </div>
              {!immersive && <SiteFooter />}
            </>
          ) : (
            // Waitlist-first: just the logo bar and the page (waitlist, terms, privacy).
            <>
              <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-black/60 px-4 backdrop-blur-md sm:px-6">
                <a href="/waitlist" className="flex items-center gap-2.5 text-text hover:text-text">
                  <LogoMark size={26} />
                  <Wordmark size={13} />
                </a>
                <span className="text-[12.5px] text-muted">{left} founder spots left</span>
              </header>
              <div className="mx-auto flex w-full max-w-[1100px] items-start">{children}</div>
              <SiteFooter />
            </>
          )}
        </Providers>
      </body>
    </html>
  );
}
