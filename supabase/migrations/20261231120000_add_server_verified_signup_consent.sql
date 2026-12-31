-- Server-authoritative, versioned signup consent history.
create table if not exists public.signup_consent_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null check (length(terms_version) between 1 and 40),
  privacy_version text not null check (length(privacy_version) between 1 and 40),
  age_14_confirmed boolean not null check (age_14_confirmed is true),
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint signup_consent_acceptances_user_versions_key unique (user_id, terms_version, privacy_version)
);

alter table public.signup_consent_acceptances enable row level security;
revoke all on table public.signup_consent_acceptances from anon, authenticated;
grant select on table public.signup_consent_acceptances to authenticated;

create policy "members read own signup consent"
on public.signup_consent_acceptances
for select
to authenticated
using ((select auth.uid()) = user_id);

create or replace function public.record_signup_consent(
  p_terms_version text,
  p_privacy_version text,
  p_age_14_confirmed boolean
)
returns table (accepted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_accepted_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_terms_version is distinct from '2026-12-27'
     or p_privacy_version is distinct from '2026-12-27'
     or p_age_14_confirmed is distinct from true then
    raise exception 'current signup consent is required' using errcode = '22023';
  end if;
  insert into public.signup_consent_acceptances
    (user_id, terms_version, privacy_version, age_14_confirmed)
  values (v_user_id, p_terms_version, p_privacy_version, true)
  on conflict (user_id, terms_version, privacy_version) do nothing;
  select s.accepted_at into v_accepted_at
    from public.signup_consent_acceptances as s
   where s.user_id = v_user_id
     and s.terms_version = p_terms_version
     and s.privacy_version = p_privacy_version;
  return query select v_accepted_at;
end;
$$;

revoke all on function public.record_signup_consent(text, text, boolean) from public, anon;
grant execute on function public.record_signup_consent(text, text, boolean) to authenticated;
