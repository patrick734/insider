import type { Metadata } from "next";
import { RoomView } from "@/components/room-view";
import { roomBySlug } from "@/server/queries";
import { SITE } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const room = await roomBySlug((await params).slug);
  return room ? { title: room.title, description: room.topic ?? `${room.title} on ${SITE.name}` } : {};
}

export default async function RoomPage({ params }: { params: Promise<{ slug: string }> }) {
  return <RoomView slug={(await params).slug} />;
}
