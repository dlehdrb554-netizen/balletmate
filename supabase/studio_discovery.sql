-- DEPRECATED: Kakao-based persistent studio discovery has been retired.
-- Do not recreate discovery regions, cursors, logs, or register_discovered_studio().
-- Use search-studios-kakao for live-only results. Apply
-- supabase/retire_kakao_discovery.sql once to remove obsolete database RPCs.
do $$ begin
  raise notice 'Kakao persistent discovery is retired; no schema or data changes were made.';
end $$;
