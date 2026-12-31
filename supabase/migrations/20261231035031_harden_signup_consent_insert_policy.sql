-- Keep consent writes under the caller's RLS identity; only the server timestamp is generated.
grant insert (user_id, terms_version, privacy_version, age_14_confirmed)
on table public.signup_consent_acceptances to authenticated;

create policy "members insert own signup consent"
on public.signup_consent_acceptances
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and terms_version = '2026-12-27'
  and privacy_version = '2026-12-27'
  and age_14_confirmed is true
);

create or replace function public.record_signup_consent(
  p_terms_version text,
  p_privacy_version text,
  p_age_14_confirmed boolean
)
returns table (accepted_at timestamptz)
language plpgsql
security invoker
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
