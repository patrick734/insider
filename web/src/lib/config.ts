/**
 * The product's name lives here and only here (set it in the env to rename the app without touching code).
 * NEXT_PUBLIC_BRAND_NAME: "Insider" · NEXT_PUBLIC_BRAND_DOMAIN: "insider.family"
 */
const name = process.env.NEXT_PUBLIC_BRAND_NAME || "Insider";
const domain = process.env.NEXT_PUBLIC_BRAND_DOMAIN || "insider.family";
const dot = domain.indexOf(".");

export const SITE = {
  name,
  domain,
  /** Wordmark parts: "INSIDER" + ".family" */
  mark: dot > 0 ? domain.slice(0, dot).toUpperCase() : name.toUpperCase(),
  tld: dot > 0 ? domain.slice(dot) : "",
  url: process.env.NEXT_PUBLIC_SITE_URL || `https://${domain}`,
  tagline: process.env.NEXT_PUBLIC_BRAND_TAGLINE || "SocialFi on Elysium: posts, keys, receipts.",
  /** Who runs the site, how to reach them, and whose law governs the terms (shown on /terms and /privacy). */
  legal: {
    entity: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "",
    email: process.env.NEXT_PUBLIC_LEGAL_EMAIL || "",
    jurisdiction: process.env.NEXT_PUBLIC_LEGAL_JURISDICTION || "",
  },
  xHandle: process.env.NEXT_PUBLIC_PROJECT_X_HANDLE || "inderdotfam",
};

export const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL || "ws://localhost:4001";
export const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID || "";
export const WALLETCONNECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "";
/** Amounts in the native coin (HYPE): the default tip and the quick-pick buy sizes in the trade panel. */
export const TIP_DEFAULT = process.env.NEXT_PUBLIC_TIP_DEFAULT || "0.1";
export const BUY_PRESETS = (process.env.NEXT_PUBLIC_BUY_PRESETS || "0.5,1,5,10").split(",").map((s) => s.trim()).filter(Boolean);
/** Where people get HYPE onto Elysium (shown in the deposit sheet when set). */
export const BRIDGE_URL = process.env.NEXT_PUBLIC_BRIDGE_URL || "";

/**
 * When key trading opens, from NEXT_PUBLIC_KEYS_OPEN_AT (UTC, e.g. "2027-01-07 16:00" or an ISO time). Until then the
 * app shows a countdown and keeps the open, buy and sell buttons off. Unset or unreadable: keys are open.
 */
export const KEYS_OPEN_AT: number | null = (() => {
  const raw = (process.env.NEXT_PUBLIC_KEYS_OPEN_AT || "").trim();
  if (!raw) return null;
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return Number.isFinite(t) ? t : null;
})();
