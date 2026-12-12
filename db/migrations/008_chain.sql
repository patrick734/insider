-- Which chain the indexed state below belongs to. The indexer compares it with NEXT_PUBLIC_CHAIN_ID on start and,
-- when the app has moved chains, clears the state read from the old one (see resetChainState in the indexer).
create table chain_meta (
  id       int primary key default 1 check (id = 1),
  chain_id bigint not null
);
-- A database that already indexed something was indexing Base mainnet (8453), the only chain before Elysium.
insert into chain_meta (id, chain_id) select 1, 8453 where exists (select 1 from indexer_cursors);
