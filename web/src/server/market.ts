import "server-only";
import { encodeAbiParameters, erc20Abi, keccak256, parseAbi, parseAbiItem, type Address, type Hex } from "viem";
import { MONTRA, publicClient } from "@insider/core";
import { redis } from "./redis";

export type Market = {
  /** USD values need the HYPE price; null when it can't be fetched (the HYPE values below still show). */
  priceUsd: number | null;
  mcUsd: number | null;
  volume24hUsd: number | null;
  priceHype: number | null;
  mcHype: number | null;
  volume24hHype: number | null;
  change24h: number | null;
  /** Hourly prices for the last day, oldest first. */
  spark: number[];
};

const poolManagerAbi = parseAbi(["function extsload(bytes32 slot) view returns (bytes32)"]);
const swapEvent = parseAbiItem("event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)");
/** Slot of `pools` in Uniswap v4's PoolManager; a pool's slot0 is keccak256(poolId, POOLS_SLOT). */
const POOLS_SLOT = 6n;
const HOUR = 3600;

async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const r = redis();
  const hit = await r?.get(key).catch(() => null);
  if (hit) return JSON.parse(hit) as T;
  const v = await fn();
  await r?.set(key, JSON.stringify(v), "EX", ttl).catch(() => {});
  return v;
}

/** The Montra pool id for a coin: HYPE (currency0, address zero) against the coin, Montra's hook and fee settings. */
export function poolId(coin: Address): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }],
      ["0x0000000000000000000000000000000000000000", coin, MONTRA.fee, MONTRA.tickSpacing, MONTRA.hook],
    ),
  );
}

/** HYPE per coin from a sqrtPriceX96 (currency1 per currency0), adjusted for the coin's decimals. */
const hypePerCoin = (sqrtPriceX96: bigint, decimals: number) => {
  if (sqrtPriceX96 === 0n) return null;
  const coinPerHype = (Number(sqrtPriceX96) / 2 ** 96) ** 2 / 10 ** (decimals - 18);
  return coinPerHype > 0 ? 1 / coinPerHype : null;
};

async function sqrtPriceAt(slot: Hex, blockNumber?: bigint) {
  const v = await publicClient().readContract({ address: MONTRA.poolManager, abi: poolManagerAbi, functionName: "extsload", args: [slot], blockNumber });
  return BigInt(v) & ((1n << 160n) - 1n);
}

/** Average block time, measured over the last 100k blocks and cached for an hour. */
async function blocksPerSecond(head: bigint): Promise<number> {
  return cached("elysium:bps", HOUR, async () => {
    const back = head > 100_000n ? 100_000n : head;
    const [a, b] = await Promise.all([publicClient().getBlock({ blockNumber: head }), publicClient().getBlock({ blockNumber: head - back })]);
    return Number(back) / Math.max(1, Number(a.timestamp - b.timestamp));
  });
}

/** HYPE in USD (Hyperliquid's mid price by default; HYPE_USD_URL changes the source). Cached a minute. */
export async function hypeUsd(): Promise<number | null> {
  return cached("hype:usd", 60, async () => {
    try {
      const url = process.env.HYPE_USD_URL || "https://api.hyperliquid.xyz/info";
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "allMids" }), signal: AbortSignal.timeout(5000) });
      const p = Number((await r.json())?.HYPE);
      return Number.isFinite(p) && p > 0 ? p : null;
    } catch {
      return null;
    }
  });
}

/**
 * Price, market cap, 24h change, volume and an hourly sparkline for a coin, read from its Montra pool on Elysium:
 * the pool's price from PoolManager storage (now and at each past hour), volume from the pool's Swap events.
 * Cached a minute. Null when the coin has no pool.
 */
export async function market(coin: string | null): Promise<Market | null> {
  if (!coin || !/^0x[0-9a-fA-F]{40}$/.test(coin)) return null;
  return cached(`market:${coin.toLowerCase()}`, 60, async () => {
    try {
      const c = publicClient();
      const id = poolId(coin as Address);
      const slot = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [id, POOLS_SLOT]));
      const [head, decimals, supply, usd] = await Promise.all([
        c.getBlockNumber(),
        c.readContract({ address: coin as Address, abi: erc20Abi, functionName: "decimals" }),
        c.readContract({ address: coin as Address, abi: erc20Abi, functionName: "totalSupply" }),
        hypeUsd(),
      ]);
      const price = hypePerCoin(await sqrtPriceAt(slot, head), decimals);
      if (price == null) return null;
      const perHour = BigInt(Math.round((await blocksPerSecond(head)) * HOUR));
      const dayAgo = head > perHour * 24n ? head - perHour * 24n : 0n;

      const hours = Array.from({ length: 24 }, (_, i) => head - perHour * BigInt(24 - i)).filter((b) => b > 0n);
      const past = await Promise.all(hours.map((b) => sqrtPriceAt(slot, b).then((s) => hypePerCoin(s, decimals)).catch(() => null)));
      const spark = [...past.filter((p): p is number => p != null), price];
      const open = past[0] ?? null;

      let volumeWei = 0n;
      const logs = await c.getLogs({ address: MONTRA.poolManager, event: swapEvent, args: { id }, fromBlock: dayAgo, toBlock: head }).catch(() => []);
      for (const l of logs) volumeWei += l.args.amount0! < 0n ? -l.args.amount0! : l.args.amount0!;
      const volume = Number(volumeWei) / 1e18;

      const mc = price * (Number(supply) / 10 ** decimals);
      return {
        priceHype: price,
        mcHype: mc,
        volume24hHype: volume,
        priceUsd: usd ? price * usd : null,
        mcUsd: usd ? mc * usd : null,
        volume24hUsd: usd ? volume * usd : null,
        change24h: open ? (price / open - 1) * 100 : null,
        spark: spark.length > 1 ? spark : [],
      };
    } catch {
      return null;
    }
  });
}
