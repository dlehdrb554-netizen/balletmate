-- 지도 학원 목록 바텀시트 정렬용 집계 (많이 본 순 · 찜 많은 순 · 리뷰 많은 순).
-- 기존 get_studio_popular_views_rank / get_studio_favorite_rank 는 지역별 상위 10곳만 돌려주므로,
-- 목록에 떠 있는 학원 id 들을 받아 학원마다 세 가지 수를 돌려준다.
-- 집계 기준은 기존 순위 함수와 같다: 최근 7일 상세 조회(사용자·일 단위 중복 제외), 찜, 숨김 처리되지 않은 리뷰.
-- 학원 관리자·서비스 관리자 계정의 조회·찜은 제외한다.
-- Supabase SQL Editor 에서 한 번 실행하면 된다. 여러 번 실행해도 안전하다.

CREATE OR REPLACE FUNCTION public.get_studio_sort_counts(p_studio_ids uuid[])
RETURNS TABLE(studio_id uuid, view_count bigint, favorite_count bigint, review_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $ballet$
  WITH ids AS (
    SELECT DISTINCT unnest(p_studio_ids[1:500]) AS id
  ),
  staff AS (
    SELECT o.user_id FROM public.studio_owners o
    UNION SELECT a.user_id FROM public.admin_users a
    UNION SELECT u.id FROM auth.users u
      WHERE coalesce(u.raw_app_meta_data->>'role','') IN ('admin','balletmate_admin')
  )
  SELECT
    ids.id,
    (SELECT count(DISTINCT v.user_id)::bigint
       FROM public.studio_detail_view_events v
      WHERE v.studio_id = ids.id
        AND v.created_at > now() - interval '7 days'
        AND v.user_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM staff WHERE staff.user_id = v.user_id)),
    (SELECT count(DISTINCT f.user_id)::bigint
       FROM public.user_favorites f
      WHERE f.studio_id = ids.id::text
        AND NOT EXISTS (SELECT 1 FROM staff WHERE staff.user_id = f.user_id)),
    (SELECT count(*)::bigint
       FROM public.studio_reviews r
      WHERE r.studio_id = ids.id
        AND coalesce(r.is_hidden, false) = false)
  FROM ids
  JOIN public.studios s ON s.id = ids.id AND coalesce(s.is_active, true);
$ballet$;

REVOKE ALL ON FUNCTION public.get_studio_sort_counts(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.get_studio_sort_counts(uuid[]) TO anon, authenticated;
