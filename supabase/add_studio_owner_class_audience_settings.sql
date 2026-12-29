create or replace function public.owner_update_studio_profile_v2(
  p_studio_id uuid,
  p_name text,
  p_district text,
  p_address text,
  p_phone text,
  p_website_url text,
  p_description text,
  p_coupon_available boolean,
  p_adult_classes boolean,
  p_kids_classes boolean
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_host text;
begin
  if auth.uid() is null or not public.is_studio_owner(p_studio_id) then
    raise exception '승인된 학원 관리자만 기본 정보를 수정할 수 있습니다.';
  end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 100 then
    raise exception '학원명은 2~100자로 입력하세요.';
  end if;
  if nullif(trim(coalesce(p_website_url,'')),'') is not null then
    if trim(p_website_url) !~* '^https://[^[:space:]]+$' then
      raise exception '대표 홈페이지는 HTTPS 주소를 입력하세요.';
    end if;
    v_host:=lower(split_part(split_part(trim(p_website_url),'://',2),'/',1));
    v_host:=regexp_replace(v_host,'^www[.]','');
    if v_host in ('neis.go.kr','schoolinfo.go.kr','kakao.com','place.map.kakao.com')
       or v_host like '%.neis.go.kr' or v_host like '%.schoolinfo.go.kr'
       or v_host like '%.kakao.com' then
      raise exception 'NEIS·카카오 주소는 대표 홈페이지에 등록할 수 없습니다.';
    end if;
  end if;
  update public.studios set
    name=trim(p_name),
    district=nullif(trim(coalesce(p_district,'')),''),
    address=nullif(trim(coalesce(p_address,'')),''),
    phone=nullif(trim(p_phone,''),''),
    website_url=nullif(trim(p_website_url,''),''),
    description=nullif(trim(p_description,''),''),
    coupon_available=coalesce(p_coupon_available,false),
    adult_classes=coalesce(p_adult_classes,false),
    kids_classes=coalesce(p_kids_classes,false),
    updated_at=now()
  where id=p_studio_id;
end;
$function$;
revoke all on function public.owner_update_studio_profile_v2(uuid,text,text,text,text,text,text,boolean,boolean,boolean) from public, anon;
grant execute on function public.owner_update_studio_profile_v2(uuid,text,text,text,text,text,text,boolean,boolean,boolean) to authenticated;
