/**
 * 발레메이트 디자인 토큰 — 앱 전체 색은 여기서만 정한다.
 *
 * 기준: 2026-11~12 리뉴얼(메인 지도·학원 상세) Figma 시안.
 * 2026-12-18: 브랜드 보라를 #7A5CF8 → #6B4EE6로 한 단계 차분하게 (흰 글자 대비 4.45 → 5.44).
 * 컬러는 최종 확정 전이라, 바꿀 때는 이 파일의 값만 고치면 모든 화면에 반영된다.
 * 다크 모드는 lib/theme.ts의 themeStyles가 밝기 기준으로 자동 변환한다.
 */
export const palette = {
  /** 브랜드 보라: 주요 버튼, 선택 상태, 강조 글자 */
  brand: "#6B4EE6",
  /** 보라보다 한 톤 연한 글자: 선택된 칩 안의 개수 숫자 */
  brandSoft: "#9783ED",
  /** 연한 보라: 선택된 칩·태그 배경 */
  brandPale: "#F3EBFF",
  /** 다크 모드에서 보라 글자·아이콘 */
  brandOnDark: "#B99AFF",
  /** 기본 글자 */
  ink: "#252238",
  /** 보조 글자 */
  muted: "#625E70",
  /** 흐린 안내 글자: 날짜, 보조 설명, 빈 상태 안내 */
  sub: "#8F899B",
  /** 구분선·카드 테두리 (UI 규칙 결정 1) */
  line: "#ECE8F2",
  /** 누르는 것의 테두리: 입력창, 보조 버튼, 정보 태그 (UI 규칙 결정 1) */
  stroke: "#DCD6E6",
  /** 정보 카드 바탕 (UI 규칙 결정 5) */
  surfaceMuted: "#F7F5FA",
  /** 화면 배경 */
  bg: "#FAF9FC",
  /** 카드·시트 배경 */
  surface: "#FFFFFF",
} as const;

export type PaletteKey = keyof typeof palette;

/** 둥글기 — 버튼·입력창·카드 12, 작은 버튼·태그 8, 아래에서 올라오는 창 24, 칩 완전 둥글게 */
export const radius = { sm: 8, md: 12, sheet: 24, pill: 999 } as const;

/** 여백 — UI 규칙 "여백 · 줄 간격" (12/18 학원 상세 B' 기준) */
export const space = {
  screenX: 16,
  section: 28,
  sectionTitleGap: 16,
  card: 16,
  cardGap: 12,
  labelGap: 8,
} as const;

/** 컨트롤 크기 — 버튼·입력창 높이 48 (UI 규칙 결정 3), 헤더 54 */
export const size = { control: 48, header: 54 } as const;
