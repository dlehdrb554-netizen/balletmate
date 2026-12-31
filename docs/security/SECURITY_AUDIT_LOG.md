# 발레메이트 보안 점검 기록

- 프로젝트: 발레메이트(Balletmate)
- Supabase 프로젝트: ykxvcqgdvifogahbbbwr
- 저장소: dlehdrb554-netizen/balletmate
- 기준 브랜치: main
- 점검 시작일: 2026-12-30
- 점검 범위: 운영 보안 설정과 코드 검증. 실제로 수행하지 않은 테스트를 통과한 것으로 기록하지 않습니다.

## 기록 원칙
- 날짜별 점검 결과와 근거를 기록합니다.
- 변경 사항은 배포 여부와 테스트 여부를 구분합니다.
- 비밀번호, 키, 토큰, 개인정보 및 원본 사용자 식별자는 기록하지 않습니다.
- 먼저 읽기 전용으로 확인하고, 앱 의존성과 기존 동작을 검토한 뒤 변경합니다.

## 2026-12-30 — 1단계: 관리자 SECURITY DEFINER 함수 점검

### 함수 목록 및 정적 검사
- Supabase 보안 점검 도구에서 인증 사용자에게 실행 권한이 있는 SECURITY DEFINER 함수 40개가 확인됐습니다. 이 숫자가 관리자 전용 함수 40개를 의미하지는 않습니다.
- `admin_` 접두사가 붙은 함수 15개를 확인했습니다. 15개 모두 함수 정의 안에서 `is_balletmate_admin()`을 호출하거나 검사합니다.
- `public.is_balletmate_admin()`은 `auth.uid()`가 `public.admin_users`에 존재하는지 확인합니다.
- 점검한 SECURITY DEFINER 함수에는 함수별 search_path 설정이 있었습니다. 일부 관리자 함수는 `search_path=public`만 사용하고 있어, 의존성을 확인한 뒤 `pg_catalog, public, pg_temp` 순서로 명시하는 보완 대상입니다.
- 예비 검사에서 15개 관리자 함수에 동적 SQL(`EXECUTE`)은 발견되지 않았습니다.
- 관리자 권한 판정에 사용자가 수정할 수 있는 메타데이터를 직접 신뢰하는 정황은 발견되지 않았습니다.
- `public.admin_users`에는 RLS가 활성화돼 있으며, 인증 사용자는 본인 행(`user_id = auth.uid()`)만 조회할 수 있습니다. INSERT/UPDATE/DELETE 정책은 없습니다. 테이블 권한이 있더라도 허용 정책이 없는 행은 RLS에서 차단됩니다.
- `public.admin_users`의 FORCE ROW LEVEL SECURITY는 비활성 상태입니다. 소유자/service_role의 우회가 필요한 구조일 수 있어 그 자체를 취약점으로 단정하지 않고 검토 항목으로 남겼습니다.
- anon 및 authenticated 역할의 public 스키마 CREATE 권한은 차단돼 있습니다.

### 비관리자 권한 거부 테스트
- 실제 사용자 ID가 아닌 임의 테스트 UUID를 사용해 인증된 비관리자 JWT 문맥을 모의했습니다.
- `public.is_balletmate_admin()` 결과는 false였습니다.
- 해당 역할에서 `public.admin_list_community_reports()`를 호출하자 `P0001: Admin access required` 오류로 거부됐습니다.
- 테스트 트랜잭션은 롤백했으며 운영 데이터는 변경하지 않았습니다.
- 실제 비관리자 계정으로 외부 HTTP/API를 호출한 테스트가 아니라 DB 역할 문맥에서 수행한 권한 검사입니다.

### 1단계 결과
- 관리자 함수 15개의 관리자 권한 검사 정적 확인: 통과
- `admin_list_community_reports()` 비관리자 DB 권한 거부 테스트: 통과
- 관리자 함수 15개 전체에 대한 개별 비관리자 거부 테스트: 미실행
- search_path 보완 검토: 진행 필요
- 이 단계에서는 운영 스키마나 함수 코드를 변경하지 않았습니다.

## 2026-12-30 — 2단계: 공개 SECURITY DEFINER RPC 점검

Security Advisor에서 anon 역할에 실행 권한이 있는 SECURITY DEFINER RPC 5개를 확인했습니다.
1. `get_public_member_profiles(uuid[])`
2. `get_studio_favorite_rank(text)`
3. `get_studio_popular_views_rank(text)`
4. `is_username_available(text)`
5. `list_studio_review_verification_badges(uuid)`

### 함수 정의 확인 결과
- 5개 함수 모두 `search_path=pg_catalog, public, pg_temp`를 설정하고 있습니다.
- `get_public_member_profiles`는 user_id, display_name, avatar_url만 반환하며 요청 UUID 배열은 최대 100개로 제한합니다. 해당 정보가 공개 프로필에 필요한 범위인지, 앱 화면이 이 필드만 사용하는지 확인 대상으로 기록했습니다.
- `get_studio_favorite_rank`는 학원 ID/이름과 즐겨찾기 집계 수를 최대 10개 반환합니다.
- `get_studio_popular_views_rank`는 학원 ID/이름과 조회·즐겨찾기 집계 수를 최대 10개 반환합니다.
- `is_username_available`은 형식이 유효한 사용자명의 사용 여부와 연결된 인증 이메일 패턴을 확인합니다. 반복 호출을 통한 사용자명 추측 위험이 있어 가입 화면 의존성을 확인하고, 공개 유지 시 호출 제한과 자동화 방어가 필요합니다.
- `list_studio_review_verification_badges`는 학원의 인증 리뷰별 user_id와 verified_at을 반환합니다. 익명 호출자가 작성자 식별자와 시각을 확인할 수 있으므로 개인정보 최소화 검토 대상으로 기록했습니다.
- 이 단계에서는 해당 RPC를 변경하지 않았습니다.
- GitHub 코드 검색에서 앱 호출 위치가 확인되지 않아 의존성 매핑이 미완료 상태였습니다. 앱 호출과 화면 동작을 확인하기 전에는 공개 EXECUTE 권한을 회수하지 않도록 했습니다.

### 후속 작업
1. 공개 RPC 5개의 앱 호출 위치와 공개 데이터 정책 확인
2. 앱 의존성 검토 후 필요한 필드 최소화, 요청 제한, 호출 제한 적용
3. anon/authenticated 동작 테스트 및 앱 흐름 확인
4. RLS와 Storage 정책 점검 지속

## 기존 보안 모니터링 기반
- `public.security_event_logs` 테이블을 RLS 활성화 상태로 생성했고 anon/authenticated의 직접 테이블 권한을 회수했습니다. service_role 접근은 허용했습니다.
- `security-alert` Edge Function을 배포했습니다. 관리자의 경고/긴급 이메일 수신을 프로젝트 소유자가 수동 테스트해 확인했습니다.
- `username-login`의 호출 제한 초과 경로는 보안 경보를 호출합니다.
- 이메일 수신 확인은 테스트 경로가 동작한다는 근거이며, 모든 위협 유형의 탐지 범위가 완전하다는 뜻은 아닙니다.

### 이전 소스 및 마이그레이션 확인
- `supabase/harden_review_verification_badge_lookup.sql`에는 앱이 user_id를 사용해 인증 리뷰를 작성자와 연결한다고 명시돼 있습니다. 따라서 배지 RPC의 user_id 반환은 현재 앱 계약에 따른 것이며, 무조건적인 우발 노출로 볼 수 없습니다. 다만 verified_at이 화면에 필요한지는 별도 확인이 필요합니다.
- `supabase/security_definer_search_path_hardening.sql`은 일반적인 보안 강화 마이그레이션이지만, 운영 DB에는 여전히 `search_path=public`인 SECURITY DEFINER 함수가 일부 확인됐습니다. 이후 추가된 함수까지 포함해 운영 상태와 마이그레이션을 대조해야 합니다.
- 이전 `get_public_member_profiles` 마이그레이션에는 현재 운영 함수의 100개 제한이 없습니다. 운영 정의에 제한이 적용된 상태를 기준으로 유지합니다.

### 2단계 결과
- 함수 정의 수준 점검: 완료
- 앱 호출 위치 매핑: 당시 미완료. 기존 SQL 마이그레이션에서 리뷰 배지 계약만 확인
- RPC 권한 및 함수 본문 변경: 없음

## 2026-12-30 — 3단계: 내부 테이블 권한 및 RLS 점검

