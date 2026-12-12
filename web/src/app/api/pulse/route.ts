import { NextResponse } from "next/server";
import { pulse } from "@/server/social";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

/** The live pulse for the side column: recent key trades and new members. */
export const GET = handle(async () => NextResponse.json({ items: await pulse(8) }));
