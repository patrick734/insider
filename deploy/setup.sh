#!/usr/bin/env bash
# Live setup (no demo): its own database (insider_live), real sign-in through Privy, the indexer,
# and nightly database backups. Asks for each setting once and keeps the answers in ~/.insider-live.env (private).
# Run it again any time to update: it pulls nothing itself, so run `git pull` first.
#
#   cd ~/insider && git pull && bash deploy/setup.sh
set -euo pipefail

APP="$(cd "$(dirname "$0")/.." && pwd)"
CONF="$HOME/.insider-live.env"
WEB_PORT="${WEB_PORT:-3200}"
RT_PORT="${RT_PORT:-4101}"
REDIS_DB="${REDIS_DB:-4}"
DB_NAME="${DB_NAME:-insider_live}"

touch "$CONF" && chmod 600 "$CONF"
# shellcheck disable=SC1090
. "$CONF"

ask() { # ask VAR "Question" default secret
  local var=$1 q=$2 def=${3:-} secret=${4:-}
  if [ -n "${!var:-}" ]; then return; fi
  local v
  if [ -n "$secret" ]; then read -rsp "$q: " v; echo; else read -rp "$q${def:+ [$def]}: " v; fi
  v=${v:-$def}
  printf -v "$var" '%s' "$v"
  printf '%s=%q\n' "$var" "$v" >> "$CONF"
}

echo "== Settings (saved in $CONF; edit or delete a line there to change it)"
ask DOMAIN "Domain" "insider.family"
ask PRIVY_APP_ID "Privy App ID" "cmwrox1vk01mb0hjqixvfsfiy"
ask X_HANDLE "Project X handle (without @)" "inderdotfam"
ask PRIVY_APP_SECRET "Privy App Secret (kept private; Enter to skip if identity tokens are on)" "" secret
ask ELYSIUM_RPC_URL "Private Elysium RPC URL (kept private; Enter to use the public one)" "" secret
ask X_BEARER_TOKEN "X API bearer token, optional: checks follow, like and repost for real (Enter to skip; they count on a tap instead)" "" secret
ask X_PINNED_POST "Link to your pinned X post, the one the tasks are about (Enter to skip only if you set the bearer token)" ""
ask KEYS_OPEN_AT "When key trading opens, in UTC (shows a countdown until then; type none for no countdown)" "2027-01-07 16:00"
ask BRIDGE_URL "Link where people move HYPE onto Elysium, shown on the deposit screen (Enter to skip)" ""
ask LEGAL_ENTITY "Legal name of who runs the site, for the terms (Enter to skip)" ""
ask LEGAL_EMAIL "Contact email shown in the terms (Enter to use your X handle instead)" ""
ask LEGAL_JURISDICTION "Governing law for the terms, e.g. England and Wales (Enter to skip)" ""
[ -n "$PRIVY_APP_ID" ] || { echo "A Privy App ID is required."; exit 1; }
INDEX_INTERVAL_MS=2000
INDEX_PACE_MS=0
if [ -z "$ELYSIUM_RPC_URL" ]; then
  INDEX_INTERVAL_MS=4000
  INDEX_PACE_MS=300
  echo "No private RPC URL: the chain indexer uses the public Elysium endpoint, paced to stay under its limits."
fi

# Contract addresses come from contracts/deployments/elysium.json once the contracts are deployed there.
DEPLOYMENT="$APP/contracts/deployments/elysium.json"
dep() { [ -f "$DEPLOYMENT" ] && node -e 'const d=require(process.argv[1]);const v=process.argv[2].split(".").reduce((o,k)=>o&&o[k],d);process.stdout.write(v==null?"":String(v))' "$DEPLOYMENT" "$1" || true; }
KEYS_ADDRESS="$(dep contracts.RoomKeys)"
ROOM_ACCESS_ADDRESS="$(dep contracts.RoomAccess)"
SPLITTER_FACTORY_ADDRESS="$(dep contracts.SplitterFactory)"
ROOM_SWAP_ADDRESS="$(dep contracts.RoomSwap)"
KEY_PRICE_SCALE="$(dep keyPriceScale)"
START_BLOCK="$(dep startBlock)"
if [ -z "$KEYS_ADDRESS" ]; then echo "No Elysium deployment yet: keys and in-app swaps stay off until contracts/deployments/elysium.json exists."; fi

echo "== Postgres and Redis"
if ! command -v psql >/dev/null; then sudo apt-get update -qq && sudo apt-get install -y -qq postgresql; fi
if ! command -v redis-server >/dev/null; then sudo apt-get update -qq && sudo apt-get install -y -qq redis-server; fi
sudo systemctl enable --now postgresql >/dev/null
sudo systemctl enable --now redis-server >/dev/null
PASS_FILE="$HOME/.insider-db-pass"
[ -f "$PASS_FILE" ] || (umask 077 && openssl rand -hex 16 > "$PASS_FILE")
DB_PASS="$(cat "$PASS_FILE")"
cd /tmp
if ! sudo -u postgres psql -tAc "select 1 from pg_roles where rolname = 'insider'" | grep -q 1; then
  sudo -u postgres psql -qc "create role insider login password '$DB_PASS'"