### 정책이 없는 테이블
- Security Advisor가 지적한 테이블 13개를 확인했습니다. 13개 모두 RLS가 활성화돼 있고 정책은 없습니다.
- 다음 6개 테이블에는 정책이 없는데도 anon/authenticated 직접 테이블 권한이 남아 있었습니다.
  - `studio_csv_staging`
  - `studio_discovery_cursor`
  - `studio_discovery_exclusions`
  - `studio_discovery_regions`
  - `studio_unrelated_deletion_audit`
  - `studios_import_2208`
- 정책이 없으므로 RLS가 직접 API 접근을 차단하고 있었지만, 불필요하게 넓은 권한은 의존성 확인 후 회수해야 할 방어 심층 개선 항목이었습니다. 실제 데이터가 노출됐다는 증거는 아닙니다.
- 나머지 7개 테이블에는 anon/authenticated 직접 테이블 권한이 없었습니다.
  - `balletmate_system_migration_flags`
  - `community_submission_limits`
  - `kakao_search_rate_limits`
  - `security_event_logs`
  - `studio_detail_view_events`
  - `studio_review_attendance_codes`
  - `username_login_rate_limits`

### 3단계 결과
- 지적된 13개 테이블의 RLS 활성화: 통과
- 정책이 없는 내부 테이블 설계는 현재 구조와 일치하지만, 정책 변경 전 service_role/SECURITY DEFINER 접근 경로 확인 필요
- 6개 테이블의 불필요한 직접 권한: 의존성 매핑 후 조치 필요
- 이 시점에는 운영 권한, 정책, 테이블 정의를 변경하지 않았습니다.

### 앱 의존성 매핑(소스 읽기 전용 확인)
- `get_public_member_profiles`: `app/community.tsx`에서 작성자 아바타, `app/explore.tsx`에서 학원 공지 작성자 이름/아바타에 사용합니다. 호출부를 함께 변경하지 않는 한 응답 계약을 유지해야 합니다.
- `get_studio_favorite_rank`, `get_studio_popular_views_rank`: `app/explore.tsx`의 학원 순위 목록에서 사용합니다. 공개 집계 데이터라는 목적에 부합합니다.
- `is_username_available`: `app/signup.tsx`의 사용 가능 확인/가입 직전 재확인과 `app/complete-profile.tsx`에서 사용합니다. 가입 흐름을 개편하지 않는 한 계정 생성 전에도 호출할 수 있어야 합니다. 사용자명 추측 및 호출 제한 위험은 남아 있습니다.
- `list_studio_review_verification_badges`: `app/explore.tsx`에서 호출하고 user_id로 작성자를 연결해 인증 리뷰 배지를 표시합니다. 이 의존성은 유지하고, UI에서 정확한 인증 시각까지 필요한지 확인해야 합니다.
- `community_post_likes`: `app/community.tsx`는 집계와 현재 사용자의 좋아요 상태를 위해 post_id를 조회하며, INSERT/DELETE는 RLS가 인증 사용자 본인 행으로 제한합니다.

## 2026-12-30 — 4단계: public 스키마 RLS 및 정책 점검(초기)

### 테이블 범위
- public 스키마에서 확인된 일반/파티션 테이블은 모두 RLS가 활성화돼 있었습니다. RLS가 꺼진 public 기본 테이블은 조회되지 않았습니다.
- RLS는 활성화됐지만 정책이 없는 Security Advisor 대상 13개 테이블을 재확인했습니다. anon/authenticated 권한이 없거나, 정책 부재로 RLS가 직접 API 행 접근을 차단하고 있었습니다.
- 내부 테이블 6개에는 정책이 없는데 anon/authenticated ACL 권한이 남아 있었습니다. 함수 참조 검색에서 관련 SECURITY DEFINER/트리거 함수 3개(`admin_cleanup_unrelated_studios`, `block_excluded_studio_insert`, `capture_studio_discovery_exclusion`)를 확인했습니다. 서버/DB 내부 경로이며, 확인한 앱 호출부에서는 클라이언트 직접 접근이 필요하지 않았습니다. 최종 의존성 확인 후 직접 권한 회수를 후보로 남겼습니다.
- 사용자 소유 데이터 테이블의 주요 RLS 정책은 auth.uid() 또는 학원 소유권에 연결돼 있으며, 관리자 읽기/쓰기 정책은 `is_balletmate_admin()`을 호출합니다.
- 활성 학원, 수업, 세션, 쿠폰, 공지, 시간표, 갤러리 이미지 및 공개 커뮤니티/리뷰에는 공개 SELECT 정책이 있습니다. 앱 탐색 목적에는 부합해 보이지만 행/컬럼 민감도 검토가 필요합니다.

### 개인정보 관련 발견
- `community_post_likes`에는 anon SELECT 조건이 true인 정책이 있었고 컬럼은 post_id, user_id, created_at을 포함했습니다. 앱은 post_id만 조회했지만, DB 정책은 익명 사용자에게 user_id와 시각까지 조회할 수 있도록 허용했습니다. 이는 과다 노출 가능성이 확인된 항목입니다.
- 사용자 ID/시각 열거를 막으면서 공개 좋아요 수는 유지하도록 컬럼 권한과 API 동작을 검토하기로 했습니다.
- 이 단계에서는 RLS 정책이나 테이블 권한을 변경하지 않았습니다.

### 4단계 초기 결과
- public 기본 테이블 RLS 활성화: 통과
- 모든 정책의 의미 검증: 진행 중
- community_post_likes 익명 사용자 ID/시각 노출: 조치 필요
- 내부 테이블 6개의 직접 ACL: 의존성 최종 확인 후 조치 필요
- Storage 버킷/객체 정책 점검: 미시작

## 2026-12-30 — 4단계 후속: 커뮤니티 좋아요 정보 노출 수정

### 의존성 확인 및 앱 수정
- `app/community.tsx`의 일반 피드 집계는 `get_community_post_metrics`를 사용하며, 구형 대체 경로는 post_id만 조회해 집계하는 것을 확인했습니다.
- 좋아요 취소는 기존에 post_id와 user_id를 함께 조건으로 사용했습니다. 이를 post_id 조건으로 변경했습니다. 기존 DELETE RLS 정책은 user_id가 auth.uid()와 일치하는 행만 삭제하도록 유지됩니다.
- 현재 사용자의 좋아요 행을 user_id로 직접 조회하던 대체 쿼리를 제거했습니다. 집계 RPC가 실패하면 대체 경로는 수만 계산하고 liked 상태는 false로 처리해 내부 사용자 ID를 조회하지 않습니다.
- 앱 소스 변경을 main에 커밋했습니다: `fab9d80be31c38d3b1b5d397dd998487d345d825`.

### 운영 DB 보안 강화
- 광범위한 공개 SELECT 정책을 제거하고 anon/authenticated SELECT 정책과 컬럼 권한 제한을 적용했습니다.
- anon/authenticated의 테이블 단위 권한을 회수했습니다.
- anon/authenticated에는 post_id만 SELECT 허용했습니다.
- authenticated에는 post_id,user_id INSERT와 DELETE 권한을 허용했습니다. anon 쓰기 권한은 없습니다.
- `get_community_post_metrics(uuid[])`를 SECURITY DEFINER로 전환하고 `search_path=pg_catalog, public, pg_temp`, post ID 최대 100개 제한, 집계 전용 반환 계약을 적용했습니다. anon/authenticated에 명시적으로 EXECUTE를 부여하고 PUBLIC EXECUTE는 회수했습니다.
- RPC는 게시물 ID, 좋아요/댓글 집계 수, 현재 사용자의 좋아요 여부만 반환합니다. user_id나 좋아요 시각은 반환하지 않습니다.

### 검증
- DB 권한 확인: anon/authenticated는 테이블 단위 SELECT 권한이 없고 post_id만 SELECT할 수 있으며 user_id는 조회할 수 없습니다.
- anon/authenticated INSERT/DELETE 권한 없음. authenticated는 컬럼 범위 INSERT 및 DELETE가 설정돼 있습니다.
- RPC 메타데이터: SECURITY DEFINER 활성화, 안전한 search_path, anon/authenticated EXECUTE 허용 확인.
- anon/authenticated 역할 문맥에서 빈 입력 RPC 호출 성공.
- 테스트에서 실제 좋아요 행은 생성/삭제하지 않았습니다.
- 앱 빌드/기기 회귀 테스트는 아직 실행하지 않았습니다. main에 소스가 반영됐지만, 최종 동작 확인 전 Expo 빌드와 좋아요/취소 동작을 확인해야 합니다.

