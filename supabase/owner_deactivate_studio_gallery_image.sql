-- Atomically deactivate a gallery image and clear its representative-image pointer.
-- Storage cleanup remains a client-side follow-up because Storage objects are outside the DB transaction.
CREATE OR REPLACE FUNCTION public.owner_deactivate_studio_gallery_image(
  p_studio_id uuid,
  p_gallery_image_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_image_path text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_studio_owner(p_studio_id) THEN
    RAISE EXCEPTION '이 학원의 승인된 관리자만 사진을 삭제할 수 있습니다.';
  END IF;

  SELECT image_path
    INTO v_image_path
  FROM public.studio_gallery_images
  WHERE id=p_gallery_image_id
    AND studio_id=p_studio_id
    AND is_active=true
  FOR UPDATE;

  IF v_image_path IS NULL THEN
    RAISE EXCEPTION '삭제할 활성 갤러리 사진을 찾을 수 없습니다.';
  END IF;

  UPDATE public.studios
  SET representative_image_path=NULL,
      updated_at=now()
  WHERE id=p_studio_id
    AND representative_image_path=v_image_path;

  UPDATE public.studio_gallery_images
  SET is_active=false
  WHERE id=p_gallery_image_id
    AND studio_id=p_studio_id
    AND is_active=true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '갤러리 사진 상태를 변경하지 못했습니다.';
  END IF;

  RETURN v_image_path;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_deactivate_studio_gallery_image(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.owner_deactivate_studio_gallery_image(uuid,uuid) TO authenticated;
