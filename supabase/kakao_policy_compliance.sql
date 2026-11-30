-- Kakao Local API policy compliance and historical data cleanup.
-- Safe to rerun. Removes Kakao API response-derived data from persistent storage.
-- This app elects to remove all Kakao-derived values, including place ID and landing URL.
-- NEIS and independently user-entered data remain. Related user content is preserved.

begin;

-- Stop scheduled Kakao discovery / verification jobs.
select cron.unschedule(jobid)
from cron.job
where jobname ilike '%kakao%'
   or jobname = 'balletmate-studio-discovery';

-- Prevent the old discovery RPC from writing Kakao response data to studios.
revoke all on function public.register_discovered_studio(
  text, double precision, double precision, text, text, text, text
) from public, anon, authenticated, service_role;

-- Remove every Kakao Local API response-derived field from NEIS staging.
update public.neis_ballet_academy_candidates
set kakao_name = null,
    kakao_address = null,
    kakao_phone = null,
    kakao_latitude = null,
    kakao_longitude = null,
    kakao_match_score = null,
    kakao_match_reason = null,
    kakao_checked_at = null,
    kakao_status = 'pending',
    updated_at = now()
where kakao_name is not null
   or kakao_address is not null
   or kakao_phone is not null
   or kakao_latitude is not null
   or kakao_longitude is not null
   or kakao_match_score is not null
   or kakao_match_reason is not null
   or kakao_checked_at is not null
   or kakao_status <> 'pending';

-- Verification/discovery logs contain API-derived counts and match results.
delete from public.neis_ballet_kakao_verification_runs;
delete from public.studio_discovery_runs;

-- Prevent history/audit triggers from copying values being erased.
create temp table balletmate_cleanup_disabled_triggers(trigger_name text primary key) on commit drop;
insert into balletmate_cleanup_disabled_triggers(trigger_name)
select t.tgname
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where t.tgrelid = 'public.studios'::regclass
  and not t.tgisinternal
  and t.tgenabled <> 'D'
  and (p.proname in ('record_studio_owner_edit_history','record_studio_representative_image_history',
                      'log_studio_information_change','notify_admin_of_studio_owner_change')
       or t.tgname ilike '%audit%'
       or t.tgname ilike '%history%'
       or t.tgname ilike '%information_change%'
       or t.tgname ilike '%profile_change%');

do $balletmate$
declare trigger_row record;
begin
  for trigger_row in select trigger_name from balletmate_cleanup_disabled_triggers
  loop
    execute format('alter table public.studios disable trigger %I', trigger_row.trigger_name);
  end loop;
end $balletmate$;

-- Snapshot only the studio IDs that this cleanup is about to change, so the
-- history cleanup below cannot accidentally remove history for unrelated NEIS studios.
create temp table balletmate_kakao_affected_studios(studio_id uuid primary key) on commit drop;
insert into balletmate_kakao_affected_studios(studio_id)
select s.id
from public.studios s
where (
    s.source_status = 'kakao_only'
    or s.source_name ilike '%kakao%'
    or s.kakao_place_id is not null
    or s.kakao_place_url is not null
    or s.source_url ilike '%place.map.kakao.com%'
    or s.website_url ilike '%place.map.kakao.com%'
  );

-- Replace Kakao-derived fields with independent NEIS fields where a valid
-- independent NEIS match exists. Never retain Kakao coordinates or identifiers.
update public.studios s
set name = coalesce(nullif(trim(c.academy_name), ''), '정보 미제공 학원'),
    latitude = 0,
    longitude = 0,
    district = nullif(trim(c.district_name), ''),
    address = nullif(trim(c.address), ''),
    phone = nullif(trim(c.academy_phone), ''),
    tags = array[]::text[],
    description = null,
    website_url = case
      when s.website_url ilike '%place.map.kakao.com%' then null
      else s.website_url
    end,
    kakao_place_id = null,
    kakao_place_url = null,
    source_url = case when s.source_url ilike '%place.map.kakao.com%' then null else s.source_url end,
    source_name = 'NEIS 독립 출처',
    verified_at = null,
    is_active = false,
    source_status = 'neis_only',
    updated_at = now()