## 2026-12-30 — 5단계: Storage 및 Edge Function 점검(초기)

### Storage 버킷 및 정책
- 공개 버킷: `community-photos`, `studio-public-materials`, `studio-representative-images`, `user-avatars`. 커뮤니티 이미지, 학원 홍보 자료, 대표 이미지, 프로필 아바타 등 공개 용도입니다.
- 비공개 버킷: `studio-business-documents`. 당시 Storage 정책 목록에서 anon/authenticated 객체 정책이 확인되지 않았으며, 비공개 사업자 서류 용도와 일치합니다.
- 커뮤니티 사진 업로드/삭제 정책은 인증 사용자 본인의 UUID 폴더로 제한하며 관리자 삭제 정책은 별도입니다.
- 아바타 업로드/수정/삭제 정책은 본인 UUID 폴더 및 `profile.jpg` 경로로 제한합니다.
- 학원 공개 자료와 대표 이미지 쓰기/삭제 정책은 `is_studio_owner`로 학원 소유권을 확인합니다. 공개 읽기는 공개 버킷 용도에 맞습니다.
- 업로드 크기 및 MIME 허용 목록이 설정돼 있습니다. 이미지 버킷은 JPEG/PNG/WebP(아바타는 JPEG만), 사업자 서류는 JPEG/PNG/WebP/PDF이며 비공개입니다.
- 남은 작업: 실제 객체 경로 규칙 확인 및 사용자/학원 간 교차 접근 거부 테스트. 공개 버킷은 객체 SELECT 정책과 무관하게 공개 읽기가 가능하므로 비공개 자료를 저장하면 안 됩니다.

### Edge Function 초기 소스 점검
- 당시 나열된 함수는 모두 `verify_jwt=false`였습니다. 소스 확인 결과 일부 함수는 자체 인증을 수행합니다.
  - `username-login`: 공개 로그인 엔드포인트. 클라이언트 IP HMAC 기반 서버 호출 제한, 요청/본문 크기 제한, 일반화된 인증 오류, 제한 초과 시 보안 경보를 사용합니다. 사용자명/비밀번호 로그인을 위해 공개 접근이 필요합니다.
  - `send-push`: service_role 작업 전에 `PUSH_DISPATCH_SECRET` 헤더를 요구합니다. 비밀값은 서버에만 보관해야 합니다.
  - `submit-studio-registration-report`: 서버 측 Turnstile 검증을 요구하고, 선택적 Bearer 토큰을 검증한 뒤 제보자 ID를 연결합니다.
  - `security-alert`: 전용 `SECURITY_ALERT_SHARED_SECRET`을 요구하고 입력값/크기를 검증하며 이벤트 저장 및 HTML 이스케이프 이메일 발송을 수행합니다.
  - `privacy-policy`: 읽기 전용 리다이렉트입니다.
  - `delete-account`: 소스 점검을 시작했으며 정확한 Bearer 인증과 삭제 순서를 확인해야 합니다.
- `verify_jwt=false` 자체가 항상 취약점은 아닙니다. 의도적으로 공개됐거나 함수 내부에서 별도 인증을 강제하는 경우가 있습니다. 각 함수의 인증 및 악용 방지 로직을 소스별로 검토해야 합니다.

### 당시 남은 작업
- 커뮤니티 좋아요 앱 빌드 및 실제 UI 회귀 확인
- delete-account 및 나머지 Edge Function 소스 검토 완료
- 가입/사용자명 확인의 Cloudflare Turnstile 사용 확인 및 공개 `is_username_available` 호출 제한
- 저장소와 Edge Function 전체 의존성 확인 후 내부 테이블 6개의 불필요한 직접 권한 회수
- 비한정 search_path를 사용하는 SECURITY DEFINER 함수의 참조 객체/의존성 확인 후 보완
- 공개 RLS 정책의 의미, Storage 사용자 간 접근 테스트, 최종 Security Advisor 재점검

## 2026-12-30 — 3단계 후속: 내부 테이블 직접 권한 회수
- 다음 6개 테이블에서 anon/authenticated의 직접 테이블 권한을 모두 회수했습니다: `studio_csv_staging`, `studio_discovery_cursor`, `studio_discovery_exclusions`, `studio_discovery_regions`, `studio_unrelated_deletion_audit`, `studios_import_2208`.
- 6개 테이블은 RLS 활성화 및 정책 0개 상태를 유지합니다. 관련 DB 함수/트리거는 권한이 부여된 서버/DB 경로이며 클라이언트 정책은 필요하지 않다고 확인했습니다.
- 검증 쿼리에서 6개 모두 anon/authenticated 테이블 권한이 0건으로 확인됐습니다. 후속 목록에서도 RLS=true, policy_count=0을 확인했습니다.
- Supabase Security Advisor는 RLS 활성화/정책 없음 테이블 13개를 INFO로 계속 표시합니다. 클라이언트 접근이 없는 내부 테이블에는 허용 정책을 추가하지 않는 것이 현재 설계와 맞습니다.

## 2026-12-30 — 5단계 후속: Edge Function 인증 및 악용 방지
- `delete-account`: POST, Bearer 토큰, `confirm: true`를 요구하고 `auth.getUser()`로 신원을 검증합니다. 검증된 사용자 ID로 정리 작업을 수행하고 Storage 및 소유권 자료를 삭제한 뒤 Auth 계정을 마지막에 삭제합니다. 재시도 안전성을 고려한 순서입니다. 소스 점검 통과, 파괴적 실제 계정 삭제 테스트는 미실행입니다.
- `username-login`: 공개 엔드포인트 사용은 의도된 구조입니다. 제한 RPC 실패 시 503으로 차단하며, 본문 최대 4KB, 사용자명/비밀번호 형식·길이 검증, IP HMAC 저장, 일반화된 인증 오류를 적용합니다. 별도 공개 사용자명 확인 RPC의 제한 범위는 추가 검토 대상입니다.
- `send-push`: service_role 작업 전 `PUSH_DISPATCH_SECRET`을 확인합니다. 비밀값은 서버에만 있어야 합니다. 페이로드 검증과 수신 설정 필터가 있으며, 수신자 범위 악용과 페이로드/수신자 상한은 별도 검토 대상으로 남겼습니다.
- `submit-studio-registration-report`: Turnstile 토큰과 서버 Siteverify를 요구하고 action/hostname을 확인합니다. 입력 길이를 제한하고 익명이 아닌 Bearer 토큰을 검증한 후 제보자 ID를 연결합니다.
- `security-alert`: 전용 공유 비밀값을 요구하고 요청/메타데이터 크기, 필드 검증, 이메일 HTML 이스케이프, 이벤트 중복 제거를 적용합니다. 이전에 확인한 이메일 수신이 유일한 종단 간 메일 전달 테스트입니다.
- 이 함수들에서 `verify_jwt=false`는 핸들러 자체 인증 또는 의도된 공개 접근을 전제로 한 설정입니다. 남은 함수도 개별 검토해야 하며, 클라이언트 호출 계약을 확인하지 않고 JWT 검증을 일괄 활성화하면 안 됩니다.

## 2026-12-30 — Security Advisor 최신 확인 기록
- 당시 Advisor 결과: RLS 활성화/정책 없음 테이블 13개(INFO, 내부 테이블로 예상), public 스키마 확장 기능 2개(`pg_net`, `pg_trgm`, WARN), anon 실행 가능 SECURITY DEFINER 함수 6개, authenticated 실행 가능 함수 41개, 유출 비밀번호 보호 비활성(WARN).
- anon 실행 가능 함수 6개에는 집계 전용으로 강화한 `get_community_post_metrics`와 기존 공개 RPC 5개가 포함됩니다.
- authenticated SECURITY DEFINER 함수는 관리자/학원장/사용자 기능일 수 있으므로 일괄 회수하지 않고 함수별 권한 검사가 필요합니다.
- Advisor 관측 시각은 2026-12-29로 변경 후 최신 스냅샷이 아닙니다. 보안 강화가 끝난 뒤 다시 실행해야 합니다.
- 집계 API나 소유자/관리자 RPC의 SECURITY DEFINER 속성을 함수 본문과 접근 계약 확인 없이 제거하지 않습니다.

