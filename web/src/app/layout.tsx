import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { RefCapture } from "@/components/ref-capture";
import { OnboardingGate } from "@/components/onboarding-gate";
import { MobileChrome, SideNav } from "@/components/nav";
import { SiteFooter } from "@/components/footer";
import { TopScene } from "@/components/top-scene";
import { getMe } from "@/server/auth";
import { unreadCounts } from "@/server/queries";
import { SITE } from "@/lib/config";
import { demoLoginEnabled } from "@/server/demo";
import { headers } from "next/headers";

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
  const path = (await headers()).get("x-pathname") ?? "/";
  // Inside a holders chat or a DM the composer owns the bottom of the screen, so no footer there.
  const immersive = /^\/rooms\/[^/]+$/.test(path) || /^\/u\/[^/]+\/chat$/.test(path) || /^\/messages\/[^/]+$/.test(path);
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} ${jetbrains.variable}`}>
      <body className="relative isolate">
        <TopScene />
        <Providers me={me}>
          {demoLoginEnabled() && (
            <div className="bg-parchment px-4 py-1 text-center text-[12px] font-medium text-[#000000]">Demo · sample data<span className="hidden sm:inline"> · sign in as any sample account</span></div>
          )}
          <RefCapture />
          <OnboardingGate />
          <MobileChrome counts={counts} />
          <div className="mx-auto flex w-full max-w-[1320px] items-start">
            <div className="hidden flex-none border-r border-white/10 bg-black/30 lg:block">
              <SideNav counts={counts} />
            </div>
            {children}
          </div>
          {!immersive && <SiteFooter />}
        </Providers>
      </body>
    </html>
  );
}
