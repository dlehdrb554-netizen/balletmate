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
1. Finish app call-site mapping for the five public RPCs and confirm intended public data policy.
2. Apply only necessary field minimization, request limits, and rate limiting after dependency review.
3. Test anon and authenticated behavior, then verify app flows.
4. Continue with RLS and Storage policy review.

## Existing security monitoring baseline (previously implemented)
- `public.security_event_logs` created with RLS enabled and direct anon/authenticated table privileges revoked; service_role access granted.
- `security-alert` Edge Function deployed; admin warning/critical email delivery manually tested successfully by project owner.
- `username-login` rate-limit path invokes security alert on rate-limit exceedance.
- Email receipt was confirmed by project owner. This confirms the test path, not complete detection coverage for every threat class.

### Follow-up source-history check
- Existing repository migration `supabase/harden_review_verification_badge_lookup.sql` explicitly documents that the client uses `user_id` to associate verified reviews with authors. Therefore the badge RPC's user_id return is an intentional current API contract, not automatically an accidental leak. Still verify UI use and whether verified_at needs to be public before changing it.
- Existing `supabase/security_definer_search_path_hardening.sql` is a general hardening migration, but live DB inspection still found several SECURITY DEFINER functions with `search_path=public`; the live state must be reconciled with the migration and later-created functions.
- The prior `get_public_member_profiles` migration lacks the live function's 100-item cap; the live definition currently has the cap. Keep the live DB definition as source of truth and preserve this limit.

### Phase 2 status
- Definition-level review: COMPLETE.
- Application call-site mapping: OPEN; GitHub code search did not surface matches. Existing SQL migration confirms the review-badge client contract only.
- No RPC privileges or function bodies changed.

## 2026-12-30 — Phase 3: internal table grants and RLS review

### Security Advisor tables without policies
Checked all 13 tables flagged by the Security Advisor. RLS is enabled on all 13 and none has a policy.

Six tables still have direct table privileges granted to anon and authenticated despite having no RLS policies:
- `studio_csv_staging`
- `studio_discovery_cursor`
- `studio_discovery_exclusions`
- `studio_discovery_regions`
- `studio_unrelated_deletion_audit`
- `studios_import_2208`

For these six tables, direct API access is currently blocked by RLS because no policies exist, but the underlying grants are unnecessarily broad and should be revoked after checking whether any client flow depends on them. This is defense-in-depth cleanup, not evidence that rows were exposed.

The other seven flagged tables have no anon/authenticated table privileges:
- `balletmate_system_migration_flags`
- `community_submission_limits`
- `kakao_search_rate_limits`
- `security_event_logs`
- `studio_detail_view_events`
- `studio_review_attendance_codes`
- `username_login_rate_limits`

### Phase 3 status
- RLS enabled on all 13 flagged tables: PASS.
- No policies on these 13: consistent with private/internal table design, but confirm service-role/SECURITY DEFINER access paths before any policy changes.
- Six tables have unnecessary direct grants while RLS currently blocks access: ACTION REQUIRED after dependency mapping.
- No production grants, policies, or table definitions changed.

### Application dependency mapping (read-only source inspection)
- `get_public_member_profiles`: called from `app/community.tsx` for author avatars and from `app/explore.tsx` for studio notice author display name/avatar. Preserve the current response contract unless these call sites are migrated.
- `get_studio_favorite_rank` and `get_studio_popular_views_rank`: called from `app/explore.tsx` for studio ranking lists. Public aggregate output is consistent with the UI purpose.
- `is_username_available`: called from `app/signup.tsx` (availability check and submit-time recheck) and `app/complete-profile.tsx`. It must remain callable before account creation unless the signup flow is redesigned. Username enumeration/rate-limit risk remains.
- `list_studio_review_verification_badges`: called from `app/explore.tsx` and its result is mapped by user_id to show verified-review badges. Preserve this dependency; assess whether exact verification timestamps are actually needed by the UI before reducing returned fields.
- `community_post_likes`: `app/community.tsx` reads only `post_id` for aggregate counts and the current user's liked-post state; insert/delete is constrained by RLS to the authenticated user's own row.

## 2026-12-30 — Phase 4: broader public-schema RLS and policy review (initial pass)

### Table coverage
- Every ordinary/partitioned table currently found in the `public` schema has RLS enabled. No public-schema base table with RLS disabled was returned by the inventory query.
- The 13 Security Advisor tables with RLS enabled but no policies were rechecked. All 13 have no anon/authenticated privileges or have no-policy RLS blocking direct API row access.
- Six internal tables have overly broad table-level ACL grants to anon and authenticated despite no RLS policies: `studio_csv_staging`, `studio_discovery_cursor`, `studio_discovery_exclusions`, `studio_discovery_regions`, `studio_unrelated_deletion_audit`, `studios_import_2208`. Live function-reference scan found three related SECURITY DEFINER/trigger functions: `admin_cleanup_unrelated_studios`, `block_excluded_studio_insert`, and `capture_studio_discovery_exclusion`. These are server/database-side paths; client direct table access is not needed based on current inspected app call sites. Revoke direct anon/authenticated grants is a candidate hardening change, but not yet applied.
- Main user-owned data tables have RLS policies scoped to auth.uid() or studio ownership; admin write/read policies call `is_balletmate_admin()`.
- Public read policies exist for active studios, classes, sessions, coupons, notices, schedules, gallery images and visible community/review content; these appear consistent with app browsing behavior but need row/column sensitivity review.

### Specific privacy item
- `community_post_likes` has an anon SELECT policy of `true` and its columns include `post_id`, `user_id`, `created_at`. The app's inspected community metrics code selects only `post_id`, but the current database policy permits anonymous callers to select all columns, including the liker user_id and timestamp. This is a confirmed overexposure candidate. Review column-level grants/API behavior and preserve public like counts while preventing public enumeration of user IDs/timestamps.
- No RLS policies or table privileges have been changed in this phase.

### Phase 4 status
- RLS enabled on all public base tables: PASS.
- Full semantic validation of every policy: IN PROGRESS.
- `community_post_likes` anonymous user-id/timestamp exposure: ACTION REQUIRED.
- Six internal tables' direct ACLs: ACTION REQUIRED after final dependency confirmation.
- Storage bucket/object policy review: NOT STARTED.
