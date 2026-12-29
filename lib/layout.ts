import { Platform } from "react-native";

/** Height of the floating pill tab bar (Figma: 메인 / Frame 9). */
export const FLOATING_NAV_HEIGHT = 57;
/** Horizontal margin of the floating tab bar. */
export const FLOATING_NAV_SIDE = 16;

/** Distance from the bottom edge of the screen to the floating tab bar. */
export const floatingNavBottom = (insetBottom: number) =>
  Math.max(insetBottom, Platform.OS === "android" ? 24 : 0) + 8;

/** Space map overlays (buttons, cards) must leave free above the screen bottom. */
export const floatingNavClearance = (insetBottom: number) =>
  floatingNavBottom(insetBottom) + FLOATING_NAV_HEIGHT + 16;

/** Handle + title row of the map sheet. Text rows grow with the phone's font size. */
export const mapSheetHeaderHeight = (fontScale: number) => 52 + Math.ceil(22 * Math.max(1, fontScale));

/** Lowest step of the map sheet: the whole header stays clear above the floating tab bar. */
export const mapSheetCollapsedHeight = (insetBottom: number, fontScale: number) =>
  floatingNavBottom(insetBottom) + FLOATING_NAV_HEIGHT + 8 + mapSheetHeaderHeight(fontScale);
