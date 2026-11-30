-- Kakao Local policy compliance (safe, batched rollout).
-- This script does NOT delete or modify rows in public.studios.
-- It preserves all NEIS source fields and Kakao place ID/URL for map linking.
-- Re-run this script until kakao_response_fields_remaining reaches 0.

begin;

-- Stop Kakao-driven scheduled collection/verification jobs.
select cron.unschedule(jobid)
from cron.job
where jobname in (
  'balletmate-kakao-studio-discovery',
  'balletmate-neis-kakao-verification',
  'balletmate-neis-kakao-verification-worker'
);

-- Prevent stale discovery workers from inserting Kakao response data into studios.
revoke all on function public.register_discovered_studio(
  text, double precision, double precision, text, text, text, text
) from public, anon, authenticated, service_role;

-- Clear at most 50 staged NEIS candidate rows per execution.
-- Keep kakao_place_id and kakao_place_url only; clear names, addresses,
-- phone numbers, coordinates and derived matching metadata.
with target as (
  select id
  from public.neis_ballet_academy_candidates
  where kakao_name is not null
     or kakao_address is not null
     or kakao_phone is not null
     or kakao_latitude is not null
     or kakao_longitude is not null
     or kakao_match_score is not null
     or kakao_match_reason is not null
     or kakao_checked_at is not null
     or kakao_status <> 'pending'
  order by id
  limit 50
  for update
)
update public.neis_ballet_academy_candidates as c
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
from target
where c.id = target.id;

commit;

-- Progress check. Re-run this script if response_fields_remaining > 0.
select count(*) as kakao_response_fields_remaining
from public.neis_ballet_academy_candidates
where kakao_name is not null
   or kakao_address is not null
   or kakao_phone is not null
   or kakao_latitude is not null
   or kakao_longitude is not null
   or kakao_match_score is not null
   or kakao_match_reason is not null
   or kakao_checked_at is not null
   or kakao_status <> 'pending';

-- Audit studio records separately. No studio rows are changed by this script.
-- 'both' records are intentionally excluded from any future Kakao-only cleanup.
select
  source_status,
  count(*) as row_count,
  count(*) filter (where verified_at is not null) as verified_count,
  count(*) filter (where source_url is not null) as place_url_count
from public.studios
where source_name = 'Kakao Local Search 자동 발견'
group by source_status
order by source_status;

select id, source_status, created_at, updated_at
from public.studios
where source_name = 'Kakao Local Search 자동 발견'
  and source_status = 'kakao_only'
order by created_at;
