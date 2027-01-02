import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, TextInput, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";

const BUCKET = "studio-business-documents";
const hint = { fontSize: 12, lineHeight: 18, color: palette.muted } as const;

type Item = {
  id: string; studio_id: string; status: string; review_note: string | null; created_at: string;
  business_registration_number: string | null; representative_name: string | null; opening_date: string | null;
  document_path: string | null; nts_result: { matched: boolean; status: string } | null;
  studio_name: string; studio_address: string;
};

function ReviewCard({ item, onDone }: { item: Item; onDone: () => Promise<void> }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [nts, setNts] = useState(item.nts_result);
  const [ntsMessage, setNtsMessage] = useState("");
  const [nameOk, setNameOk] = useState(false);
  const [addressOk, setAddressOk] = useState(false);
  const [note, setNote] = useState("");
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const closed = item.status === "approved" || item.status === "rejected";

  useEffect(() => {
    // 같은 신청이 다시 제출되면 이전 확인 체크를 남기지 않는다.
    setNameOk(false); setAddressOk(false); setImageUrl(null); setNts(item.nts_result);
    if (!supabase || closed || !item.document_path) return;
    let active = true;
    void supabase.storage.from(BUCKET).createSignedUrl(item.document_path, 600)
      .then(({ data }) => { if (active) setImageUrl(data?.signedUrl || null); }).catch(() => {});
    return () => { active = false; };
  }, [item.document_path, item.nts_result, closed]);

  const check = useCallback(async () => {
    if (!supabase) return;
    setNtsMessage("국세청 조회 중…");
    const { data, error } = await supabase.functions.invoke("verify-business", { body: { applicationId: item.id } });
    if (error) setNtsMessage("국세청 조회 실패 · 눌러서 다시 시도");
    else if (data?.configured === false) setNtsMessage("국세청 인증키 미설정 · 사진으로 직접 확인해 주세요");
    else { setNts(data?.result || null); setNtsMessage(""); }
  }, [item.id]);
  useEffect(() => { if (!closed && !item.nts_result && item.business_registration_number) void check(); }, [closed, item.nts_result, item.business_registration_number, item.document_path, check]);

  const removeDocument = async () => {
    if (!supabase || !item.document_path) return true;
    const removed = await supabase.storage.from(BUCKET).remove([item.document_path]);
    if (removed.error) return false;
    const marked = await supabase.rpc("admin_mark_owner_document_deleted", { p_application_id: item.id });
    return !marked.error;
  };

  const decide = (decision: "approved" | "rejected" | "needs_info") => {
    const label = decision === "approved" ? "승인" : decision === "rejected" ? "반려" : "추가 확인";
    Alert.alert("원장 신청 " + label, item.studio_name + " · " + label + " 처리할까요?", [
      { text: "취소", style: "cancel" },
      { text: label, style: decision === "rejected" ? "destructive" : "default", onPress: async () => {
        if (!supabase) return;
        setBusy(true);
        const fallback = decision === "approved" ? "사업자등록증 확인 완료" : decision === "rejected" ? "사업자 정보 확인 불가" : "사업자등록증을 다시 올려 주세요.";
        const { error } = await supabase.rpc("admin_review_studio_owner_application", { p_application_id: item.id, p_decision: decision, p_note: note.trim() || fallback });
        if (error) Alert.alert("심사 처리 실패", getUserErrorMessage(error));
        else if (decision !== "needs_info" && !(await removeDocument())) Alert.alert("사진 삭제 실패", label + " 처리는 끝났지만 등록증 사진을 지우지 못했습니다. 목록에서 다시 삭제해 주세요.");
        await onDone();
        setBusy(false);
      } },
    ]);
  };

  const box = (checked: boolean, set: (v: boolean) => void, label: string) => (
    <Pressable onPress={() => set(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
      <MaterialCommunityIcons name={checked ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={checked ? palette.brand : palette.sub} />
      <Text style={{ fontSize: 13, color: palette.ink }}>{label}</Text>
    </Pressable>
  );
  const action = (label: string, bg: string, color: string, onPress: () => void, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled || busy} style={{ flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: disabled || busy ? 0.4 : 1 }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 12, marginTop: 12, gap: 8 }}>
      <View>
        <Text style={{ fontSize: 14, fontWeight: "700", color: palette.ink }}>{item.studio_name}</Text>
        <Text style={hint}>앱 등록 주소: {item.studio_address || "정보 없음"}</Text>
        <Text style={hint}>신청: {new Date(item.created_at).toLocaleString("ko-KR")}{item.status === "needs_info" ? " · 추가 확인 중" : ""}</Text>
      </View>
      {closed ? (
        <>
          <Text style={[hint, { color: "#A33342", fontWeight: "700" }]}>등록증 사진 삭제 안 됨</Text>
          {action("사진 삭제", "#FFF1F1", "#A33342", async () => {
            setBusy(true);
            if (!(await removeDocument())) Alert.alert("삭제 실패", "잠시 후 다시 시도해 주세요.");
            await onDone(); setBusy(false);
          })}
        </>
      ) : (
        <>
          <Pressable onPress={check} disabled={!!nts} style={{ borderRadius: 12, padding: 12, backgroundColor: nts?.matched ? "#EAF6EF" : nts ? "#FFF1F1" : palette.surfaceMuted }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: nts?.matched ? "#14613F" : nts ? "#A33342" : palette.muted }}>
              {nts ? `국세청 조회: ${nts.matched ? "일치" : "불일치"}${nts.status ? " · " + nts.status : ""}` : ntsMessage || "국세청 조회하기"}
            </Text>
            <Text style={hint}>{item.business_registration_number} · 대표 {item.representative_name} · 개업 {item.opening_date}</Text>
          </Pressable>
          <Pressable onPress={() => imageUrl && setZoom(true)} style={{ height: 260, borderRadius: 12, backgroundColor: palette.surfaceMuted, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {imageUrl ? <Image source={{ uri: imageUrl }} style={{ width: "100%", height: "100%" }} resizeMode="contain" /> : <Text style={hint}>등록증 사진 불러오는 중…</Text>}
          </Pressable>
          {box(nameOk, setNameOk, "상호가 학원과 일치")}
          {box(addressOk, setAddressOk, "주소가 학원과 일치")}
          <TextInput value={note} onChangeText={setNote} placeholder="신청자에게 보낼 사유 (선택)" placeholderTextColor={palette.sub} maxLength={200}
            style={{ height: 44, borderWidth: 1, borderColor: palette.stroke, borderRadius: 12, paddingHorizontal: 12, fontSize: 13, color: palette.ink }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {action("승인", "#EAF6EF", "#14613F", () => decide("approved"), !(nameOk && addressOk && imageUrl))}
            {action("추가 확인", "#FFF7E8", "#7A5616", () => decide("needs_info"))}
            {action("반려", "#FFF1F1", "#A33342", () => decide("rejected"))}
          </View>
          <Text style={hint}>승인·반려하면 등록증 사진이 바로 삭제돼요.</Text>
        </>
      )}
      <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)}>
        <Pressable onPress={() => setZoom(false)} accessibilityLabel="닫기" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.9)" }}>
          {!!imageUrl && <Image source={{ uri: imageUrl }} style={{ flex: 1 }} resizeMode="contain" />}
        </Pressable>
      </Modal>
    </View>
  );
}