## 2026-12-30 — 1단계 후속: SECURITY DEFINER search_path 보완
- 운영 SECURITY DEFINER 함수 16개의 `search_path=public`을 정의 확인 후 `search_path=pg_catalog, public, pg_temp`으로 변경했습니다.
- 변경 대상에는 관리자 신고/콘텐츠 함수 6개, 학원 제외 트리거, `is_studio_owner`, 학원장 수업/갤러리/프로필 함수, 커뮤니티 약관 트리거, 학원 등록 제보 RPC, 리뷰 검증 트리거 등이 포함됩니다.
- 확인한 함수는 `public.*` 테이블/함수와 `auth.uid()`를 스키마 지정해 참조했습니다. 검토 대상에서 안전하지 않은 동적 SQL 의존성은 발견되지 않았습니다. 관리자 커뮤니티 제거 함수의 동적 SQL 대상은 `public.dispatch_balletmate_push`로 명시돼 있습니다.
- 변경 함수의 search_path 목록을 재조회해 안전한 명시 경로가 적용됐는지 확인했습니다. 비관리자 문맥에서 `is_balletmate_admin()`이 false를 반환하는 것도 재확인했습니다.
- 변경 함수/트리거 전체 동작 회귀 테스트는 아직 수행하지 않았습니다. `search_path=public, storage` 및 빈 search_path를 사용하는 함수는 의존성 별도 검토 대상으로 남겼습니다.

## 2026-12-30 — 당시 확인된 변경 요약
- 커뮤니티 좋아요: anon은 post_id만 조회 가능하며 user_id/created_at은 조회할 수 없습니다. anon 쓰기 권한은 회수했고 authenticated INSERT/DELETE는 RLS와 컬럼 권한으로 제한했습니다.
- 내부 적재/탐색/감사 테이블 6개: anon/authenticated 직접 권한 회수, RLS 활성화 및 정책 없음 상태 유지.
- SECURITY DEFINER 함수 16개: 위에 기록한 search_path 보완 적용.
- 커뮤니티 좋아요 앱 소스는 main에 반영됐지만 기기/빌드 회귀 검증은 남았습니다.
- Storage 버킷/객체 정책은 정책 수준에서 확인했으며 사용자 간 교차 접근 테스트는 남았습니다.
- SECURITY DEFINER EXECUTE를 전체 일괄 회수하지 않았습니다. 공개 RPC와 소유자/관리자 함수는 앱 의존성이 있어 개별 검토가 필요합니다.

### 비표준 search_path 함수 추가 검토
- `owner_update_studio_logo_image`, `owner_update_studio_representative_image`는 `storage.foldername`을 사용하므로 경로를 `pg_catalog, public, storage, pg_temp`로 설정했습니다.
- `submit_studio_registration_report_public`은 public 테이블을 스키마 지정해 참조하며 `pg_catalog, public, pg_temp`를 사용하도록 했습니다.
- 재검사 결과 `search_path=public`, `search_path=public, storage`, `search_path=public, pg_temp` 상태로 남은 SECURITY DEFINER 함수는 없었습니다.
- 의도적으로 빈 search_path를 사용하는 함수는 모든 비시스템 객체를 스키마 지정하는 안전한 방식일 수 있어, 전체 소스/의존성 검토 전에는 변경하지 않았습니다.
- 보완 후 비관리자 인증 문맥에서 `admin_list_community_reports()`가 계속 거부되는지 재검사했고 트랜잭션은 롤백했습니다.

## 2026-12-30 — 4단계 후속: 공개 정책 조건 전체 검색
- public 스키마 정책에서 `USING (true)`, `WITH CHECK (true)`, NULL 정책 표현식을 검색했습니다.
- 무조건 true인 공개 SELECT 정책은 의도된 `community_post_likes` post_id 정책뿐이었습니다. 컬럼 권한으로 노출 범위를 post_id로 제한했습니다.
- 그 외 공개 읽기 정책은 활성/공개 상태 또는 커뮤니티 차단 사용자 조건을 사용합니다. 소유자/관리자 쓰기 정책은 소유권 또는 관리자 조건을 포함합니다. 이 검색에서 추가적인 무조건 공개 쓰기 정책은 발견되지 않았습니다.
- 이는 정책 표현식 검색이지, 모든 공개 테이블 컬럼이 적절하다는 완전한 증명은 아닙니다. 공개 SELECT 테이블의 컬럼 민감도 검토는 계속해야 합니다.

### 사용자명 사용 가능 여부 RPC
- `is_username_available(candidate)`는 boolean만 반환하고 사용자명 및 예약 이메일 매핑을 확인합니다. 가입 화면에서 400ms 디바운스 확인, 가입 제출 직전 재확인, 프로필 완성 화면에서 사용합니다.
- 이 공개 RPC는 반복 추측으로 사용자명 목록을 알아낼 위험이 있습니다. 대체 가입 흐름 없이 anon EXECUTE를 회수하면 안 됩니다.
- 개선 후보는 익명 확인 요청을 IP 호출 제한이 있는 Edge Function 또는 자동화 방어 경로로 전환하고, 인증된 프로필 완성 확인은 제한된 인증 경로로 유지하는 것입니다. 이 시점에는 변경하지 않았습니다.

## 2026-12-30 — 긴급 수정: 커뮤니티 좋아요 취소 권한 회귀
### 원인
- 컬럼 권한 적용 후 authenticated 사용자는 `community_post_likes.user_id` SELECT 권한이 없어졌습니다.
- 기존 DELETE RLS 정책은 `user_id = auth.uid()`를 평가합니다. PostgREST 직접 DELETE 경로가 SELECT 불가 컬럼에 의존해 권한 오류가 발생했습니다.
- authenticated DELETE 테이블 권한은 있었지만 RLS 조건 컬럼을 조회할 수 없었던 점을 확인했습니다. user_id SELECT를 다시 허용하면 내부 ID가 노출되므로 적절한 해결책이 아닙니다.

### 수정
- `public.unlike_community_post(uuid)` SECURITY DEFINER RPC를 추가하고 `search_path=pg_catalog, public, pg_temp`를 설정했습니다.
- RPC는 `auth.uid()`를 요구하고, 요청한 게시물 ID와 호출자 본인 user_id가 모두 일치하는 행만 삭제합니다. 삭제 여부를 반환합니다.
- EXECUTE는 authenticated에만 허용하고 PUBLIC/anon에서는 회수했습니다.
- authenticated의 테이블 직접 DELETE 권한을 회수했습니다. 기존 authenticated INSERT는 post_id,user_id 컬럼 범위로 유지하고 공개 SELECT는 post_id만 허용합니다.
- `app/community.tsx`에서 좋아요 취소는 RPC를 사용하고 좋아요 등록은 기존 INSERT 경로를 유지하도록 변경했습니다.
- 앱 긴급 수정 커밋: `d4faf549448df9521435f99ab2c4140e2693586a`.

### 검증
- 권한 확인: anon은 RPC 실행 불가, authenticated는 실행 가능, authenticated는 테이블 직접 DELETE 불가.
- 임의 UUID와 소유 좋아요 행이 없는 authenticated 역할 문맥 호출은 오류 없이 false를 반환했습니다. 트랜잭션 롤백, 사용자 데이터 변경 없음.
- anon 역할 문맥 호출은 의도대로 permission denied로 거부됐습니다.
- RPC 메타데이터에서 SECURITY DEFINER 및 안전한 search_path를 확인했습니다.
- 실제 기기 좋아요 취소 회귀 및 Expo 빌드는 남아 있습니다. 테스트 중 실제 사용자 좋아요 행을 삭제하지 않았습니다.

## 2026-12-30 — Storage·공개 RPC·관리자 권한·Edge Function 추가 점검

### Storage 정책
- 공개 버킷은 `community-photos`, `studio-public-materials`, `studio-representative-images`, `user-avatars`입니다. 민감하지 않은 공개 미디어만 저장해야 합니다.
- 비공개 `studio-business-documents`는 비공개 설정이며 JPEG/PNG/WebP/PDF, 최대 10MiB를 허용합니다. 현재 Storage 객체 정책이 없어 클라이언트 직접 업로드/다운로드는 RLS에서 차단됩니다. 확인한 학원 관리자 화면에서는 이 버킷 참조를 찾지 못했지만, 구형 흐름이 폐기됐는지는 확인 전까지 단정하지 않습니다.
- 공개 미디어 버킷 쓰기 정책은 본인 아바타/커뮤니티 사진 경로나 확인된 학원 소유권으로 제한됩니다. 익명 쓰기 정책은 발견되지 않았습니다.
- storage.objects 테이블에 anon/authenticated ACL 권한이 있어도 버킷과 경로를 제한하는 RLS 정책이 적용됩니다. 전체 storage.objects 권한을 일괄 회수하면 공개 읽기 및 인증 업로드가 깨질 수 있어 금지합니다.
- 사용자 간 Storage 교차 계정 테스트는 아직 수행하지 않았습니다.

