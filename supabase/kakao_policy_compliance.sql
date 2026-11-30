-- Kakao Local policy compliance: stop accumulation and clear prohibited legacy response fields.
-- Run in Supabase SQL Editor after deploying the updated Edge Functions.

begin;

-- Stop scheduled workers that collect Kakao API responses.
select cron.unschedule(jobid)
from cron.job
where jobname in (
  'balletmate-kakao-studio-discovery',
  'balletmate-neis-kakao-verification',
  'balletmate-neis-kakao-verification-worker'
);

-- Prevent any stale worker from registering Kakao response fields in studios.
revoke all on function public.register_discovered_studio(
  text, double precision, double precision, text, text, text, text
) from public, anon, authenticated, service_role;

-- Keep only Kakao place ID and place URL for linking. Clear response name,
-- address, phone and coordinates retained by earlier verification runs.
update public.neis_ballet_academy_candidates
set kakao_name = null,
    kakao_address = null,
    kakao_phone = null,
    kakao_latitude = null,
    kakao_longitude = null,
    updated_at = now()
where kakao_name is not null
   or kakao_address is not null
   or kakao_phone is not null
   or kakao_latitude is not null
   or kakao_longitude is not null;

commit;

-- Audit only: inspect Kakao-discovered studio rows before any deletion.
-- Do not delete automatically because some rows may now have user-entered
-- reviews, classes, prices, schedules, photos, favorites or ownership links.
select
  source_status,
  count(*) as row_count,
  count(*) filter (where verified_at is not null) as verified_count,
  count(*) filter (where source_url is not null) as place_url_count
from public.studios
where source_name = 'Kakao Local Search 자동 발견'
group by source_status
order by source_status;

select id, name, source_status, source_url, created_at, updated_at
from public.studios
where source_name = 'Kakao Local Search 자동 발견'
order by created_at;
