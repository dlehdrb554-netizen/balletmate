-- Allow authenticated Balletmate admins to intentionally restore a previously excluded studio.
-- Discovery and all non-admin inserts remain protected by the exclusion trigger.
create or replace function public.block_excluded_studio_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  candidate_name text;
  candidate_url text;
begin
  if auth.uid() is not null and public.is_balletmate_admin() then
    return new;
  end if;

  candidate_name := lower(regexp_replace(trim(coalesce(new.name, '')), '[^a-z0-9가-힣]', '', 'g'));
  candidate_url := nullif(regexp_replace(trim(coalesce(new.source_url, '')), '/+$', ''), '');

  if exists (
    select 1
    from public.studio_discovery_exclusions e
    where e.is_active
      and (
        (candidate_url is not null and e.source_url = candidate_url)
        or (
          candidate_name <> ''
          and e.normalized_name = candidate_name
          and e.latitude is not null
          and e.longitude is not null
          and new.latitude is not null
          and new.longitude is not null
          and sqrt(
            power((e.latitude - new.latitude) * 111.0, 2)
            + power((e.longitude - new.longitude) * 111.0 * cos(radians(new.latitude)), 2)
          ) <= 0.035
        )
      )
  ) then
    return null;
  end if;

  return new;
end;
$function$;