### 공개 SECURITY DEFINER RPC
- `get_public_member_profiles(uuid[])`: 사용자 ID, 공개 표시 이름, 아바타 URL만 반환하며 최대 100개입니다. 커뮤니티/탐색 화면에서 사용하는 공개 프로필 계약입니다.
- `get_studio_favorite_rank(text)`, `get_studio_popular_views_rank(text)`: 학원 상위 10개 집계 순위를 반환하며 소유자/관리자 계정은 집계에서 제외합니다. 의도된 공개 집계 API입니다.
- `get_community_post_metrics(uuid[])`: 좋아요 개인정보 수정 이후 최대 100개 ID를 받는 집계 전용 API입니다.
- `is_username_available(text)`: boolean만 반환하지만 반복 요청으로 사용자명 추측이 가능합니다. 가입 전 익명 호출과 계정 설정 시 인증 호출에서 사용합니다. 호출 제한 대체 경로가 준비되기 전에는 공개 권한을 회수하지 않습니다.
- `list_studio_review_verification_badges(uuid)`: 사용자 ID와 인증 시각을 반환합니다. 앱은 사용자 ID로 리뷰 작성자에게 배지를 연결하지만 정확한 시각은 UI에서 필요하지 않습니다. 모든 호출부/마이그레이션을 확인한 후 user_id만 반환하도록 개선할 후보이며, 이 점검에서는 변경하지 않았습니다.

### 관리자 함수 권한 검사
- 운영 검사에서 `admin_` SECURITY DEFINER 함수 15개 모두 관리자 검사 `is_balletmate_admin()`을 포함합니다.
- 15개 모두 authenticated 실행 권한이 있지만 함수 내부에서 관리자 권한을 별도 확인합니다. 관리자 UI를 깨뜨리지 않기 위한 현재 계약입니다.
- `admin_list_community_reports()`의 비관리자 거부 테스트는 통과했습니다. 모든 관리자 RPC 개별 거부 테스트는 미완료입니다.

### 수강 인증 코드
- `owner_issue_studio_review_code(uuid)`는 `is_studio_owner(p_studio_id)`를 확인하고 UUID에서 12자리 16진수(48비트)를 생성합니다. 1회 사용 및 72시간 만료 조건으로 저장합니다.
- `claim_studio_review_attendance_code(text)`는 인증 사용자를 요구하고, 미사용/미만료 코드를 잠근 뒤 발급 학원장 및 학원 소유자의 사용을 거부합니다. 이후 사용 처리와 호출자 인증 기록을 하나의 트랜잭션으로 수행합니다. 소스 검토상 1회 사용 구조는 적절합니다.
- 당시 사용 가능한 미사용 코드는 없었습니다. 코드 변경은 하지 않았습니다.

### Edge Function
- `neis-ballet-kakao-verification`, `studio-discovery-worker`는 사용 중단된 엔드포인트로 현재 소스에서 410을 반환합니다. 권한 작업은 남아 있지 않습니다.
- `neis-ballet-discovery`는 NEIS API 및 service_role DB 클라이언트를 사용하기 전에 `CRAWL_WORKER_SECRET`을 요구합니다.
- `search-studios-kakao`는 의도된 공개 검색입니다. POST/본문/검색어 길이를 검증하고 결과 최대 30개, 클라이언트 주소 HMAC 저장, DB 호출 제한을 통과한 뒤 Kakao API를 호출합니다. 제한 RPC 오류 시 차단합니다.
- 남은 Edge Function 검토는 `send-push` 페이로드 크기와 수신자 권한, 전체 함수의 비밀값 목록 확인입니다. 확인된 소스에서는 service_role 작업 전 비밀값 검사를 수행합니다.

### 인증 및 Security Advisor
- 당시 최신 Security Advisor의 관측 시각은 2026-12-29T16:13:30.705Z로 변경 이전 결과였습니다. 변경 후 최신 보고서로 취급하지 않습니다.
- 당시 결과: RLS 활성/정책 없음 테이블 13개(INFO), public 확장 2개(`pg_net`, `pg_trgm`), anon 실행 가능 SECURITY DEFINER 함수 6개, authenticated 실행 가능 함수 42개, 유출 비밀번호 보호 비활성.
- 관리자 함수 15개는 개별 관리자 검사를 수행합니다. authenticated SECURITY DEFINER 경고만으로 우회 취약점이라고 단정하지 않습니다.
- 유출 비밀번호 보호는 Supabase Auth 설정에서 활성화해야 합니다. SQL로 변경하지 않았습니다.
- 확장 기능 스키마 이동은 의존성과 앱 참조를 확인하기 전까지 보류했습니다.

### 다음 검증 과제
- 공개 테이블의 민감 컬럼과 공개 SELECT 권한 확인
- 관리자/학원장 RPC 전체 비관리자·비소유자 거부 테스트 및 Storage 교차 계정 접근 테스트
- 알림 발송 함수의 호출자/수신자 권한, 일괄 수신자 제한, 신뢰할 수 없는 입력 처리 확인
- 익명 가입 UX를 깨뜨리지 않는 사용자명 확인 호출 제한 적용
- 사업자 서류 버킷이 미사용 구형 기능인지 또는 비공개 업로드/다운로드 흐름이 필요한지 확인
- 변경 배포 후 Security Advisor 최신 결과 확보

## 2026-12-30 — 푸시 발송 경로 상세 점검
- `dispatch_balletmate_push(jsonb)`는 Supabase Vault에서 Edge Function URL과 발송 비밀값을 읽고 `x-push-secret`으로 호출합니다. SQL에 비밀값을 직접 넣지 않았습니다. 빈 search_path와 스키마 지정 Vault/net 참조를 사용합니다.
- `send-push`는 service_role 클라이언트 생성 전 공유 비밀값을 확인하며 favorites, admins, 전체 가입자, 명시적 사용자 ID의 네 가지 수신 범위를 지원합니다.
- 수신 토큰을 읽기 전에 수신자별 알림 설정과 전체 푸시 스위치를 적용합니다. Expo 전송 전 수신자별 인앱 알림을 저장합니다. Expo가 DeviceNotRegistered를 반환한 경우에만 잘못된 토큰을 정리합니다.
- 당시 남은 보완: 요청 본문 바이트 제한, 수신자 최대 수, 명시적 user ID 최대 수, data 객체 깊이/크기 스키마 제한이 없었습니다. 비밀값 보유자가 대량 알림/푸시를 유발할 수 있으므로 서버 측 상한을 추가해야 합니다.
- 응답은 티켓별 오류 메시지(길이 제한)와 수신자/기기 수를 반환합니다. 토큰 자체는 반환하지 않지만 오류 상세 최소화와 안전한 로그를 검토할 수 있습니다.
- 이 점검에서는 send-push 코드를 변경하지 않았습니다.

## 2026-12-30 — 보안 점검 중간 확인
- 관리자 함수 15개 모두 관리자 권한 검사 포함 확인
- 공개 RPC 계약 및 상한 확인. 사용자명 열거 및 배지 인증 시각 최소화는 개선 후보로 유지
- Storage 공개/비공개 버킷 및 경로 제한 정책 확인. 비공개 사업자 서류 버킷은 현재 관리자 흐름에서 사용 흔적을 찾지 못했으나 미사용으로 확정하지 않음
- 사용 중단 엔드포인트의 410 응답, NEIS worker 비밀값, Kakao 검색의 HMAC IP 호출 제한 확인
- 우선순위가 높은 남은 항목: 푸시 발송 상한, 익명 사용자명 확인 제한, 전체 테이블/컬럼 개인정보 점검, Storage 교차 계정 테스트, Auth 유출 비밀번호 보호 설정
- 이 중간 점검에서는 추가 운영 변경을 하지 않았습니다.

## 2026-12-30 — 푸시 발송 상한 및 사용자명 확인 호출 제한 강화

### send-push Edge Function v133
- 요청 본문 최대 16KiB, 알림 data 객체 최대 4KiB 제한을 추가했습니다.
- JSON 객체 구조, data 객체 타입, title/body 타입, 학원 ID 및 명시 수신자 ID의 UUID 형식을 검증합니다.
- 명시 수신자 배열은 최대 2,000개, 전체 범위에서 조회된 수신자도 환경 설정/인앱 알림 저장/푸시 발송 전에 최대 2,000명으로 제한합니다.
- 기존 공유 비밀값 인증, 수신자 범위 계산, 알림 설정, 인앱 알림 저장, Expo 묶음 전송, 무효 토큰 정리는 유지했습니다.
- Edge Function v133 배포 성공. 검증 중 운영 푸시는 발송하지 않았습니다.
- 운영 메모: 2,000명을 초과하는 전체/즐겨찾기 발송은 무제한 전송 대신 413으로 거부합니다. 사용자가 더 늘어나면 상한을 무작정 높이지 말고 큐 기반 커서 분할 발송을 구현해야 합니다.

