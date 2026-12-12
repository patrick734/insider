# Insider

SocialFi on Elysium: posts, keys, receipts. Insider is a social feed where everyone has keys: holding someone's key
gets you into their holders chat and a share of their fees. Posts and coin calls carry on-chain receipts, in-app swaps
pay the person you swapped from, and PnL is verified from the chain.

## Layout

```
contracts/          Foundry: RoomKeys, RoomAccess, SplitterFactory + RoomFeeSplitter, RoomSwap (tests in contracts/test)
db/migrations/      Postgres schema, applied in order by `npm run migrate`
packages/core/      Shared code: chain config, ABIs, database, sessions, room access rules, chat rules
web/                Next.js app: every screen, desktop and mobile, plus the REST API (src/app/api)
services/realtime/  Room chat sockets (run as many as needed; Redis carries messages between them)
services/indexer/   Reads the contracts and room coins into Postgres; confirms swaps; rebuilds verified PnL
```

## How the pieces fit

- **Sign-in:** Privy (email, X, Farcaster or a wallet; embedded wallet for people without one). The wallet then signs
  a short message; the server checks it with viem, which covers plain wallets and smart wallets (ERC-1271 and ERC-6492)
  and sets an httpOnly session cookie.
- **Room access:** host, or at least one of the host's keys, or at least the host's threshold of the room's coin.
  Checked from indexed balances (with a direct `RoomAccess.canEnter` read as a fallback) when someone joins and again
  whenever their balance changes: the indexer publishes the change and the socket server drops them.
- **Chat:** browsers get a two-minute ticket from the web app and open a socket to the realtime service. Messages are
  checked (access, bans, mutes, slow mode, 5 per 10 seconds), stored in Postgres (partitioned by month) and fanned
  out through Redis. Hosts and mods can delete, mute, remove and set slow mode.
