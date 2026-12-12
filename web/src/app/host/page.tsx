import { redirect } from "next/navigation";
import { getMe } from "@/server/auth";

/** There's no separate hosting step any more: everyone opens their own keys from their profile. */
export default async function HostPage() {
  const me = await getMe();
  redirect(me ? `/u/${me.handle ?? me.address}?keys=1` : "/keys");
}
