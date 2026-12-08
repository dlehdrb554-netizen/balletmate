# 디자인 변경 이력 · 롤백 방법

디자인 변경은 브랜치 → PR → **merge commit**(squash 없이) 방식으로 `main`에 합칩니다. 그래서 커밋 하나하나가 `main` 히스토리에 그대로 남고, 합치기 전후 상태를 `backup/` 브랜치로 남겨 둡니다. 이 브랜치들은 지우지 마세요.

## 2026-12-08 · 지도 핀 정리 (브랜치 `design/map-pins`)

- 기준 시안: Figma `mian` › "핀 · 학원 목록 시안" 섹션 › `Pin / 최종`, `Pin / 묶음 (클러스터)`, `Pin / 내 위치`
- 핀: 평소엔 보라 점(`#7A5CF8`), 선택하면 물방울 핀(28×34). 이름 라벨은 표시하지 않음
  - 저장한 학원: 하트 점 / 1회 쿠폰·진행 중 이벤트: 노란 점 배지(`#FFE100`) / 비교 중: 흰 원 + 비교 순번(1~3)
  - 우선순위: 선택 > 비교 > 저장 > 프로모션 > 기본
- 묶음: 화면에서 36px 안에 모인 핀을 숫자 원으로 묶음(9개 이하 / 10~49 / 50 이상 세 크기). 누르면 두 단계 확대. 지도 레벨 3 이하(많이 확대)에서는 묶지 않음. 선택·비교 중인 핀은 묶지 않음
  - 카카오 `MarkerClusterer`는 쓰지 않음(검색 결과 핀이 지도를 움직이기 전까지 안 보이던 문제). 핀은 그대로 `Marker.setMap(map)`으로 그리고 묶음만 `CustomOverlay`로 띄움
- 내 위치: 주황 점(`#FF7A45`) + 반투명 원
- 이벤트 학원 목록은 이제 지도를 열 때 한 번 불러옴(전에는 이벤트 필터를 켰을 때만)
- 수정 파일: `components/KakaoMap.tsx`, `app/explore.tsx`

## 2026-11-30 · 검색창 글자 잘림, 하단 탭 배경 보정 (PR #8)

- 검색창: 안드로이드에서 한글 위아래가 잘리던 문제 수정(줄 높이 지정)
- 하단 탭(지도 홈): 배경 불투명도 60% → 90%, 얇은 테두리 추가. 네이티브 블러 없이 Figma의 유리 느낌에 가깝게 보정
- 롤백: PR #8 페이지의 **Revert** 버튼, 또는 `git revert -m 1 <PR #8 merge commit>`

## 2026-11-30 · 메인 지도 화면 리디자인 (PR #7)

- 기준 시안: Figma "제목 없음" › `mian` › Frame 1 (5:25), 필터 칩 (8:135), 아이콘 Component 9
- 브랜치: `design/main-screen-redesign`
- 롤백 기준 브랜치
  - `backup/pre-main-redesign` — 합치기 **직전** `main` (dd8b287)
  - `backup/main-redesign-v1` — 합친 **직후** `main` (PR #7 merge commit)

### 바뀐 내용

| 영역 | 변경 |
| --- | --- |
| 헤더 | Balletmate 워드마크 + 메뉴. 알림/설정/마이 버튼 제거, 알림은 메뉴 배지(보라 점)와 드로어 "알림함"으로 이동 |
| 검색바 | 라운드 pill, 문구 "학원명, 지역, 수업명을 검색해보세요" |
| 칩 줄 | `필터` + 항목 칩(연령·레벨·수업 유형·요일·시간대·수업 길이·거리·프로모션). 어느 칩이든 전체 필터 창을 열고 해당 항목으로 이동 |
| 필터 창 | 상단 항목 탭, 용어 변경: 수준→레벨, 대상→연령, 혜택→프로모션(1회 쿠폰·이벤트) |
| 이벤트 | 프로모션 › 이벤트 필터(진행 중인 할인·혜택), 학원 상세 "진행 중인 이벤트", 비교 화면 1회 쿠폰/이벤트 분리 |
| 지도 | "현 지도에서 검색" 버튼, 원형 현재 위치 버튼 |
| 하단 탭 | 플로팅 pill(홈·저장·비교·커뮤니티·마이), active 아이콘, 비교 개수 배지 보라색 |
| 색 | 메인 화면 브랜드 보라 `#653BB7` → `#7A5CF8` (다른 화면은 아직 기존 색) |
| 아이콘 | `assets/ui/svg/` 원본 SVG + `assets/ui/` PNG(@3x) |

## 롤백하는 법

### 1. 권장: 되돌리는 커밋 만들기 (히스토리 유지)

리디자인 전체를 취소하는 커밋을 새로 쌓습니다. 기존 기록은 지워지지 않아서 나중에 다시 살릴 수도 있습니다.

```sh
git checkout main && git pull
git revert -m 1 origin/backup/main-redesign-v1   # PR #7 merge commit을 되돌림
git push
```

GitHub에서는 PR #7 페이지 하단의 **Revert** 버튼으로 같은 작업을 PR로 만들 수 있습니다.

일부만 되돌리려면 `git log --oneline origin/backup/pre-main-redesign..origin/backup/main-redesign-v1`로 커밋을 확인하고 해당 커밋만 `git revert <커밋>` 합니다.

### 2. 특정 시점 화면만 확인하기

```sh
git fetch origin
git checkout origin/backup/pre-main-redesign   # 리디자인 전
git checkout origin/backup/main-redesign-v1    # 리디자인 직후
git checkout main                # 최신으로 복귀
```

### 주의

`git reset --hard` + 강제 푸시(`push --force`)로 `main`을 되감는 방법은 히스토리를 지우므로 쓰지 않습니다.