- **Chain:** Elysium mainnet (chain 99901, native coin HYPE). Coins launch on Montra and trade in its Uniswap v4
  pools (native HYPE against the coin, Montra's hook, dynamic fee, tick spacing 200).
- **Keys (RoomKeys):** price `(0.002 + 0.00015·s + 0.000002·min(s,40)²) × PRICE_SCALE` HYPE (scale set at deploy;
  10 by default, so the first key is 0.02 HYPE); 8% fee (4% host, 2% protocol, 2% holders); a flip
  fee from 4% down to 0 over 24 hours that goes to holders; creator's first key locked; 2-5 minute creator-only
  window; at most 5 keys and 10% of supply per buy; 30-minute sell cooldown. Holder rewards stream over 3 days, so
  buying right before a payout earns little. Fee changes are timelocked (2 days) and hard-capped (10%).
- **Swaps (RoomSwap):** trades a room's coin against HYPE straight in its Montra pool, with a minimum out and a
  deadline. A 1% room fee (owner-set, capped at 2%) is taken in HYPE and sent to the host's splitter (a CREATE2 clone
  whose address is known before it's deployed). The splitter pays 60% to the host, streams 20% to the host's key
  holders and sends 20% to the treasury. Quotes are the exact simulated fill (`RoomSwap.quote` as an `eth_call`).
  Swaps count toward verified PnL only from RoomSwap's `Swapped` event in the receipt.
- **Prices:** read from the Montra pool itself (PoolManager storage, now and at each past hour) and its `Swap` events;
  dollar values use HYPE/USD from Hyperliquid.

## Run it locally

Needs Node 22, Postgres 16 and Redis 7 (`docker compose up -d` starts both), and Foundry for the contracts.

```
cp .env.example web/.env.local      # then fill it in
npm install
npm run migrate
npm run seed                        # development data only
npm run dev                         # web on :3000
npm run realtime                    # chat sockets on :4001
npm run indexer                     # needs the contract addresses
```

Without `NEXT_PUBLIC_PRIVY_APP_ID`, set `DEV_LOGIN=1` to sign in as a seeded user (development only; refused in
production).

Contracts:

```
cd contracts
npm install                         # OpenZeppelin
forge test
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract RoomSwapFork   # swaps against live Montra pools
OWNER=0x… TREASURY=0x… forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --account <keystore> --broadcast
```

The script prints the addresses for the env file and the deploy block for `START_BLOCK`. Record them in
`contracts/deployments/elysium.json`; `deploy/setup.sh` reads it.

## Mainnet

Insider runs on Elysium only. Deployed on Elysium mainnet (block 23,009,220):

| Contract | Address |
|---|---|
| RoomKeys | [0xAdC8188f81Db6D8Cf9D62ec9D50C48d05Fa9d566](https://elysium.kinetiq.xyz/explorer/address/0xAdC8188f81Db6D8Cf9D62ec9D50C48d05Fa9d566) |
| RoomAccess | [0xFad118D51FA473A5e5A1d5C2975cD78811C2b9ab](https://elysium.kinetiq.xyz/explorer/address/0xFad118D51FA473A5e5A1d5C2975cD78811C2b9ab) |
| SplitterFactory | [0x6E724d544fAda2b4642685a8314F8c018197B5dc](https://elysium.kinetiq.xyz/explorer/address/0x6E724d544fAda2b4642685a8314F8c018197B5dc) |
| RoomSwap | [0x6023213bBB10Bd36CDF9d7352d418Bd9c3cAAf86](https://elysium.kinetiq.xyz/explorer/address/0x6023213bBB10Bd36CDF9d7352d418Bd9c3cAAf86) |
| RoomFeeSplitter (template every room's splitter is cloned from) | [0x405C690F2f6e929402ba8315e2Df3C4573E9D9bA](https://elysium.kinetiq.xyz/explorer/address/0x405C690F2f6e929402ba8315e2Df3C4573E9D9bA) |

Owner and treasury `0xc378896401Dd6c39F1BE8166803CEe8dFAB2d68b`. Key price scale 10 (first key 0.02 HYPE), swap fee
1%. Details in `contracts/deployments/elysium.json`, which `deploy/setup.sh` reads. The contracts haven't had a
third-party audit, so:

- Make `OWNER` a Safe multisig (the deploy script refuses to run without `OWNER` and `TREASURY`).
- The owner can't touch user funds: it can only change fee splits (2-day timelock, hard-capped at 10%), the
  protocol fee recipient, the 2-5 minute creator window and the swap fee (capped at 2%).
- Get an audit as soon as there's real value in key markets, and run a bug bounty after it.

Moving from Base: when the indexer starts on a different chain than the one its data came from, it clears the state
read from the old chain once (key markets and trades, balances, gates, fee events, swaps, PnL, tips and room coin
links). People, rooms, posts and chat stay. Hosts link their Elysium coin again.

## Renaming

The name lives in three env values: `NEXT_PUBLIC_BRAND_NAME`, `NEXT_PUBLIC_BRAND_DOMAIN` and
`NEXT_PUBLIC_BRAND_TAGLINE`. Change them and rebuild; nothing in the code mentions the name. The contracts use neutral
names (RoomKeys, RoomAccess, RoomFeeSplitter) so a rename never needs a redeploy. Internal identifiers (the `@insider`
package scope, cookie and token names) aren't shown to users.

## Demo server

`deploy/demo-setup.sh` puts the app online on an Ubuntu server that already runs Caddy, Node 22 and pm2, with sample
data and demo sign-in (a "DEMO" strip shows on every page; it switches itself off once a Privy App ID is set):

```
git clone https://github.com/patrick734/insider.git ~/insider
cd ~/insider && DOMAIN=insider.18-224-166-132.sslip.io bash deploy/demo-setup.sh
```

It installs Postgres and Redis if missing, writes `web/.env.local`, migrates, seeds, builds, starts `insider-web`
(port 3200) and `insider-realtime` (port 4101) under pm2 and adds the domain to Caddy. Run the same command again to
update. `*.sslip.io` names resolve to the IP inside them, so no DNS change is needed for a test address.

## Going live

`deploy/setup.sh` replaces the demo on the same server: its own database (`insider_live`, no sample data), real
sign-in through Privy, waitlist-first mode, the indexer and nightly backups.

```
cd ~/insider && git pull && bash deploy/setup.sh
```

It asks once for the Privy App ID, the project's X handle, and optionally a private Elysium RPC URL (the public one is used otherwise), an X
API bearer token (follow checks) and a link for moving HYPE onto Elysium, and keeps the answers in `~/.insider-live.env`
(private; edit or delete a line to change it). Run the same command again after each `git pull` to update.

- **Open to everyone.** There's no waitlist: anyone can sign in.
- **Points** at `/points`: X tasks (link X, follow, and like, reply, repost and quote the pinned post),
  invites that pay once the friend links X and finishes 3 tasks, and a leaderboard. In-app and daily activity
  (profile, posts, keys, chats, trades) also pays but isn't listed. Everything is decided on the server:
  - Reply and quote: the person pastes their post's link, checked through X's public embed data (no API plan).
  - Follow, like and repost: checked through the X API when `X_BEARER_TOKEN` is set; otherwise they count 15 seconds
    after the person taps the button (on trust).
  - Each task pays once per period; a new pinned post (`X_PINNED_POST`) starts a new round.

  Points aren't a token and have no cash value. Tasks and point values live in `web/src/server/points.ts`.
- **Key launch countdown**: `NEXT_PUBLIC_KEYS_OPEN_AT` (UTC, asked by setup) shows a countdown on the Keys page, the
  keys panel and the menu, and keeps opening, buying and selling keys off in the app until then.
- **Share links** `/s/CODE` show a preview card (`/api/og/CODE`: inviter, points, rank, code) and credit the inviter.
- **Health check** `/api/health` reports the database and Redis.
- **Backups** run at 03:17 into `~/insider-backups`, kept 14 days. Restore with
  `gunzip -c FILE.sql.gz | psql "$DATABASE_URL"`.

## Production notes

- Postgres behind a pooler (transaction mode), Redis managed, the web app, realtime and indexer as separate services.
- Several RPC URLs in `RPC_URLS` (comma-separated) for fallback.
- `ALLOWED_ORIGINS` on the realtime service, set to the site's origin.
- The indexer runs `ensure_partitions()` hourly so next month's message and notification partitions always exist.
