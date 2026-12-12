import { redirect } from "next/navigation";

/** The founder waitlist is gone: everyone gets in, and invites and rank live on the Points page. */
export default function Waitlist() {
  redirect("/points");
}
