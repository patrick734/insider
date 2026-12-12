import { redirect } from "next/navigation";

/** Invites live on the Points page (your link, paid invites, the leaderboard). */
export default function Invite() {
  redirect("/points#invite");
}
