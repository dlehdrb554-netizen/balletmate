/**
 * 새 비밀번호 정하기 (Figma "계정 — 비밀번호 찾기·재설정", 2026-12-18, node 150:2763 ④⑤).
 * 비밀번호 재설정 메일의 링크(balletmate://auth/reset-password?code=…)로 열린다.
 * 링크의 code를 세션으로 바꾼 뒤(PKCE) 새 비밀번호를 저장한다. 규칙은 가입과 같다.
 */
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { supabase } from "../../lib/supabase";
import { getUserErrorMessage } from "../../lib/error-utils";
import { palette } from "../../lib/tokens";
import ScreenHeader from "../../components/ScreenHeader";

const CHECK = require("../../assets/ui/check-done.png");
const RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: "8자 이상", test: v => v.length >= 8 },
  { label: "영문 대문자", test: v => /[A-Z]/.test(v) },
  { label: "영문 소문자", test: v => /[a-z]/.test(v) },
  { label: "숫자", test: v => /[0-9]/.test(v) },
  { label: "특수문자", test: v => /[^A-Za-z0-9]/.test(v) },
];

export default function ResetPassword() {
  const dark = useColorScheme() === "dark";
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string | string[]; error_description?: string | string[] }>();
  const c = {
    bg: dark ? "#17151D" : palette.surface, ink: dark ? "#F4F0FA" : palette.ink, muted: dark ? "#B9B9C2" : palette.muted,
    sub: dark ? "#9C97A8" : palette.sub, stroke: dark ? "#4A4652" : palette.stroke, err: dark ? "#FFB4AB" : "#C2413A",
    ok: dark ? "#8FE0B0" : "#18794E", okBg: dark ? "#214536" : "#E4F5EB",
  };
  const [stage, setStage] = useState<"checking" | "form" | "invalid" | "done">("checking");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    let active = true;
    const handle = async (code?: string, linkError?: string) => {
      if (handled.current || !active) return;
      if (!code && !linkError) return;
      handled.current = true;
      if (linkError || !supabase) { setStage("invalid"); return; }
      try {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code!);
        if (!active) return;
        setStage(exchangeError ? "invalid" : "form");
      } catch {
        if (active) setStage("invalid");
      }
    };
    const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
    void handle(first(params.code), first(params.error_description));
    const fromUrl = (url: string | null) => {
      if (!url) return;
      const q = Linking.parse(url).queryParams || {};
      void handle(typeof q.code === "string" ? q.code : undefined, typeof q.error_description === "string" ? q.error_description : undefined);
    };
    const sub = Linking.addEventListener("url", ({ url }) => fromUrl(url));
    Linking.getInitialURL().then(fromUrl).catch(() => {});
    // 링크 없이 열렸으면 잠시 뒤 '링크가 맞지 않아요'로
    const timer = setTimeout(() => { if (!handled.current && active) { handled.current = true; setStage("invalid"); } }, 4000);
    return () => { active = false; sub.remove(); clearTimeout(timer); };
  }, [params.code, params.error_description]);

  const allOk = RULES.every(r => r.test(next));
  const mismatch = confirm.length > 0 && confirm !== next;
  const canSave = allOk && confirm === next && !busy;

  const save = async () => {
    if (!canSave || !supabase) return;
    setBusy(true); setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: next });
      if (updateError) throw updateError;
      setStage("done");
    } catch (e: any) {
      const raw = String(e?.message || "");
      if (/different from the old|same/i.test(raw)) setError("지금 쓰는 비밀번호와 다르게 정해 주세요.");
      else setError(getUserErrorMessage(e, "비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally { setBusy(false); }
  };

  const field = (label: string, value: string, set: (v: string) => void, bad: boolean) => (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>{label}</Text>
      <TextInput value={value} onChangeText={v => { set(v); if (error) setError(null); }} secureTextEntry autoCapitalize="none" autoCorrect={false}
        textContentType="newPassword" autoComplete="password-new" maxLength={72} accessibilityLabel={label}
        style={{ height: 48, borderRadius: 12, borderWidth: bad ? 1.5 : 1, borderColor: bad ? c.err : value ? palette.brand : c.stroke, paddingHorizontal: 16, fontSize: 15, color: c.ink }} />
    </View>
  );
  const primary = (label: string, onPress: () => void, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand, opacity: disabled ? 0.4 : 1 }}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>{label}</Text>}
    </Pressable>
  );

  if (stage === "checking") return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 16 }}>
      <ActivityIndicator size="large" color={palette.brand} />
      <Text style={{ fontSize: 14, color: c.muted }}>링크를 확인하고 있어요</Text>
    </SafeAreaView>
  );

  if (stage === "invalid") return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="새 비밀번호" onBack={() => router.replace("/account")} />
      <View style={{ paddingHorizontal: 16, paddingTop: 56, gap: 24, alignItems: "center" }}>
        <View style={{ alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>링크를 쓸 수 없어요</Text>
          <Text style={{ fontSize: 14, lineHeight: 21, color: c.muted, textAlign: "center" }}>링크가 만료됐거나 이미 쓰였어요. 비밀번호 찾기를 요청한 폰에서 가장 최근 메일의 링크를 열어 주세요.</Text>
        </View>
        <View style={{ alignSelf: "stretch" }}>{primary("비밀번호 찾기 다시 하기", () => router.replace("/forgot-password"))}</View>
      </View>
    </SafeAreaView>
  );

  if (stage === "done") return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 96, gap: 24, alignItems: "center" }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.okBg }}>
          <Image source={CHECK} style={{ width: 24, height: 24, tintColor: c.ok }} />
        </View>
        <View style={{ alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>비밀번호를 바꿨어요</Text>
          <Text style={{ fontSize: 14, color: c.muted }}>새 비밀번호로 로그인된 상태예요.</Text>
        </View>
        <View style={{ alignSelf: "stretch" }}>{primary("시작하기", () => router.replace("/"))}</View>
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="새 비밀번호" onBack={() => router.replace("/account")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 28, paddingBottom: 120, gap: 24 }}>
          <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>새 비밀번호를 정해 주세요</Text>
          <View style={{ gap: 12 }}>
            {field("새 비밀번호", next, setNext, false)}
            <View style={{ gap: 6 }}>
              {RULES.map(rule => {
                const ok = rule.test(next);
                return (
                  <View key={rule.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ width: 12, fontSize: 13, fontWeight: "700", color: ok ? c.ok : c.sub }}>{ok ? "✓" : "·"}</Text>
                    <Text style={{ fontSize: 13, color: ok ? c.ok : c.sub }}>{rule.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            {field("새 비밀번호 확인", confirm, setConfirm, mismatch)}
            {mismatch && <Text style={{ fontSize: 12, color: c.err }}>비밀번호가 서로 달라요.</Text>}
          </View>
          {!!error && <Text style={{ fontSize: 13, color: c.err }}>{error}</Text>}
          {primary("비밀번호 바꾸기", () => { void save(); }, !canSave)}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
