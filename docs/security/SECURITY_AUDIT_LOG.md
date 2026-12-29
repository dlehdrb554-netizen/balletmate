# Balletmate Security Audit Log

- Project: Balletmate
- Supabase project: ykxvcqgdvifogahbbbwr
- Repository: dlehdrb554-netizen/balletmate
- Branch: main
- Started: 2026-12-30
- Scope: production security verification. This file records observed findings and tests; it does not imply unperformed tests passed.

## Tracking rules
- Append dated findings and test evidence here as work proceeds.
- Record whether each change was deployed and tested.
- Do not store credentials, access tokens, personal data, or raw user identifiers.
- Prefer read-only inspection first; apply changes only after reviewing app dependencies and preserving existing behavior.

## 2026-12-30 — Phase 1: SECURITY DEFINER / administrator RPC review

### Inventory and static checks
- Supabase Security Advisor reports 40 SECURITY DEFINER functions executable by authenticated users.
- This set is not equivalent to 40 administrator-only functions.
- 15 functions with the `admin_` prefix were inspected. All 15 definitions contain a call/check for `is_balletmate_admin()`.
- The helper `public.is_balletmate_admin()` checks whether `auth.uid()` exists in `public.admin_users`.
- All inspected SECURITY DEFINER functions have a function-level search_path setting. Several admin functions use `search_path=public` only; these should be normalized to an explicit safe path including `pg_catalog` and `pg_temp` last after dependency review.
- No dynamic SQL (`EXECUTE`) was found in the 15 `admin_*` functions during the preliminary scan.
- No obvious reliance on user-editable metadata for admin authorization was found in those functions.
- `public.admin_users` has RLS enabled. Its only policy allows authenticated users to SELECT their own row (`user_id = auth.uid()`). No INSERT/UPDATE/DELETE policy was found. Table-level grants exist, but RLS blocks rows for which no policy permits the operation.
- `public.admin_users` has FORCE ROW LEVEL SECURITY disabled. This is not automatically a vulnerability because privileged owners/service roles may require bypass; retain as a review item.
- Public schema CREATE is denied to anon and authenticated.

### Negative authorization test
- Simulated an authenticated, non-admin JWT subject using a fixed dummy UUID (not an actual user ID).
- `public.is_balletmate_admin()` returned false.
- Calling `public.admin_list_community_reports()` under that role raised `P0001: Admin access required`.
- Test was rolled back; no production data was changed.
- This is a database-context authorization test, not a full external HTTP/API test using a real non-admin account.

### Phase 1 status
- Static admin guard review: PASS for the 15 `admin_*` functions.
- Negative database-context test: PASS for `admin_list_community_reports()`.
- Full negative test coverage of all 15 admin functions: NOT YET RUN.
- Search-path hardening review: OPEN.
- No production schema or function code changed during this phase.

## 2026-12-30 — Phase 2: public SECURITY DEFINER RPC review

Security Advisor reports five SECURITY DEFINER RPCs executable by anon:
1. `get_public_member_profiles(uuid[])`
2. `get_studio_favorite_rank(text)`
3. `get_studio_popular_views_rank(text)`
4. `is_username_available(text)`
5. `list_studio_review_verification_badges(uuid)`

### Definition-level observations
- All five functions set `search_path=pg_catalog, public, pg_temp`.
- `get_public_member_profiles` returns user_id, display_name, avatar_url and caps the requested UUID array at 100 entries. Confirm that these fields are intentionally public and that caller-side UI only needs these fields.
- `get_studio_favorite_rank` returns studio IDs/names and aggregate favorite counts, limited to 10.
- `get_studio_popular_views_rank` returns studio IDs/names and aggregate view/favorite counts, limited to 10.
- `is_username_available` reveals whether a syntactically valid username is taken and checks a corresponding auth email pattern. This may enable username enumeration; determine signup UX dependency and add rate limiting/anti-automation if retained publicly.
- `list_studio_review_verification_badges` returns user_id and verified_at for every verification row for a studio. This exposes individual reviewer identifiers and timestamps to anonymous callers. Treat as a privacy finding pending confirmation of intended UI use; likely reduce response to the minimum public badge data and avoid exposing user IDs/timestamps.
- No changes have been made to these RPCs yet.
- GitHub code search did not return application call sites; app dependency mapping remains open. Do not revoke public execute until call sites and user-visible behavior are checked.

### Next actions
1. Search the app source for all five RPC call sites and inspect the screens/data shapes.
2. Confirm intended public data policy with the product behavior.
3. Implement minimal response fields, request limits, and rate limiting where appropriate.
4. Test anon and authenticated behavior, then verify app flows.
5. Continue to Phase 3: internal table grants, followed by RLS and Storage policy review.

## Existing security monitoring baseline (previously implemented)
- `public.security_event_logs` created with RLS enabled and direct anon/authenticated table privileges revoked; service_role access granted.
- `security-alert` Edge Function deployed; admin warning/critical email delivery manually tested successfully by project owner.
- `username-login` rate-limit path invokes security alert on rate-limit exceedance.
- Email receipt was confirmed by project owner. This confirms the test path, not complete detection coverage for every threat class.
