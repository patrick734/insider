import { NextResponse } from "next/server";
import { encodeFunctionData, isAddress, type Address } from "viem";
import { ADDRESSES, publicClient, roomSwapAbi, sql, swapDeployed } from "@insider/core";
import { HttpError, requireMe } from "@/server/auth";
import { body, handle } from "@/server/http";
import { rateLimit } from "@/server/redis";

const SLIPPAGE_BPS = BigInt(process.env.SWAP_SLIPPAGE_BPS || "100");
const DEADLINE_S = BigInt(process.env.SWAP_DEADLINE_SECONDS || "600");

/**
 * A quote for trading a room's coin against HYPE in its Montra pool, through RoomSwap. The quote is the exact
 * simulated fill (RoomSwap.quote, run as an eth_call); the returned transaction carries a minimum out and a deadline,
 * and RoomSwap sends the room fee to the host's fee splitter on-chain.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireMe();
  if (!swapDeployed()) throw new HttpError(503, "In-app swaps open soon.");
  if (!(await rateLimit(`quote:${me.id}`, 30, 60))) throw new HttpError(429, "Too many quotes. Wait a minute.");
  const b = await body<{ room: string; side: "buy" | "sell"; amount: string }>(req);
  const [room] = await sql()`select r.id, r.coin_address, h.address as host from rooms r join users h on h.id = r.host_id where r.slug = ${b.room}`;
  if (!room?.coin_address) throw new HttpError(400, "This room has no coin linked.");
  if (!/^\d{1,78}$/.test(String(b.amount)) || BigInt(b.amount) === 0n) throw new HttpError(400, "Enter an amount.");
  const coin = room.coin_address as Address;
  const host = room.host as Address;
  if (!isAddress(coin) || !isAddress(host)) throw new HttpError(400, "Bad coin.");
  const isBuy = b.side !== "sell";
  const amount = BigInt(b.amount);

  let out: bigint;
  try {
    const sim = await publicClient().simulateContract({ address: ADDRESSES.roomSwap, abi: roomSwapAbi, functionName: "quote", args: [coin, isBuy, amount], account: me.address as Address });
    out = sim.result;
  } catch {
    throw new HttpError(502, "No pool for that coin right now.");
  }
  if (out === 0n) throw new HttpError(400, "That amount is too small to trade.");
  const minOut = (out * (10_000n - SLIPPAGE_BPS)) / 10_000n;
  const deadline = BigInt(Math.floor(Date.now() / 1000)) + DEADLINE_S;
  const data = isBuy
    ? encodeFunctionData({ abi: roomSwapAbi, functionName: "buy", args: [coin, host, minOut, deadline] })
    : encodeFunctionData({ abi: roomSwapAbi, functionName: "sell", args: [coin, host, amount, minOut, deadline] });
  const feeBps = await publicClient().readContract({ address: ADDRESSES.roomSwap, abi: roomSwapAbi, functionName: "feeBps" });

  return NextResponse.json({
    buyAmount: out.toString(),
    minBuyAmount: minOut.toString(),
    allowanceTarget: isBuy ? null : ADDRESSES.roomSwap,
    feeBps: Number(feeBps),
    tx: { to: ADDRESSES.roomSwap, data, value: isBuy ? amount.toString() : "0" },
    roomId: String(room.id),
  });
});
