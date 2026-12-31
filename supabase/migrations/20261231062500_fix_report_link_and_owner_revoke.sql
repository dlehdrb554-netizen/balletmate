-- 학원 제보 승인 연결과 학원 관리자 개별 해제를 고친다. 다시 실행해도 안전하다.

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
revoke all on function public.admin_link_studio_registration_report(uuid, uuid) from public, anon;
grant execute on function public.admin_link_studio_registration_report(uuid, uuid) to authenticated;

-- A studio may have several managers, so the account to revoke is always required.
DROP FUNCTION IF EXISTS public.admin_revoke_studio_owner(uuid);
CREATE OR REPLACE FUNCTION public.admin_revoke_studio_owner(p_studio_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $ballet_fn$
BEGIN
  IF NOT public.is_balletmate_admin() THEN
    RAISE EXCEPTION '서비스 운영자 권한이 필요합니다.';
  END IF;

  DELETE FROM public.studio_owners
  WHERE studio_id = p_studio_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '해당 학원의 승인된 관리자를 찾을 수 없습니다.';
  END IF;
END;
$ballet_fn$;

REVOKE ALL ON FUNCTION public.admin_revoke_studio_owner(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_studio_owner(uuid, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
