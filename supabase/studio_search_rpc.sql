-- Server-side academy search for the Balletmate search overlay.
-- Uses the existing pg_trgm indexes created by studio_search_performance.sql.
-- Safe to re-run. SECURITY INVOKER preserves the caller's RLS visibility.
-- Keep the existing raw pg_trgm indexes and add matching indexes for the
-- whitespace/punctuation-insensitive expressions used by this RPC.

create extension if not exists pg_trgm;

create index if not exists studios_active_name_normalized_trgm_idx
  on public.studios using gin (
    (regexp_replace(lower(name), '[[:space:]·ㆍ()_./-]', '', 'g')) gin_trgm_ops
  ) where is_active = true;

create index if not exists studios_active_location_normalized_trgm_idx
  on public.studios using gin (
    (regexp_replace(lower(coalesce(district, '') || ' ' || coalesce(address, '')), '[[:space:]·ㆍ()_./-]', '', 'g')) gin_trgm_ops
  ) where is_active = true;

create or replace function public.search_studios(
  p_query text,
  p_limit integer default 10
)
returns setof public.studios
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with input as (
    select
      btrim(coalesce(p_query, '')) as raw_query,
      regexp_split_to_array(btrim(coalesce(p_query, '')), '[[:space:]]+') as tokens,
      greatest(1, least(coalesce(p_limit, 10), 10)) as result_limit
  )
  select s.*
  from public.studios s
  cross join input i
  where s.is_active = true
    and length(i.raw_query) between 2 and 100
    and (
      s.name ilike '%' || i.raw_query || '%'
      or coalesce(s.district, '') ilike '%' || i.raw_query || '%'
      or coalesce(s.address, '') ilike '%' || i.raw_query || '%'
      or regexp_replace(lower(s.name), '[[:space:]·ㆍ()_./-]', '', 'g')
        like '%' || regexp_replace(lower(i.raw_query), '[[:space:]·ㆍ()_./-]', '', 'g') || '%'
      or regexp_replace(lower(coalesce(s.district, '') || ' ' || coalesce(s.address, '')), '[[:space:]·ㆍ()_./-]', '', 'g')
        like '%' || regexp_replace(lower(i.raw_query), '[[:space:]·ㆍ()_./-]', '', 'g') || '%'
      or (
        cardinality(i.tokens) > 1
        and not exists (
          select 1
          from unnest(i.tokens) as token
          where token <> ''
            and concat_ws(' ', s.district, s.address) not ilike '%' || token || '%'
        )
      )
    )
  order by
    case
      when lower(s.name) = lower(i.raw_query) then 0
      when lower(s.name) like lower(i.raw_query) || '%' then 1
      when s.name ilike '%' || i.raw_query || '%' then 2
      else 3
    end,
    s.name,
    s.id
  limit (select result_limit from input);
$$;

revoke all on function public.search_studios(text, integer) from public;
grant execute on function public.search_studios(text, integer) to anon, authenticated;

-- Quick permission/signature check.
select
  routine_name,
  security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name = 'search_studios';
