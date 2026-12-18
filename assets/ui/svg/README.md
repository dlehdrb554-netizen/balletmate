# UI 아이콘 원본 (SVG)

Figma 파일 "제목 없음" › `mian` 페이지에서 내보낸 원본입니다. 앱은 `react-native-svg` 없이 동작하도록 **같은 이름의 PNG(@3x)** 를 `assets/ui/`에서 불러옵니다. 아이콘을 바꿀 때는 이 폴더의 SVG를 먼저 교체하고 PNG를 다시 만드세요.

| 파일 | Figma 출처 | 앱 표시 크기 | PNG 크기(@3x) |
| --- | --- | --- | --- |
| `wordmark.svg` | Frame 10 › Balletmate (11:607) | 95×14 | 285×42 |
| `menu.svg` | Component 9 · menu / default / none | 24 | 72 |
| `menu-badge.svg` | Component 9 · menu / default / badge | 24 | 72 |
| `search.svg` | Component 9 · search / default | 24 | 72 |
| `filter.svg` | Component 9 · filter / default | 14 | 42 |
| `filter-active.svg` | Component 9 · filter / active | 14 | 42 |
| `refresh.svg` | pinmap_search on (현 지도에서 검색) | 16 | 48 |
| `locate.svg` | pinmap (현재 위치) | 20 | 60 |
| `tab-home.svg` / `tab-home-active.svg` | Component 15 · 홈 / map active | 20 | 60 |
| `tab-saved.svg` / `tab-saved-active.svg` | 저장 / save active | 20 | 60 |
| `tab-compare.svg` | 비교 (active 없음) | 20 | 60 |
| `tab-community.svg` / `tab-community-active.svg` | 커뮤니티 / community active | 20 | 60 |
| `tab-my.svg` / `tab-my-active.svg` | 마이 / my active | 20 | 60 |
| `chevron-down.svg` / `chevron-down-active.svg` | 필터 칩 화살표 | 12 | 36 |
| `check-done.svg` | 학원 상세 — 오류 제보 창 · 보낸 뒤 (Checkmark 140:2588) | 24 | 72 |
| `bell.svg` | 메인 머리 — 알림 (☰ 대신, node 162:2975) | 24 | 72 |
| `settings.svg` | 메인 머리 — 설정 (☰ 대신, node 162:2979) | 24 | 72 |

## PNG 다시 만들기

PNG는 SVG를 **표시 크기의 3배**로 래스터화한 것입니다(위 표의 PNG 크기). 예: `rsvg-convert`

```sh
rsvg-convert -w 60 -h 60 assets/ui/svg/tab-my-active.svg -o assets/ui/tab-my-active.png
```

Figma에서 직접 내보낼 때는 해당 컴포넌트를 PNG 3x로 내보내면 같은 결과가 나옵니다. 색은 SVG 원본 색을 유지하고, 선택 상태·다크 모드 색은 앱 코드에서 `tintColor`로 입힙니다.
