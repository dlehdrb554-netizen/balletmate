-- 학원 원장 신청은 카카오 로그인 계정만 접수한다. (운영자 심사 갱신에는 영향 없음)
create or replace function public.require_kakao_owner_application()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp
as $fn$
begin
  if new.status = 'pending' and auth.uid() = new.user_id
     and not exists (select 1 from auth.identities where user_id = new.user_id and provider = 'kakao') then
    raise exception '학원 원장 신청은 카카오 로그인으로만 할 수 있어요.';
  end if;
  return new;
end;
$fn$;
revoke all on function public.require_kakao_owner_application() from public, anon, authenticated;
drop trigger if exists require_kakao_owner_application on public.studio_owner_applications;
create trigger require_kakao_owner_application before insert or update on public.studio_owner_applications
  for each row execute function public.require_kakao_owner_application();
