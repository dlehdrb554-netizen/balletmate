-- Kakao Local API policy compliance and historical data cleanup.
-- Safe to rerun. This removes Kakao API response-derived data from persistent storage.
-- No Local API response fields, including place ID / place URL, are retained.
-- NEIS fields remain because they come from an independent government source.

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
    kakao_place_id = null,
    kakao_place_url = null,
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
   or kakao_place_id is not null
   or kakao_place_url is not null
   or kakao_status <> 'pending';

-- Verification logs contain API result counts, scores and match explanations.
-- The permitted place ID/URL are already kept on the candidate row.
delete from public.neis_ballet_kakao_verification_runs;

-- Discovery run logs contain result/insert/duplicate counts derived from API calls.
delete from public.studio_discovery_runs;

-- Do not let studio edit-history triggers copy the soon-to-be-erased Kakao
-- values into another persistent table during this one-time cleanup.
do $$
declare trigger_row record;
begin
  for trigger_row in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.studios'::regclass
      and not t.tgisinternal
      and (p.proname in ('record_studio_owner_edit_history','record_studio_representative_image_history',
                          'log_studio_information_change','notify_admin_of_studio_owner_change')
           or t.tgname ilike '%audit%'
           or t.tgname ilike '%history%'
           or t.tgname ilike '%information_change%'
           or t.tgname ilike '%profile_change%')
  loop
    execute format('alter table public.studios disable trigger %I', trigger_row.tgname);
  end loop;
end $$;

-- If a Kakao-discovered row was independently matched to NEIS, replace its
-- Kakao name/address/phone with the independent NEIS source. Kakao coordinates
-- are never retained; the row is unpublished until independently geocoded.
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
      when s.website_url ilike '%place.map.kakao.com/%' then null
      else s.website_url
    end,
    source_url = case when s.source_url ilike '%place.map.kakao.com/%' then null else s.source_url end,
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
    or s.source_url ilike '%place.map.kakao.com/%'
    or s.source_status = 'both'
  );

-- Kakao-only studios have no independent source record. Keep their UUIDs so
-- existing reviews/classes/bookmarks/owner relations are not cascade-deleted,
-- but remove all API-derived content and unpublish them.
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
      when s.website_url ilike '%place.map.kakao.com/%' then null
      else s.website_url
    end,
    source_url = case when s.source_url ilike '%place.map.kakao.com/%' then null else s.source_url end,
    source_name = null,
    verified_at = null,
    is_active = false,
    source_status = 'kakao_only',
    updated_at = now()
where (
    s.source_status = 'kakao_only'
    or s.source_name ilike '%kakao%'
    or s.source_url ilike '%place.map.kakao.com/%'
  )
  and not exists (
    select 1
    from public.neis_ballet_academy_candidates c
    where c.matched_studio_id = s.id
      and c.eligible = true
      and c.is_open = true
  );

-- Restore the triggers disabled above.
do $$
declare trigger_row record;
begin
  for trigger_row in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.studios'::regclass
      and not t.tgisinternal
      and (p.proname = 'record_studio_owner_edit_history'
           or t.tgname ilike '%audit%'
           or t.tgname ilike '%history%')
  loop
    execute format('alter table public.studios enable trigger %I', trigger_row.tgname);
  end loop;
end $$;

-- Remove earlier snapshots of Kakao-origin studio fields from edit history.
delete from public.studio_owner_edit_history h
where h.entity = 'studios'
  and h.studio_id in (
    select s.id
    from public.studios s
    where s.name = '정보 미제공 학원'
       or s.source_name = 'NEIS 독립 출처'
  );

commit;

-- Audit: only the allowed Kakao place URL/ID fields should remain.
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
      or kakao_place_id is not null
      or kakao_place_url is not null) as neis_kakao_response_fields_remaining,
  (select count(*) from public.neis_ballet_kakao_verification_runs) as verification_logs_remaining,
  (select count(*) from public.studio_discovery_runs) as discovery_logs_remaining;

select count(*) as studio_kakao_response_fields_remaining
from public.studios
where (source_status = 'kakao_only' or source_name ilike '%kakao%')
  and (
    name <> '정보 미제공 학원'
    or latitude <> 0
    or longitude <> 0
    or district is not null
    or address is not null
    or phone is not null
    or cardinality(tags) > 0
    or description is not null
    or website_url ilike '%place.map.kakao.com/%'
    or source_url ilike '%place.map.kakao.com/%'
  );

-- All Kakao Local API response fields are removed from persistent records.
-- Live search remains available; response data is used only to render the current search UI.
