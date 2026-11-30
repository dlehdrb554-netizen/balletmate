-- Retire database entry points that could persist Kakao Local API results.
-- Safe to rerun. Live Kakao search remains read-only/transient in the Edge Function.
begin;

do $$
declare j record;
begin
  for j in
    select jobid from cron.job
    where jobname ilike '%kakao%'
       or jobname = 'balletmate-studio-discovery'
       or command ilike '%/functions/v1/studio-discovery-worker%'
       or command ilike '%/functions/v1/neis-ballet-kakao-verification%'
  loop
    perform cron.unschedule(j.jobid);
  end loop;
end $$;

-- These RPCs were only used by the retired persistent discovery worker.
-- DROP uses RESTRICT by default: unexpected dependencies stop the migration safely.
drop function if exists public.register_discovered_studio(
  text, double precision, double precision, text, text, text, text
);
drop function if exists public.next_studio_discovery_region();
drop function if exists public.retry_studio_discovery_region(text);

commit;

-- Verification: this query must return zero rows.
select p.proname, pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'register_discovered_studio',
    'next_studio_discovery_region',
    'retry_studio_discovery_region'
  );

-- Verification: this query must return zero rows.
select jobid, jobname, schedule
from cron.job
where jobname ilike '%kakao%'
   or jobname = 'balletmate-studio-discovery'
   or command ilike '%/functions/v1/studio-discovery-worker%'
   or command ilike '%/functions/v1/neis-ballet-kakao-verification%';
