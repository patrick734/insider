import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { sql } from "@insider/core";
import { MONOGRAM } from "@/components/icons";
import { SITE } from "@/lib/config";
import { FOUNDER_SPOTS } from "@/server/waitlist";

export const dynamic = "force-dynamic";

// Fonts (SIL Open Font Licence, see assets/og/OFL-*.txt) and the background, read once per server process.
const ASSETS = join(process.cwd(), "assets/og");
let assets: Promise<{ fonts: { name: string; data: Buffer; weight: 400 | 500 | 600; style: "normal" | "italic" }[]; bg: string }> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const [nr, nri, inter, interBold, bg] = await Promise.all(
      ["Newsreader-Medium.ttf", "Newsreader-Italic.ttf", "Inter-Regular.ttf", "Inter-SemiBold.ttf", "hokusai.jpg"].map((f) => readFile(join(ASSETS, f))),
    );
    return {
      fonts: [
        { name: "Newsreader", data: nr, weight: 500, style: "normal" },
        { name: "Newsreader", data: nri, weight: 400, style: "italic" },
        { name: "Inter", data: inter, weight: 400, style: "normal" },
        { name: "Inter", data: interBold, weight: 600, style: "normal" },
      ],
      // Hokusai, Under the Wave off Kanagawa (1830/33), Art Institute of Chicago, public domain.
      bg: `data:image/jpeg;base64,${bg.toString("base64")}`,
    };
  })();
  return assets;
}

/** The share card for an invite link: pitch, inviter, founder number, rank and the code. 1200×630 for X. */
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const valid = /^[a-z0-9]{6,12}$/.test(code);
  const [u] = valid
    ? await sql()`
        select coalesce(u.x_handle, u.handle) as who, u.founder_no,
          (select coalesce(sum(points), 0) from points_events e where e.user_id = u.id)::int as points
        from referral_codes c join users u on u.id = c.user_id where c.code = ${code}`
    : [];
  let rank: number | null = null;
  if (u && Number(u.points) > 0) {
    const [r] = await sql()`select count(*)::int + 1 as rank from (select user_id, sum(points) as p from points_events group by user_id) s where s.p > ${Number(u.points)}`;
    rank = Number(r.rank);
  }
  const [{ n }] = await sql()`select count(*)::int as n from users where founder_no is not null`;
  const left = Math.max(0, FOUNDER_SPOTS - Number(n));

  const { fonts, bg } = await loadAssets();
  const tld = SITE.tld.replace(/^\./, "");
  const stat = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", padding: "14px 22px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.28)", background: "rgba(0,0,0,0.55)" }}>
      <span style={{ fontFamily: "Inter", fontSize: 18, color: "#B5B5B5" }}>{label}</span>
      <span style={{ fontFamily: "Newsreader", fontWeight: 500, fontSize: 46, lineHeight: 1.1 }}>{value}</span>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#000", color: "#F5F5F5" }}>
        <img src={bg} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, objectFit: "cover" }} />
        <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 45%, rgba(0,0,0,0.35) 100%)" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: 60 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width="54" height="54" viewBox={`0 0 ${MONOGRAM.box} ${MONOGRAM.box}`}>
              <path d={MONOGRAM.d} fill="#FFFFFF" />
            </svg>
            <div style={{ display: "flex", fontFamily: "Newsreader", fontWeight: 500, fontSize: 36 }}>
              {SITE.domain.split(".")[0]}.<span style={{ fontStyle: "italic", fontWeight: 400, color: "rgba(255,255,255,0.6)" }}>{tld}</span>
            </div>
            <div style={{ marginLeft: "auto", display: "flex", fontFamily: "Inter", fontSize: 22, color: "#C4C4C4" }}>Founder waitlist</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontFamily: "Newsreader", fontWeight: 500, fontSize: 72, lineHeight: 1.04, maxWidth: 820 }}>{SITE.tagline}</div>
            <div style={{ fontFamily: "Inter", fontSize: 28, color: "#D4D4D4" }}>
              {u?.who ? `@${u.who} saved you a spot.` : "Rooms for holders. Calls with receipts. Keys that share the fees."}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
            {u?.founder_no ? stat("Founder", `#${u.founder_no}`) : null}
            {rank ? stat("Rank", `#${rank}`) : null}
            {stat("Founder spots left", String(left))}
            <div style={{ marginLeft: "auto", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <span style={{ fontFamily: "Inter", fontSize: 18, color: "#B5B5B5" }}>Invite code</span>
              <span style={{ fontFamily: "Inter", fontWeight: 600, fontSize: 42, color: "#000", background: "#FFFFFF", padding: "4px 20px", borderRadius: 10, letterSpacing: 2 }}>{valid ? code : "—"}</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts, headers: { "cache-control": "public, max-age=300" } },
  );
}
