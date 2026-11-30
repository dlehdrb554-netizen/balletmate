-- Add one-time coupon availability to the studio-owner profile RPC.
-- Backward compatible: keeps the existing 7-argument RPC for older app builds.
CREATE OR REPLACE FUNCTION public.owner_update_studio_profile(
  p_studio_id uuid,
  p_name text,
  p_district text,
  p_address text,
  p_phone text,
  p_website_url text,
  p_description text,
  p_coupon_available boolean
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $ballet_fn$
DECLARE
  v_host text;
BEGIN
  IF NOT public.is_studio_owner(p_studio_id) THEN
    RAISE EXCEPTION '승인된 학원 관리자만 기본 정보를 수정할 수 있습니다.';
  END IF;
  IF length(trim(coalesce(p_name,''))) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION '학원명은 2~100자로 입력하세요.';
  END IF;
  IF nullif(trim(coalesce(p_website_url,'')),'') IS NOT NULL THEN
    IF trim(p_website_url) !~* '^https://[^[:space:]]+$' THEN
      RAISE EXCEPTION '대표 홈페이지는 HTTPS 주소를 입력하세요.';
    END IF;
    v_host:=lower(split_part(split_part(trim(p_website_url),'://',2),'/',1));
    v_host:=regexp_replace(v_host,'^www[.]','');
    IF v_host IN ('neis.go.kr','schoolinfo.go.kr','kakao.com','place.map.kakao.com')
       OR v_host LIKE '%.neis.go.kr' OR v_host LIKE '%.schoolinfo.go.kr'
       OR v_host LIKE '%.kakao.com' THEN
      RAISE EXCEPTION 'NEIS·카카오 주소는 대표 홈페이지에 등록할 수 없습니다.';
    END IF;
  END IF;
  UPDATE public.studios SET
    name=trim(p_name),
    district=nullif(trim(coalesce(p_district,'')),''),
    address=nullif(trim(coalesce(p_address,'')),''),
    phone=nullif(trim(coalesce(p_phone,'')),''),
    website_url=nullif(trim(coalesce(p_website_url,'')),''),
    description=nullif(trim(coalesce(p_description,'')),''),
    coupon_available=coalesce(p_coupon_available,false),
    updated_at=now()
  WHERE id=p_studio_id;
END;
$ballet_fn$;
REVOKE ALL ON FUNCTION public.owner_update_studio_profile(uuid,text,text,text,text,text,text,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.owner_update_studio_profile(uuid,text,text,text,text,text,text,boolean) TO authenticated;
