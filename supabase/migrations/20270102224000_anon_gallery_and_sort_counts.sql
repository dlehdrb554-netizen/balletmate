-- 비로그인 사진 조회 401 수정 + 목록 정렬 집계 함수(supabase/studio_list_sort_counts.sql) 적용.
alter policy "public read active studio gallery images" on public.studio_gallery_images to authenticated;
drop policy if exists "anon read active studio gallery images" on public.studio_gallery_images;
create policy "anon read active studio gallery images" on public.studio_gallery_images for select to anon using (is_active);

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
