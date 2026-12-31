-- Independent user-submitted academy registration requests.
-- No Kakao Local API response data is accepted or persisted by this workflow.
begin;

create table if not exists public.studio_registration_reports (
  id uuid primary key default gen_random_uuid(),
  submitter_id uuid not null references auth.users(id) on delete cascade,
  academy_name text not null check (length(trim(academy_name)) between 2 and 120),
  province text not null check (length(trim(province)) between 2 and 40),
  district text not null check (length(trim(district)) between 1 and 80),
  neighborhood text,
  address_detail text,
  phone text,
  website_url text,
  description text,
  status text not null default 'pending'
    check (status in ('pending','in_review','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_studio_id uuid references public.studios(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint studio_registration_reports_optional_lengths check (
    coalesce(length(phone),0) <= 40 and
    coalesce(length(website_url),0) <= 500 and
    coalesce(length(description),0) <= 1000 and
    coalesce(length(address_detail),0) <= 300 and
    coalesce(length(neighborhood),0) <= 80
  )
);

create index if not exists studio_registration_reports_status_created_idx
  on public.studio_registration_reports(status, created_at desc);
create index if not exists studio_registration_reports_submitter_created_idx
  on public.studio_registration_reports(submitter_id, created_at desc);

alter table public.studio_registration_reports enable row level security;
revoke all on public.studio_registration_reports from anon, authenticated;
grant select, insert on public.studio_registration_reports to authenticated;
grant all on public.studio_registration_reports to service_role;

drop policy if exists "users submit own academy registration reports" on public.studio_registration_reports;
create policy "users submit own academy registration reports"
  on public.studio_registration_reports for insert to authenticated
  with check (submitter_id = auth.uid() and status = 'pending' and created_studio_id is null);
drop policy if exists "users read own academy registration reports" on public.studio_registration_reports;
create policy "users read own academy registration reports"
  on public.studio_registration_reports for select to authenticated
  using (submitter_id = auth.uid() or public.is_balletmate_admin());

create or replace function public.submit_studio_registration_report(
  p_academy_name text,
  p_province text,
  p_district text,
  p_neighborhood text default null,
  p_address_detail text default null,
  p_phone text default null,
  p_website_url text default null,
  p_description text default null
) returns uuid
language plpgsql security definer set search_path = public
as $submit_report$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if length(trim(coalesce(p_academy_name,''))) not between 2 and 120 then
    raise exception '학원 이름을 2~120자로 입력해 주세요.';
  end if;
  if length(trim(coalesce(p_province,''))) < 2 or length(trim(coalesce(p_district,''))) < 1 then
    raise exception '시·도와 구·군을 입력해 주세요.';
  end if;
  if coalesce(length(p_description),0) > 1000 then raise exception '설명은 1,000자 이내로 입력해 주세요.'; end if;
  if nullif(trim(coalesce(p_website_url,'')),'') is not null
     and trim(p_website_url) !~* '^https://'
  then raise exception '홈페이지는 HTTPS 주소로 입력해 주세요.'; end if;

  insert into public.studio_registration_reports(
    submitter_id, academy_name, province, district, neighborhood,
    address_detail, phone, website_url, description
  ) values (
    auth.uid(), trim(p_academy_name), trim(p_province), trim(p_district),
    nullif(trim(coalesce(p_neighborhood,'')), ''),
    nullif(trim(coalesce(p_address_detail,'')), ''),
    nullif(trim(coalesce(p_phone,'')), ''),
    nullif(trim(coalesce(p_website_url,'')), ''),
    nullif(trim(coalesce(p_description,'')), '')
  ) returning id into v_id;
  return v_id;
end;
$submit_report$;

create or replace function public.admin_list_studio_registration_reports()
returns jsonb language plpgsql security definer set search_path = public
as $list_reports$
begin
  if not public.is_balletmate_admin() then raise exception '관리자 권한이 필요합니다.'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.created_at desc)
    from (
      select id, submitter_id, academy_name, province, district, neighborhood,
        address_detail, phone, website_url, description, status, admin_note,
        reviewed_by, reviewed_at, created_studio_id, created_at
      from public.studio_registration_reports
      order by created_at desc limit 100
    ) r
  ), '[]'::jsonb);
end;
$list_reports$;

create or replace function public.admin_update_studio_registration_report(
  p_report_id uuid, p_status text, p_admin_note text default null
) returns boolean language plpgsql security definer set search_path = public
as $update_report$
begin
  if not public.is_balletmate_admin() then raise exception '관리자 권한이 필요합니다.'; end if;
  -- Approval is only possible through admin_link_studio_registration_report,
  -- which requires a newly created canonical studio row.
  if p_status not in ('in_review','rejected') then raise exception '승인은 학원 정보 연결 절차로만 처리할 수 있습니다.'; end if;
  update public.studio_registration_reports
  set status = p_status, admin_note = nullif(trim(coalesce(p_admin_note,'')), ''),
      reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_report_id and status in ('pending','in_review');
  return found;
end;
$update_report$;

create or replace function public.admin_link_studio_registration_report(
  p_report_id uuid, p_studio_id uuid
) returns boolean language plpgsql security definer set search_path = public
as $link_report$
begin
  if not public.is_balletmate_admin() then raise exception '관리자 권한이 필요합니다.'; end if;
  -- Only link the independently entered report to the new row created from
  -- this workflow; never approve an unrelated existing studio by arbitrary ID.
  if not exists(
    select 1
    from public.studios s
    join public.studio_registration_reports r on r.id = p_report_id
    where s.id = p_studio_id
      and s.name = r.academy_name
      -- 좌표 출처 제약 때문에 학원 출처에는 주소기반산업지원서비스 표기도 함께 들어간다.
      and s.source_name like '%사용자 직접 제보%'
      and coalesce(s.source_url, '') = ''
      and r.status in ('pending','in_review')
      and r.created_studio_id is null
  ) then
    raise exception '제보 내용으로 새로 등록한 학원 정보만 연결할 수 있습니다.';
  end if;
  update public.studio_registration_reports
  set status = 'approved', created_studio_id = p_studio_id,
      admin_note = '학원 정보 등록 완료', reviewed_by = auth.uid(),
      reviewed_at = now(), updated_at = now()
  where id = p_report_id and status in ('pending','in_review')
    and created_studio_id is null;
  return found;
end;
$link_report$;

revoke all on function public.submit_studio_registration_report(text,text,text,text,text,text,text,text) from public, anon;
revoke all on function public.admin_list_studio_registration_reports() from public, anon;
revoke all on function public.admin_update_studio_registration_report(uuid,text,text) from public, anon;
revoke all on function public.admin_link_studio_registration_report(uuid,uuid) from public, anon;
grant execute on function public.submit_studio_registration_report(text,text,text,text,text,text,text,text) to authenticated;
grant execute on function public.admin_list_studio_registration_reports() to authenticated;
grant execute on function public.admin_update_studio_registration_report(uuid,text,text) to authenticated;
grant execute on function public.admin_link_studio_registration_report(uuid,uuid) to authenticated;

commit;
