import React from "react";
import { Pressable, StyleSheet, Text, View, useColorScheme } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette, size, space } from "../lib/tokens";

/**
 * 서브 화면 공통 헤더 (UI 규칙 결정 4): 뒤로 아이콘 + 왼쪽 제목 17/800, 오른쪽에 글자 버튼 하나까지.
 * 제목 없이 쓰면 로그인·가입처럼 아래에 큰 제목을 두는 화면용.
 */
export default function ScreenHeader({ title, onBack, right, border = true }: {
  title?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  border?: boolean;
}) {
  const dark = useColorScheme() === "dark";
  const ink = dark ? "#F4F0FA" : palette.ink;
  return (
    <View style={[styles.bar, { backgroundColor: dark ? "#17151D" : palette.surface, borderBottomWidth: border ? 1 : 0, borderBottomColor: dark ? "#393342" : "#F0F0F0" }, !onBack && { paddingLeft: space.screenX }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button" accessibilityLabel="뒤로가기" style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={ink} />
        </Pressable>
      ) : null}
      <Text style={[styles.title, { color: ink }]} numberOfLines={1} accessibilityRole="header">{title || ""}</Text>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: size.header, flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 4, paddingRight: 8 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  right: { paddingHorizontal: 8, minHeight: 44, justifyContent: "center" },
});
