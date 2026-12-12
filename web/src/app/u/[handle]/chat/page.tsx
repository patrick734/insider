import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomView } from "@/components/room-view";
import { userByHandleOrAddress } from "@/server/queries";
import { personalRoomSlug } from "@/server/social";
import { displayName } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const u = await userByHandleOrAddress((await params).handle);
  return u ? { title: `${displayName(u)} · holders chat` } : {};
}

/** A person's holders chat: open to their key holders (and their coin's holders, if they set a coin). */
export default async function HoldersChat({ params }: { params: Promise<{ handle: string }> }) {
  const u = await userByHandleOrAddress((await params).handle);
  if (!u) notFound();
  return <RoomView slug={await personalRoomSlug(u)} />;
}
