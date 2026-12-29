# Balletmate TODO

> Product and engineering backlog. Keep items here until implementation and verification are both complete.

## Security / reliability

- [ ] **Replace the 2,000-recipient single-request push cap with queued, chunked delivery.**
  - Keep the current 2,000-recipient cap as a per-job safety bound until the queue worker is implemented.
  - Create a durable push-job record and enqueue recipient batches.
  - Process bounded chunks asynchronously; do not hold one Edge Function request open for a full broadcast.
  - Add idempotency keys / unique job-recipient records to prevent duplicate notifications.
  - Add bounded retries with backoff and a dead-letter / terminal-failure state.
  - Persist progress (queued, processed, sent, failed) and expose it to the admin monitoring UI.
  - Preserve existing notification preferences, inbox writes, Expo ticket handling, and invalid-token cleanup.
  - Load-test with more than 2,000 synthetic recipients before raising/removing the per-request cap.
  - **Do not simply increase the cap or remove it without queueing and load tests.**

- [ ] **[DEFERRED — Pro upgrade]** Enable Supabase Auth leaked-password protection after upgrading to Pro or above. Until then, retain the current password policy; do not treat this as a release blocker.
- [ ] Verify deployed username-availability rate limit with real HTTP tests (including 429 and Retry-After), signup debounce, and complete-profile flow.
- [ ] Verify push request size/recipient caps with real HTTP tests; confirm normal notification scopes still work.
- [ ] Perform Storage cross-account negative tests for public-media write paths and private business-document bucket.
- [ ] Review whether the private `studio-business-documents` bucket is legacy-unused or requires a secure owner/admin upload/download flow.
- [ ] Re-run Supabase Security Advisor after all changes and resolve remaining actionable findings.
- [ ] Run production build and end-to-end signup/login/community regression tests before release.

## Completion rule

- Do not mark an item complete until code/config is deployed and the relevant behavior has been tested.
- Record test scope and limitations in `docs/security/SECURITY_AUDIT_LOG.md`.

- [ ] Add a strict request-body byte limit to `delete-account` before JSON parsing; preserve the authenticated `auth.getUser()` check and retry-safe deletion order, then deploy and test malformed/oversized/valid requests.
- [ ] Review whether `pg_net` and `pg_trgm` can be moved out of `public` without breaking SQL/function dependencies; prepare a dependency-checked migration before changing extension schemas.
- [ ] Review public-column grants on active studio/class/coupon/notice/review tables. RLS filters rows, but public SELECT may still expose every granted column; compare app call sites before narrowing.
