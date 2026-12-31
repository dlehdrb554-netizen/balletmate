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


## 2026-12-30 — Phase 4 follow-up: community likes exposure fixed

### Dependency review and implementation
- Confirmed `app/community.tsx` uses `get_community_post_metrics` for normal feed metrics and has a legacy fallback that reads only `post_id` for counts.
- Like removal previously filtered by both `post_id` and `user_id`. Updated it to filter by `post_id` only; the existing DELETE RLS policy still restricts deletion to rows where `user_id = auth.uid()`.
- Removed the fallback query that selected the current user's like rows by `user_id`; if the aggregate RPC is unavailable, fallback now calculates counts and defaults `liked` to false rather than exposing/selecting internal user IDs.
- App source change committed to `main`: `fab9d80be31c38d3b1b5d397dd998487d345d825`.

### Live database hardening
- Removed the broad public SELECT policy and replaced it with a SELECT policy for anon/authenticated while restricting column privileges.
- Revoked all table-level privileges from anon and authenticated.
- Granted SELECT only on `post_id` to anon/authenticated.
- Granted authenticated INSERT only on `post_id,user_id`; granted authenticated DELETE. No anon write privileges.
- Converted `get_community_post_metrics(uuid[])` to SECURITY DEFINER with `search_path=pg_catalog, public, pg_temp`, an input cap of 100 post IDs, and an aggregate-only return contract. Explicit EXECUTE granted to anon/authenticated; PUBLIC EXECUTE revoked.
- This RPC returns only post ID, aggregate likes/comments counts, and whether the caller liked each post. It does not return user IDs or like timestamps.

### Verification
- Database privilege check: anon and authenticated have no table-level SELECT; both can SELECT `post_id`; neither can SELECT `user_id`.
- Anon has no INSERT or DELETE; authenticated has column-scoped INSERT and DELETE.
- RPC metadata check: SECURITY DEFINER enabled; safe explicit search_path set; EXECUTE available to anon/authenticated.
- RPC empty-input call succeeded under both anon and authenticated role contexts.
- No real like rows were created/deleted during tests.
- App build/device regression test has NOT YET been run. The source commit is live on GitHub main; confirm Expo build and like/unlike behavior before treating end-to-end verification as complete.

## 2026-12-30 — Phase 5: Storage and Edge Function review (initial pass)

### Storage buckets and policies
- Public buckets: `community-photos`, `studio-public-materials`, `studio-representative-images`, `user-avatars`. These appear to contain intentionally public community images, studio promotional materials, representative images, and profile avatars.
- Private bucket: `studio-business-documents`. No anon/authenticated object policies were found for this bucket in the current storage policy inventory, consistent with private business documents.
- Community photo upload/delete policies restrict authenticated writes to the caller's UUID folder; admin delete policy is separate.
- Avatar upload/update/delete policies restrict the object path to the caller's UUID folder and `profile.jpg`.
- Studio public material and representative image write/delete policies check studio ownership using `is_studio_owner`; public reads match the public bucket intent.
- Bucket upload limits and MIME allowlists are configured: image buckets allow JPEG/PNG/WebP (avatar JPEG only); business documents allow JPEG/PNG/WebP/PDF and are private.
- Remaining: inspect actual object path conventions and test cross-user/cross-studio negative access; public bucket flags mean public object reads bypass object SELECT policy, so do not store private data in those buckets.

### Edge Functions (initial source inspection)
- All currently listed functions have `verify_jwt=false`; source inspection shows several implement their own auth:
  - `username-login`: public login endpoint; server-side rate limit keyed by HMAC of client IP, request/body bounds, generic auth errors, security alert on rate limit. Must remain public for username/password login.
  - `send-push`: requires `PUSH_DISPATCH_SECRET` header before using service role. Keep secret server-side only.
  - `submit-studio-registration-report`: requires server-side Turnstile verification and validates optional bearer token before attaching submitter ID.
  - `security-alert`: requires dedicated `SECURITY_ALERT_SHARED_SECRET`, validates payload and size, stores events and sends escaped HTML email.
  - `privacy-policy`: read-only redirect.
  - `delete-account`: source review started; verify exact bearer authentication and deletion sequencing before sign-off.
- `verify_jwt=false` is not automatically a vulnerability when the function is intentionally public or enforces its own independent authentication. Every function still needs a source-level auth and abuse-control review.

### Current remaining work
- Complete app build and live UI regression for community likes.
- Finish delete-account and remaining Edge Function source review.
- Verify Cloudflare Turnstile use in signup/username availability; rate-limit public `is_username_available`.
- Revoke unnecessary direct grants on six internal tables only after a complete repository + Edge Function dependency scan.
- Normalize SECURITY DEFINER search_path values only after inspecting each function's unqualified object references and dependencies.
- Complete semantic review of public RLS policies, Storage cross-user tests, and final Security Advisor pass.


## 2026-12-30 — Phase 3 follow-up: internal table grants revoked

- Revoked all direct table privileges from `anon` and `authenticated` on:
  - `studio_csv_staging`
  - `studio_discovery_cursor`
  - `studio_discovery_exclusions`
  - `studio_discovery_regions`
  - `studio_unrelated_deletion_audit`
  - `studios_import_2208`
- These six tables retain RLS enabled and zero policies. The inspected related database functions/triggers are privileged server/database paths; no client-side policy was needed.
- Verification query returned zero anon/authenticated table grants for all six. Follow-up inventory confirms RLS=true and policy_count=0 for each.
- Supabase Security Advisor still reports the 13 RLS-enabled/no-policy tables as INFO. This is expected for private/internal tables with no client access, not a reason to add permissive policies.

## 2026-12-30 — Phase 5 follow-up: Edge Function auth and abuse controls

- `delete-account`: requires POST, Bearer token, explicit `confirm: true`, validates identity through `auth.getUser()`, uses the verified user ID for cleanup, deletes storage and ownership records before deleting Auth identity last. The retry-safe sequence is intentional. Source inspection PASS; destructive end-to-end test not run.
- `username-login`: public endpoint is intentional; rate-limit RPC failure fails closed (503), request body is capped at 4 KB, username/password format and length are validated, client address is HMAC-hashed before storage, and auth failures are generic. Remaining concern is rate-limit coverage for the separate public username availability RPC.
- `send-push`: checks `PUSH_DISPATCH_SECRET` before service-role operations. Its secret must remain server-only. Payload validation and preference filtering are present; review recipient-scope abuse and add payload/recipient caps in a separate pass.
- `submit-studio-registration-report`: requires Turnstile token and server-side Siteverify with expected action/hostname, bounds input lengths, and validates non-anonymous bearer tokens before attaching submitter ID. This function's Turnstile flow is server-enforced.
- `security-alert`: requires the dedicated shared secret, bounds request/metadata sizes, validates fields, HTML-escapes email content, and deduplicates events. Previously confirmed email receipt remains the only end-to-end mail delivery test.
- Important: `verify_jwt=false` on these functions is deliberate only where the handler enforces its own authentication or is intentionally public. Continue checking each remaining function; do not switch JWT verification globally without verifying client call contracts.

## 2026-12-30 — Latest Security Advisor snapshot

- Advisor currently reports:
  - 13 RLS-enabled/no-policy tables (INFO), expected for private internal tables.
  - 2 extensions in public schema: `pg_net`, `pg_trgm` (WARN; relocation requires extension/dependency review).
  - 6 anon-executable SECURITY DEFINER functions, including the newly hardened `get_community_post_metrics` (intentional aggregate-only API), plus the five previously reviewed public RPCs.
  - 41 authenticated-executable SECURITY DEFINER functions; most are intentional authenticated admin/owner or user workflows and require function-by-function guard validation rather than blanket revoke.
  - Auth leaked-password protection disabled (WARN); enable through Supabase Auth password security settings after owner approval.
- Advisor's observed_at timestamp is 2026-12-29, so this is not a fully refreshed post-change snapshot. Re-run after remaining hardening.
- Do not remove the SECURITY DEFINER property from aggregate APIs or owner/admin RPCs blindly; verify access contract and function body first.


## 2026-12-30 — Phase 1 follow-up: SECURITY DEFINER search_path hardening

- Normalized 16 live SECURITY DEFINER functions from `search_path=public` to `search_path=pg_catalog, public, pg_temp` after inspecting their definitions.
- Updated functions include six admin report/content functions, studio exclusion trigger functions, `is_studio_owner`, owner class/gallery/profile functions, community terms trigger, studio registration report RPC, and review validation trigger.
- Definitions inspected use schema-qualified `public.*` table/function references and qualified `auth.uid()`; no unsafe dynamic SQL path dependency was identified in the reviewed functions. The admin community removal function's dynamic SQL target is explicitly `public.dispatch_balletmate_push`.
- Verification inventory confirms the changed functions now expose the explicit safe path. Non-admin test of `is_balletmate_admin()` still returns false after the change.
- Full behavior regression for all changed functions/triggers has NOT YET been run. The functions with `search_path=public, storage` and functions with intentionally empty search_path remain separately pending dependency review.

## 2026-12-30 — Current verified change summary

- Community likes: anon can read `post_id` only; `user_id` and `created_at` are not selectable. Anon write privileges removed. Authenticated insert/delete remain constrained by RLS and column privileges.
- Six internal import/discovery/audit tables: anon/authenticated direct grants revoked; RLS remains enabled with no policies.
- 16 SECURITY DEFINER functions: search_path hardened as listed above.
- App source update for community likes is committed to main, but device/build regression is still outstanding.
- Storage bucket/object rules reviewed at policy level; negative cross-account tests remain outstanding.
- No global revoke of SECURITY DEFINER EXECUTE has been performed. Public RPCs and owner/admin functions have app dependencies and must be reviewed individually.


### Remaining nonstandard search_path functions reviewed
- `owner_update_studio_logo_image` and `owner_update_studio_representative_image` require the `storage` schema for `storage.foldername`; their path is now `pg_catalog, public, storage, pg_temp`.
- `submit_studio_registration_report_public` uses schema-qualified public tables and is now `pg_catalog, public, pg_temp`.
- Recheck query confirms no remaining SECURITY DEFINER functions with `search_path=public`, `search_path=public, storage`, or `search_path=public, pg_temp`.
- SECURITY DEFINER functions with intentionally empty search_path were left unchanged pending full source/dependency review; this is a separate safe-by-default pattern when all non-catalog objects are schema-qualified.
- Re-ran a negative authenticated/non-admin call to `admin_list_community_reports()` after hardening; the function still rejects non-admin access. Transaction rolled back.


