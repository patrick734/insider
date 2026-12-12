import { NextResponse } from "next/server";
import { isHash } from "viem";
import { sql } from "@insider/core";
import { HttpError, requireMe } from "@/server/auth";
import { body, handle } from "@/server/http";

/**
 * Note a swap the user just sent through a room. Only the hash is taken from the client: the indexer reads the
 * amounts from RoomSwap's Swapped event in the receipt, and only then does the swap count toward verified PnL.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireMe();
  const b = await body<{ txHash: string; roomId: string }>(req);
  if (!isHash(b.txHash) || !/^\d+$/.test(String(b.roomId))) throw new HttpError(400, "Bad swap.");
  const [room] = await sql()`select coin_address from rooms where id = ${b.roomId}`;
  if (!room?.coin_address) throw new HttpError(400, "This room has no coin linked.");
  await sql()`
    insert into swaps (tx_hash, user_id, room_id, coin, side, eth_wei, token_amount)
    values (${b.txHash.toLowerCase()}, ${me.id}, ${b.roomId}, ${String(room.coin_address).toLowerCase()}, 'buy', 0, 0)
    on conflict do nothing`;
  return NextResponse.json({ ok: true });
});
