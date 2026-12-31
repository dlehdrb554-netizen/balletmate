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
- [x] Expo SDK 58 / React Native 0.88.2 / New Architecture 업그레이드 반영
- [ ] 최종 APK/AAB 병합 설정에서 targetSdkVersion 36 이상 확인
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


## 배너 광고(AdMob) — Android 구현 및 출시 점검

### 현재 구현

- [x] Android AdMob App ID: `ca-app-pub-3260761655971004~8643132412` (광고 단위와 같은 게시자 번호. AdMob에서 Android 앱의 ID인지 확인 필요)
- [x] Android Banner Ad Unit ID: `ca-app-pub-3260761655971004/7800824030`
- [x] `react-native-google-mobile-ads@17.6.1` 설치 및 Expo config plugin 연결
- [x] UMP 동의 확인 후에만 Mobile Ads SDK 초기화 및 광고 요청
- [x] 광고 동의 변경 메뉴가 필요한 지역(UMP `privacyOptionsRequirementStatus`)이면 설정 화면에 "광고 개인정보 설정" 표시. 실제 표시는 AdMob의 개인정보 메시지 설정과 테스트 지역 기기로 확인 필요
- [x] `delayAppMeasurementInit: true` 적용으로 동의 전 앱 측정 지연
- [x] R8 최적화에서 UMP Consent SDK 클래스를 보존하는 ProGuard 규칙 추가
- [x] 배너는 Android 지도 화면에만 표시. 학원 목록 바텀시트가 확장되면 시트 아래로 가려지며, 즐겨찾기 등 다른 화면에서는 노출하지 않음.
- [x] 배너는 절대 위치 오버레이로 배치해 지도 WebView 크기나 마운트 상태를 변경하지 않음. 광고 로드 때문에 지도 카메라/검색 상태를 초기화하지 않음.
- [x] 개발·미리보기 기본 광고 ID는 Google 공식 테스트 배너(`TestIds.ADAPTIVE_BANNER`). 실광고 단위는 `EXPO_PUBLIC_ADMOB_TEST_MODE=false`를 명시한 경우에만 사용함. 비공개 테스트 동안은 `eas.json`의 production 프로필도 `true`(시험용 광고)로 둠.
- [ ] 정식 공개용 빌드 직전에 `eas.json` production 프로필의 `EXPO_PUBLIC_ADMOB_TEST_MODE`를 `false`로 바꿔 실광고로 전환.
- [x] `EXPO_PUBLIC_ADMOB_TEST_DEVICE_ID`가 설정되면 SDK 초기화 전에 테스트 기기 목록에 반영.
- [ ] Android release APK 빌드 및 에뮬레이터 실행 스모크 테스트 완료
- [ ] 실제 Android 기기에서 테스트 배너 노출·레이아웃·화면 전환 검증

### Android 기술 기준

- Expo SDK 58 / React Native 0.88.2 / React 19.3 / New Architecture.
- Reanimated 4.7.1 / Worklets 0.13.3 / Gesture Handler 3.5.1 / Bottom Sheet 5.2.14.
- React Native Firebase 26.4.2 (Expo SDK58 Android Kotlin 도구체인 호환).
- iOS App ID는 제공되지 않았고 iOS는 현재 개발 범위에서 제외. iOS 빌드는 수행하지 않는다.

### 개인정보·Play Console 출시 전 필수 작업

- [ ] 개인정보처리방침에 Google Mobile Ads SDK 데이터 처리 항목 추가. SDK가 처리할 수 있는 IP 주소, 광고/앱 상호작용, 진단 정보, 기기/광고 식별자 및 수신처를 실제 SDK 데이터 공개 기준에 맞춰 반영.
- [ ] Play Console에서 광고 포함 여부를 '예'로 선언하고 스토어 광고 포함 표시 확인.
- [ ] Play Console Data safety를 최종 출시 빌드와 SDK 데이터 공개 항목에 맞춰 갱신.
- [ ] AdMob에서 UMP 개인정보 보호 메시지 및 적용 지역 설정 확인.
- [ ] EEA 테스트가 필요한 경우 AdMob UMP 테스트 기기/테스트 지역 설정으로 동의 화면 확인.
- [ ] 실제 광고 단위 테스트 전 기기를 AdMob 콘솔의 테스트 기기로 등록하거나 SDK 테스트 기기 ID를 설정. 테스트 모드 해제 상태에서 실제 광고를 클릭하지 않는다.
- [ ] 실광고 사용 전까지 테스트 모드를 기본값으로 유지. 테스트 모드를 해제할 때는 등록된 테스트 기기에서 먼저 검증.

### 광고 기능 회귀 테스트

- [ ] 지도 화면 진입 후 테스트 배너 표시 및 로드 실패 시 앱 크래시가 없는지 확인.
- [ ] 지도 드래그·줌·마커 선택·현재 위치 버튼이 광고 영역과 충돌하지 않는지 확인.
- [ ] 학원 목록 바텀시트 확장/축소 중 광고가 시트를 가리지 않고 지도 WebView가 재마운트되지 않는지 확인.
- [ ] 검색 오버레이, 학원 상세, 즐겨찾기, 커뮤니티, 마이페이지 이동 후 광고 노출 조건 확인.
- [ ] 광고 SDK 요청에 GPS 좌표, 현재 위치, 지도 viewport, Supabase 학원 검색 좌표를 전달하지 않는지 코드 검토.
- [ ] UMP 동의 불가/거부 상태에서는 광고 요청이 발생하지 않는지 확인.

> 현재 코드는 테스트 광고가 기본값이다. 실광고 노출·수익화 전환 및 Play Console 선언은 별도 검증 후 진행한다.
