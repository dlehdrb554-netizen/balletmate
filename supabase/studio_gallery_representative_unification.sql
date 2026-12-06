-- Use gallery objects as the representative image; keep legacy representative paths readable.
-- Safe to re-run.
CREATE OR REPLACE FUNCTION public.owner_update_studio_representative_image(
  p_studio_id uuid,
  p_image_path text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,storage
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_studio_owner(p_studio_id) THEN
    RAISE EXCEPTION '이 학원의 승인된 관리자만 대표 이미지를 변경할 수 있습니다.';
  END IF;

  IF p_image_path IS NOT NULL THEN
    IF (storage.foldername(p_image_path))[1] <> p_studio_id::text THEN
      RAISE EXCEPTION '대표 이미지 경로가 올바르지 않습니다.';
    END IF;

    IF p_image_path ~ ('^'||p_studio_id::text||'/gallery/[A-Za-z0-9._-]+\\.jpg$') THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.studio_gallery_images
        WHERE studio_id=p_studio_id
          AND image_path=p_image_path
          AND is_active=true
      ) THEN
        RAISE EXCEPTION '활성화된 갤러리 사진만 대표 사진으로 지정할 수 있습니다.';
      END IF;
    ELSIF p_image_path !~ ('^'||p_studio_id::text||'/representative/[A-Za-z0-9._-]+\\.jpg$') THEN
      RAISE EXCEPTION '대표 이미지 경로가 올바르지 않습니다.';
    END IF;
  END IF;

  UPDATE public.studios
  SET representative_image_path=p_image_path,updated_at=now()
  WHERE id=p_studio_id;
  IF NOT FOUND THEN RAISE EXCEPTION '학원 정보를 찾을 수 없습니다.'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_update_studio_representative_image(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.owner_update_studio_representative_image(uuid,text) TO authenticated;