## 2026-12-30 — Phase 4: broad public policy expression scan

- Enumerated public-schema policies using literal `USING (true)`, `WITH CHECK (true)`, and null policy expressions.
- The only public SELECT policy using unconditional `true` is the intentionally public `community_post_likes` post-id policy. Column grants now limit the exposed column to `post_id`.
- Other public read policies are conditional on active/visible state or community block-list logic. Owner/admin write policies include ownership or admin predicates. No additional unconditional public write policy was identified in this scan.
- This is a policy-expression scan, not a complete proof that every public table column is appropriate for public access. Continue column sensitivity review for all publicly readable tables.

### Username availability RPC
- `is_username_available(candidate)` returns only a boolean and checks username plus the reserved email mapping. It is used by signup as a debounced 400 ms availability check and again before signup submission; it is also used during complete-profile setup.
- This public RPC permits username enumeration by repeated guesses. Do not revoke anon EXECUTE without replacing the signup flow.
- Mitigation candidate: route anonymous availability checks through an IP-rate-limited Edge Function (or another abuse-resistant gate) while preserving the existing signup UX; authenticated complete-profile checks can continue through a restricted authenticated path. No change applied yet.


## 2026-12-30 — Hotfix: community unlike permission regression

### Root cause
- After column-level grants were applied, authenticated users no longer had SELECT privilege on `community_post_likes.user_id`.
- The existing DELETE RLS policy evaluates `user_id = auth.uid()`. The direct PostgREST DELETE path therefore depended on a column the client role could no longer select, producing the reported permission failure.
- Table ACL check confirmed authenticated DELETE privilege had initially been granted, but the RLS predicate's protected column was not selectable. Granting SELECT(user_id) would expose internal IDs, so that is not an acceptable fix.

### Fix
- Added `public.unlike_community_post(uuid)`, a SECURITY DEFINER RPC with explicit `search_path=pg_catalog, public, pg_temp`.
- RPC requires `auth.uid()`, deletes only the row matching both requested post ID and the caller's own user ID, and returns whether a row was deleted.
- EXECUTE granted only to authenticated; revoked from PUBLIC and anon.
- Revoked direct table DELETE from authenticated. Existing authenticated INSERT remains column-scoped to `post_id,user_id`; public SELECT remains column-scoped to `post_id`.
- Updated `app/community.tsx` to call the RPC for unlike and retain the existing INSERT path for like.
- App source hotfix committed to main: `d4faf549448df9521435f99ab2c4140e2693586a`.

### Verification
- ACL check: anon cannot execute RPC; authenticated can execute; authenticated cannot directly DELETE from table.
- Authenticated role-context call with a dummy UUID and no corresponding owned like returned false without error. Transaction rolled back; no user data changed.
- Anon role-context call was rejected with permission denied, as intended.
- RPC metadata confirms SECURITY DEFINER and explicit safe search_path.
- Real device unlike regression and Expo build remain pending; no actual user's like row was deleted during testing.


## 2026-12-30 — Continued security review: Storage, public RPCs, admin guards, Edge Functions

### Storage policy review
- Public buckets confirmed: `community-photos`, `studio-public-materials`, `studio-representative-images`, `user-avatars`. These are public media buckets; public reads are intentional only for non-sensitive media.
- Private bucket `studio-business-documents` is configured private, allows JPEG/PNG/WebP/PDF, max 10 MiB. No Storage object policies currently exist for this bucket, so client direct upload/download is blocked by RLS. No current app source references to this bucket were found in the inspected studio manager screen; verify whether this legacy flow is retired before adding any policies.
- Public media buckets have write policies limited to the caller's own avatar/community-photo folder or verified studio ownership. No anonymous write policy found.
- Storage object table grants to anon/authenticated exist at table level, but the listed RLS policies scope row access by bucket and path. Do not revoke global storage.objects grants because that would break public reads and authenticated uploads across buckets.
- Cross-account Storage tests have not been performed; do not claim full isolation proof.

### Public SECURITY DEFINER RPCs
- `get_public_member_profiles(uuid[])` returns only user ID, public display name, avatar URL; maximum 100 IDs. This is an intentional public-profile contract used by community/explore screens.
- `get_studio_favorite_rank(text)` and `get_studio_popular_views_rank(text)` return top-10 aggregate studio rankings, excluding owners/admin accounts from counts. These are intentional public aggregate endpoints.
- `get_community_post_metrics(uuid[])` is aggregate-only and capped at 100 IDs after the like-privacy fix.
- `is_username_available(text)` remains an enumeration/automation surface: only boolean output, but repeated guesses can discover registered usernames. It is called anonymously in signup and authenticated during account setup. Keep public availability until an Edge Function rate-limited replacement is ready; do not revoke now.
- `list_studio_review_verification_badges(uuid)` returns user IDs and verification timestamps. App uses the user ID to attach the badge to the corresponding review author; exact timestamp is not needed by that UI. Candidate privacy improvement: change output to user ID only after confirming all consumers/migrations, using drop/recreate with signature dependency review. Not changed in this pass.

### Admin function guard scan
- Current live scan found all 15 `admin_*` SECURITY DEFINER functions include an `is_balletmate_admin()` check in their definitions.
- All 15 are executable by authenticated role, but each function performs its own admin authorization check. This is intentional and avoids breaking the admin UI.
- The previous negative test of `admin_list_community_reports()` still rejects a non-admin authenticated role. Full negative test of every admin RPC remains pending.

### Attendance verification code
- `owner_issue_studio_review_code(uuid)` checks `is_studio_owner(p_studio_id)` and generates 12 hexadecimal characters from a UUID (48 bits), then stores the code for one-time use with 72-hour expiry.
- `claim_studio_review_attendance_code(text)` requires authenticated identity, locks the matching unclaimed/unexpired code row, rejects the issuing owner and the studio owner, then marks it claimed and writes verification for the caller. One-time transactional claim behavior is sound on source review.
- No active unclaimed codes currently exist. No code changes made.

### Edge Functions
- `neis-ballet-kakao-verification` and `studio-discovery-worker` are retired endpoints returning 410; no privileged operations remain in their current source.
- `neis-ballet-discovery` requires `CRAWL_WORKER_SECRET` before using NEIS API and service-role DB client.
- `search-studios-kakao` is intentionally public search; validates POST/body/query length, caps results at 30, HMAC-hashes client address, and calls fail-closed DB rate limiter before Kakao API access.
- Remaining Edge Function review: inspect all payload bounds and recipient authorization in `send-push`, and complete cross-function secret inventory. Existing source checks show secret gate before service-role work.

