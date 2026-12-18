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
  /** 구분선·카드 테두리 */
  line: "#EAE7F0",
  /** 화면 배경 */
  bg: "#FAF9FC",
  /** 카드·시트 배경 */
  surface: "#FFFFFF",
} as const;

export type PaletteKey = keyof typeof palette;
