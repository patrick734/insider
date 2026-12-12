import { SITE } from "@/lib/config";

export const ICONS = {
  home: "M3 10.5 12 3l9 7.5V21H3z",
  explore: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  rooms: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 3 7 3 7H3s3-1 3-7zM10 20a2 2 0 0 0 4 0",
  messages: "M4 4h16v12H7l-3 3z",
  wallet: "M3 7h16v12H3zM3 7l12-3v3M16 13h2",
  announce: "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6",
  articles: "M5 3h14v18H5zM8 8h8M8 12h8M8 16h5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  reply: "M4 5h16v11H8l-4 4z",
  repost: "M7 7h11l-3-3M17 17H6l3 3",
  like: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  views: "M4 20V10M10 20V4M16 20v-7",
  pen: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  copy: "M8 8h12v12H8zM4 16V4h12",
  send: "M4 12 20 4l-6 16-3-7z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  key: "M15 7a4 4 0 1 1-3.9 5H4v3h3v3h3v-3h1.1A4 4 0 0 1 15 7z",
  board: "M4 20V12M10 20V6M16 20v-9M20 20H3",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.1 9.5l6.1-.9z",
  plus: "M12 5v14M5 12h14",
  discount: "M5 19 19 5M7 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  rocket: "M12 3c4 3 5 8 3 13H9C7 11 8 6 12 3zM9 16l-3 4M15 16l3 4",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5 7 17M17 17l1.5 1.5M5.5 5.5 7 7",
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  host: "M4 20V9l8-5 8 5v11M9 20v-6h6v6",
  live: "M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8",
  trade: "M4 8h13l-3-3M20 16H7l3 3",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, className, strokeWidth = 1.6 }: { name: IconName; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="square" aria-hidden="true" className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

/**
 * The "if" monogram: the i and f of insider.family joined as one italic ligature, the f's tail tucked under the i.
 * Outlined from Newsreader Italic (SIL Open Font Licence) at display size, so it renders the same everywhere.
 */
export const MONOGRAM = { box: 101.5, d: "M13.9 70.6 29.2 29.5 30.6 31.7Q28.8 31.4 26.6 32Q24.4 32.7 21.4 35Q18.4 37.3 14 41.8L13.5 41.5Q17.8 35.3 21.6 31.4Q25.3 27.6 28.7 25.9Q32 24.1 35 24.1Q38.6 24.1 39.5 25.7Q40.3 27.4 39.1 30.6L23.8 71.9L21.5 69.8Q22.9 70.4 25 69.9Q27.2 69.4 30.5 67Q33.9 64.7 38.9 59.6L39.3 59.9Q35.1 66.1 31.3 70Q27.5 73.8 24.1 75.6Q20.8 77.4 18 77.4Q14.5 77.4 13.5 75.8Q12.6 74.3 13.9 70.6ZM33.3 9.8Q33.3 7.9 34.2 6.4Q35.1 4.8 36.7 3.9Q38.4 3 40.6 3Q43.7 3 45.4 4.9Q47.2 6.8 47.2 9.4Q47.2 11.3 46.3 12.9Q45.5 14.5 43.9 15.5Q42.3 16.6 40.1 16.6Q37 16.6 35.2 14.5Q33.3 12.4 33.3 9.8ZM40.5 28 41 25.1H73.4L72.8 28ZM52 63.6Q49.5 73.4 46.4 80.2Q43.2 87.1 39.7 91.4Q36.2 95.6 32.4 97.6Q28.6 99.5 24.9 99.5Q20.8 99.5 18.6 97.6Q16.4 95.6 16.4 92.5Q16.4 90.1 17.8 88.3Q19.3 86.5 22 86.5Q24.3 86.5 25.1 87.8Q25.8 89 25.1 92.1Q24.4 95.1 24.8 96Q25.2 97 26.6 97Q28.4 97 30.1 95.9Q31.8 94.8 33.5 92.2Q35.2 89.6 36.8 85.2Q38.5 80.7 40 74.1L50.3 27.9Q52.2 19.6 56.5 13.8Q60.8 8 66.7 5Q72.6 2 79 2Q82.3 2 84.4 2.8Q86.4 3.6 87.4 5Q88.3 6.4 88.3 8.2Q88.3 11.5 86.2 13.5Q84.1 15.4 81 15.4Q78.9 15.4 78.2 13.9Q77.6 12.5 78.2 9.5Q78.8 6.5 78.2 5.3Q77.7 4.1 76 4.1Q73.5 4.1 70.9 6Q68.4 7.8 66.2 11.9Q64 16 62.3 22.7Z" };

export function LogoMark({ size = 30, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${MONOGRAM.box} ${MONOGRAM.box}`} fill="none" aria-hidden="true">
      <path d={MONOGRAM.d} fill={color} />
    </svg>
  );
}

export function Wordmark({ size = 14 }: { size?: number }) {
  // "insider." upright, the TLD in italic and softer: the same lockup as the logo artwork.
  const dot = SITE.domain.indexOf(".");
  const name = dot > 0 ? SITE.domain.slice(0, dot) : SITE.name.toLowerCase();
  const tld = (SITE.tld ?? "").replace(/^\./, "");
  return (
    <span className="serif font-medium leading-none tracking-[-0.012em] text-text" style={{ fontSize: Math.round(size * 1.6) }}>
      {name}
      {tld && (
        <>
          .<span className="italic font-normal text-white/55">{tld}</span>
        </>
      )}
    </span>
  );
}
