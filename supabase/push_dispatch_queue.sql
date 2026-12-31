-- Durable, idempotent push dispatch queue. Apply after push_notifications_and_app_notices.sql.
-- No client role can read or mutate queue jobs or delivery tokens.

create table if not exists public.push_dispatch_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (length(idempotency_key) between 1 and 160),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  status text not null default 'pending'
    check (status in ('pending','processing','completed','failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists push_dispatch_jobs_ready_idx
  on public.push_dispatch_jobs(status, available_at, created_at);
create index if not exists push_dispatch_jobs_stale_idx
  on public.push_dispatch_jobs(locked_at) where status = 'processing';

create table if not exists public.push_dispatch_deliveries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.push_dispatch_jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  updated_at timestamptz not null default now(),
  unique(job_id, expo_push_token)
);
create index if not exists push_dispatch_deliveries_pending_idx
  on public.push_dispatch_deliveries(job_id, status, user_id);

alter table public.user_notifications
  add column if not exists dispatch_job_id uuid
  references public.push_dispatch_jobs(id) on delete set null;
create unique index if not exists user_notifications_dispatch_recipient_uidx
  on public.user_notifications(dispatch_job_id, user_id)
  where dispatch_job_id is not null;

alter table public.push_dispatch_jobs enable row level security;
alter table public.push_dispatch_deliveries enable row level security;
revoke all on public.push_dispatch_jobs, public.push_dispatch_deliveries from public, anon, authenticated;
grant all on public.push_dispatch_jobs, public.push_dispatch_deliveries to service_role;

create or replace function public.claim_push_dispatch_jobs(p_limit integer default 1)
returns table(id uuid, payload jsonb, attempt_count integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.push_dispatch_jobs j
  set status = 'failed',
      locked_at = null,
      last_error = coalesce(j.last_error, '최대 재시도 횟수를 초과했습니다.'),
      updated_at = clock_timestamp()
  where j.attempt_count >= 5
    and (j.status = 'pending' or (j.status = 'processing' and j.locked_at < clock_timestamp() - interval '5 minutes'));

  return query
  with candidates as (
    select j.id
    from public.push_dispatch_jobs j
    where j.attempt_count < 5
      and (
        (j.status = 'pending' and j.available_at <= clock_timestamp())
        or (j.status = 'processing' and j.locked_at < clock_timestamp() - interval '5 minutes')
      )
    order by j.available_at, j.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 1), 1), 5)
  )
  update public.push_dispatch_jobs j
  set status = 'processing',
      attempt_count = j.attempt_count + 1,
      locked_at = clock_timestamp(),
      updated_at = clock_timestamp()
  from candidates c
  where j.id = c.id
  returning j.id, j.payload, j.attempt_count;
end;
$$;

create or replace function public.complete_push_dispatch_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.push_dispatch_jobs
  set status = 'completed', locked_at = null, last_error = null,
      completed_at = clock_timestamp(), updated_at = clock_timestamp()
  where id = p_job_id and status = 'processing';
  if not found then raise exception '처리 중인 푸시 작업을 찾을 수 없습니다.'; end if;
end;
$$;

create or replace function public.fail_push_dispatch_job(
  p_job_id uuid,
  p_error text,
  p_retryable boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_attempt integer;
begin
  select attempt_count into v_attempt
  from public.push_dispatch_jobs
  where id = p_job_id and status = 'processing'
  for update;
  if not found then raise exception '처리 중인 푸시 작업을 찾을 수 없습니다.'; end if;

  update public.push_dispatch_jobs
  set status = case when p_retryable and v_attempt < 5 then 'pending' else 'failed' end,
      available_at = case
        when p_retryable and v_attempt < 5
          then clock_timestamp() + make_interval(secs => least(3600, 30 * power(2, greatest(v_attempt - 1, 0))::integer))
        else available_at
      end,
      locked_at = null,
      last_error = left(coalesce(p_error, '알 수 없는 발송 오류'), 500),
      updated_at = clock_timestamp()
  where id = p_job_id;
end;
$$;

revoke all on function public.claim_push_dispatch_jobs(integer) from public, anon, authenticated;
revoke all on function public.complete_push_dispatch_job(uuid) from public, anon, authenticated;
revoke all on function public.fail_push_dispatch_job(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.claim_push_dispatch_jobs(integer) to service_role;
grant execute on function public.complete_push_dispatch_job(uuid) to service_role;
grant execute on function public.fail_push_dispatch_job(uuid, text, boolean) to service_role;

-- The existing Vault entries already contain the send-push URL and dispatch secret.
-- The worker endpoint is derived from that URL; no secret is written into SQL.
select cron.unschedule(jobid)
from cron.job
where jobname = 'balletmate-push-queue-worker';

select cron.schedule(
  'balletmate-push-queue-worker',
  '* * * * *',
  $job$
    select net.http_post(
      url := regexp_replace(
        (select decrypted_secret from vault.decrypted_secrets where name = 'balletmate_push_function_url' limit 1),
        '/send-push/?$',
        '/process-push-queue'
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'balletmate_push_dispatch_secret' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    );
  $job$
);
