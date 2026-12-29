-- Bound public profile lookup batches to prevent oversized UUID-array RPC requests.
-- The endpoint intentionally exposes only display_name/avatar_url for public community notices.
CREATE OR REPLACE FUNCTION public.get_public_member_profiles(p_user_ids uuid[])
RETURNS TABLE(user_id uuid, display_name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
  SELECT p.user_id,
         COALESCE(NULLIF(p.display_name, ''), NULLIF(p.username, ''), '회원') AS display_name,
         p.avatar_url
  FROM public.user_profiles p
  WHERE cardinality(COALESCE(p_user_ids, ARRAY[]::uuid[])) BETWEEN 1 AND 100
    AND p.user_id = ANY(p_user_ids);
$function$;

REVOKE ALL ON FUNCTION public.get_public_member_profiles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_member_profiles(uuid[]) TO anon, authenticated;