### Auth and Security Advisor
- Latest available Security Advisor response still has observed_at=2026-12-29T16:13:30.705Z (pre-dates today's changes); do not treat it as a refreshed post-change report.
- Current findings: 13 RLS-enabled/no-policy internal tables (INFO), 2 extensions in public schema (`pg_net`, `pg_trgm`), 6 anon-executable SECURITY DEFINER functions (the intentional public APIs listed above), 42 authenticated-executable SECURITY DEFINER functions, and leaked-password protection disabled.
- All 15 admin_* functions are individually guarded; authenticated SECURITY DEFINER warnings are not proof of a bypass.
- Leaked-password protection should be enabled in Supabase Auth password security settings. It was not changed through SQL because it is an Auth project setting.
- Extension relocation remains pending because dependencies and application references must be checked before moving `pg_net` or `pg_trgm`.

### Next verification tasks
- Check every public table's sensitive columns and public SELECT grants.
- Complete full negative tests for admin/owner RPCs and Storage cross-account access.
- Review notification dispatch function for caller/recipient authorization, batch caps, and untrusted payload handling.
- Rate-limit username availability without breaking anonymous signup; consider Turnstile or Edge Function proxy.
- Verify whether business-document bucket is legacy-unused or needs a private upload/download flow.
- Obtain a fresh Security Advisor snapshot after changes are fully deployed.


## 2026-12-30 — Push dispatch deep review

- `dispatch_balletmate_push(jsonb)` reads the endpoint URL and dispatch secret from Supabase Vault and calls the Edge Function with `x-push-secret`; no secret literal is embedded in SQL. This function uses an intentionally empty search_path and schema-qualified Vault/net references.
- `send-push` validates the shared secret before service-role client creation and supports four scopes: favorites, admins, all registered users, and explicit user IDs.
- Recipient preferences and master push switch are applied before tokens are read. Notification inbox rows are inserted per recipient before Expo dispatch. Invalid device tokens are removed only when Expo reports DeviceNotRegistered.
- Remaining hardening gaps in `send-push`: no explicit request-body byte cap, no maximum recipient count, no maximum number of explicit user IDs, and `data` object is accepted without a depth/size schema. A caller holding the secret could cause large notification inserts/push bursts. The secret is server-side in Vault and should not be exposed to clients, but add server-side payload/recipient caps in a compatible follow-up.
- Push response currently returns per-ticket error messages (truncated) and recipient/device totals. It does not return token values, but consider minimizing error detail and logging safely.
- No send-push code changed in this pass.

## 2026-12-30 — Security review checkpoint

- Confirmed live admin_* function guard scan: 15/15 contain admin guard.
- Confirmed public RPC contracts and max limits; username enumeration and badge timestamp minimization remain candidates.
- Confirmed Storage public/private bucket flags and path-scoped policies; private business document bucket currently has no object policies and appears unused by inspected current manager flow.
- Confirmed retired endpoints return 410; NEIS worker uses dedicated crawl secret; Kakao live search uses fail-closed HMAC IP rate limiting.
- Remaining highest-priority items: add bounds to push dispatch, rate-limit anonymous username availability, perform complete table/column privacy scan, test Storage cross-account access, and enable leaked-password protection in Auth settings.
- No further production changes were made during this checkpoint.


## 2026-12-30 — Hardening: push dispatch limits and username availability rate limit

### send-push Edge Function v133
- Added a 16 KiB request body cap and a 4 KiB notification data object cap.
- Validates JSON object shape, data object type, title/body types, UUID format for studio ID and explicit recipient IDs.
- Explicit recipient arrays are capped at 2,000; resolved recipient sets for all scopes are also capped at 2,000 before preferences/inbox insertion/push dispatch.
- Existing shared-secret authentication, recipient scope resolution, preferences, inbox persistence, Expo batching, and invalid-token cleanup remain unchanged.
- Deployed successfully as Edge Function version 133. No production push was sent as part of verification.
- Operational note: broadcasts/favorite lists exceeding 2,000 recipients now fail closed with 413 rather than attempting an unbounded send. If Balletmate grows beyond this, implement cursor-based chunked dispatch with a queue rather than raising the cap without bound.

### username-availability Edge Function and DB limiter
- Added private table `username_availability_rate_limits`, RLS enabled, no anon/authenticated grants; service_role only.
- Added `consume_username_availability_rate_limit(text)`, SECURITY DEFINER with empty search_path; EXECUTE restricted to service_role. Uses HMAC-SHA256 address hash, stores no raw IP, allows 20 checks/minute and 120/hour per source, and prunes counters older than 2 days.
- Deployed `username-availability` Edge Function v1. It enforces a 1 KiB body cap, validates username syntax, requires a proxy-provided client address, consumes the limiter fail-closed, then calls the existing boolean-only `is_username_available` RPC using server-side service role.
- Updated signup debounce check, signup final preflight, and complete-profile preflight to call the new Edge Function. Existing UX and username boolean response semantics are preserved.
- App commits: signup `c0ac47f1971b50667d3899c2ad4524f4fc230652`; complete-profile `ccebc43db9959d494ebcfb86491e26df81c63255`.
- Verification: limiter RPC is not executable by anon/authenticated and is executable by service_role; table RLS is enabled. Negative anon role test was denied with 42501 as expected. Edge Functions report ACTIVE (send-push v133; username-availability v1).
- Not yet verified: real mobile signup debounce, authenticated complete-profile flow, and live HTTP 429 behavior. No actual user registration was created during testing.

### Remaining
- Turn on Supabase Auth leaked-password protection in project Auth security settings (not exposed through available project SQL/config API in this session).
- Run a real app build and end-to-end signup/login tests before sign-off.
- Test proxy address headers in deployed Edge Function logs and confirm 429/Retry-After behavior.


## 2026-12-30 — Public table/column grant review (continued)

- Enumerated public-schema table and column SELECT grants for anon/authenticated across all public tables.
- Confirmed sensitive user tables such as `user_profiles`, `user_favorites`, `user_push_tokens`, `admin_users`, `studio_owner_applications`, `studio_registration_reports`, and moderation/report tables have restrictive RLS policies. For example, `user_profiles` has no anon SELECT policy and authenticated SELECT is restricted to `user_id = auth.uid()`; public member profile access is through the dedicated RPC returning only user ID, display name, avatar URL.
- `user_favorites` has authenticated own-row policy and no anon policy. `user_push_tokens` has authenticated own-row policy. `admin_users` exposes only the caller's own row to authenticated users; no anon policy.
- `studio_owner_applications` and report tables are restricted to the submitting user and/or admins; no public anon read policy.
- Community post/comment public reads expose author display name and author ID as part of the public community content contract. Likes remain narrowed to post ID only.
- Broad base table SELECT grants therefore do not by themselves prove row exposure; RLS policy conditions are the effective row boundary. Avoid blanket revokes that could break app reads or RPC behavior. Continue targeted column/API minimization where data is not required.
- No further grants changed in this pass.


## 2026-12-30 — Storage policy follow-up and backlog capture

- Re-enumerated all `storage.objects` policies and bucket settings.
- Public buckets: community photos (8 MiB, JPEG/PNG/WebP), studio public materials (8 MiB, JPEG/PNG/WebP), studio representative images (8 MiB, JPEG/PNG/WebP), user avatars (2 MiB, JPEG only). Read access is public by design; write/delete policies require authenticated user-owned avatar/community-photo path, verified studio ownership, or admin scope.
- Private `studio-business-documents` bucket remains private (10 MiB, JPEG/PNG/WebP/PDF) and has no object policies. This is fail-closed for client Storage API access. The owner application RPC validates that the submitted document path is under the caller's own UID folder, but a full upload/existence/content binding test is still required before enabling any policy.
- No Storage policy changes made. Full negative tests with two real authenticated accounts remain pending.
- Added `docs/TODO.md` with the scalable push delivery design: durable job queue, bounded recipient chunks, idempotency, retry/backoff, dead-letter state, progress metrics/admin UI, and >2,000-recipient load test. Current 2,000 cap explicitly remains until queue worker is implemented.
- Added Auth leaked-password protection task with plan dependency. Supabase's current docs state HaveIBeenPwned leaked-password protection is available on Pro and above; dashboard location is Authentication → Sign In / Providers → Email. If the project is on Free, use available minimum-length/character-strength controls instead.


## 2026-12-30 — Follow-up verification and deferred item status

- User decision: defer Supabase Auth leaked-password protection until the project upgrades to Pro or above. The TODO now records this as deferred, not active work. No plan upgrade or Auth setting change was made.
- Read-only live database check: all ordinary/partitioned tables in public still have RLS enabled (0 tables found with RLS disabled).
- Read-only SECURITY DEFINER inventory: 68 public-schema SECURITY DEFINER functions; none were found with an unset search_path or the exact unsafe setting `search_path=public`. This does not replace per-function authorization and dependency review.
- Storage policy inventory: 15 policies on storage.objects. Policies cover public reads for intended public-media buckets and owner-scoped upload/update/delete for community photos, avatars, studio materials, and representative images. The private business-document bucket has no anon/authenticated object policy in the inspected policy list. Cross-account HTTP/object tests remain outstanding; policy inspection alone is not an end-to-end proof.
- Public policy scan found active-record SELECT policies for studios, classes, sessions, coupons, notices, schedules and public likes. These require column-level sensitivity review; active-row filters are not equivalent to exposing all columns safely.
- Remaining verification: push and username rate-limit HTTP tests (including 429/Retry-After), Storage cross-account negative tests, full public RLS column review, full SECURITY DEFINER authorization/call-site review, delete-account and remaining Edge Function review, Expo production build and signup/login/community regression tests, and a final Security Advisor run.
- No production DB changes were made during this follow-up read-only verification. No device build or real-user cross-account test was performed.


## 2026-12-30 — Phase 6: Edge Function and public-column follow-up

### Live Edge Function inventory
- 12 active Edge Functions were listed. Every one has `verify_jwt=false`; this is not itself a vulnerability, but each function must enforce its own authentication or be intentionally public.
- `delete-account`: POST requires a Bearer token and validates it with `auth.getUser()`; destructive work is scoped to that verified user's ID, removes private business documents/community photos/avatar and user-owned notices/ownership before deleting the Auth identity last. This is retry-safe by design. New finding: request body is parsed with `req.json()` without a Content-Length or byte-size cap. Add a small cap before parsing; no live change made.
- `submit-studio-registration-report`: requires Turnstile token, verifies it server-side with Siteverify, bounds raw request text to 12,000 characters, and validates an optional Bearer token with `auth.getUser()` before attaching submitter identity. Source review PASS for these controls.
- `security-alert`: requires the dedicated shared secret, caps request body at 8KB and metadata at 4KB, validates identifiers/fingerprint/dedupe fields, persists deduplicated events. Source review PASS for its primary server-to-server gate.
- `username-availability`: body cap 1KB, username format 3-24 chars, HMAC client fingerprint, server-only service-role rate-limit RPC, 20/minute and 120/hour limits, returns 429 with Retry-After. The rate-limit SQL RPC explicitly requires `auth.role() = service_role`; no public execute path was identified. Live HTTP 429 test remains outstanding.
- `username-login`: body cap 4KB, username/password validation, server-only HMAC-IP rate limit (8/minute, 40/hour), generic auth failures and security alert. Source review PASS for these controls; live 429 test remains outstanding.
- `search-studios-kakao`: 2-80 character query, maximum 30 results, server-only HMAC-IP rate limit (15/minute, 120/hour), 7-second upstream timeout, no forwarding of Kakao coordinates. Source review PASS for these controls; live 429 test remains outstanding.
- `neis-ballet-discovery`: requires `CRAWL_WORKER_SECRET`; no client JWT expected for this server worker. `neis-ballet-kakao-verification` and `studio-discovery-worker` are retired/410 responses; confirm no active scheduler still calls them before removing.
- `send-push`: requires `PUSH_DISPATCH_SECRET`; request-size/recipient bounds previously deployed. Source includes a duplicate identical recipient-limit check (harmless, cleanup candidate). No load/HTTP test performed.
- `privacy-policy` is a read-only public redirect.

### Public-column sensitivity review (sampled tables)
- `user_profiles` has RLS limited to the current user's row; public profile display data is served through the explicit profile RPC rather than public table SELECT. Phone number and phone verification timestamp are therefore not public through the inspected table policy.
- `studio_owner_applications` includes business registration number, representative name, contact phone, document path and verification details, but SELECT policy is limited to the owning user or admin. Private document bucket is non-public. Continue testing object-level isolation.
- Public studio/class/coupon/notice/review tables expose active/visible rows. Their SELECT policies filter rows but do not by themselves restrict columns. The current sample includes operational metadata such as publisher/creator IDs and image paths; determine which columns are actually needed by client queries before narrowing grants. No column grants changed.
- Community post/comment author IDs are present in public rows and support the existing block/report/profile association behavior; not removed without call-site redesign.

### Latest Security Advisor snapshot
- 14 RLS-enabled tables without policies (INFO): expected internal/private tables in the current inventory, but keep checking grants and server-side access.
- 2 extensions installed in `public` (WARN): `pg_net`, `pg_trgm`. Schema relocation needs dependency review; no change made.
- 6 anon-executable SECURITY DEFINER functions (WARN): public profile/metrics/ranking/username/badge RPCs. Their public exposure is intentional for current app flows; do not blanket-revoke. Preserve rate limits and response minimization.
- 42 authenticated-executable SECURITY DEFINER functions (WARN): includes admin and studio-owner RPCs. Admin functions have explicit `is_balletmate_admin()` guards based on earlier review; complete authorization checks for all owner/member functions remains necessary.
- Leaked-password protection warning remains intentionally deferred until Pro upgrade per user decision.

### Verification limits
- This phase used live source/metadata inspection and read-only SQL only. No HTTP requests were sent to destructive account deletion or authenticated functions; no synthetic user/storage objects were created.
- No app/device build, live cross-account Storage test, push load test, or 429 rate-limit test was run. No production DB/function change was made in this phase.


## 2026-12-30 — 공개 테이블 익명 쓰기 권한 정리 및 확장 기능 의존성 재점검

### 익명 사용자 쓰기 권한 정리
- `app_notices`, `class_sessions`, `classes`, `coupons`, `studio_owner_notices`, `studio_reviews`, `studios`의 실제 RLS 정책을 확인했습니다.
- 일곱 테이블 모두 익명 사용자(`anon`)에게 허용된 정책은 공개 행 조회(SELECT)뿐이며, 익명 INSERT/UPDATE/DELETE 정책은 없습니다.
- 그런데 테이블 권한 목록에는 익명 사용자의 INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER 권한이 불필요하게 부여돼 있었습니다.
- 위 일곱 테이블에서 익명 쓰기 및 불필요한 부가 권한을 회수했습니다. 공개 조회 권한은 유지했습니다.
- 변경 후 권한 조회 결과: 일곱 테이블 모두 `anon`에는 SELECT만 남아 있습니다.
- 학원 관리자와 관리자의 실제 쓰기 권한은 authenticated 역할 및 기존 RLS 정책을 변경하지 않았습니다.
- 확인 범위: 마이그레이션 적용 성공 및 DB 권한 목록 재조회. 실제 앱의 학원 정보 수정·수업 관리·공지 등록 회귀 테스트는 아직 실행하지 않았습니다.

### 확장 기능 의존성
- `pg_net`과 `pg_trgm`은 현재 모두 `public` 스키마에 설치돼 있습니다.
- `pg_trgm` 연산자 클래스를 사용하는 인덱스 3개가 `studios` 테이블의 학원명·주소·지역 검색에 사용됩니다.
- `pg_net`은 `public.dispatch_balletmate_push(jsonb)` 함수에서 `net.http_post`로 푸시 Edge Function을 호출하는 데 사용됩니다. 확장 기능에는 내부 HTTP 큐 및 관련 함수가 포함돼 있습니다.
- 따라서 확장 기능 스키마를 바로 이동하지 않았습니다. 검색 인덱스와 푸시 발송 의존성을 포함한 마이그레이션·롤백 계획이 먼저 필요합니다.

### 아직 남은 확인
- `delete-account`는 여전히 JSON 파싱 전 요청 본문 바이트 제한이 없습니다. 호출부와 요청 형식을 확인한 뒤 수정·테스트·배포해야 합니다.
- 공개 테이블의 컬럼별 조회 범위는 실제 앱 조회 코드와 대조하는 작업이 남아 있습니다. 이번 권한 정리는 익명 쓰기 권한에 한정되며 공개 SELECT 컬럼을 축소한 것은 아닙니다.
- 푸시·사용자명 제한의 실제 HTTP 429 테스트, 스토리지 교차 계정 테스트, 앱 빌드 및 주요 흐름 회귀 테스트는 아직 실행하지 않았습니다.


## 2026-12-30 — 계정 삭제 요청 본문 제한 배포

- 기존 `delete-account`는 로그인 Bearer 헤더 형식 확인 뒤 `req.json()`으로 요청 본문 전체를 즉시 파싱했습니다. Content-Length 및 본문 크기 제한이 없었습니다.
- 요청 본문 최대 크기를 4KiB로 제한했습니다.
- Content-Length가 존재하면 먼저 숫자 형식과 상한을 확인합니다. 헤더가 없거나 신뢰할 수 없는 경우에도 요청 스트림을 직접 읽으면서 누적 바이트를 검사하고, 4KiB 초과 시 스트림을 취소하고 HTTP 413을 반환합니다. 따라서 큰 본문 전체를 메모리에 버퍼링하지 않습니다.
- UTF-8 디코딩은 엄격 모드로 처리하고 JSON 형식 오류는 HTTP 400, 확인값이 없거나 true가 아니면 기존과 같이 HTTP 400을 반환합니다.
- 기존 Bearer 인증, `auth.getUser()` 사용자 검증, 비공개 파일 정리, 커뮤니티 사진/아바타 삭제, 소유권/공지 정리, Auth 사용자 마지막 삭제 순서는 변경하지 않았습니다.
- Supabase Edge Function `delete-account` v114 배포 성공 확인.
- GitHub `main`의 `supabase/functions/delete-account/index.ts`도 동일한 v114 소스로 동기화했습니다. 커밋: `83ef671a32c5a6355df785c5a452a741ae88b38f`.
- 배포 플랫폼이 소스를 수락하고 ACTIVE v114로 응답한 것은 확인했습니다. 실제 HTTP 400/413 테스트, 정상 계정 삭제 실행, Expo 앱 회귀 테스트는 실행하지 않았습니다. 삭제는 파괴적 작업이므로 테스트용 실제 계정을 만들지 않고 진행을 보류했습니다.


## 2026-12-30 — 호출 권한 함수 및 요청 제한 로직 추가 점검

### SECURITY DEFINER 함수 권한 검토
- 학원 관리자용 주요 함수에서 `auth.uid()`와 `is_studio_owner(p_studio_id)` 확인을 확인했습니다.
- 수업 일괄 등록 함수는 한 번에 1~200개로 제한하고, 수업명·대상·시간·가격을 검증합니다.
- 학원 정보 수정·로고/대표 이미지 변경·갤러리 삭제·수강 인증 코드 발급 함수는 승인된 학원 관리자 확인을 거칩니다.
- 학원 소유권 신청 함수는 로그인 사용자만 실행 가능하고, 사업자 서류 경로가 해당 사용자 UID 폴더인지 확인합니다.
- `submit_studio_registration_report_public`는 익명 및 일반 인증 사용자 실행 권한이 없고 service_role에만 실행 권한이 부여돼 있음을 확인했습니다.
- `complete_member_profile`, `update_member_display_name`, `unlike_community_post`, 리뷰 신고 함수 등은 로그인 사용자 식별 또는 본인 행 기준 처리를 확인했습니다.
- 이는 소스의 권한 조건을 확인한 결과이며, 서로 다른 실제 계정으로 소유자 A/B 교차 접근을 시도한 HTTP 테스트는 아닙니다.

### 요청 제한 함수의 DB 경계 테스트
- 서비스 역할을 모의한 트랜잭션 안에서 다음 경계를 순차 호출로 확인했습니다.
  - 사용자명 사용 가능 확인: 20회 허용, 21회 차단
  - 사용자명 로그인: 8회 허용, 9회 차단
  - 카카오 학원 검색: 15회 허용, 16회 차단
- 별도 익명 역할 테스트에서 세 제한 함수 모두 권한 오류(42501)로 차단됨을 확인했습니다.
- 테스트는 트랜잭션 롤백으로 종료해 운영 제한 카운터를 남기지 않았습니다.
- 이 결과는 DB 함수 단위 테스트입니다. Edge Function을 통한 실제 HTTP 429와 Retry-After 응답 검증은 남아 있습니다.

### 공개 컬럼 및 RLS 성능 점검
- 공개 테이블 7개의 익명 SELECT 컬럼 목록을 재확인했습니다. 학원 정보·수업·시간표·쿠폰·공개 공지·공개 리뷰 중심으로 허용돼 있습니다.
- 리뷰의 작성자 ID와 인증 시각, 공지 작성자 ID 등은 공개 API 계약과 연관될 수 있어 앱 조회 코드 확인 없이 임의 회수하지 않았습니다.
- 성능 Advisor에서 중복 허용 RLS 정책 36건이 확인됐습니다. 일부는 관리자·학원장·공개 조회 정책이 겹치는 의도된 구조이며, 일부는 과거 정책이 중복됐을 가능성이 있습니다. 권한 의미를 바꾸지 않도록 개별 병합 검토 항목으로 남겼습니다.
- 확장 기능 이동, 공개 SELECT 컬럼 축소, RLS 정책 병합은 이번 단계에서 적용하지 않았습니다.

### 계정 삭제 함수 v114
- 요청 본문 최대 4KiB, 스트리밍 읽기 중 상한 검사, 초과 시 읽기 취소를 적용했습니다.
- Supabase v114 ACTIVE 및 GitHub main 소스 동기화를 확인했습니다.
- 실제 HTTP 400/413 및 정상 삭제 테스트는 아직 실행하지 않았습니다.


## 2026-12-30 — 중복 허용 RLS 정책 정리 1차

- 성능 Advisor에서 중복 허용 정책 36건이 확인돼 실제 정책 조건을 비교했습니다.
- `user_notification_preferences`: 동일한 `user_id = auth.uid()` 조건의 ALL 정책 2개 중 하나를 제거했습니다.
- `classes`: 기존 `owners manage own classes` ALL 정책이 `is_studio_owner(studio_id)`를 USING/WITH CHECK 모두에서 적용하고 있었습니다. 이와 동일 조건의 SELECT/INSERT/UPDATE/DELETE 세부 정책 4개를 제거했습니다.
- `studio_public_prices`, `studio_public_schedules`: 기존 학원장 삭제 정책이 이미 `is_studio_owner(studio_id)`로 소유자 권한을 검사하고 있었고, 별도 직접 `studio_owners` 조회 정책은 동일 소유자 범위의 중복이어서 각 1개씩 제거했습니다. 관리자 권한은 별도 관리자 ALL 정책으로 유지됩니다.
- `studio_review_verifications`: 본인 또는 관리자만 읽는 SELECT 정책은 본인·해당 학원장·관리자 읽기 정책의 부분집합이므로 중복 정책 1개를 제거했습니다.
- 총 7개 정책 제거 후 정책 목록을 다시 조회해 남은 정책과 조건을 확인했습니다.
- 성능 Advisor의 중복 허용 정책 경고는 36건에서 32건으로 감소했습니다.
- 관리자 ALL, 학원장 소유권, INSERT의 작성자 일치 조건, 공개 활성 데이터 조회 조건은 그대로 유지했습니다.
- 실제 사용자·학원장 계정으로 CRUD 회귀 테스트는 아직 실행하지 않았습니다. 나머지 32건은 관리자/학원장/공개 조회 정책의 의도된 중첩이 포함돼 있어 개별 검토 후 처리합니다.


## 2026-12-30 — RLS 정책 평가 성능 최적화

- 성능 Advisor가 지적한 RLS 정책의 `auth.uid()` 반복 평가 문제를 확인했습니다.
- public 스키마에서 `auth.uid()`를 직접 참조하던 정책 44개를 `(select auth.uid())` 형태로 변경했습니다. USING/WITH CHECK 조건을 유지하고, 이미 감싼 표현은 중복 중첩되지 않도록 처리했습니다.
- 변경 전 동일한 동적 ALTER POLICY 스크립트를 트랜잭션 내에서 실행하고 롤백해 SQL 구문 검증을 먼저 통과했습니다.
- 이후 동일 스크립트를 마이그레이션으로 적용했습니다.
- 변경 후 성능 Advisor를 다시 조회했으며 `auth_rls_initplan` 경고 항목이 사라졌습니다. 정책 조건은 `pg_policies`에서 대표 테이블을 재조회해 SELECT/INSERT/UPDATE/DELETE의 본인 소유 조건이 유지되는 것을 확인했습니다.
- 이 최적화는 인증 사용자 식별 값을 쿼리 행마다 재평가하지 않도록 하는 성능 변경이며, 정책의 사용자/소유자 범위를 바꾸지 않았습니다.
- 별도 실사용 계정 회귀 테스트는 아직 실행하지 않았습니다.

### 현재 남은 성능 Advisor 항목
- 외래 키 인덱스 누락 28건: 삭제/조인 빈도와 기존 인덱스 커버 여부를 확인한 뒤 선택적으로 조치합니다.
- 미사용 인덱스 23건: 통계 수집 기간이 짧거나 특정 작업에서만 쓰일 수 있으므로 즉시 삭제하지 않습니다.
- 기본 키가 없는 내부 적재용 테이블 2개: 임시 적재 구조인지 확인하고 유지/개선 여부를 판단합니다.
- 중복 허용 RLS 정책 32건: 관리자·학원장·공개 조회가 겹치는 의도된 정책이 남아 있어 개별 검토합니다.


## 2026-12-30 — Storage 비공개 문서 접근 및 ACL 재확인

- `storage.objects` 정책을 다시 확인했습니다. 비공개 `studio-business-documents` 버킷에는 anon/authenticated 대상 SELECT/INSERT/UPDATE/DELETE 정책이 없습니다.
- 익명 역할로 전환한 DB 읽기 테스트에서 해당 버킷의 조회 행 수는 0으로 확인됐습니다. 테스트는 읽기 전용 트랜잭션으로 수행했습니다.
- 공개 미디어 버킷은 의도된 공개 SELECT 정책을 유지하며, 업로드/수정/삭제 정책은 authenticated 사용자 및 학원 소유권 조건에 묶여 있습니다.
- `storage.objects`의 anon 테이블 ACL에 INSERT/UPDATE/DELETE 권한이 표시되는 것도 확인했습니다. RLS 정책이 없어 현재 익명 쓰기 행위는 허용되지 않지만, 불필요한 ACL은 방어 심층 관점에서 제거하는 것이 바람직합니다.
- anon 권한 회수 DDL을 시도했으나 Storage 테이블 소유자/관리 권한 제약으로 실제 ACL 값은 바뀌지 않았습니다. 따라서 권한 회수 완료로 기록하지 않습니다.
- Storage 테이블 소유권을 임의 변경하거나 RLS를 완화하지 않았습니다. Supabase Storage 관리 권한 범위와 지원되는 권한 변경 방법을 확인한 뒤 재시도해야 합니다.
- 실제 Storage HTTP API에서 익명 다운로드/업로드, 서로 다른 사용자 A/B 경로 접근 테스트는 아직 실행하지 않았습니다.

## 2026-12-30 — 외래 키 인덱스 누락 28건 보완

- 성능 Advisor가 보고한 public 스키마 미인덱스 외래 키 28건을 pg_constraint, pg_index, pg_attribute 기준으로 다시 대조했습니다.
- 기존 복합 인덱스가 외래 키 컬럼을 선두 컬럼으로 포함하는 경우는 제외하고, 실제 선두 인덱스가 없는 28개 FK 컬럼에 각각 B-tree 인덱스를 추가했습니다.
- 적용은 단일 마이그레이션으로 완료했습니다. 대상은 공지 작성자, 커뮤니티 북마크/좋아요/신고, 학원 관리자 변경 이력, 갤러리/OCR 작성자, 학원 정보 변경 이력, 학원 소유권 신청/이력/공지, 공개 가격/시간표 게시자, 학원 등록 신고, 리뷰 인증/신고 등입니다.
- 적용 후 DB 카탈로그를 재검사해 신규 FK 인덱스 28개와 미인덱스 FK 0건을 확인했습니다.
- 새 인덱스는 아직 사용 통계가 축적되지 않았으므로 성능 Advisor의 미사용 인덱스 수가 일시적으로 증가할 수 있습니다. 이 인덱스는 일반 조회뿐 아니라 참조 대상 삭제/갱신 시 FK 검사 비용을 줄이는 목적이므로, 단순 미사용 경고만으로 제거하지 않습니다.
- 데이터 규모는 확인 시점에 대부분 0~6행 수준의 소형 테이블이었고, 가장 큰 대상도 추정 4행이었습니다. 대규모 테이블 인덱스 빌드가 아니므로 적용 부담은 제한적입니다.
- 앱 기능 회귀 테스트 및 실제 부모 계정/학원 삭제 테스트는 실행하지 않았습니다. FK 인덱스는 제약 조건이나 데이터 변경 없이 추가됐습니다.

## 2026-12-30 — 커뮤니티 RLS 정책 통합 2차

- community_comments와 community_posts의 관리자 삭제 정책 및 작성자 본인 삭제 정책은 모두 authenticated 역할의 DELETE에 대해 관리자 여부 또는 작성자 본인 여부를 확인하는 구조였습니다. 두 정책을 각각 단일 OR 조건 정책으로 통합했습니다.
- community_reports의 관리자 조회 정책과 신고자 본인 조회 정책도 동일 역할/SELECT에서 각각 관리자 또는 reporter_id 본인 여부를 확인하므로 단일 OR 조건 정책으로 통합했습니다.
- 통합 전후 USING 의미는 각각 is_balletmate_admin() OR author_id = (select auth.uid()), is_balletmate_admin() OR reporter_id = (select auth.uid())로 동일하게 유지했습니다. INSERT/UPDATE 정책과 공개 피드의 차단 사용자 필터는 변경하지 않았습니다.
- 적용 후 pg_policies에서 세 테이블의 정책명, 역할, 명령, USING/WITH CHECK 표현식을 재조회했습니다.
- 성능 Advisor의 multiple_permissive_policies 경고가 32건에서 29건으로 감소했습니다.
- 실제 계정으로 관리자 삭제/작성자 삭제/신고자 조회/관리자 조회를 실행하는 회귀 테스트는 아직 수행하지 않았습니다. 정책 조건 동등성 검토 및 DB 메타데이터 확인 범위입니다.

## 2026-12-30 — 내부 적재 테이블 권한 및 기본 키 재검토

- 이전 점검에서 직접 API 권한이 우려됐던 studio_csv_staging, studio_discovery_cursor, studio_discovery_exclusions, studio_discovery_regions, studio_unrelated_deletion_audit, studios_import_2208 여섯 테이블을 다시 확인했습니다.
- 현재 relacl은 postgres와 service_role만 포함하며 anon/authenticated의 SELECT/INSERT 권한은 모두 false입니다. role_table_grants에서도 anon/authenticated 권한이 반환되지 않았습니다. 따라서 현재 시점에는 이 여섯 테이블의 클라이언트 직접 권한이 남아 있지 않습니다. 이번 확인에서는 권한 변경을 하지 않았습니다.
- Performance Advisor가 지적한 기본 키 없는 두 테이블을 확인했습니다. studio_csv_staging은 0행이며 CSV 적재용 컬럼으로 구성돼 있습니다. studios_import_2208은 2,208행이지만 id 컬럼이 전부 NULL(고유/비NULL ID 0개)이므로 해당 컬럼에 PK를 추가할 수 없습니다.
- 데이터 의미와 적재 작업의 재실행/중복 처리 규칙을 확인하지 않은 상태에서 임의의 surrogate key를 추가하면 기존 적재 스크립트와 데이터 정합성에 영향을 줄 수 있어 PK를 추가하지 않았습니다. staging 테이블의 수명과 실제 적재 경로를 확인한 뒤 개선합니다.
- RLS는 두 테이블 모두 활성화되어 있고 클라이언트 정책이 없는 상태를 유지합니다.

## 2026-12-30 — send-push 제한 누락 발견 및 v135 복구

- 현재 운영 Edge Function을 다시 조회한 결과 send-push가 v134였고, 운영 소스와 GitHub main 소스 모두 감사 기록에 남아 있던 요청 본문/수신자 제한이 없는 상태였습니다. 이전 v133 기록만으로 제한이 계속 유지된다고 판단할 수 없다는 배포-저장소 불일치를 확인했습니다.
- DB 호출부를 확인했습니다. 알림은 학원 즐겨찾기 변경, 커뮤니티 댓글/북마크 댓글, 전체 공지, 관리자 변경, 관리자 콘텐츠 조치 함수에서 dispatch_balletmate_push(jsonb)를 통해 호출됩니다. 기존 scope/preference/title/body/data 계약과 수신자 설정, 인앱 알림 저장, Expo 100건 단위 전송, DeviceNotRegistered 토큰 정리 흐름은 유지했습니다.
- send-push에 요청 본문 최대 16KiB 스트리밍 제한, data 객체 최대 4KiB, 명시적 user_ids 최대 2,000개, 조회 후 중복 제거된 수신자 최대 2,000명 제한을 추가했습니다. favorites studio_id 및 명시적 user_ids UUID 형식을 검증하고 JSON 객체가 아닌 본문과 잘못된 JSON은 400, 크기/수신자 상한 초과는 413으로 거절합니다.
- Supabase Edge Function send-push v135 배포 성공 및 ACTIVE 상태를 확인했습니다. 배포된 소스를 다시 조회해 MAX_REQUEST_BYTES, MAX_DATA_BYTES, MAX_RECIPIENTS 상수와 검증 코드가 포함된 것을 확인했습니다.
- GitHub main의 supabase/functions/send-push/index.ts를 운영 v135 소스와 동기화했습니다. 커밋: 8ffe9972666f0487938f7aae6571d00f56adabb4.
- 배포 번들링/파싱 단계는 통과했습니다. 실제 HTTP 400/413 경계 테스트, 정상 푸시 발송, 2,000명 초과 수신자 시나리오, 알림 수신 설정 회귀 테스트는 아직 수행하지 않았습니다. 실제 사용자에게 푸시를 보내는 검증은 실행하지 않았습니다.

## 2026-12-30 — 관리자/학원장 RLS 정책 통합 추가

- class_sessions, classes, coupons의 관리자 ALL 정책과 학원장 ALL 정책은 USING/WITH CHECK 각각 동일한 관리자 여부 OR 학원 소유권 조건이었습니다. 각 테이블에서 두 정책을 단일 ALL 정책으로 통합했습니다. 수업 세션의 소유권 확인은 기존과 동일하게 연결된 classes 행의 studio_id를 기준으로 유지했습니다.
- studio_owner_notices, studio_public_prices, studio_public_schedules는 관리자 ALL 정책과 학원장별 INSERT/UPDATE/DELETE/SELECT 정책이 겹쳐 있었습니다. 기존 조건을 명령별 단일 정책으로 합치고, 공개 SELECT는 anon 전용 정책과 authenticated 전용 정책으로 분리했습니다.
- authenticated SELECT는 관리자 OR 학원장 OR 기존 공개 활성 조건으로 구성했습니다. studio_public_schedules는 기존과 동일하게 공개 조건에 expires_at >= CURRENT_DATE를 유지했습니다.
- INSERT는 관리자 또는 (학원장 소유권 AND 작성자/게시자 auth.uid() 일치), UPDATE는 관리자 또는 소유 학원, DELETE는 관리자 또는 소유 학원으로 유지했습니다. 공개 행 조회, 비활성/만료 행의 관리자·학원장 조회, 소유자 CRUD 범위는 기존 정책의 합집합과 동일하게 보존했습니다.
- 정책 재조회 결과 각 테이블에서 명령별 정책이 하나씩만 존재하거나 anon/authenticated 역할이 분리된 상태를 확인했습니다.
- 성능 Advisor multiple_permissive_policies 경고는 20건에서 8건으로 감소했습니다. 이전 36건 기준으로는 28건 감소했습니다.
- 실제 관리자/학원장/일반 사용자 계정의 CRUD 및 공개 조회 회귀 테스트는 아직 수행하지 않았습니다. DB 정책 정의의 조건 동등성 검토 및 Advisor 재조회까지 완료한 상태입니다.

## 2026-12-30 — 중복 허용 RLS 정책 성능 경고 0건 달성

- 마지막 8건의 Advisor 경고는 모두 authenticated SELECT에서 공개 활성 행 정책과 관리자/학원장/본인 접근 정책이 겹치는 구조였습니다.
- app_notices, ballet_shops, studios는 공개 SELECT를 anon 전용 활성 행 정책과 authenticated 전용 (활성 행 OR 관리자) 정책으로 분리하고, 관리자 ALL을 관리자 INSERT/UPDATE/DELETE 정책으로 나눴습니다.
- class_sessions, classes, coupons는 anon 공개 활성 SELECT와 authenticated의 (활성 행 OR 관리자 OR 소유 학원장) SELECT를 분리했습니다. 기존 관리자/학원장 DML 조건은 INSERT/UPDATE/DELETE별 단일 정책으로 유지했습니다.
- studio_owner_applications는 관리자 ALL을 관리자 DML 정책으로 분리하고 기존 본인 OR 관리자 SELECT를 유지했습니다. studio_review_verifications도 관리자 ALL을 DML 정책으로 분리하고 기존 본인 OR 학원장 OR 관리자 SELECT를 유지했습니다.
- studio_owner_notices, studio_public_prices, studio_public_schedules는 앞 단계에서 공개/인증 조회와 관리자/학원장 DML을 분리한 상태를 재확인했습니다. 스케줄의 만료일 조건은 유지했습니다.
- 모든 대상 테이블에서 기존 정책의 OR 합집합과 같은 조건을 SELECT/INSERT/UPDATE/DELETE별로 보존했습니다. 공개 익명 사용자는 기존과 동일하게 활성/유효 공개 행만 읽을 수 있고, 인증 사용자는 기존 공개 범위에 관리자·소유자·본인 접근 범위가 더해집니다.
- 적용 후 pg_policies를 조회해 동일 테이블/명령/역할 조합에 정책이 중복으로 존재하지 않는지 확인했고 결과 0건이었습니다. 성능 Advisor에서도 multiple_permissive_policies 경고가 0건으로 사라졌습니다.
- 이 변경은 RLS 정책 메타데이터만 수정했습니다. 실제 관리자·학원장·일반 사용자 계정으로 수행하는 CRUD, 비활성/만료 데이터 조회, 공개 anon 조회 회귀 테스트는 아직 실행하지 않았습니다. 출시 전 반드시 수행해야 합니다.

## 2026-12-30 — 주요 Edge Function 요청 본문 스트리밍 상한 적용

- 기존 구현 중 일부는 req.text()/req.json()으로 본문 전체를 먼저 메모리에 읽은 뒤 크기를 확인했습니다. 선언된 Content-Length만 확인하는 방식은 chunked 요청에서 실제 바이트 상한을 보장하지 못합니다.
- 아래 다섯 함수에 공통 스트리밍 리더를 적용했습니다. Content-Length가 있으면 사전 검사하고, 실제 스트림을 누적 읽으며 한도를 넘는 순간 reader.cancel()로 중단합니다. UTF-8 디코딩 오류/잘못된 길이 헤더는 400, 크기 초과는 413으로 처리합니다.
  - security-alert: 8KiB
  - username-availability: 1KiB
  - search-studios-kakao: 2KiB
  - username-login: 4KiB
  - submit-studio-registration-report: 12KiB
- 각 함수의 기존 비즈니스 검증, HMAC 기반 제한, Turnstile 검증, 인증 처리, 응답 형식 및 서비스 역할 사용 흐름은 유지했습니다. JSON 최상위가 객체가 아닌 경우도 400으로 거절합니다.
- 다섯 Edge Function의 배포가 모두 ACTIVE로 응답했고, 배포 소스를 재조회해 readBoundedBody 구현을 확인했습니다. GitHub main에도 운영 소스를 동기화했습니다. username-availability는 저장소에 함수 소스 경로가 없어서 새 파일로 추가했습니다.
- GitHub 커밋: security-alert ed27fd60c6c1dd99e6b09e73cb448924f30220ca, search-studios-kakao 37676f61ba97373468c079cb28831171654ef1ea, username-login 8cc4baadea148b49958547367a4b00a41ab85f81, submit-studio-registration-report 128c33518d750b7189717750aef886517eb05d77, username-availability e79d4bc377acb0924b18c5cc7c4cfcc7966d7c5f.
- 배포 번들링은 모두 통과했습니다. 실제 HTTP 400/413 경계 테스트와 정상 회원가입/로그인/검색/제보/보안 경보 회귀 테스트는 아직 실행하지 않았습니다.

## 2026-12-30 — CI 타입 오류 수정 및 전체 정적 검증 통과

- send-push 요청 본문 제한 복구 후 GitHub Actions TypeScript validation에서 payload.data.kind의 타입 오류(TS2339)가 확인됐습니다. JSON 객체 검증 후에도 Record<string, unknown>에서 data가 빈 객체 타입으로 좁혀지는 문제였습니다.
- PushPayload 타입에 data?: Record<string, unknown>을 명시하고 JSON 파싱 결과의 타입 단언을 수정했습니다. 동작 로직/제한값/발송 대상 계약은 변경하지 않았습니다.
- 수정 소스를 Supabase send-push Edge Function에 재배포하고 GitHub main에 반영했습니다. 배포 응답 ACTIVE, version 140을 확인했습니다.
- 수정 커밋 1c9404c07d075448104ca0159089c5a5ba031dc0의 GitHub Actions TypeScript validation이 최종 SUCCESS로 완료됐습니다.
- 통과한 단계: npm install, npx tsc --noEmit, Kakao 검색 데이터 경계 불변식, React Native raw text 검사(41개 파일), Expo Doctor(20/20), Deno 기반 Supabase Edge Function 전체 타입 검사.
- Supabase Edge Function 및 Kakao/NEIS 배포 워크플로도 성공으로 완료됐습니다.
- 이는 정적 타입/구성 검증입니다. EAS 프로덕션 앱 빌드, iOS/Android 실기기 테스트, 회원가입·로그인·커뮤니티·학원관리 CRUD 회귀 테스트, 실제 HTTP 400/413/429 경계 테스트는 아직 실행하지 않았습니다.

## 2026-12-30 — Storage RLS 검증 및 HTTP 테스트 범위 정리

- Storage 버킷 설정을 재조회했습니다. community-photos, studio-public-materials, studio-representative-images, user-avatars는 public이고 studio-business-documents는 private입니다. 현재 저장된 객체는 community-photos 3개, user-avatars 1개이며 studio-business-documents에는 객체가 없습니다.
- storage.objects RLS 정책을 확인했습니다. 비공개 studio-business-documents 버킷에는 anon/authenticated SELECT/INSERT/UPDATE/DELETE 정책이 없습니다. 공개 버킷은 의도한 SELECT 정책만 anon/authenticated에 허용하고, 업로드/수정/삭제는 로그인 사용자 UID 또는 학원 소유권으로 제한합니다.
- anon 역할로 storage.objects를 조회했을 때 community-photos 3개와 user-avatars 1개만 보였고 비공개 버킷 객체는 노출되지 않았습니다.
- anon 역할에서 studio-business-documents에 가짜 경로 INSERT를 시도했을 때 PostgreSQL 42501 `new row violates row-level security policy`로 차단됐습니다. 파일 객체 생성은 되지 않았습니다.
- 실제 저장된 아바타 객체를 대상으로 JWT sub를 소유자 A로 설정한 authenticated 역할의 no-op UPDATE는 1행에 매칭됐습니다. 다른 사용자 B의 UUID로 동일 UPDATE를 수행했을 때는 0행으로 필터링됐습니다. 두 트랜잭션 모두 ROLLBACK했고, 사후 객체 수가 기존 4개(커뮤니티 사진 3, 아바타 1) 그대로임을 확인했습니다.
- Storage 테이블 ACL의 anon INSERT/UPDATE/DELETE privilege 조회값은 true로 표시됩니다. Supabase 관리형 Storage 테이블에서는 일반 SQL REVOKE가 실효되지 않는다는 Supabase KB 문서를 확인했으며, ACL 변경 재시도는 중단했습니다. 실제 접근 차단은 RLS 정책으로 검증합니다.
- 비공개 사업자 서류 버킷은 현재 객체가 0개이고 접근 정책도 없습니다. 앱 코드에서 해당 버킷을 참조하는지 여부는 GitHub 코드 검색 결과가 비어 있어 아직 확인되지 않았으므로 구형 기능이라고 단정하거나 버킷을 삭제하지 않았습니다.
- 실제 Storage HTTP API를 통한 업로드/다운로드 및 A/B 사용자 교차 접근 테스트는 수행하지 않았습니다. DB 역할/RLS 시뮬레이션과 정책 확인까지만 완료했습니다.

## 2026-12-30 — HTTP 제한 구현 재확인

- username-availability v2, username-login v82, search-studios-kakao v247 운영 소스를 재조회했습니다. 세 함수 모두 DB 제한 RPC 호출 후 HTTP 429를 반환하는 코드와 `Retry-After` 응답 헤더 설정을 포함합니다.
- send-push v142 및 delete-account v116을 포함해 주요 제한 대상 함수의 운영 상태가 ACTIVE임을 확인했습니다.
- 최근 24시간 function_edge_logs에서 username-availability, username-login, search-studios-kakao의 요청 기록은 확인되지 않았고, send-push는 200 응답 2건만 있었습니다. 따라서 실제 HTTP 429/Retry-After 동작을 로그로 검증할 수 없었습니다. 사용자 실계정/실 IP의 제한 카운터를 소진시키는 테스트는 수행하지 않았습니다.
- 실제 HTTP 400/413/429 테스트는 격리된 테스트 계정과 테스트 IP/환경을 마련한 후 수행해야 합니다. 기존 DB 함수 경계 테스트만으로 HTTP 응답 헤더까지 통과했다고 간주하지 않습니다.

## 2026-12-30 — 미사용 인덱스 경고 검토

- 성능 Advisor에서 unused_index 경고 51건을 확인했습니다. `pg_stat_user_indexes` 기준 public 스키마의 idx_scan=0 인덱스는 83개였으며, 이 중 제약조건 인덱스 25개와 FK 선두 컬럼용 인덱스 28개가 포함되어 있습니다. FK 인덱스 28개는 직전 FK 누락 개선으로 추가된 인덱스이므로 아직 운영 쿼리에서 조회되지 않았더라도 부모 행 참조 무결성 검사/삭제 성능을 위해 유지합니다.
- pg_stat_database.stats_reset 값은 NULL입니다. 통계 초기화 시점을 확인할 수 없고, 최근 생성된 인덱스의 사용 기간도 개별적으로 확인되지 않아 idx_scan=0만으로 삭제하지 않았습니다.
- 검색 함수 public.search_studios는 pg_stat_statements에 약 171회 호출 기록이 있습니다. 내부의 활성 학원명/지역/주소 부분 일치 검색은 현재 1,947개 학원 데이터에서 EXPLAIN 결과 Seq Scan을 선택했습니다. 이 규모에서는 순차 스캔이 더 저렴할 수 있으며, 세 개 GIN trigram 인덱스가 현재 실행 계획에서 사용되지 않는다는 이유만으로 제거하지 않았습니다. 데이터 증가 시 계획을 다시 확인합니다.
- studios_district_idx, 학원 심사 상태 인덱스, 관리자 이력/알림/신고/가격표/시간표 인덱스 등도 앱 조회 경로와 관리자 작업에 사용될 수 있어 코드/쿼리 호출 관계 확인 전 제거하지 않았습니다.
- 이번 단계에서는 인덱스 DROP/REINDEX/통계 초기화 등 데이터베이스 변경을 하지 않았습니다. 성능 Advisor 경고 51건은 즉시 삭제 대상이 아니라 운영 관찰 대상임을 TODO에 반영했습니다.


## 2026-12-30 — 앱 비동기 안정성 1차 보강

- 사용자 요청에 따라 기능 추가 없이 기존 코드의 비동기 예외 처리와 데이터 캐시 일관성을 점검했습니다.
- `lib/classes.ts`: 학원 수업 조회 중 캐시 무효화가 발생하면 이전 요청이 늦게 완료되어 오래된 데이터를 캐시에 다시 저장할 수 있는 경쟁 조건을 확인했습니다. 학원별 캐시 세대 번호를 도입하고, 무효화 전 시작된 응답은 캐시에 저장하지 않고 최신 조회를 다시 기다리도록 수정했습니다.
- `app/auth/reset-password.tsx`: PKCE code 교환 요청이 네트워크 예외로 reject될 때 화면이 '링크 확인 중' 상태에 남을 수 있어, 유효하지 않은 링크 안내 상태로 전환하도록 처리했습니다.
- `app/onboarding.tsx`: 초기 로그인 사용자 조회가 reject될 때 처리되지 않은 Promise가 남는 문제를 보강하고, 로그인 확인 실패 안내 후 로그인 화면으로 돌아갈 수 있게 했습니다.
- `app/notifications.tsx`: 알림 목록 조회의 예외 처리와 loading 해제를 보강했습니다. 알림 삭제/모두 삭제의 busy 상태가 요청 실패에도 해제되도록 finally 처리하고, 복구/읽음 처리 네트워크 예외도 사용자 안내로 전환했습니다.
- 변경은 GitHub main에 직접 반영했습니다. 최종 반영 커밋 `352d2e4de866502ac5bc4862b3a1a161c8c5ee2e` 기준 GitHub Actions TypeScript validation은 실행 대기/진행 중이므로 아직 통과로 기록하지 않습니다.
- 이번 변경은 코드 수준의 방어 처리입니다. 수업 캐시 무효화 경쟁 재현 테스트, 인증/알림 네트워크 실패 주입 테스트, Android APK 재빌드 및 실기기 회귀 테스트는 아직 실행하지 않았습니다.


## 2026-12-30 — 학원 관리자 데이터 일관성 보강 및 CI 통과

- `lib/classes.ts`: 처음 도입한 숫자 세대 Map 방식은 무효화된 학원 ID가 계속 쌓일 수 있어, 요청별 상태 객체(`invalidated`)로 바꿨습니다. 캐시 무효화 시 진행 중 요청을 표시하고, 이전 응답은 캐시에 저장하지 않고 새 조회 결과를 기다립니다. 캐시 세대 관리용 별도 Map이 없어 메모리 누적 위험도 피했습니다.
- `app/password.tsx`: 비밀번호 변경 화면 진입 시 `auth.getUser()`가 reject되거나 로그인 사용자가 없을 때 처리되지 않은 Promise가 남거나 소셜 로그인 여부를 잘못 판정할 수 있어 오류 안내 및 로그인 화면 이동을 추가했습니다.
- `app/settings.tsx`: 기본 지도 앱 설정은 기존 코드에서 저장 실패를 무시한 채 UI 상태와 이벤트를 먼저 변경했습니다. 저장 성공 후에만 UI/이벤트를 반영하고, 저장 실패 시 안내하도록 순서를 변경했습니다.
- `app/studio-manager.tsx`: 수업/혜택 활성 상태 변경에 중복 실행 방지, try/catch/finally를 추가했습니다. 시간표/가격표 이미지 교체에서 새 DB 행 등록 후 기존 자료 비활성화가 실패하면 새 행과 파일을 함께 정리하고, 이미 비활성화한 기존 행은 복구하도록 보상 처리를 추가했습니다. 복구가 실패하면 새 자료 파일을 성급하게 삭제하지 않고 참조 관계를 보존하도록 했습니다.
- 최종 코드 커밋 `4ca897deb6f67b6562e342979a7b6772018466f8`의 GitHub Actions TypeScript validation이 SUCCESS로 완료됐습니다. 통과 단계: npm install, `npx tsc --noEmit`, Kakao 검색 경계 검사, React Native raw text 검사, Expo Doctor, Supabase Edge Function 전체 Deno 타입 검사.
- Android standalone APK 및 에뮬레이터 smoke-test 작업은 push 트리거에서 조건에 따라 SKIPPED됐습니다. 따라서 새 APK 빌드 및 실기기 동작은 검증되지 않았습니다.
- 네트워크 타임아웃 후 DB 커밋 여부가 불명확한 이미지 업로드 보상 처리, Storage 객체 고아 파일 여부, 실제 DB/Storage 실패 주입 테스트는 남아 있습니다. 앱의 커뮤니티 좋아요/북마크 요청 경쟁도 추가 점검이 필요합니다.


## 2026-12-30 — 계정 초기화·커뮤니티 반응·학원 관리자 추가 보강

- `app/complete-profile.tsx`: 세션 조회와 `user_profiles` 조회의 반환 오류/Promise reject를 구분해 처리했습니다. 프로필 조회에 실패하면 로그인 필요 화면으로 잘못 표시하지 않고, 회원정보 확인 실패 안내를 표시하도록 했습니다.
- `app/_layout.tsx`: 하단 탭 프로필 이미지 조회의 Promise reject를 처리해 공통 레이아웃에서 처리되지 않은 비동기 예외가 발생하지 않도록 했습니다.
- `app/community.tsx`: 좋아요 요청 중 동일 게시글 중복 요청을 막고, DB 오류 또는 네트워크 reject 시 낙관적으로 변경한 좋아요 수/상태를 원복하도록 했습니다. 북마크도 중복 요청을 차단하고 예외를 안내하며, 초기 조회는 화면 종료/사용자 전환 이후 오래된 응답이 상태를 덮지 않도록 했습니다.
- `app/studio-manager.tsx`: 수업/혜택 활성 상태 변경에 try/catch/finally 및 중복 요청 보호를 추가했습니다. 시간표/가격표 교체는 새 자료를 삽입한 뒤 기존 자료를 비활성화하는 과정에서 실패하면, 기존 자료를 복구하고 새 DB 행/Storage 객체를 보상 정리하도록 했습니다. 기존 자료 복구가 실패한 경우에는 새 파일을 삭제하지 않아 활성 DB 행이 존재하는데 파일만 없어지는 상황을 피하도록 했습니다.
- 이 추가 변경을 포함한 최신 코드 커밋 `e88403a50ca46d1cddf10b751f55c577e63ce6f6`의 GitHub Actions TypeScript validation은 현재 실행 중이며, 완료 결과를 확인한 뒤 최종 상태를 기록합니다.
- APK 빌드/실기기 테스트는 별도 실행되지 않았습니다. 이미지 업로드 타임아웃/부분 실패의 DB·Storage 일관성, 커뮤니티 좋아요/북마크 동시 요청, 계정 초기 조회 실패 주입은 실제 기기/테스트 환경에서 추가 검증해야 합니다.


## 2026-12-30 — 최종 정적 검증 결과 및 CI 타입 수정

- `app/community.tsx` 북마크 초기 조회의 비동기 클로저에서 Supabase 클라이언트 null 가능성이 남아 있던 것을 확인했습니다. 클라이언트를 로컬 상수로 좁힌 뒤 비동기 조회에서 사용하도록 수정했습니다.
- 최종 코드 커밋 `4b9729307c7d7f232c1a4c4b52456ac2a4829d40`의 GitHub Actions TypeScript validation이 SUCCESS로 완료됐습니다.
- 통과 항목: npm install, `npx tsc --noEmit`, Kakao 검색 데이터 경계 검사, React Native raw text 검사, Expo Doctor, Supabase Edge Function 전체 Deno 타입 검사.
- 이전 중간 커밋에서 확인된 TypeScript 오류는 수정 후 최종 커밋에서 통과했습니다. 최종 커밋의 타입 검사 오류는 없습니다.
- Android standalone APK 작업은 push 트리거 조건상 SKIPPED이며, 실기기 기능 검증도 수행하지 않았습니다. 네트워크 오류/타임아웃 실패 주입 테스트와 Storage/DB 보상 처리 검증은 남아 있습니다.

## 2026-12-31 — 회원가입 필수 동의 서버 이력 및 로그인 경로 강제

- 기존 구현은 `auth.user_metadata`의 약관 버전/동의 시각/만 14세 값을 읽어 동의 여부를 판단했습니다. Supabase `user_metadata`는 사용자가 수정할 수 있으므로 서버 동의 이력의 권위 있는 근거로 사용하지 않도록 변경했습니다.
- Supabase DB migration `20261231034805_add_server_verified_signup_consent`로 `public.signup_consent_acceptances`를 만들었습니다. 사용자 UID, 이용약관 버전, 개인정보 처리방침 버전, 만 14세 확인, 서버 기본값으로 생성되는 `accepted_at`/`created_at`을 보관하고 버전 조합별 중복을 막습니다.
- `20261231035031_harden_signup_consent_insert_policy`에서 INSERT를 본인 UID + 현재 버전 + 만 14세 확인으로 제한하는 RLS 정책을 추가했습니다. 클라이언트는 `accepted_at` 및 `created_at` 컬럼을 지정할 수 없고, UPDATE/DELETE 권한도 없습니다. SELECT는 본인 행만 허용합니다.
- `record_signup_consent`는 SECURITY INVOKER로 변경했습니다. 인증 사용자만 실행할 수 있고, `auth.uid()`와 현재 버전을 검증한 뒤 RLS를 통과해 기록합니다. SECURITY DEFINER 권한을 추가하지 않았습니다.
- `lib/pending-consent.ts`는 서버 이력을 조회하고 RPC로 기록하도록 변경했습니다. 임시 복귀 정보 저장 실패를 성공으로 무시하지 않으며, 앱 재실행 때는 서버 기록을 다시 확인하므로 로컬 저장 실패가 동의 우회로 이어지지 않습니다.
- `app/auth/callback.tsx`: Google·Kakao 및 이메일 인증 콜백에서 서버 기록을 확인합니다. 이메일 가입은 인증 전 동의 버전을 전달받은 경우에만 서버 RPC가 현재 버전을 다시 검증해 기록합니다. 동의 기록이 없는 관리자 포함 모든 계정은 동의 화면으로 이동합니다.
- `app/account.tsx`: 이메일/아이디 비밀번호 로그인 및 복귀 목적 화면 이동 전에 서버 동의 기록을 확인합니다.
- `app/_layout.tsx`: 앱 재실행 시 서버 기록을 확인하고, 미동의 상태에서 푸시 알림으로 다른 화면에 진입하지 못하도록 했습니다.
- `app/signup-consent.tsx`: 로그인 후 동의 완료 시 user_metadata 갱신 대신 서버 RPC를 호출합니다. 이메일 가입 전 동의는 가입 흐름에 전달하되 인증 후 서버 이력으로 확정합니다.
- 검증: 실제 DB에서 테이블 RLS 활성화, anon SELECT 차단, authenticated 본인 SELECT 허용, 직접 테이블 INSERT 권한 제한, anon RPC 실행 차단, authenticated RPC 실행 허용을 확인했습니다. authenticated 역할과 테스트 UID를 설정해 RPC 기록/본인 행 조회를 트랜잭션 안에서 확인한 뒤 ROLLBACK했고, 사후 테스트 잔여 행 0건을 확인했습니다. 클라이언트가 accepted_at/created_at을 INSERT로 지정할 수 없고 함수가 SECURITY INVOKER임을 확인했습니다.
- Security Advisor에서 신규 함수가 SECURITY DEFINER 경고에 포함되지 않는 것을 확인했습니다. 기존 authenticated SECURITY DEFINER 경고 수는 42건입니다.
- Android standalone APK 워크플로는 push 트리거 조건상 SKIPPED이며 새 APK/실기기 테스트는 수행하지 않았습니다. TypeScript validation 결과는 별도 확인합니다.

## 2026-12-31 — 동의 흐름 장애 처리 보강

- 계정 로그인 및 복귀 경로에서 서버 동의 조회 실패를 '미동의'로 처리해 동의 화면으로 보내던 동작을 수정했습니다. 조회 실패 시 안내를 표시하고 기존 동의 여부를 임의로 변경하지 않습니다.
- OAuth 콜백에서 동의 조회 또는 이메일 동의 이력 이전 RPC가 실패하면 미동의로 단정하지 않고 오류 화면을 표시하도록 변경했습니다.
- OAuth 콜백의 세션 교환·프로필/관리자 조회 등 비동기 예외가 처리되지 않아 로딩 화면에 남을 수 있는 경로에 최종 예외 처리를 추가했습니다.
- 앱 시작 시 동의 조회 실패를 미동의로 오인해 동의 화면으로 이동시키지 않도록 분리했습니다. 서버 조회 실패 시 해당 시점에는 자동 이동하지 않으며, 다음 화면 진입/재실행에서 재확인합니다.
- 필수 동의 거부 시 푸시 토큰 정리는 부가 작업으로 취급합니다. 토큰 정리가 실패해도 로컬 로그아웃은 진행하도록 변경했습니다.
- 변경은 GitHub main에 반영했습니다. CI 및 정적 검사 결과는 별도 기록하며, 실제 OAuth 제공자·네트워크 단절·강제 종료 기기 테스트는 아직 수행하지 않았습니다.
- 만 14세 이상은 현재 사용자 자기확인 방식입니다. 이는 실제 연령 인증이나 보호자 동의 절차를 대체하지 않습니다.
- GitHub Actions TypeScript validation run 52897650380: PASS. npm install, `npx tsc --noEmit`, Kakao 검색 데이터 경계 검사, React Native raw text 검사, Expo Doctor, Supabase Edge Function Deno 타입 검사가 모두 성공했습니다. Android APK job은 main push 조건으로 SKIPPED이며 APK/실기기 테스트를 의미하지 않습니다.


## 2026-12-31 — 수업 필터·검색 캐시 안정성 보강

- `lib/class-search.ts`: 수업 필터가 활성 수업을 단일 `.limit(1000)`으로 읽던 문제를 확인했습니다. 1,000건 단위 `.range()` 페이지 조회로 변경해 마지막 페이지가 1,000건 미만일 때까지 전체 데이터를 수집합니다.
- 수업 필터 캐시와 진행 중 조회를 명시적으로 무효화하는 `invalidateClassSearchCache()`를 추가했습니다. 무효화 이전에 시작된 조회는 결과를 캐시에 저장하지 않고 새 조회를 기다리도록 처리했습니다.
- `app/studio-manager.tsx`: 수업 등록, 일괄 등록, 삭제, 선택 삭제, 활성 상태 변경 후 기존 학원 수업 캐시와 필터/수업명 검색 캐시를 함께 무효화하도록 연결했습니다.
- 수업명 검색 캐시는 100개 항목으로 제한하고 2분 만료 항목을 정리합니다. 수업 변경 시 검색 캐시와 진행 중 검색 참조도 무효화합니다. 기존 60초 20회 요청 제한은 유지했습니다.
- 변경 커밋: `03e8ed9c7e8a9ee05dcac448345590dc0fcd1934`, `67da5a16a6cfa085ab7b1a873090e73e6fbd972f`, `0a324853191c5f7ca8dad7d4e7e80aa06062f665`.
- 아직 GitHub Actions 실행 결과를 확인하지 못했습니다. 실제 1,000건 초과 페이지네이션, 수업 변경 직후 검색 반영, 동시 요청 및 기기 성능 테스트는 미완료입니다.
