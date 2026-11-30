-- Deprecated: persistent Kakao discovery has been retired.
-- Live, non-persistent search is served by search-studios-kakao.
-- This file intentionally creates no scheduler, secret, or data-collection job.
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
