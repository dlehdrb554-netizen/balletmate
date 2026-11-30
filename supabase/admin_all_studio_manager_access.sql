-- Allow Balletmate service administrators to use every studio's existing
-- owner-management workflow without creating fake studio_owners assignments.
-- All existing owner RLS policies and owner_* RPC checks reuse this helper.
CREATE OR REPLACE FUNCTION public.is_studio_owner(p_studio_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $ballet_fn$
  SELECT public.is_balletmate_admin()
      OR EXISTS (
        SELECT 1
        FROM public.studio_owners
        WHERE studio_id = p_studio_id
          AND user_id = auth.uid()
      );
$ballet_fn$;

REVOKE ALL ON FUNCTION public.is_studio_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_studio_owner(uuid) TO authenticated;

-- The admin list screen reads every studio. Keep this explicit even if the
-- earlier admin_security.sql migration has already installed the policy.
DROP POLICY IF EXISTS "admins manage studios" ON public.studios;
CREATE POLICY "admins manage studios"
  ON public.studios
  FOR ALL TO authenticated
  USING (public.is_balletmate_admin())
  WITH CHECK (public.is_balletmate_admin());

-- Admins can inspect all ownership assignments while managing any studio.
DROP POLICY IF EXISTS "owners view own studio ownership" ON public.studio_owners;
CREATE POLICY "owners view own studio ownership"
  ON public.studio_owners
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_balletmate_admin());
