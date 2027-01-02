import { Platform } from "react-native";

/** Height of the floating pill tab bar (Figma: 메인 / Frame 9). */
export const FLOATING_NAV_HEIGHT = 57;
/** Horizontal margin of the floating tab bar. */
export const FLOATING_NAV_SIDE = 16;

/** Distance from the bottom edge of the screen to the floating tab bar. */
export const floatingNavBottom = (insetBottom: number) =>
  Math.max(insetBottom, Platform.OS === "android" ? 24 : 0) + 8;

/** Top edge of the floating tab bar, measured from the screen bottom. */
export const floatingNavTop = (insetBottom: number) => floatingNavBottom(insetBottom) + FLOATING_NAV_HEIGHT;

/** Space overlays and the last item of a scrolling screen must leave free above the screen bottom. */
export const floatingNavClearance = (insetBottom: number) =>
  floatingNavTop(insetBottom) + 16;

/** Handle + title row of the map sheet. Text rows grow with the phone's font size. */
export const mapSheetHeaderHeight = (fontScale: number) => 52 + Math.ceil(22 * Math.max(1, fontScale));

/** Lowest step of the map sheet: the whole header stays clear above the floating tab bar. */
export const mapSheetCollapsedHeight = (insetBottom: number, fontScale: number) =>
  floatingNavTop(insetBottom) + 8 + mapSheetHeaderHeight(fontScale);

/** Visible part of a picked studio at the lowest step before it is measured: handle, name and address on one line each. */
export const studioPeekEstimate = (fontScale: number) => 32 + 4 + Math.ceil(30 * fontScale) + 4 + Math.ceil(20 * fontScale);

/** Lowest step while a studio is picked: the peek plus a small gap above the floating tab bar. */
export const studioCollapsedHeight = (insetBottom: number, peekHeight: number) => floatingNavTop(insetBottom) + 16 + peekHeight;

/** Snap points of the map sheet: lowest / half of the map area / everything below the status bar. */
export const mapSheetSnapPoints = (collapsed: number, mapHeight: number): (number | string)[] => [
  collapsed,
  // With very large text the lowest step can pass half the map; the middle step always stays above it.
  mapHeight > 0 ? Math.max(Math.round(mapHeight * 0.5), collapsed + 96) : "50%",
  "100%",
];