### username-availability Edge Function 및 DB 제한기
- 비공개 테이블 `username_availability_rate_limits`를 추가했습니다. RLS 활성, anon/authenticated 권한 없음, service_role만 접근합니다.
- `consume_username_availability_rate_limit(text)` SECURITY DEFINER 함수는 빈 search_path를 사용하고 service_role만 실행할 수 있습니다. IP 원문은 저장하지 않고 HMAC-SHA256 주소 해시를 사용합니다. 출처별 분당 20회, 시간당 120회 허용, 2일 지난 카운터를 정리합니다.
- `username-availability` Edge Function v1을 배포했습니다. 본문 1KiB, 사용자명 형식을 검증하고 프록시가 제공한 클라이언트 주소를 요구합니다. 호출 제한은 실패 시 차단한 뒤 서버 service_role로 기존 boolean 전용 RPC를 호출합니다.
- 가입 디바운스, 가입 직전 확인, 프로필 완성 확인을 새 Edge Function으로 전환했습니다. 기존 UX와 사용자명 사용 가능 여부 응답 의미는 유지했습니다.
- 앱 커밋: signup `c0ac47f1971b50667d3899c2ad4524f4fc230652`, complete-profile `ccebc43db9959d494ebcfb86491e26df81c63255`.
- 검증: 제한 RPC는 anon/authenticated 실행 불가, service_role 실행 가능. 테이블 RLS 활성화. anon 역할 테스트는 42501로 거부됐습니다. Edge Function 상태는 send-push v133, username-availability v1 ACTIVE.
- 미검증: 실제 모바일 가입 디바운스, 인증된 프로필 완성 흐름, 실제 HTTP 429 동작. 테스트 중 실제 가입 계정은 만들지 않았습니다.

### 남은 작업
- Supabase Auth 유출 비밀번호 보호를 Pro 이상으로 업그레이드할 때 활성화(당시 사용자 결정에 따라 보류)
- 출시 전 실제 앱 빌드 및 가입/로그인 종단 간 테스트
- 배포 Edge Function 로그에서 프록시 주소 헤더 확인 및 429/Retry-After 응답 검증

## 2026-12-30 — 공개 테이블/컬럼 권한 추가 점검
- public 스키마 전체 테이블에 대해 anon/authenticated SELECT 테이블/컬럼 권한을 조사했습니다.
- `user_profiles`, `user_favorites`, `user_push_tokens`, `admin_users`, `studio_owner_applications`, `studio_registration_reports` 및 신고/관리 테이블은 제한적인 RLS 정책을 갖고 있습니다.
- 예: `user_profiles`에는 anon SELECT 정책이 없고 authenticated SELECT는 `user_id = auth.uid()`로 제한됩니다. 공개 프로필은 사용자 ID, 표시 이름, 아바타 URL만 반환하는 전용 RPC를 통해 제공합니다.
- `user_favorites`는 본인 행 정책, `user_push_tokens`도 본인 행 정책을 사용합니다. `admin_users`는 인증 사용자가 본인 행만 조회할 수 있고 anon 정책은 없습니다.
- `studio_owner_applications` 및 제보 테이블은 신청자 본인 및/또는 관리자만 접근할 수 있으며 공개 anon 읽기는 없습니다.
- 커뮤니티 게시물/댓글 공개 조회에는 기존 공개 콘텐츠 계약에 따라 작성자 표시 이름과 작성자 ID가 포함됩니다. 좋아요는 post_id만 노출하도록 제한했습니다.
- 넓은 테이블 SELECT 권한만으로 행이 노출됐다고 판단할 수는 없습니다. 실제 행 경계는 RLS 정책이 적용합니다. 앱 조회/RPC를 깨뜨릴 수 있는 일괄 권한 회수는 피하고 불필요한 데이터만 개별적으로 최소화합니다.
- 이 단계에서 추가 권한 변경은 하지 않았습니다.

## 2026-12-30 — Storage 정책 후속 및 작업 목록 기록
- storage.objects 정책 및 버킷 설정을 재조사했습니다.
- 공개 버킷: 커뮤니티 사진(8MiB, JPEG/PNG/WebP), 학원 공개 자료(8MiB, JPEG/PNG/WebP), 학원 대표 이미지(8MiB, JPEG/PNG/WebP), 사용자 아바타(2MiB, JPEG만). 공개 읽기는 의도된 동작이며, 업로드/수정/삭제는 본인 아바타/커뮤니티 사진 경로, 확인된 학원 소유권 또는 관리자 권한으로 제한됩니다.
- 비공개 `studio-business-documents` 버킷은 비공개(10MiB, JPEG/PNG/WebP/PDF)이며 객체 정책이 없습니다. 학원 소유권 신청 RPC는 제출 서류 경로가 호출자 UID 폴더 아래인지 검증하지만, 정책 활성화 전 파일 업로드/존재/내용 연결 테스트가 필요합니다.
- Storage 정책은 변경하지 않았습니다. 실제 인증 계정 2개를 이용한 교차 접근 테스트는 남아 있습니다.
- `docs/TODO.md`에 확장 가능한 푸시 설계를 추가했습니다: 영속 작업 큐, 제한된 수신자 묶음, 멱등성, 재시도/백오프, 실패 보관 상태, 진행 지표/관리자 화면, 2,000명 초과 부하 테스트. 큐 작업자가 구현될 때까지 2,000명 상한을 유지합니다.
- Auth 유출 비밀번호 보호 작업을 플랜 의존 항목으로 기록했습니다. 당시 Supabase 문서 기준 HaveIBeenPwned 유출 비밀번호 보호는 Pro 이상에서 제공되며 대시보드 위치는 Authentication → Sign In / Providers → Email입니다. Free 플랜이면 제공되는 최소 길이/문자 강도 설정을 사용합니다.

## 2026-12-30 — 후속 검증 및 보류 항목 상태
- 사용자 결정에 따라 Supabase Auth 유출 비밀번호 보호는 Pro 이상으로 업그레이드할 때까지 보류했습니다. TODO에도 활성 작업이 아닌 보류 상태로 기록했습니다. 플랜 변경이나 Auth 설정 변경은 하지 않았습니다.
- 읽기 전용 DB 확인: public의 일반/파티션 테이블은 모두 RLS 활성(비활성 0개).
- 읽기 전용 SECURITY DEFINER 목록: public 스키마 함수 68개. search_path 미설정 또는 정확히 `search_path=public`인 함수는 발견되지 않았습니다. 이는 함수별 권한/의존성 검토를 대체하지 않습니다.
- Storage 정책 목록: storage.objects 정책 15개. 공개 미디어 버킷의 공개 읽기와 커뮤니티 사진/아바타/학원 자료/대표 이미지의 소유자 제한 업로드·수정·삭제 정책을 확인했습니다. 비공개 사업자 서류 버킷에는 확인된 anon/authenticated 객체 정책이 없습니다. 교차 계정 HTTP/객체 테스트는 남아 있으며 정책 확인만으로 종단 간 격리를 증명하지 않습니다.
- 공개 정책 검색에서 학원, 수업, 세션, 쿠폰, 공지, 시간표, 좋아요의 활성 행 SELECT 정책을 확인했습니다. 활성 행 조건만으로 모든 컬럼이 안전하게 공개된다는 뜻은 아니므로 컬럼 민감도 검토가 필요합니다.
- 남은 검증: 푸시/사용자명 제한 HTTP 테스트(429/Retry-After 포함), Storage 교차 계정 거부 테스트, 공개 RLS 컬럼 전체 검토, SECURITY DEFINER 권한/호출부 전체 검토, delete-account 및 나머지 Edge Function 점검, Expo 프로덕션 빌드 및 가입/로그인/커뮤니티 회귀 테스트, 최종 Security Advisor 재실행.
- 이 읽기 전용 확인에서는 운영 DB 변경을 하지 않았습니다. 기기 빌드나 실제 사용자 간 교차 계정 테스트도 수행하지 않았습니다.

## 2026-12-30 — 6단계: Edge Function 및 공개 컬럼 후속 점검

