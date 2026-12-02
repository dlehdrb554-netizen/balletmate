-- Spatially ranked academy search. Existing active-row trigram indexes are reused.
-- SECURITY INVOKER preserves caller RLS visibility.
create extension if not exists pg_trgm;

drop function if exists public.search_studios(text, integer);
drop function if exists public.search_studios(text, double precision, double precision, double precision, double precision, double precision, double precision, integer);

create or replace function public.search_studios(
  p_query text,
  p_lat float8 default null,
  p_lng float8 default null,
  p_north float8 default null,
  p_south float8 default null,
  p_east float8 default null,
  p_west float8 default null,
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
      regexp_split_to_array(btrim(coalesce(p_query, '')), '[[:space:]]+') as tokens,
      greatest(1, least(coalesce(p_limit, 10), 10)) as lim
  ),
  filtered as (
    select s.*, i.q, i.tokens, i.lim
    from public.studios s
    cross join input i
    where s.is_active = true
      and length(i.q) between 2 and 100
      and (
        s.name ilike '%' || i.q || '%'
        or coalesce(s.district,'') ilike '%' || i.q || '%'
        or coalesce(s.address,'') ilike '%' || i.q || '%'
        or (
          cardinality(i.tokens) > 1
          and (
            not exists (
              select 1 from unnest(i.tokens) t(token)
              where t.token <> '' and s.name not ilike '%' || t.token || '%'
            )
            or (
              (coalesce(s.district,'') ilike '%' || i.tokens[1] || '%'
               or coalesce(s.address,'') ilike '%' || i.tokens[1] || '%')
              and not exists (
                select 1 from unnest(i.tokens) with ordinality t(token,pos)
                where t.pos > 1 and t.token <> ''
                  and s.name not ilike '%' || t.token || '%'
              )
            )
            or not exists (
              select 1 from unnest(i.tokens) t(token)
              where t.token <> ''
                and (coalesce(s.district,'') ilike '%' || t.token || '%') is not true
                and (coalesce(s.address,'') ilike '%' || t.token || '%') is not true
            )
          )
        )
      )
  ),
  ranked as (
    select f.*,
      exists (
        select 1 from unnest(f.tokens) t(token)
        where length(t.token) >= 2
          and (coalesce(f.district,'') ilike '%' || t.token || '%'
               or coalesce(f.address,'') ilike '%' || t.token || '%')
      ) as has_region_match,
      (
        f.latitude is not null and f.longitude is not null
        and p_north is not null and p_south is not null
        and p_east is not null and p_west is not null
        and f.latitude between least(p_south,p_north) and greatest(p_south,p_north)
        and (
          (p_west <= p_east and f.longitude between p_west and p_east)
          or (p_west > p_east and (f.longitude >= p_west or f.longitude <= p_east))
        )
      ) as in_viewport,
      case
        when f.latitude is null or f.longitude is null or p_lat is null or p_lng is null then null
        else 2 * 6371 * asin(sqrt(least(1.0, greatest(0.0,
          power(sin(radians(f.latitude - p_lat) / 2), 2)
          + cos(radians(p_lat)) * cos(radians(f.latitude))
          * power(sin(radians(f.longitude - p_lng) / 2), 2)
        ))))
      end as distance_km
    from filtered f
  )
  select r.id, r.name, r.latitude, r.longitude, r.district, r.address,
         r.tags, r.price_per_class, r.coupon_available, r.adult_classes,
         r.kids_classes, r.levels, r.days, r.time_slots, r.duration_minutes,
         r.rating, r.description, r.phone, r.website_url, r.source_url,
         r.source_name, r.verified_at, r.is_active
  from ranked r
  order by
    -- Exact academy-name intent: exact/prefix match leads only for longer names.
    case when length(r.q) >= 4 and lower(r.name) = lower(r.q) then 0
         when length(r.q) >= 4 and lower(r.name) like lower(r.q) || '%' then 1
         else 2 end,
    -- If query contains a location token, matching that location leads.
    case when r.has_region_match then 0 else 1 end,
    -- For generic queries, viewport membership leads.
    case when not r.has_region_match and r.in_viewport then 0
         when not r.has_region_match then 1 else 0 end,
    r.distance_km nulls last,
    r.name,
    r.id
  limit (select lim from input);
$$;

revoke all on function public.search_studios(text,float8,float8,float8,float8,float8,float8,integer) from public;
grant execute on function public.search_studios(text,float8,float8,float8,float8,float8,float8,integer) to anon, authenticated;

select routine_name, security_type
from information_schema.routines
where routine_schema='public' and routine_name='search_studios';
