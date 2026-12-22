# Balletmate Google Play 출시 점검표

최종 업데이트: 2026-11-24

## 코드 반영 사항

- [x] 앱 내 회원 탈퇴 버튼 및 확인 절차
- [x] Supabase Edge Function 계정 삭제 처리
- [x] 외부 계정 삭제 요청 웹 페이지 (이메일 환경변수 설정 필요)
- [x] 커뮤니티 이용규칙 동의 강제 (게시글·댓글 등록 전)
- [x] 커뮤니티 게시글·댓글 신고
- [x] 사용자 차단 및 차단 사용자 콘텐츠 숨김
- [x] 관리자 커뮤니티 신고 검토·콘텐츠 삭제 화면
- [x] 앱 내 개인정보처리방침·이용약관 초안
- [x] 공개 개인정보처리방침 Edge Function 초안
- [x] 학원 정보 제보에 저작권/사진 삭제 요청 유형 추가
- [x] Android versionCode 1
- [x] Expo SDK 54 기본 Android target API 36 확인
- [x] GPS 주변 검색에서 Supabase로 지도 영역·검색 좌표를 전송하지 않고 전체 학원 목록을 단말기에서 필터링
- [x] 개인정보처리방침·위치기반서비스 약관을 단말기 로컬 검색 흐름과 일치하도록 수정

## Supabase에서 실행할 SQL

아래 순서로 Supabase SQL Editor에서 실행한다.

1. `supabase/account_deletion_setup.sql`
2. `supabase/community_safety.sql` (기존 `community.sql`, `admin_security.sql` 적용 이후)
3. `supabase/studio_photo_rights_report.sql` (기존 `studio_user_reports.sql` 적용 이후)

Edge Function 배포 workflow가 `delete-account`, `privacy-policy`를 배포한다. GitHub Actions의 Supabase 배포가 성공했는지 확인한다.

## Supabase Edge Function Secrets

- `ACCOUNT_DELETION_CONTACT_EMAIL`: 실제 개인정보/탈퇴 요청을 받을 이메일
- `PRIVACY_POLICY_OPERATOR_NAME`: 실제 운영자 또는 사업자 표기명
- `PRIVACY_POLICY_DATA_REGION`: Supabase 프로젝트의 실제 리전명

이 값이 설정되지 않으면 공개 페이지에 미완료 안내가 표시되므로 스토어 제출 전에 반드시 채운다.

## Play Console 수동 작업

- [ ] 공개 개인정보처리방침 URL 등록:
  `https://ykxvcqgdvifogahbbbwr.supabase.co/functions/v1/privacy-policy`
- [ ] 외부 계정 삭제 URL 등록:
  `https://ykxvcqgdvifogahbbbwr.supabase.co/functions/v1/delete-account`
- [ ] Data safety 양식 실제 데이터 흐름에 맞춰 제출
- [ ] 콘텐츠 등급 설문 작성
- [ ] 앱 액세스 지침 및 심사용 테스트 계정 제공 (로그인 기능 심사 시)
- [ ] 스토어 설명·아이콘·스크린샷·연락처 등록
- [ ] 새 앱은 Android API 36 이상 대상 빌드 사용
- [ ] AAB의 실제 targetSdkVersion이 36 이상인지 확인 (app.json의 기본 설정만으로 완료 처리하지 않음)
- [ ] Android App Bundle(AAB) 서명키 구성 및 업로드

## Data safety 작성 시 확인할 데이터 후보

실제 Play Console 응답은 배포된 앱과 Supabase 설정을 최종 확인한 뒤 작성한다.

- 계정 식별자, 프로필 표시명, OAuth 제공자 정보 및 제공되는 이메일
- 위치: 이용자가 위치 기능을 실행할 때 기기 위치를 확인하고, GPS 좌표 및 GPS 기반 지도 영역은 Supabase로 전송하지 않음. 주변 학원 기본 목록을 Supabase에서 내려받은 뒤 단말기에서 필터링함. 카카오 지도 타일 요청에는 현재 표시 영역이 전달될 수 있음.
- 사진: 사용자가 선택해 공개 학원 갤러리에 업로드한 사진
- 사용자 생성 콘텐츠: 커뮤니티 게시글·댓글·신고·차단 정보
- 원장 관리 신청 정보 및 사업자 확인 자료 (해당 기능/기존 데이터가 실제 활성화된 경우)

## 출시 전 실제 테스트

