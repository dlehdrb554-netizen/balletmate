/**
 * 비밀번호 찾기 (Figma "계정 — 비밀번호 찾기·재설정", 2026-12-18, node 150:2763 ②③).
 * 가입할 때 쓴 이메일로 재설정 링크를 보낸다. 가입 여부는 알려주지 않는다.
 * 링크는 balletmate://auth/reset-password 로 돌아온다 → app/auth/reset-password.tsx
 * (Supabase Auth › URL Configuration › Redirect URLs에 이 주소가 있어야 한다)
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";

const PASSWORD_RESET_REDIRECT = "balletmate://auth/reset-password";
const COOLDOWN = 60;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const dark = useColorScheme() === "dark";
  const router = useRouter();
  const c = {
    bg: dark ? "#17151D" : palette.surface, ink: dark ? "#F4F0FA" : palette.ink, muted: dark ? "#B9B9C2" : palette.muted,
    sub: dark ? "#9C97A8" : palette.sub, stroke: dark ? "#4A4652" : palette.stroke, card: dark ? "#29292F" : palette.surfaceMuted,
    pale: dark ? "#2A2340" : palette.brandPale, brandText: dark ? "#D8C6FF" : palette.brand, err: dark ? "#FFB4AB" : "#C2413A",
  };
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const trimmed = email.trim().toLowerCase();
  const valid = EMAIL.test(trimmed);

  const send = async (to: string) => {
    if (!supabase || busy) return;
    setBusy(true); setError(null);
    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(to, { redirectTo: PASSWORD_RESET_REDIRECT });
      // 가입 여부를 드러내지 않도록, 보내기 제한 외의 오류도 같은 '보냈어요' 화면으로 간다.
      if (sendError && /rate|seconds|too many/i.test(sendError.message || "")) throw sendError;
      setSentTo(to); setWait(COOLDOWN);
    } catch (e: any) {
      if (/rate|seconds|too many/i.test(String(e?.message || ""))) setError("잠시 후 다시 보내 주세요.");
      else setError(getUserErrorMessage(e, "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally { setBusy(false); }
  };

  const button = (label: string, onPress: () => void, disabled: boolean, kind: "primary" | "line" | "text" = "primary") => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: kind === "primary" ? palette.brand : "transparent", borderWidth: kind === "line" ? 1 : 0, borderColor: c.stroke, opacity: disabled && kind === "primary" ? 0.4 : 1 }}>
      {busy && kind !== "text" ? <ActivityIndicator color={kind === "primary" ? "#FFFFFF" : palette.brand} /> :
        <Text style={{ fontSize: kind === "text" ? 14 : 15, fontWeight: "700", color: kind === "primary" ? "#FFFFFF" : kind === "line" ? (disabled ? c.sub : c.ink) : c.muted }}>{label}</Text>}
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="비밀번호 찾기" onBack={() => router.back()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 28, paddingBottom: 120, gap: 24 }}>
          {sentTo ? <>
            <View style={{ alignItems: "center", gap: 24, paddingTop: 28 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.pale }}>
                <Ionicons name="mail-outline" size={24} color={c.brandText} />
              </View>
              <View style={{ alignItems: "center", gap: 8 }}>
                <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>메일을 보냈어요</Text>
                <Text style={{ fontSize: 14, fontWeight: "700", color: c.brandText }}>{sentTo}</Text>
                <Text style={{ fontSize: 14, lineHeight: 21, color: c.muted, textAlign: "center" }}>가입된 이메일이라면 비밀번호를 새로 정하는 링크가 도착해요. 메일이 안 보이면 스팸함도 확인해 주세요.</Text>
              </View>
            </View>
            {!!error && <Text style={{ fontSize: 13, color: c.err, textAlign: "center" }}>{error}</Text>}
            <View style={{ gap: 8 }}>
              {button(wait > 0 ? `다시 보내기 · ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}` : "다시 보내기", () => { void send(sentTo); }, wait > 0 || busy, "line")}
              {button("로그인으로 돌아가기", () => router.back(), false, "text")}
            </View>
          </> : <>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>가입할 때 쓴 이메일을 넣어 주세요</Text>
              <Text style={{ fontSize: 14, color: c.muted }}>비밀번호를 새로 정하는 링크를 보내드려요.</Text>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>이메일</Text>
              <TextInput value={email} onChangeText={v => { setEmail(v); if (error) setError(null); }} placeholder="example@email.com" placeholderTextColor={c.sub}
                keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" maxLength={254}
                returnKeyType="send" onSubmitEditing={() => { if (valid) void send(trimmed); }}
                style={{ height: 48, borderRadius: 12, borderWidth: 1, borderColor: trimmed ? palette.brand : c.stroke, paddingHorizontal: 16, fontSize: 15, color: c.ink }} />
              {!!error && <Text style={{ fontSize: 12, color: c.err }}>{error}</Text>}
            </View>
            {button("링크 보내기", () => { void send(trimmed); }, !valid || busy)}
            <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: c.card, gap: 4 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>구글·카카오로 가입하셨나요?</Text>
              <Text style={{ fontSize: 12, lineHeight: 18, color: c.muted }}>비밀번호 없이 가입한 계정이에요. 로그인 화면에서 구글·카카오로 로그인해 주세요.</Text>
            </View>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
