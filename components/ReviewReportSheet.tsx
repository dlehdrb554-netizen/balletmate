/**
 * 리뷰 신고 창 (Figma "학원 상세 — 리뷰 신고 · 사진 크게 보기", node 149:2677, 2026-12-18).
 * 사유를 고른 뒤 '신고하기'를 눌러야 보낸다(예전엔 사유를 누르는 순간 바로 신고됨).
 * 저장: DB 함수 submit_studio_review_report(p_review_id, p_reason, p_details) — 사유 값은 예전 그대로('광고/홍보' 등),
 * 화면에서만 가운뎃점으로 보여 준다. p_details는 '자세히'(선택, 300자).
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";

const REASONS = ["광고/홍보", "욕설/비방", "허위 정보", "도배/스팸", "개인정보 노출", "기타"] as const;
const MAX = 300;
const CHECK = require("../assets/ui/check-done.png");

export default function ReviewReportSheet(props: { reviewId: string | null; isDark: boolean; onClose: () => void; onNeedLogin: () => void }) {
  const { reviewId, isDark } = props;
  const visible = !!reviewId;
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (visible) { setReason(null); setText(""); setBusy(false); setSent(false); setError(null); } }, [visible, reviewId]);

  const c = {
    sheet: isDark ? "#1D1D22" : "#FFFFFF",
    ink: isDark ? "#F4F0FA" : palette.ink,
    muted: isDark ? "#B9B9C2" : palette.muted,
    sub: isDark ? "#9C97A8" : palette.sub,
    stroke: isDark ? "#4A4652" : palette.stroke,
    okBg: isDark ? "#214536" : "#E4F5EB",
    okFg: isDark ? "#8FE0B0" : "#18794E",
  };

  const submit = async () => {
    if (!reviewId || !reason || busy) return;
    if (!supabase) { setError("지금은 보낼 수 없어요. 잠시 후 다시 시도해 주세요."); return; }
    setBusy(true); setError(null);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { setBusy(false); props.onClose(); props.onNeedLogin(); return; }
      const { error: rpcError } = await supabase.rpc("submit_studio_review_report", { p_review_id: reviewId, p_reason: reason, p_details: text.trim().slice(0, MAX) });
      if (rpcError) throw rpcError;
      setSent(true);
    } catch (e: any) {
      setError(getUserErrorMessage(e, "신고하지 못했어요. 잠시 후 다시 시도해 주세요."));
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
            <View style={{ alignItems: "center", gap: 16, paddingTop: 4 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.okBg }}>
                <Image source={CHECK} style={{ width: 24, height: 24, tintColor: c.okFg }} accessibilityIgnoresInvertColors />
              </View>
              <View style={{ alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>신고가 접수됐어요</Text>
                <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted, textAlign: "center" }}>운영팀이 확인한 뒤 처리할게요.{"\n"}여러 번 신고된 리뷰는 확인 전까지 숨겨져요.</Text>
              </View>
            </View>
            {button("확인", props.onClose)}
          </> : <>
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>리뷰 신고</Text>
              <Text style={{ fontSize: 13, color: c.muted }}>어떤 문제가 있나요? 하나만 골라 주세요.</Text>
            </View>
            <View>
              {REASONS.map(item => {
                const on = reason === item;
                return (
                  <Pressable key={item} onPress={() => setReason(item)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 0 : 1.5, borderColor: c.stroke, backgroundColor: on ? palette.brand : "transparent", alignItems: "center", justifyContent: "center" }}>
                      {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#FFFFFF" }} />}
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: on ? "700" : "400", color: c.ink }}>{item.replace("/", "·")}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ gap: 6 }}>
              <TextInput value={text} onChangeText={value => setText(value.slice(0, MAX))} multiline maxLength={MAX} textAlignVertical="top"
                placeholder="자세히 알려주시면 확인이 빨라요 (선택)" placeholderTextColor={c.sub}
                style={{ minHeight: 72, maxHeight: 140, borderRadius: 12, borderWidth: 1, borderColor: text.trim() ? palette.brand : c.stroke, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 15, lineHeight: 22, color: c.ink }} />
              <Text style={{ alignSelf: "flex-end", fontSize: 12, color: c.sub }}>{text.length} / {MAX}</Text>
            </View>
            {!!error && <Text style={{ fontSize: 13, color: isDark ? "#FFB4AB" : "#C2413A" }}>{error}</Text>}
            {button("신고하기", () => { void submit(); }, !reason || busy)}
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
