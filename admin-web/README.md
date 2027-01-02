# 발레메이트 학원 관리자 웹

학원 원장, 관리자, 강사가 쓰는 웹입니다. 앱과 같은 Supabase를 쓰고, 앱 빌드와는 따로 동작합니다.

- `npm ci && npm run demo`: 이 컴퓨터 안의 시험용 DB로 엽니다. 실제 DB에는 닿지 않고, 끄면 입력한 내용이 지워집니다. 다른 사람으로 보려면 브라우저 콘솔에서 `localStorage.demo = 'ins'`(또는 `mgr`, `other`, `own`) 뒤 새로 고칩니다.
- `npm test`: 시험용 DB에 실제 마이그레이션을 적용해 권한, 저장, 동시 수정, 출석 횟수를 검사합니다.
- `npm run build`: 배포할 파일을 `dist/`에 만듭니다.

## 실제로 쓰기 전에 필요한 것

1. `supabase/migrations/20270103000000_studio_admin_web.sql`을 운영 DB에 적용
2. Supabase Auth의 Redirect URLs에 `https://admin.balletmate.kr` 추가
3. 빌드할 때 `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`(공개용 publishable 키만) 설정. 비밀 키는 넣지 않습니다.
4. 수강생과 출석 메뉴는 개인정보 안내를 고친 뒤 `VITE_STUDENTS=1`로 엽니다. 그전에는 보이지 않습니다.

## 구조

- `src/View.jsx`는 화면 모양, `src/Admin.jsx`는 값과 동작, `src/sync.js`는 화면과 DB 문서 변환, `src/backend.js`는 접속입니다.
- 새 표는 직접 읽거나 쓸 수 없고 `web_*` 함수로만 다룹니다.
- `mockup/`은 처음 시안이고 배포되지 않습니다.
