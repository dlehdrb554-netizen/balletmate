create table if not exists public.security_event_logs (
  id bigint generated always as identity primary key,
  event_type text not null check (length(event_type) between 1 and 80),
  severity text not null check (severity in ('info','warning','critical')),
  occurred_at timestamptz not null default now(),
  source text not null check (length(source) between 1 and 80),
  actor_user_id uuid null,
  client_fingerprint text null check (client_fingerprint is null or client_fingerprint ~ '^[a-f0-9]{64}$'),
  request_id text null check (request_id is null or length(request_id) <= 128),
  summary text not null check (length(summary) between 1 and 500),
  metadata jsonb not null default '{}'::jsonb check (octet_length(metadata::text) <= 4096),
  notification_status text not null default 'pending' check (notification_status in ('pending','sent','failed','suppressed')),
  notification_error text null check (notification_error is null or length(notification_error) <= 500),
  dedupe_key text null check (dedupe_key is null or length(dedupe_key) <= 160),
  created_at timestamptz not null default now()
);
create index if not exists security_event_logs_occurred_at_idx on public.security_event_logs (occurred_at desc);
create index if not exists security_event_logs_severity_time_idx on public.security_event_logs (severity, occurred_at desc);
create unique index if not exists security_event_logs_dedupe_idx on public.security_event_logs (dedupe_key) where dedupe_key is not null;
alter table public.security_event_logs enable row level security;
revoke all on table public.security_event_logs from public, anon, authenticated;
grant all on table public.security_event_logs to service_role;