- [ ] 신규 Google/Kakao 가입, 재로그인, 로그아웃
- [ ] 일반 회원 탈퇴 후 재로그인 불가 및 계정 관련 데이터 삭제 확인
- [ ] 원장 권한 보유 계정 탈퇴 시 권한 해제·공개 학원 자료 유지 확인
- [ ] 커뮤니티 신고 접수, 차단/숨김, 관리자 신고 조회 및 콘텐츠 삭제
- [ ] 학원 저작권/사진 삭제 제보와 관리자 처리
- [ ] AAB 최종 병합 매니페스트에 ACCESS_BACKGROUND_LOCATION이 없는지 확인
- [ ] AAB 최종 병합 매니페스트의 ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION 확인
- [ ] ACCESS_FINE_LOCATION 사용 사유를 Play Console 선언에서 '주변 학원 검색(Search nearby)'로 설명하고, 대략적 위치만으로 충분한지 먼저 검증
- [ ] 정확한 위치가 필수인 경우에만 정밀 위치 선언 제출: 지도 현재 위치 이동·주변 학원 검색 화면을 짧은 영상으로 시연하고 앱 심사 안내 제공
- [ ] 위치 동의 안내가 OS 위치 권한 요청보다 먼저 표시되는지 확인
- [ ] 위치 권한 허용/거부 각각 지도 동작
- [ ] 사진 선택·업로드 및 갤러리 표시
- [ ] 지도·검색·학원 상세·가격·시간표·즐겨찾기 회귀 테스트
- [ ] 실제 기기에서 앱 실행·복귀·화면 전환 테스트
- [ ] 서명된 AAB 설치/업로드 테스트


## 배너 광고(AdMob) 사전 준비 — 2026-12-22

### 현재 결정

- 첫 광고 형식은 화면을 가리지 않는 고정형 배너만 검토한다. 전면 광고·보상형 광고·앱 실행 광고는 이번 범위에서 제외한다.
- 광고 네트워크는 Google AdMob을 우선 후보로 둔다. 실제 앱 ID와 배너 광고 단위 ID는 AdMob 계정 생성 후 발급받아 환경별로 관리한다.
- 광고 SDK에 앱의 GPS 좌표, 현재 위치, 지도 viewport 또는 Supabase 학원 검색 좌표를 전달하지 않는다. 위치 권한은 주변 학원 검색 기능에만 사용한다.
- 배너 위치는 지도 조작·학원 상세·하단 탭을 가리지 않도록 별도 UI 검토 후 결정한다. 공통 화면에 무조건 고정 삽입하지 않는다.

### 호환성 검토

- 현재 앱은 Expo SDK 54 / React Native 0.81.5 / `newArchEnabled: false`다.
- 현재 최신 `react-native-google-mobile-ads` v17 계열은 React Native 0.86 이상 및 New Architecture를 요구하므로 현재 앱에 그대로 설치하지 않는다.
- v16.4.0은 확인 가능한 이전 릴리스지만, 현재 프로젝트의 Expo config plugin·Android 빌드·기존 React Native Firebase 조합에서 실제 빌드 검증 전에는 채택 완료로 처리하지 않는다.
- SDK 추가 시 Expo Go가 아닌 EAS/개발 빌드가 필요하다. 테스트 광고로 먼저 검증하고 실 광고 ID는 검증 후 설정한다.

### 개인정보·Play Console

- Google Mobile Ads SDK는 IP 주소, 광고/앱 상호작용, 진단 정보, 기기/계정 식별자를 자동 수집·공유할 수 있다. IP 주소로 대략적 위치가 추정될 수 있으므로 개인정보처리방침과 Play Console Data safety 답변에 반영한다.
- 앱에서 수집한 GPS 권한 기반 위치를 광고 목적으로 재사용하지 않는다. 위치 권한을 광고만을 위해 요청해서는 안 된다.
- 광고 SDK를 실제 포함한 출시 빌드부터 Play Console의 광고 포함 여부를 '예'로 선언하고 스토어의 '광고 포함' 표시를 확인한다.
- 광고 SDK의 실제 버전과 기능을 확정한 뒤 개인정보처리방침, Data safety, SDK 데이터 공개 항목을 다시 대조한다.
- 광고 개인화/동의가 필요한 지역에 대비해 Google UMP 동의 흐름을 검토한다. 동의 처리 전 광고 요청을 시작하지 않도록 구현·검증한다.

### 진행 전제 / 미완료

- [ ] AdMob 계정 생성 및 Android 앱 등록
- [ ] Android AdMob App ID 및 Banner Ad Unit ID 발급
- [ ] SDK 버전 고정 및 Expo SDK 54 / RN 0.81.5 / Legacy Architecture 호환 빌드 검증
- [ ] 광고 배너 노출 위치와 화면별 예외(지도·바텀시트·커뮤니티 상세) 결정
- [ ] UMP 동의 처리 및 광고 SDK 초기화 순서 구현·테스트
- [ ] 광고 SDK 데이터 수집 내용을 개인정보처리방침에 반영
- [ ] Play Console 광고 포함 여부 및 Data safety 갱신
- [ ] 테스트 광고가 실제 기기에서 정상 표시되는지 확인

> 현재는 사전 검토만 완료했다. 광고 SDK, 광고 UI, 앱 권한은 아직 변경하지 않았다.