export default function AdminOwnerReview() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("studio_owner_applications")
        .select("id,studio_id,status,review_note,created_at,business_registration_number,representative_name,opening_date,document_path,nts_result")
        .or("status.in.(pending,needs_info),document_path.not.is.null").order("created_at", { ascending: true }).limit(100);
      if (error) throw error;
      const ids = [...new Set((data || []).map(row => row.studio_id))];
      const studios = ids.length ? await supabase.from("studios").select("id,name,district,address").in("id", ids) : { data: [] as any[], error: null };
      if (studios.error) throw studios.error;
      const byId = new Map((studios.data || []).map((row: any) => [row.id, row]));
      setItems((data || []).map((row: any) => {
        const studio: any = byId.get(row.studio_id);
        return { ...row, studio_name: studio?.name || "학원 정보 없음", studio_address: [studio?.district, studio?.address].filter(Boolean).join(" · ") };
      }));
    } catch (error) {
      Alert.alert("원장 신청 조회 실패", getUserErrorMessage(error as any));
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: palette.ink }}>학원 관리자 권한 신청</Text>
        <Pressable onPress={load} disabled={busy} hitSlop={8}><Text style={{ fontSize: 12, fontWeight: "700", color: palette.brand }}>{busy ? "조회 중…" : "새로고침"}</Text></Pressable>
      </View>
      <Text style={[hint, { marginTop: 6 }]}>국세청 조회 결과와 등록증의 상호·주소를 확인한 뒤 승인하세요.</Text>
      {items.map(item => <ReviewCard key={item.id} item={item} onDone={load} />)}
      {!items.length && (busy ? <ActivityIndicator color={palette.brand} style={{ marginTop: 16 }} /> : <Text style={[hint, { marginTop: 12 }]}>심사 대기 중인 신청이 없습니다.</Text>)}
    </View>
  );
}
