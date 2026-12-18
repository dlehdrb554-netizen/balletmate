/**
 * 수강 인증 코드 입력 창 (Figma "학원 상세 — 수강 인증 코드", 2026-12-18, node 146:2547).
 * 학원 관리자가 발급한 12자리 코드(72시간, 한 번만)를 수강생이 넣는다.
 * DB: public.claim_studio_review_attendance_code(p_code) → studio_id, studio_name, verified_at
 * 인증은 '학원 × 사람' 단위라 이미 쓴 리뷰에도 배지가 붙는다.
 * 다른 학원 코드를 넣으면 그 학원으로 인증된다(DB 동작) → 완료 문구에 실제 학원 이름을 보여준다.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";

const CHECK = require("../assets/ui/check-done.png");
const LENGTH = 12;

/** 소문자·띄어쓰기·하이픈을 정리한 12자리 (영문·숫자만) */
export const normalizeAttendanceCode = (value: string) => value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, LENGTH);
/** 4자리마다 하이픈: 3FA9-C21B-7D04 */
const groupCode = (code: string) => code.replace(/(.{4})(?=.)/g, "$1-");

export type AttendanceClaim = { studioId: string; studioName: string; verifiedAt: string | null };

export default function AttendanceCodeSheet(props: { visible: boolean; isDark: boolean; onClose: () => void; onVerified: (claim: AttendanceClaim) => void }) {
  const { visible, isDark } = props;
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<AttendanceClaim | null>(null);

  useEffect(() => { if (visible) { setCode(""); setBusy(false); setError(null); setDone(null); } }, [visible]);

  const c = {
    sheet: isDark ? "#1D1D22" : "#FFFFFF",
    ink: isDark ? "#F4F0FA" : palette.ink,
    muted: isDark ? "#B9B9C2" : palette.muted,
    sub: isDark ? "#9C97A8" : palette.sub,
    stroke: isDark ? "#4A4652" : palette.stroke,
    card: isDark ? "#29292F" : palette.surfaceMuted,
    err: isDark ? "#FFB4AB" : "#C2413A",
    okBg: isDark ? "#214536" : "#E4F5EB",
    okFg: isDark ? "#8FE0B0" : "#18794E",
  };
  const full = code.length === LENGTH;

  const submit = async () => {
    if (!full || busy) return;
    if (!supabase) { setError("지금은 인증할 수 없어요. 잠시 후 다시 시도해 주세요."); return; }
    setBusy(true); setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc("claim_studio_review_attendance_code", { p_code: code });
      if (rpcError) throw rpcError;
      const row: any = Array.isArray(data) ? data[0] : data;
      if (!row?.studio_id) throw new Error("no result");
      const claim = { studioId: String(row.studio_id), studioName: String(row.studio_name || "학원"), verifiedAt: row.verified_at || null };
      setDone(claim);
      props.onVerified(claim);
    } catch (e: any) {
      const raw = String(e?.message || "");
      if (raw.includes("학원 관리자")) setError("학원 관리자는 본인 학원을 인증할 수 없어요.");
      else if (raw.includes("로그인")) setError("로그인이 필요해요. 다시 로그인해 주세요.");
      else if (raw.includes("인증 코드")) setError("코드가 맞지 않거나, 이미 쓰였거나, 72시간이 지났어요. 학원에 새 코드를 받아 주세요.");
      else setError(getUserErrorMessage(e, "인증하지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally { setBusy(false); }
  };

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand, opacity: disabled ? 0.4 : 1 }}>
      {busy && !done ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>{label}</Text>}
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(37,34,56,0.45)" }} onPress={props.onClose} accessibilityRole="button" accessibilityLabel="닫기" />
        <View style={{ backgroundColor: c.sheet, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 16), gap: 16 }}>
          <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: c.stroke }} />
          {done ? <>
            <View style={{ alignItems: "center", gap: 16 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: c.okBg }}>
                <Image source={CHECK} style={{ width: 24, height: 24, tintColor: c.okFg }} />
              </View>
              <View style={{ alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>수강 인증이 됐어요</Text>
                <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted, textAlign: "center" }}>{done.studioName} 리뷰에 '수강 인증' 배지가 붙어요.</Text>
              </View>
            </View>
            {button("리뷰 계속 쓰기", props.onClose)}
          </> : <>
            <View style={{ gap: 4 }}>
              <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>수강 인증</Text>
              <Text style={{ fontSize: 13, color: c.muted }}>학원에서 받은 12자리 코드를 넣어 주세요.</Text>
            </View>
            <View style={{ gap: 8 }}>
              <TextInput value={groupCode(code)} onChangeText={value => { setCode(normalizeAttendanceCode(value)); if (error) setError(null); }}
                autoCapitalize="characters" autoCorrect={false} autoComplete="off" keyboardType={Platform.OS === "ios" ? "ascii-capable" : "visible-password"}
                maxLength={LENGTH + 2} placeholder="XXXX-XXXX-XXXX" placeholderTextColor={c.stroke} returnKeyType="done" onSubmitEditing={() => { void submit(); }}
                accessibilityLabel="수강 인증 코드"
                style={{ height: 56, borderRadius: 12, borderWidth: error ? 1.5 : 1, borderColor: error ? c.err : code ? palette.brand : c.stroke, textAlign: "center", fontSize: 20, fontWeight: "700", letterSpacing: 2, color: c.ink }} />
              <Text style={{ fontSize: 12, lineHeight: 18, color: error ? c.err : c.sub }}>{error || "영문·숫자 12자리 · 받은 뒤 72시간 안에 한 번만 쓸 수 있어요"}</Text>
            </View>
            {!error && (
              <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: c.card }}>
                <Text style={{ fontSize: 12, lineHeight: 18, color: c.muted }}>코드는 학원 관리자가 수강생에게 직접 줘요. 코드가 없으면 일반 리뷰로 쓸 수 있어요.</Text>
              </View>
            )}
            {button("인증하기", () => { void submit(); }, !full || busy)}
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
