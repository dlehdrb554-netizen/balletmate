-- Speed up database-first academy search in the search overlay.
-- The application queries active studios with ILIKE substring matching.
begin;
create extension if not exists pg_trgm;
create index if not exists studios_active_name_trgm_idx
  on public.studios using gin (name gin_trgm_ops) where is_active = true;
create index if not exists studios_active_district_trgm_idx
  on public.studios using gin (district gin_trgm_ops) where is_active = true;
create index if not exists studios_active_address_trgm_idx
  on public.studios using gin (address gin_trgm_ops) where is_active = true;
commit;

-- Verify the three search indexes exist.
select indexname
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'studios_active_name_trgm_idx',
    'studios_active_district_trgm_idx',
    'studios_active_address_trgm_idx'
  )
order by indexname;
