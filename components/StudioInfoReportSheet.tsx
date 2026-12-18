/**
 * 학원 정보 오류 제보 창 (Figma "학원 상세 — 오류 제보 창 · 리뷰 쓰기", 2026-12-18).
 * 저장: public.studio_user_reports (category는 DB에 정해진 6개 값, description 5~1000자).
 * 로그인 확인은 여는 쪽(explore.tsx openStudioInfoReport)에서 한다.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";

const CATEGORIES = [
  { label: "가격·시간표", value: "가격/시간표 오류" },
  { label: "주소", value: "주소 오류" },
  { label: "전화·홈페이지", value: "전화/홈페이지 오류" },
  { label: "사진", value: "사진 오류" },
  { label: "폐업·이전", value: "폐업/이전" },
  { label: "기타", value: "기타" },
] as const;
const MAX = 1000;
const CHECK = require("../assets/ui/check-done.png");

export default function StudioInfoReportSheet(props: { visible: boolean; studioId?: string | null; studioName?: string | null; isDark: boolean; onClose: () => void }) {
  const { visible, isDark } = props;
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (visible) { setCategory(null); setText(""); setBusy(false); setSent(false); setError(null); } }, [visible, props.studioId]);

  const c = {
    sheet: isDark ? "#1D1D22" : "#FFFFFF",
    ink: isDark ? "#F4F0FA" : palette.ink,
    muted: isDark ? "#B9B9C2" : palette.muted,
    sub: isDark ? "#9C97A8" : palette.sub,
    stroke: isDark ? "#4A4652" : palette.stroke,
    card: isDark ? "#29292F" : palette.surfaceMuted,
    pale: isDark ? "#2A2340" : palette.brandPale,
    brandText: isDark ? "#D8C6FF" : palette.brand,
    okBg: isDark ? "#214536" : "#E4F5EB",
    okFg: isDark ? "#8FE0B0" : "#18794E",
  };
  const trimmed = text.trim();
  const canSend = !!category && trimmed.length >= 5 && !busy;

  const submit = async () => {
    if (!canSend || !props.studioId) return;
    if (!supabase) { setError("지금은 보낼 수 없어요. 잠시 후 다시 시도해 주세요."); return; }
    setBusy(true); setError(null);
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) throw new Error("로그인이 필요해요. 다시 로그인해 주세요.");
      const { error: insertError } = await supabase.from("studio_user_reports").insert({ studio_id: props.studioId, reporter_id: userId, category, description: trimmed.slice(0, MAX) });
      if (insertError) throw insertError;
      setSent(true);
    } catch (e: any) {
      setError(getUserErrorMessage(e, "보내지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally { setBusy(false); }
  };

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand, opacity: disabled ? 0.4 : 1 }}>
      {busy && !sent ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>{label}</Text>}
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(37,34,56,0.45)" }} onPress={props.onClose} accessibilityRole="button" accessibilityLabel="닫기" />
        <View style={{ backgroundColor: c.sheet, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 16), gap: 16 }}>
          <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: c.stroke }} />
          {sent ? <>
            <View style={{ alignItems: "center", gap: 16 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.okBg }}>
                <Image source={CHECK} style={{ width: 24, height: 24, tintColor: c.okFg }} accessibilityIgnoresInvertColors />
              </View>
              <View style={{ alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>보내 주셔서 고마워요</Text>
                <Text style={{ fontSize: 13, color: c.muted }}>확인한 뒤 학원 정보에 반영할게요.</Text>
              </View>
            </View>
            {button("확인", props.onClose)}
          </> : <>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>정보가 달라요</Text>
                {!!props.studioName && <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>{props.studioName}</Text>}
              </View>
              <Pressable onPress={props.onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="닫기" style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
                <Ionicons name="close" size={18} color={c.muted} />
              </Pressable>
            </View>
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>무엇이 다른가요?</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, rowGap: 8 }}>
                {CATEGORIES.map(item => {
                  const on = category === item.value;
                  return (
                    <Pressable key={item.value} onPress={() => setCategory(item.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
                      style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", borderWidth: 1, borderColor: on ? palette.brand : c.stroke, backgroundColor: on ? c.pale : "transparent" }}>
                      <Text style={{ fontSize: 13, fontWeight: on ? "700" : "500", color: on ? c.brandText : c.muted }}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>자세히 알려주세요</Text>
              <View style={{ gap: 6 }}>
                <TextInput value={text} onChangeText={value => setText(value.slice(0, MAX))} multiline maxLength={MAX} textAlignVertical="top"
                  placeholder="예) 화요일 저녁반이 12월부터 없어졌어요." placeholderTextColor={c.sub}
                  style={{ minHeight: 112, maxHeight: 180, borderRadius: 12, borderWidth: 1, borderColor: trimmed ? palette.brand : c.stroke, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 15, lineHeight: 22, color: c.ink }} />
                <Text style={{ alignSelf: "flex-end", fontSize: 12, color: c.sub }}>{text.length} / {MAX}</Text>
              </View>
            </View>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: c.card }}>
              <Text style={{ fontSize: 12, lineHeight: 18, color: c.muted }}>운영팀이 확인한 뒤 학원 정보에 반영해요. 연락처 같은 개인정보는 적지 말아 주세요.</Text>
            </View>
            {!!error && <Text style={{ fontSize: 13, color: isDark ? "#FFB4AB" : "#C2413A" }}>{error}</Text>}
            {button("보내기", () => { void submit(); }, !canSend)}
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
