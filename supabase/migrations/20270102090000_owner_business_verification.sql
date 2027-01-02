-- 학원 관리자 인증을 "사업자 정보 3개 + 등록증 사진 1장" 방식으로 바꾼다.
-- 등록증 사진은 비공개 버킷에 두고 승인/반려 직후 삭제한다.

alter table public.studio_owner_applications
  add column if not exists opening_date date,
  add column if not exists nts_result jsonb,
  add column if not exists document_deleted_at timestamptz;

-- 저장소: 신청자는 자기 폴더에만 올리고 지울 수 있고, 운영자만 남의 사진을 볼 수 있다.
drop policy if exists "owner doc insert own" on storage.objects;
create policy "owner doc insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'studio-business-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "owner doc read own or admin" on storage.objects;
create policy "owner doc read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'studio-business-documents'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_balletmate_admin()));
drop policy if exists "owner doc delete own or admin" on storage.objects;
create policy "owner doc delete own or admin" on storage.objects for delete to authenticated
  using (bucket_id = 'studio-business-documents'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_balletmate_admin()));

create or replace function public.submit_studio_owner_application_document(
  p_studio_id uuid, p_business_number text, p_representative_name text,
  p_opening_date date, p_document_path text
) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_id uuid;
  v_number text := regexp_replace(coalesce(p_business_number, ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(p_representative_name, ''));
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
  if v_number !~ '^[0-9]{10}$' then raise exception '사업자등록번호 10자리를 확인해 주세요.'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 40 then raise exception '대표자명을 확인해 주세요.'; end if;
  if p_opening_date is null or p_opening_date > current_date or p_opening_date < date '1950-01-01' then
    raise exception '개업일자를 확인해 주세요.';
  end if;
  if not exists (select 1 from public.studios where id = p_studio_id and coalesce(is_active, true)) then
    raise exception '학원 정보를 찾을 수 없습니다.';
  end if;
  if public.is_studio_owner(p_studio_id) then raise exception '이미 이 학원의 관리 권한이 있습니다.'; end if;
  if split_part(coalesce(p_document_path, ''), '/', 1) <> auth.uid()::text
     or not exists (select 1 from storage.objects
                    where bucket_id = 'studio-business-documents' and name = p_document_path) then
    raise exception '사업자등록증 사진을 다시 첨부해 주세요.';
  end if;
  if exists (select 1 from public.studio_owner_applications
             where studio_id = p_studio_id and user_id <> auth.uid() and status in ('pending', 'needs_info')) then
    raise exception '이 학원은 현재 다른 신청을 심사 중입니다.';
  end if;
  select id into v_id from public.studio_owner_applications
    where user_id = auth.uid() and studio_id = p_studio_id and status in ('pending', 'needs_info', 'rejected')
    order by created_at desc limit 1 for update;
  if v_id is null then
    insert into public.studio_owner_applications(
      user_id, studio_id, business_registration_number, representative_name, opening_date,
      document_path, verification_method, auto_match_status, auto_match_details, is_transfer_request, status)
    values (auth.uid(), p_studio_id, v_number, v_name, p_opening_date,
      p_document_path, 'business_doc', 'manual_review', '{}'::jsonb, false, 'pending')
    returning id into v_id;
  else
    update public.studio_owner_applications set
      business_registration_number = v_number, representative_name = v_name, opening_date = p_opening_date,
      document_path = p_document_path, document_deleted_at = null, nts_result = null,
      verification_method = 'business_doc', verification_url = null, verification_code = null,
      status = 'pending', review_note = null, reviewed_by = null, reviewed_at = null, updated_at = now()
    where id = v_id;
  end if;
  return v_id;
end;
$fn$;
revoke all on function public.submit_studio_owner_application_document(uuid, text, text, date, text) from public, anon;
grant execute on function public.submit_studio_owner_application_document(uuid, text, text, date, text) to authenticated;

-- 심사가 끝나면 입력받은 사업자 정보는 지우고 조회 결과만 남긴다.
create or replace function public.scrub_reviewed_owner_application()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp
as $fn$
begin
  if new.status in ('approved', 'rejected') then
    new.business_registration_number := null;
    new.representative_name := null;
    new.opening_date := null;
  end if;
  return new;
end;
$fn$;
revoke all on function public.scrub_reviewed_owner_application() from public, anon, authenticated;
drop trigger if exists scrub_reviewed_owner_application on public.studio_owner_applications;
create trigger scrub_reviewed_owner_application before update of status on public.studio_owner_applications
  for each row execute function public.scrub_reviewed_owner_application();

-- 운영자가 사진 파일을 실제로 지운 뒤에만 "삭제됨"으로 기록한다.
create or replace function public.admin_mark_owner_document_deleted(p_application_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp
as $fn$
declare v_path text;
begin
  if not public.is_balletmate_admin() then raise exception '관리자 권한이 필요합니다.'; end if;
  select document_path into v_path from public.studio_owner_applications
    where id = p_application_id and status in ('approved', 'rejected') for update;
  if v_path is null then return; end if;
  if exists (select 1 from storage.objects where bucket_id = 'studio-business-documents' and name = v_path) then
    raise exception '등록증 사진이 아직 삭제되지 않았습니다.';
  end if;
  update public.studio_owner_applications
    set document_path = null, document_deleted_at = now(), updated_at = now() where id = p_application_id;
end;
$fn$;
revoke all on function public.admin_mark_owner_document_deleted(uuid) from public, anon;
grant execute on function public.admin_mark_owner_document_deleted(uuid) to authenticated;

-- 예전 신청 경로(서류 없는 간편 신청 등)는 닫는다.
revoke execute on function public.submit_studio_owner_application_light(uuid, text, text, text) from authenticated;
revoke execute on function public.submit_studio_owner_application(uuid, text, text, text, text, text) from authenticated;

notify pgrst, 'reload schema';
