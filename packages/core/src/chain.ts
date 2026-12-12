import { createPublicClient, defineChain, fallback, http, type Address, type PublicClient } from "viem";
import { envList } from "./env";

/**
 * Elysium mainnet: the chain every room, key, coin and trade lives on. Native coin HYPE.
 * Everything chain-specific is read from the env so a move needs no code change:
 *   NEXT_PUBLIC_CHAIN_ID, NEXT_PUBLIC_RPC_URL, NEXT_PUBLIC_EXPLORER_URL
 */
export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 99901);
const RPC = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const EXPLORER = (process.env.NEXT_PUBLIC_EXPLORER_URL || "https://elysium.kinetiq.xyz/explorer").replace(/\/$/, "");

export const chain = defineChain({
  id: CHAIN_ID,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
  blockExplorers: { default: { name: "Elysium explorer", url: EXPLORER } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

/** The native coin's ticker, shown next to every amount. */
export const NATIVE = chain.nativeCurrency.symbol;

export const explorerTx = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const explorerAddress = (address: string) => `${EXPLORER}/address/${address}`;

export const ADDRESSES = {
  keys: (process.env.NEXT_PUBLIC_KEYS_ADDRESS || "") as Address,
  roomAccess: (process.env.NEXT_PUBLIC_ROOM_ACCESS_ADDRESS || "") as Address,
  splitterFactory: (process.env.NEXT_PUBLIC_SPLITTER_FACTORY_ADDRESS || "") as Address,
  roomSwap: (process.env.NEXT_PUBLIC_ROOM_SWAP_ADDRESS || "") as Address,
};

/**
 * Montra pools: Uniswap v4 pools of native HYPE (currency0) against the coin (currency1), all with Montra's hook,
 * the dynamic-fee flag and tick spacing 200. Used to read a coin's price straight from its pool.
 */
export const MONTRA = {
  poolManager: (process.env.NEXT_PUBLIC_POOL_MANAGER || "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1") as Address,
  hook: (process.env.NEXT_PUBLIC_MONTRA_HOOK || "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC") as Address,
  fee: Number(process.env.NEXT_PUBLIC_MONTRA_POOL_FEE || 8388608),
  tickSpacing: Number(process.env.NEXT_PUBLIC_MONTRA_TICK_SPACING || 200),
};

const isAddr = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);
export const contractsDeployed = () => isAddr(ADDRESSES.keys);
export const swapDeployed = () => isAddr(ADDRESSES.roomSwap);

let client: PublicClient | null = null;

/** Server-side client over every configured RPC, falling back in order when one fails. */
export function publicClient(): PublicClient {
  if (client) return client;
  const urls = envList("RPC_URLS", RPC);
  client = createPublicClient({
    chain,
    transport: fallback(urls.map((u) => http(u, { timeout: 15_000, retryCount: 2 })), { rank: false }),
    // Multicall batching needs Multicall3, which Elysium has; set MULTICALL=0 on a bare local chain.
    batch: { multicall: process.env.MULTICALL !== "0" },
  }) as PublicClient;
  return client;
}

export const lower = (a: string) => a.toLowerCase();
