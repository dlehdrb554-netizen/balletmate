-- Allow anonymous academy registration reports while keeping writes behind
-- the Turnstile-verified Edge Function. No submission-count limit is imposed.
begin;

alter table public.studio_registration_reports
  alter column submitter_id drop not null;

create index if not exists studio_registration_reports_duplicate_lookup_idx
  on public.studio_registration_reports (
    lower(regexp_replace(trim(academy_name), '[[:space:]·ㆍ()_./-]+', '', 'g')),
    lower(regexp_replace(trim(province), '[[:space:]·ㆍ()_./-]+', '', 'g')),
    lower(regexp_replace(trim(district), '[[:space:]·ㆍ()_./-]+', '', 'g')),
    status
  );

create or replace function public.submit_studio_registration_report_public(
  p_submitter_id uuid,
  p_academy_name text,
  p_province text,
  p_district text,
  p_neighborhood text default null,
  p_address_detail text default null,
  p_phone text default null,
  p_website_url text default null,
  p_description text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $submit_public$
declare
  v_id uuid;
  v_name_key text;
  v_province_key text;
  v_district_key text;
  v_lock_key text;
begin
  if length(trim(coalesce(p_academy_name, ''))) not between 2 and 120 then
    raise exception '학원 이름을 2~120자로 입력해 주세요.';
  end if;
  if length(trim(coalesce(p_province, ''))) not between 2 and 40
     or length(trim(coalesce(p_district, ''))) not between 1 and 80 then
    raise exception '시·도와 구·군을 입력해 주세요.';
  end if;
  if coalesce(length(p_description), 0) > 1000
     or coalesce(length(p_address_detail), 0) > 300
     or coalesce(length(p_neighborhood), 0) > 80
     or coalesce(length(p_phone), 0) > 40
     or coalesce(length(p_website_url), 0) > 500 then
    raise exception '입력 가능한 글자 수를 초과했습니다.';
  end if;
  if nullif(trim(coalesce(p_website_url, '')), '') is not null
     and trim(p_website_url) !~* '^https://' then
    raise exception '홈페이지는 HTTPS 주소로 입력해 주세요.';
  end if;

  v_name_key := lower(regexp_replace(trim(p_academy_name), '[[:space:]·ㆍ()_./-]+', '', 'g'));
  v_province_key := lower(regexp_replace(trim(p_province), '[[:space:]·ㆍ()_./-]+', '', 'g'));
  v_district_key := lower(regexp_replace(trim(p_district), '[[:space:]·ㆍ()_./-]+', '', 'g'));
  v_lock_key := v_name_key || '|' || v_province_key || '|' || v_district_key;

  -- Serialize concurrent submissions for the same academy/location.
  perform pg_advisory_xact_lock(hashtextextended(v_lock_key, 0));

  if exists (
    select 1
    from public.studio_registration_reports r
    where r.status in ('pending', 'in_review')
      and lower(regexp_replace(trim(r.academy_name), '[[:space:]·ㆍ()_./-]+', '', 'g')) = v_name_key
      and lower(regexp_replace(trim(r.province), '[[:space:]·ㆍ()_./-]+', '', 'g')) = v_province_key
      and lower(regexp_replace(trim(r.district), '[[:space:]·ㆍ()_./-]+', '', 'g')) = v_district_key
  ) then
    raise exception '같은 학원 정보가 이미 접수되어 검토 중입니다.';
  end if;

  insert into public.studio_registration_reports (
    submitter_id, academy_name, province, district, neighborhood,
    address_detail, phone, website_url, description
  ) values (
    p_submitter_id, trim(p_academy_name), trim(p_province), trim(p_district),
    nullif(trim(coalesce(p_neighborhood, '')), ''),
    nullif(trim(coalesce(p_address_detail, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_website_url, '')), ''),
    nullif(trim(coalesce(p_description, '')), '')
  ) returning id into v_id;

  return v_id;
end;
$submit_public$;

revoke all on function public.submit_studio_registration_report_public(uuid,text,text,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.submit_studio_registration_report_public(uuid,text,text,text,text,text,text,text,text)
  to service_role;

commit;