### 운영 Edge Function 목록
- 활성 Edge Function 12개를 확인했습니다. 모두 `verify_jwt=false`였으나, 그 자체가 취약점은 아닙니다. 각 함수가 자체 인증을 하거나 의도적으로 공개돼 있어야 합니다.
- `delete-account`: POST와 Bearer 토큰을 요구하고 `auth.getUser()`로 검증합니다. 검증된 사용자 ID 범위에서 비공개 사업자 서류/커뮤니티 사진/아바타 및 사용자 소유 공지/소유권을 정리한 뒤 Auth 계정을 마지막에 삭제합니다. 재시도 안전성을 고려한 구조입니다. 새 발견: Content-Length 또는 바이트 상한 없이 `req.json()`으로 본문을 파싱합니다. 파싱 전 작은 크기 제한을 추가해야 하며 당시 운영 변경은 하지 않았습니다.
- `submit-studio-registration-report`: Turnstile 토큰을 요구하고 Siteverify로 서버 검증합니다. 원시 요청 본문 12,000자 제한 및 선택적 Bearer 토큰의 `auth.getUser()` 검증을 수행한 뒤 제보자 ID를 연결합니다. 해당 통제의 소스 검토는 통과했습니다.
- `security-alert`: 전용 공유 비밀값, 본문 8KB/메타데이터 4KB 상한, 식별자/지문/중복 제거 필드 검증 및 중복 이벤트 저장 방지를 적용합니다. 주요 서버 간 인증 게이트 소스 검토 통과.
- `username-availability`: 본문 1KB, 사용자명 3~24자, HMAC 클라이언트 지문, 서버 전용 service_role 제한 RPC, 분당 20회/시간당 120회 제한, Retry-After를 포함한 429 응답을 사용합니다. 제한 SQL RPC는 `auth.role() = service_role`을 요구합니다. 실제 HTTP 429 테스트는 남아 있습니다.
- `username-login`: 본문 4KB, 사용자명/비밀번호 검증, 서버 전용 HMAC-IP 제한(분당 8회/시간당 40회), 일반화된 인증 오류와 보안 경보를 사용합니다. 소스 검토 통과, 실제 429 테스트는 남아 있습니다.
- `search-studios-kakao`: 검색어 2~80자, 최대 30개 결과, 서버 전용 HMAC-IP 제한(분당 15회/시간당 120회), 상위 API 7초 시간 제한, Kakao 좌표 전달 없음. 소스 검토 통과, 실제 429 테스트는 남아 있습니다.
- `neis-ballet-discovery`: `CRAWL_WORKER_SECRET`을 요구합니다. 서버 worker이므로 클라이언트 JWT는 필요하지 않습니다. `neis-ballet-kakao-verification`, `studio-discovery-worker`는 사용 중단/410 응답이며 활성 스케줄러가 호출하지 않는지 확인 후 제거해야 합니다.
- `send-push`: `PUSH_DISPATCH_SECRET`을 요구하며 요청 크기/수신자 상한은 이전에 배포했습니다. 동일한 수신자 상한 검사가 중복된 부분이 있어 정리 후보입니다. 부하/HTTP 테스트는 미실행입니다.
- `privacy-policy`는 읽기 전용 공개 리다이렉트입니다.

### 공개 컬럼 민감도 점검(일부 테이블)
- `user_profiles`는 RLS가 현재 사용자 행으로 제한됩니다. 공개 프로필 데이터는 공개 테이블 SELECT가 아니라 프로필 RPC로 제공합니다. 확인한 테이블 정책상 전화번호와 전화번호 인증 시각은 공개되지 않습니다.
- `studio_owner_applications`에는 사업자등록번호, 대표자명, 연락처, 서류 경로 및 인증 정보가 있으나 SELECT는 신청자 본인 또는 관리자만 가능합니다. 서류 버킷도 비공개입니다. 객체 단위 격리 테스트는 계속 필요합니다.
- 공개 학원/수업/쿠폰/공지/리뷰 테이블은 활성/공개 행을 노출합니다. SELECT 정책은 행만 필터링하며 컬럼을 제한하지는 않습니다. 샘플에는 게시자/작성자 ID 및 이미지 경로 등 운영 메타데이터가 포함돼 있어 실제 앱 쿼리에 필요한 컬럼인지 확인 후 권한 축소 여부를 판단해야 합니다. 컬럼 권한은 변경하지 않았습니다.
- 커뮤니티 게시물/댓글 작성자 ID는 차단/신고/프로필 연결 기능에 사용되므로 호출부 개편 없이 제거하지 않았습니다.

### Security Advisor 최신 스냅샷
- RLS 활성/정책 없음 테이블 14개(INFO): 현재 목록상 내부/비공개 테이블로 예상되지만 권한과 서버 접근 경로를 계속 확인합니다.
- public 스키마 확장 기능 2개(WARN): `pg_net`, `pg_trgm`. 의존성 검토 없이 스키마를 이동하지 않았습니다.
- anon 실행 가능 SECURITY DEFINER 함수 6개(WARN): 공개 프로필/집계/순위/사용자명/배지 RPC입니다. 현재 앱 흐름에 필요한 공개 API이므로 일괄 회수하지 않습니다. 호출 제한과 응답 최소화를 유지해야 합니다.
- authenticated 실행 가능 SECURITY DEFINER 함수 42개(WARN): 관리자 및 학원장 RPC가 포함됩니다. 관리자 함수는 앞선 점검에서 `is_balletmate_admin()` 검사를 확인했으며, 학원장/회원 함수 전체의 권한 검토는 계속 필요합니다.
- 유출 비밀번호 보호 경고는 사용자 결정에 따라 Pro 업그레이드까지 보류 상태입니다.

### 검증 한계
- 이 단계는 운영 소스/메타데이터 읽기와 읽기 전용 SQL만 수행했습니다. 계정 삭제나 인증 함수에 실제 HTTP 요청을 보내지 않았고 테스트 사용자/Storage 객체도 만들지 않았습니다.
- 앱/기기 빌드, 실제 계정 간 Storage 테스트, 푸시 부하 테스트, HTTP 429 테스트는 수행하지 않았습니다. 이 단계에서 운영 DB/함수 변경도 하지 않았습니다.

## 2026-12-31 — 회원가입 필수 동의 서버 이력 및 로그인 경로 강제
- 기존 구현은 `auth.user_metadata`의 약관 버전/동의 시각/만 14세 값을 읽어 동의 여부를 판단했습니다. Supabase user_metadata는 사용자가 수정할 수 있으므로 서버 동의 이력의 권위 있는 근거로 사용하지 않도록 변경했습니다.
- Supabase DB migration `20261231034805_add_server_verified_signup_consent`로 `public.signup_consent_acceptances`를 만들었습니다. 사용자 UID, 이용약관 버전, 개인정보 처리방침 버전, 만 14세 확인, 서버 기본값으로 생성되는 accepted_at/created_at을 보관하고 버전 조합별 중복을 막습니다.
- `20261231035031_harden_signup_consent_insert_policy`에서 INSERT를 본인 UID + 현재 버전 + 만 14세 확인으로 제한하는 RLS 정책을 추가했습니다. 클라이언트는 accepted_at/created_at을 지정할 수 없고 UPDATE/DELETE 권한도 없습니다. SELECT는 본인 행만 허용합니다.
- `record_signup_consent`는 SECURITY INVOKER입니다. 인증 사용자만 실행할 수 있고 auth.uid()와 현재 버전을 검증한 뒤 RLS를 통과해 기록합니다. SECURITY DEFINER 권한은 추가하지 않았습니다.
- `lib/pending-consent.ts`는 서버 이력을 조회하고 RPC로 기록하도록 변경했습니다. 임시 복귀 정보 저장 실패를 성공으로 무시하지 않으며, 앱 재실행 때 서버 기록을 다시 확인하므로 로컬 저장 실패가 동의 우회로 이어지지 않습니다.
- `app/auth/callback.tsx`: Google·Kakao 및 이메일 인증 콜백에서 서버 기록을 확인합니다. 이메일 가입은 인증 전 동의 버전을 전달받은 경우에만 서버 RPC가 현재 버전을 다시 검증해 기록합니다. 동의 기록이 없는 관리자 포함 모든 계정은 동의 화면으로 이동합니다.
- `app/account.tsx`: 이메일/아이디 비밀번호 로그인 및 복귀 목적 화면 이동 전에 서버 동의 기록을 확인합니다.
- `app/_layout.tsx`: 앱 재실행 시 서버 기록을 확인하고, 미동의 상태에서 푸시 알림으로 다른 화면에 진입하지 못하도록 했습니다.
- `app/signup-consent.tsx`: 로그인 후 동의 완료 시 user_metadata 갱신 대신 서버 RPC를 호출합니다. 이메일 가입 전 동의는 가입 흐름에 전달하되 인증 후 서버 이력으로 확정합니다.
- 검증: 실제 DB에서 테이블 RLS 활성화, anon SELECT 차단, authenticated 본인 SELECT 허용, 직접 테이블 INSERT 권한 제한, anon RPC 실행 차단, authenticated RPC 실행 허용을 확인했습니다. 테스트 UID로 RPC 기록/본인 행 조회를 트랜잭션 안에서 확인한 뒤 ROLLBACK했고 사후 테스트 잔여 행 0건을 확인했습니다. 클라이언트가 accepted_at/created_at을 지정할 수 없고 함수가 SECURITY INVOKER임을 확인했습니다.
- Security Advisor에서 신규 함수가 SECURITY DEFINER 경고에 포함되지 않는 것을 확인했습니다. 기존 authenticated SECURITY DEFINER 경고 수는 42건입니다.
- Android standalone APK 워크플로는 push 트리거 조건상 건너뛰어졌으며 새 APK/실기기 테스트는 수행하지 않았습니다. TypeScript 검증 결과는 별도 확인합니다.

