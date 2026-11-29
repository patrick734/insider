-- One-time move of a live database from Base to Elysium (deploy/setup.sh runs it once, after a backup).
-- Clears everything that was read from Base or priced in ETH: key markets and trades, fee splits, coin balances,
-- Base coins (unlinked from rooms and gates), watchlist coins, tips and the trades attached to calls.
-- People, follows, rooms, chat, posts, articles, invites, points and the waitlist stay as they are.
begin;
truncate key_trades, key_balances, key_markets, fee_events, splitters, coin_balances, tracked_coins, gates, pnl_stats, coin_prices;
delete from indexer_cursors;
update rooms set coin_address = null;
delete from watchlist_items;
delete from coins;
delete from tips;
update posts set trade = null where trade is not null;
commit;
