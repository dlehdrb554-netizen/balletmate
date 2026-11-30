-- Existing database migration: make verified-review badges read from the
-- canonical attendance-verification table, never from stale review columns.
CREATE OR REPLACE FUNCTION public.list_studio_review_verification_badges(p_studio_id uuid)
RETURNS TABLE(user_id uuid, verified_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.user_id, v.verified_at
  FROM public.studio_review_verifications v
  WHERE v.studio_id = p_studio_id;
$$;
REVOKE ALL ON FUNCTION public.list_studio_review_verification_badges(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_studio_review_verification_badges(uuid) TO anon, authenticated;
