-- Server-side academy search for the Balletmate search overlay.
-- Reuses the active-row pg_trgm indexes from studio_search_performance.sql.
-- SECURITY INVOKER preserves the caller's RLS visibility.
-- No normalized expression indexes or per-row regexp_replace calls are required.

create extension if not exists pg_trgm;

drop index if exists public.studios_active_name_normalized_trgm_idx;
drop index if exists public.studios_active_location_normalized_trgm_idx;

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
      btrim(coalesce(p_query, '')) as q,
      regexp_split_to_array(
        btrim(coalesce(p_query, '')),
        '[[:space:]]+'
      ) as tokens,
      greatest(1, least(coalesce(p_limit, 10), 10)) as lim
  ),
  filtered as (
    select
      s as studio,
      i.q,
      i.lim
    from public.studios s
    cross join input i
    where s.is_active = true
      and length(i.q) between 2 and 100
      and (
        -- Partial district queries intentionally match the full district name:
        -- "강남" matches "강남구", just as "강서" matches "강서구".
        s.name ilike '%' || i.q || '%'
        or s.district ilike '%' || i.q || '%'
        or s.address ilike '%' || i.q || '%'
        or (
          cardinality(i.tokens) > 1
          and (
            not exists (
              select 1
              from unnest(i.tokens) as t(token)
              where t.token <> ''
                and s.name not ilike '%' || t.token || '%'
            )
            or (
              (
                s.district ilike '%' || i.tokens[1] || '%'
                or s.address ilike '%' || i.tokens[1] || '%'
              )
              and not exists (
                select 1
                from unnest(i.tokens) with ordinality as t(token, position)
                where t.position > 1
                  and t.token <> ''
                  and s.name not ilike '%' || t.token || '%'
              )
            )
            or not exists (
              select 1
              from unnest(i.tokens) as t(token)
              where t.token <> ''
                and (s.district ilike '%' || t.token || '%') is not true
                and (s.address ilike '%' || t.token || '%') is not true
            )
          )
        )
      )
  ),
  ranked as (
    select
      f.studio,
      f.lim,
      row_number() over (
        order by
          -- Seoul academies always precede non-Seoul academies.
          case
            when coalesce((f.studio).district, '') ilike '%서울%'
              or coalesce((f.studio).address, '') ilike '%서울%'
            then 0
            else 1
          end,
          -- For short district queries, prefer matching district prefixes.
          case
            when coalesce((f.studio).district, '') ilike f.q || '%' then 0
            when coalesce((f.studio).district, '') ilike '%' || f.q || '%' then 1
            else 2
          end,
          case
            when lower((f.studio).name) = lower(f.q) then 0
            when lower((f.studio).name) like lower(f.q) || '%' then 1
            when (f.studio).name ilike '%' || f.q || '%' then 2
            else 3
          end,
          (f.studio).name,
          (f.studio).id
      ) as row_num
    from filtered f
  )
  select (r.studio).*
  from ranked r
  where r.row_num <= r.lim
  order by r.row_num;
$$;

revoke all on function public.search_studios(text, integer) from public;
grant execute on function public.search_studios(text, integer) to anon, authenticated;

select
  routine_name,
  security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name = 'search_studios';