from public.neis_ballet_academy_candidates c
where c.matched_studio_id = s.id
  and c.eligible = true
  and c.is_open = true
  and (
    s.source_name ilike '%kakao%'
    or s.source_status in ('both', 'kakao_only')
    or s.kakao_place_id is not null
    or s.kakao_place_url is not null
  );

-- Kakao-only studios have no independent source record. Preserve their UUIDs
-- and foreign-key relationships, but erase every Kakao-derived value and unpublish.
update public.studios s
set name = '정보 미제공 학원',
    latitude = 0,
    longitude = 0,
    district = null,
    address = null,
    tags = array[]::text[],
    description = null,
    phone = null,
    website_url = case
      when s.website_url ilike '%place.map.kakao.com%' then null
      else s.website_url
    end,
    kakao_place_id = null,
    kakao_place_url = null,
    source_url = case when s.source_url ilike '%place.map.kakao.com%' then null else s.source_url end,
    source_name = null,
    verified_at = null,
    is_active = false,
    source_status = 'kakao_only',
    updated_at = now()
where (
    s.source_status = 'kakao_only'
    or s.source_name ilike '%kakao%'
    or s.kakao_place_id is not null
    or s.kakao_place_url is not null
    or s.source_url ilike '%place.map.kakao.com%'
    or s.website_url ilike '%place.map.kakao.com%'
  )
  and not exists (
    select 1
    from public.neis_ballet_academy_candidates c
    where c.matched_studio_id = s.id
      and c.eligible = true
      and c.is_open = true
  );

-- Restore only triggers that were enabled before this cleanup.
do $balletmate$
declare trigger_row record;
begin
  for trigger_row in select trigger_name from balletmate_cleanup_disabled_triggers
  loop
    execute format('alter table public.studios enable trigger %I', trigger_row.trigger_name);
  end loop;
end $balletmate$;

-- Remove historical snapshots for studios identified as Kakao-origin by the
-- cleanup result. This intentionally does not delete reviews/classes/bookmarks.
delete from public.studio_owner_edit_history h
where h.entity = 'studios'
  and h.studio_id in (
    select studio_id from balletmate_kakao_affected_studios
  );

commit;

-- Audits: each count must be zero for the relevant Kakao-derived storage.
select
  (select count(*) from public.neis_ballet_academy_candidates
   where kakao_name is not null
      or kakao_address is not null
      or kakao_phone is not null
      or kakao_latitude is not null
      or kakao_longitude is not null
      or kakao_match_score is not null
      or kakao_match_reason is not null
      or kakao_checked_at is not null
      or kakao_status <> 'pending'
  ) as neis_kakao_fields_remaining,
  (select count(*) from public.neis_ballet_kakao_verification_runs) as verification_logs_remaining,
  (select count(*) from public.studio_discovery_runs) as discovery_logs_remaining;

-- Audit all studio rows, not only rows whose source labels still say Kakao.
select
  count(*) filter (where kakao_place_id is not null) as kakao_place_ids_remaining,
  count(*) filter (where kakao_place_url is not null) as kakao_place_urls_remaining,
  count(*) filter (where source_url ilike '%place.map.kakao.com%') as kakao_source_urls_remaining,
  count(*) filter (where website_url ilike '%place.map.kakao.com%') as kakao_website_urls_remaining,
  count(*) filter (where source_status = 'kakao_only' and (
    name <> '정보 미제공 학원'
    or latitude <> 0
    or longitude <> 0
    or district is not null
    or address is not null
    or phone is not null
    or cardinality(tags) > 0
    or description is not null
  )) as kakao_only_profile_fields_remaining
from public.studios;

-- Note: this script does not delete the studios rows themselves, so existing
-- foreign-key relationships and user-generated reviews/classes/bookmarks remain.
-- Live Kakao search may still render response fields transiently without storing them.