## 2026-12-31 — 동의 흐름 장애 처리 보강
- 계정 로그인 및 복귀 경로에서 서버 동의 조회 실패를 '미동의'로 처리해 동의 화면으로 보내던 동작을 수정했습니다. 조회 실패 시 안내를 표시하고 기존 동의 여부를 임의로 변경하지 않습니다.
- OAuth 콜백에서 동의 조회 또는 이메일 동의 이력 이전 RPC가 실패하면 미동의로 단정하지 않고 오류 화면을 표시하도록 변경했습니다.
- OAuth 콜백의 세션 교환·프로필/관리자 조회 등 비동기 예외가 처리되지 않아 로딩 화면에 남을 수 있는 경로에 최종 예외 처리를 추가했습니다.
- 앱 시작 시 동의 조회 실패를 미동의로 오인해 동의 화면으로 이동시키지 않도록 분리했습니다. 서버 조회 실패 시 해당 시점에는 자동 이동하지 않으며, 다음 화면 진입/재실행에서 재확인합니다.
- 필수 동의 거부 시 푸시 토큰 정리는 부가 작업으로 취급합니다. 토큰 정리가 실패해도 로컬 로그아웃은 진행하도록 변경했습니다.
- 변경은 GitHub main에 반영했습니다. CI 및 정적 검사 결과는 별도 기록하며, 실제 OAuth 제공자·네트워크 단절·강제 종료 기기 테스트는 아직 수행하지 않았습니다.
- 만 14세 이상은 현재 사용자 자기확인 방식입니다. 이는 실제 연령 인증이나 보호자 동의 절차를 대체하지 않습니다.
- GitHub Actions TypeScript 검증 실행 52897650380: 통과. npm install, `npx tsc --noEmit`, Kakao 검색 데이터 경계 검사, React Native raw text 검사, Expo Doctor, Supabase Edge Function Deno 타입 검사가 모두 성공했습니다. Android APK 작업은 main push 조건으로 건너뛰어졌으며 APK/실기기 테스트를 의미하지 않습니다.

## 2026-12-31 — 수업 필터·검색 캐시 안정성 보강
- `lib/class-search.ts`: 수업 필터가 활성 수업을 단일 `.limit(1000)`으로 읽던 문제를 확인했습니다. 1,000건 단위 `.range()` 페이지 조회로 변경해 마지막 페이지가 1,000건 미만일 때까지 전체 데이터를 수집합니다.
- 수업 필터 캐시와 진행 중 조회를 명시적으로 무효화하는 `invalidateClassSearchCache()`를 추가했습니다. 무효화 이전에 시작된 조회는 결과를 캐시에 저장하지 않고 새 조회를 기다리도록 처리했습니다.
- `app/studio-manager.tsx`: 수업 등록, 일괄 등록, 삭제, 선택 삭제, 활성 상태 변경 후 기존 학원 수업 캐시와 필터/수업명 검색 캐시를 함께 무효화하도록 연결했습니다.
- 수업명 검색 캐시는 100개 항목으로 제한하고 2분 만료 항목을 정리합니다. 수업 변경 시 검색 캐시와 진행 중 검색 참조도 무효화합니다. 기존 60초 20회 요청 제한은 유지했습니다.
- 변경 커밋: `03e8ed9c7e8a9ee05dcac448345590dc0fcd1934`, `67da5a16a6cfa085ab7b1a873090e73e6fbd972f`, `0a324853191c5f7ca8dad7d4e7e80aa06062f665`.
- 당시 GitHub Actions 실행 결과는 확인되지 않았습니다. 실제 1,000건 초과 페이지네이션, 수업 변경 직후 검색 반영, 동시 요청 및 기기 성능 테스트는 미완료입니다.

---

## 이전 기록(한글 원문)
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


 
## 2026-12-31 — 광고·푸시 대기열·Supabase API 키·회원 탈퇴 안정성 개선

- 광고 환경을 분리했습니다. development/preview APK는 Google 테스트 광고를 사용하고 production AAB만 실제 AdMob 광고 단위를 사용합니다. Standalone APK GitHub 빌드에서도 테스트 광고 환경변수를 강제합니다. 실제 광고 노출 및 AdMob 계정/앱 승인 상태는 새 production AAB의 실기기 검증이 필요합니다.
- 푸시 발송은 DB 대기열 방식으로 전환했습니다. `push_dispatch_jobs`에 작업을 저장하고 1분 cron 작업이 `process-push-queue` Edge Function을 호출합니다. 작업별 멱등성 키, 사용자별 알림 중복 방지, 기기 토큰별 발송 상태, 최대 5회 지수형 재시도 및 최종 실패 상태를 추가했습니다.
- 기존 수신자 최대 2,000명 제한은 유지했습니다. 수신자·환경설정·토큰·알림 조회는 1,000건 페이지 단위로 읽도록 변경했습니다. 대량 부하 검증 전에는 수신자 제한을 늘리지 않습니다.
- 운영 DB에 `push_dispatch_queue.sql` 적용을 완료했고, `process-push-queue` v2 및 `send-push` v155를 배포했습니다. cron job 23이 Edge Function을 HTTP 200으로 호출하는 것을 로그에서 확인했습니다.
- DB 큐의 claim/재시도 경로는 테스트 작업을 생성해 검증한 뒤 삭제했습니다. 별도로 빈 수신자 테스트 작업을 대기열에 넣어 cron → worker → send-push → completed까지 완료되는 것을 확인했습니다. 실제 사용자에게 푸시를 발송하지 않았습니다.
- Supabase API 키 무중단 호환 계층을 추가했습니다. Edge Function 7개가 신규 `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS`를 우선 사용하고 레거시 환경변수로 fallback합니다. 앱도 신규 Publishable Key 환경변수를 우선 사용합니다. 실제 신규 Secret Key 환경변수의 존재 여부는 도구에서 확인할 수 없어 레거시 키는 폐기하지 않았습니다.
- IP 제한 해시가 API 키 교체 시 초기화되지 않도록 `RATE_LIMIT_HASH_SECRET` 우선 사용을 추가했습니다. 레거시 서비스 키 제거 전 이 환경변수를 고정 등록해야 합니다.
- 회원 탈퇴 Edge Function v118은 신규 API 키 호환을 적용했습니다. 기존 순서(사업자 서류·커뮤니티 사진·프로필 사진 삭제 → 작성 공지 정리 → 학원 관리자 권한 회수 → Auth 계정 삭제)를 유지하고 CI 불변 조건 테스트를 추가했습니다.
- GitHub Actions 정적 검사에서 TypeScript, Edge Function Deno 검사, 광고/푸시/회원 탈퇴/API 키 불변 조건 검사가 통과했습니다. 실제 회원 탈퇴 HTTP 통합 테스트는 테스트 계정과 인증 세션이 필요하므로 수행하지 않았습니다.
- 잔여 검증: 실제 수신자 2,001명 제한 경계, Expo 부분 실패 및 재시도, 다중 기기·만료 토큰, 중복 요청, 신규 Secret Key 환경변수 확인, 실제 회원 탈퇴 테스트, production AAB 실기기 광고 노출.
