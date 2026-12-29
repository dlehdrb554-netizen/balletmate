-- Harden the public review-verification lookup without changing its API.
-- The client uses user_id to associate verified reviews with their authors.
CREATE OR REPLACE FUNCTION public.list_studio_review_verification_badges(p_studio_id uuid)
RETURNS TABLE(user_id uuid, verified_at timestamp with time zone)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
  SELECT v.user_id, v.verified_at
  FROM public.studio_review_verifications AS v
  WHERE v.studio_id = p_studio_id;
$function$;

REVOKE ALL ON FUNCTION public.list_studio_review_verification_badges(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_studio_review_verification_badges(uuid) TO anon, authenticated;
