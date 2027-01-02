import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/tokens";

const VISIBLE_MS = 5000;

/** 학원을 비교에 담았을 때 뜨는 안내. 스스로 이동하지 않고, 버튼을 눌러야 비교 페이지로 간다. */
export default function CompareToast({ name, count, bottom, onGo, onClose }: {
  name: string; count: number; bottom: number; onGo: () => void; onClose: () => void;
}) {
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then(on => { if (active) setScreenReader(on); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    // 화면 읽기 기능을 쓰면 버튼을 찾을 시간이 필요하므로 저절로 닫지 않는다.
    if (screenReader) return;
    const timer = setTimeout(onClose, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [screenReader, onClose]);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <View style={styles.texts}>
          <Text numberOfLines={1} style={styles.title}>{name}</Text>
          <Text style={styles.sub}>비교에 담았어요 ({count}/3){"\n"}비교 페이지로 갈까요?</Text>
        </View>
        <Pressable onPress={onGo} accessibilityRole="button" style={styles.go}><Text style={styles.goText}>비교 페이지로 가기</Text></Pressable>
        <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="안내 닫기" style={styles.close}><Ionicons name="close" size={18} color="#D8D2E0" /></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, zIndex: 40, elevation: 40, alignItems: "center" },
  toast: {
    width: "100%", maxWidth: 480, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8,
    paddingLeft: 16, paddingRight: 40, paddingVertical: 12, borderRadius: 16, backgroundColor: "#2B2735",
  },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, gap: 2 },
  title: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#FFFFFF" },
  sub: { fontSize: 12, lineHeight: 18, color: "#D8D2E0" },
  go: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand },
  goText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  close: { position: "absolute", top: 8, right: 8, width: 28, height: 28, alignItems: "center", justifyContent: "center" },
});