fi
if ! sudo -u postgres psql -tAc "select 1 from pg_database where datname = '$DB_NAME'" | grep -q 1; then
  sudo -u postgres createdb -O insider "$DB_NAME"
fi
cd "$APP"

echo "== Environment (web/.env.local)"
SECRET_FILE="$HOME/.insider-session-secret"
[ -f "$SECRET_FILE" ] || (umask 077 && openssl rand -hex 32 > "$SECRET_FILE")
umask 077
cat > "$APP/web/.env.local" <<ENV
DATABASE_URL=postgres://insider:$DB_PASS@127.0.0.1:5432/$DB_NAME
REDIS_URL=redis://127.0.0.1:6379/$REDIS_DB
SESSION_SECRET=$(cat "$SECRET_FILE")
NEXT_PUBLIC_CHAIN_ID=99901
RPC_URLS=${ELYSIUM_RPC_URL:+$ELYSIUM_RPC_URL,}https://rpc.elysium.kinetiq.xyz
NEXT_PUBLIC_RPC_URL=https://rpc.elysium.kinetiq.xyz
NEXT_PUBLIC_EXPLORER_URL=https://elysium.kinetiq.xyz/explorer
NEXT_PUBLIC_KEYS_ADDRESS=$KEYS_ADDRESS
NEXT_PUBLIC_ROOM_ACCESS_ADDRESS=$ROOM_ACCESS_ADDRESS
NEXT_PUBLIC_SPLITTER_FACTORY_ADDRESS=$SPLITTER_FACTORY_ADDRESS
NEXT_PUBLIC_ROOM_SWAP_ADDRESS=$ROOM_SWAP_ADDRESS
NEXT_PUBLIC_KEY_PRICE_SCALE=${KEY_PRICE_SCALE:-10}
NEXT_PUBLIC_BRIDGE_URL=$BRIDGE_URL
START_BLOCK=${START_BLOCK:-0}
NEXT_PUBLIC_SITE_URL=https://$DOMAIN
NEXT_PUBLIC_BRAND_DOMAIN=$DOMAIN
NEXT_PUBLIC_REALTIME_URL=wss://$DOMAIN
NEXT_PUBLIC_PRIVY_APP_ID=$PRIVY_APP_ID
PRIVY_APP_SECRET=$PRIVY_APP_SECRET
NEXT_PUBLIC_PROJECT_X_HANDLE=$X_HANDLE
NEXT_PUBLIC_LEGAL_ENTITY="$LEGAL_ENTITY"
NEXT_PUBLIC_LEGAL_EMAIL=$LEGAL_EMAIL
NEXT_PUBLIC_LEGAL_JURISDICTION="$LEGAL_JURISDICTION"
X_BEARER_TOKEN=$X_BEARER_TOKEN
X_PINNED_POST=$X_PINNED_POST
NEXT_PUBLIC_KEYS_OPEN_AT="${KEYS_OPEN_AT/none/}"
ALLOWED_ORIGINS=https://$DOMAIN
WEB_PORT=$WEB_PORT
REALTIME_PORT=$RT_PORT
UPLOAD_DIR=$HOME/insider-uploads-live
INDEXER=1
INDEX_INTERVAL_MS=$INDEX_INTERVAL_MS
INDEX_PACE_MS=$INDEX_PACE_MS
ENV
umask 022

echo "== Install, migrate, build"
npm ci --no-audit --no-fund
set -a; . "$APP/web/.env.local"; set +a
(cd packages/core && npx tsx src/scripts/migrate.ts)
(cd web && npm run build)

echo "== Start with pm2 (replaces the demo processes)"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save >/dev/null

echo "== Caddy"
if sudo grep -q "/usr/share/caddy" /etc/caddy/Caddyfile; then
  sudo mv /etc/caddy/Caddyfile /etc/caddy/Caddyfile.default.bak
  sudo touch /etc/caddy/Caddyfile
fi
if ! sudo grep -q "^$DOMAIN {" /etc/caddy/Caddyfile; then
  sudo tee -a /etc/caddy/Caddyfile >/dev/null <<CADDY

$DOMAIN {
	encode zstd gzip
	handle /ws* {
		reverse_proxy 127.0.0.1:$RT_PORT
	}
	handle {
		reverse_proxy 127.0.0.1:$WEB_PORT
	}
}
CADDY
fi
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
sudo systemctl reload caddy

echo "== Nightly backups (03:17, kept 14 days in ~/insider-backups)"
mkdir -p "$HOME/insider-backups"
( crontab -l 2>/dev/null | grep -v "# insider-backup" ; echo "17 3 * * * DB_NAME=$DB_NAME bash $APP/deploy/backup.sh >> $HOME/insider-backups/backup.log 2>&1 # insider-backup" ) | crontab -

echo
echo "Live: https://$DOMAIN  (health check: https://$DOMAIN/api/health)"
echo "Points and leaderboard: https://$DOMAIN/points"
