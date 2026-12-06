-- Add an independent studio logo used only by map/search cards.
-- Safe to re-run. Uses the existing public studio materials bucket.
ALTER TABLE public.studios
  ADD COLUMN IF NOT EXISTS logo_image_path text;

CREATE OR REPLACE FUNCTION public.owner_update_studio_logo_image(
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
    RAISE EXCEPTION '이 학원의 승인된 관리자만 로고를 변경할 수 있습니다.';
  END IF;

  IF p_image_path IS NOT NULL THEN
    IF (storage.foldername(p_image_path))[1] <> p_studio_id::text
       OR p_image_path !~ ('^'||p_studio_id::text||'/logo/[A-Za-z0-9._-]+\.(jpg|png|webp)$') THEN
      RAISE EXCEPTION '로고 이미지 경로가 올바르지 않습니다.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects
      WHERE bucket_id='studio-public-materials' AND name=p_image_path
    ) THEN
      RAISE EXCEPTION '업로드된 로고 이미지를 찾을 수 없습니다.';
    END IF;
  END IF;

  UPDATE public.studios
  SET logo_image_path=p_image_path,updated_at=now()
  WHERE id=p_studio_id;
  IF NOT FOUND THEN RAISE EXCEPTION '학원 정보를 찾을 수 없습니다.'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_update_studio_logo_image(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.owner_update_studio_logo_image(uuid,text) TO authenticated;

COMMENT ON COLUMN public.studios.logo_image_path IS
  'Independent academy logo shown in map/search cards; separate from representative_image_path.';
