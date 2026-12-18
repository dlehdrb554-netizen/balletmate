import React, {useMemo} from "react";
import {themeStyles} from "../lib/theme";
import { SafeAreaView, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme} from "react-native";
import { palette } from "../lib/tokens";
import { Ionicons } from "@expo/vector-icons";

export function ErrorBoundary({ retry }: { error: Error; retry: () => void }) {
 const isDark=useColorScheme()==="dark";
 const styles=useMemo(()=>createStyles(isDark),[isDark]);
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.icon}><Ionicons name="warning-outline" size={28} color={palette.brand}/></View>
        <Text style={styles.title}>화면을 불러오지 못했어요</Text>
        <Text style={styles.description}>일시적인 오류일 수 있어요. 다시 시도하거나 앱을 다시 실행해 주세요.</Text>
      </ScrollView>
      <View style={styles.footer}><Pressable onPress={retry} style={styles.button} accessibilityRole="button"><Text style={styles.buttonText}>다시 시도</Text></Pressable></View>
    </SafeAreaView>
  );
}

const createStyles=(dark:boolean)=>StyleSheet.create(themeStyles({
  safe: { flex: 1, backgroundColor: palette.surface },
  content: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 40, paddingBottom: 60 },
  icon: { width: 56, height: 56, borderRadius: 28, backgroundColor: palette.brandPale, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 16 },
  title: { fontSize: 19, fontWeight: "700", color: palette.ink, textAlign: "center" },
  description: { fontSize: 13, color: palette.muted, textAlign: "center", lineHeight: 20, marginTop: 12 },
  footer: { paddingHorizontal: 16, paddingBottom: 24 },
  button: { backgroundColor: palette.brand, borderRadius: 12, height: 48, alignItems: "center", justifyContent: "center" },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  detailsTitle: { fontSize: 12, fontWeight: "700", color: palette.ink, marginTop: 24, marginBottom: 8 },
  details: { fontSize: 11, color: palette.muted, backgroundColor: "#F1EEF5", padding: 12, borderRadius: 10 },
},dark));;
