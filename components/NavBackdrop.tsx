import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { BlurTargetView, BlurView } from "expo-blur";
import { FLOATING_NAV_HEIGHT } from "../lib/layout";

/**
 * 떠 있는 하단 탭 막대의 흐림 배경.
 * Android 12 미만은 흐림 처리가 느려(expo-blur 문서) 쓰지 않고, 막대를 거의 불투명하게 둔다.
 */
export const navBlurSupported = Platform.OS !== "android" || Number(Platform.Version) >= 31;
// Android는 흐리게 비칠 대상을 직접 감싸 알려 줘야 한다.
const needsTarget = Platform.OS === "android" && navBlurSupported;
const target = React.createRef<React.ComponentRef<typeof View>>();

export function NavBlurTarget({ children }: { children: React.ReactNode }) {
  return needsTarget
    ? <BlurTargetView ref={target} style={styles.fill}>{children}</BlurTargetView>
    : <View style={styles.fill}>{children}</View>;
}

export function NavBackdrop({ dark }: { dark: boolean }) {
  if (!navBlurSupported) return null;
  return (
    <View pointerEvents="none" style={styles.clip}>
      <BlurView
        intensity={50}
        tint={dark ? "dark" : "light"}
        blurTarget={needsTarget ? target : undefined}
        blurMethod={needsTarget ? "dimezisBlurViewSdk31Plus" : undefined}
        style={StyleSheet.absoluteFill}
      />
      {/* 글자가 많은 화면 위에서도 탭 이름이 또렷하도록 옅은 색을 덮는다. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? "rgba(36,33,44,0.55)" : "rgba(255,255,255,0.6)" }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { ...StyleSheet.absoluteFill, borderRadius: FLOATING_NAV_HEIGHT / 2, overflow: "hidden" },
});
