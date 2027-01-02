import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";
import KakaoSymbol from "../components/KakaoSymbol";
import { supabase } from "../lib/supabase";
import { searchStudiosByName } from "../lib/studios";
import { decodeBase64 } from "../lib/base64";
import { clearOwnerIntent, setOwnerIntent } from "../lib/owner-intent";
import { getUserErrorMessage } from "../lib/error-utils";
import { palette } from "../lib/tokens";

const OAUTH_REDIRECT_URL = "balletmate://auth/callback";
const BUCKET = "studio-business-documents";
type Application = { id: string; studio_id: string; status: string; review_note: string | null; created_at: string; document_path: string | null };
type Studio = { id: string; name: string; district?: string | null; address?: string | null };

const formatNumber = (value: string) => {
  const d = value.replace(/\D/g, "").slice(0, 10);
  return d.length > 5 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
};
const formatDate = (value: string) => {
  const d = value.replace(/\D/g, "").slice(0, 8);
  return d.length > 6 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
};
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value && time <= Date.now();
};

export default function OwnerApply() {
  const router = useRouter();
  const [phase, setPhase] = useState<"loading" | "signedOut" | "needsKakao" | "ready" | "error">("loading");
  const [userId, setUserId] = useState("");
  const [application, setApplication] = useState<Application | null>(null);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Studio[]>([]);
  const [searching, setSearching] = useState(false);
  const [number, setNumber] = useState("");
  const [representative, setRepresentative] = useState("");
  const [openingDate, setOpeningDate] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const current = ++requestId.current;
    if (!supabase) { setPhase("error"); return; }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (current !== requestId.current) return;
      if (!session) { void clearOwnerIntent(); setPhase("signedOut"); return; }
      void clearOwnerIntent();
      const uid = session.user.id;
      const [owned, apps] = await Promise.all([
        supabase.from("studio_owners").select("studio_id").eq("user_id", uid).limit(1),
        supabase.from("studio_owner_applications").select("id,studio_id,status,review_note,created_at,document_path")
          .eq("user_id", uid).order("created_at", { ascending: false }).limit(1),
      ]);
      if (current !== requestId.current) return;
      if (owned.error) throw owned.error;
      if (apps.error) throw apps.error;
      if (owned.data?.length) { router.replace("/studio-manager"); return; }
      const latest = (apps.data?.[0] as Application | undefined) || null;
      // 이미 접수한 신청은 상태를 계속 볼 수 있고, 새 신청만 카카오 계정을 요구한다.
      const providers = (session.user.app_metadata?.providers || []) as string[];
      if (!latest && !providers.includes("kakao")) { setPhase("needsKakao"); return; }
      setUserId(uid);
      setApplication(latest && latest.status !== "approved" ? latest : null);
      if (latest && latest.status !== "approved") {
        const { data } = await supabase.from("studios").select("id,name,district,address").eq("id", latest.studio_id).maybeSingle();
        if (current !== requestId.current) return;
        if (data) setStudio(previous => previous || data);
      }
      setPhase("ready");
    } catch (error) {
      console.warn("Owner application load failed:", error);
      if (current === requestId.current) setPhase("error");
    }
  }, [router]);

  useFocusEffect(useCallback(() => { void load(); return () => { requestId.current++; }; }, [load]));

  // 원장 신청은 카카오 로그인만 허용한다. 계정 화면을 거치지 않고 여기서 바로 카카오를 연다.
  const login = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      await setOwnerIntent();
      await AsyncStorage.setItem("balletmate.auth.returnTo", "owner-apply");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "kakao",
        options: { redirectTo: OAUTH_REDIRECT_URL, skipBrowserRedirect: true },
      });
      if (error) throw error;
      if (!data.url) throw new Error("로그인 주소를 만들지 못했습니다.");
      await Linking.openURL(data.url);
    } catch (error) {
      Alert.alert("카카오 로그인 실패", getUserErrorMessage(error as any, "잠시 후 다시 시도해 주세요."));
    } finally { setBusy(false); }
  };

  const search = async () => {
    if (query.trim().length < 2) { Alert.alert("학원 검색", "학원명을 2자 이상 입력해 주세요."); return; }
    setSearching(true);
    try {
      const rows = await searchStudiosByName(query.trim());
      setResults(rows as Studio[]);
      if (!rows.length) Alert.alert("검색 결과", "일치하는 학원을 찾지 못했습니다.");
    } catch (error) {
      Alert.alert("학원 검색 실패", getUserErrorMessage(error as any, "학원 목록을 불러오지 못했습니다."));
    } finally { setSearching(false); }
  };

  const pickPhoto = async () => {
    try {
      if (Platform.OS === "ios") {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { Alert.alert("사진 접근 권한", "등록증 사진을 선택하려면 사진 접근 권한이 필요합니다."); return; }
      }
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      const resized = await ImageManipulator.manipulateAsync(
        asset.uri,
        (asset.width || 0) > 1600 ? [{ resize: { width: 1600 } }] : [],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      setPhoto(resized.uri);
    } catch (error) {
      Alert.alert("사진 첨부 실패", getUserErrorMessage(error as any, "사진을 불러오지 못했습니다."));
    }
  };

  const ready = !!studio && number.replace(/\D/g, "").length === 10 && representative.trim().length >= 2
    && validDate(openingDate) && !!photo && agreed;

  const submit = async () => {
    if (!supabase || !ready || busy || !studio || !photo) return;
    setBusy(true);
    let uploaded = "";
    try {
      const base64 = await FileSystem.readAsStringAsync(photo, { encoding: FileSystem.EncodingType.Base64 });
      const bytes = decodeBase64(base64);
      if (!bytes.length) throw new Error("선택한 사진을 읽지 못했습니다.");
      const path = `${userId}/${Date.now()}.jpg`;
      const upload = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
      if (upload.error) throw upload.error;
      uploaded = path;
      const { error } = await supabase.rpc("submit_studio_owner_application_document", {
        p_studio_id: studio.id, p_business_number: number, p_representative_name: representative.trim(),
        p_opening_date: openingDate, p_document_path: path,
      });
      if (error) throw error;
      uploaded = "";
      // 다시 제출한 경우 이전 사진은 남기지 않는다.
      if (application?.document_path && application.studio_id === studio.id) {
        await supabase.storage.from(BUCKET).remove([application.document_path]);
      }
      setEditing(false); setPhoto(null); setAgreed(false); setNumber(""); setRepresentative(""); setOpeningDate("");
      await load();
    } catch (error) {
      if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded]).catch(() => {});
      const known = error as { code?: string; message?: string };
      Alert.alert("신청 실패", known.code === "P0001" && known.message ? known.message : getUserErrorMessage(known, "신청을 제출하지 못했습니다."));
    } finally { setBusy(false); }
  };

  const showForm = !application || editing;

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder: string, numeric = false) => (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={palette.sub}
        keyboardType={numeric ? "number-pad" : "default"} autoCorrect={false} accessibilityLabel={label} style={s.input} />
    </View>
  );

  let content: React.ReactNode;
  if (phase === "loading") content = <ActivityIndicator color={palette.brand} style={{ marginTop: 40 }} />;
  else if (phase === "error") content = (
    <View style={s.card}>
      <Text style={s.body}>정보를 불러오지 못했습니다. 네트워크를 확인해 주세요.</Text>
      <Pressable style={s.primary} onPress={() => { setPhase("loading"); void load(); }}><Text style={s.primaryText}>다시 시도</Text></Pressable>
    </View>
  );
  else if (phase === "signedOut" || phase === "needsKakao") content = (
    <View style={s.card}>
      <Text style={s.cardTitle}>학원 관리자 인증</Text>
      <Text style={s.body}>{phase === "needsKakao"
        ? "지금 계정은 카카오 로그인이 아니에요. 원장 신청은 카카오 계정으로 로그인해야 할 수 있어요."
        : "원장 신청은 카카오 로그인으로만 할 수 있어요. 로그인한 뒤 사업자 정보와 사업자등록증 사진으로 신청해요."}</Text>
      <Pressable style={[s.kakaoButton, busy && { opacity: 0.6 }]} onPress={login} disabled={busy} accessibilityRole="button" accessibilityLabel="카카오로 계속하기">
        <KakaoSymbol/><Text style={s.kakaoText}>{busy ? "카카오 로그인 중…" : "카카오로 계속하기"}</Text>
      </Pressable>
    </View>
  );
  else if (!showForm && application) content = (
    <>
      <View style={s.card}>
        <Text style={s.cardTitle}>신청 상태</Text>
        <Text style={s.status}>{application.status === "pending" ? "운영자 심사 대기" : application.status === "needs_info" ? "추가 확인 요청" : "반려"}</Text>
        <Text style={s.body}>{(studio?.name || "선택한 학원")} · {new Date(application.created_at).toLocaleDateString("ko-KR")} 신청</Text>
        {!!application.review_note && <Text style={s.body}>운영자 안내: {application.review_note}</Text>}
        {application.status === "pending" && <Text style={s.body}>승인되면 마이페이지에 "학원 관리자"가 바로 관리 화면으로 열려요. 기다리는 동안 앱은 그대로 쓸 수 있어요.</Text>}
      </View>
      {application.status === "pending"
        ? <Pressable style={s.secondary} onPress={() => router.dismissTo("/")}><Text style={s.secondaryText}>확인</Text></Pressable>
        : <Pressable style={s.primary} onPress={() => setEditing(true)}><Text style={s.primaryText}>다시 신청하기</Text></Pressable>}
    </>
  );
  else content = (
    <>
      {studio
        ? <View style={[s.card, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.cardTitle}>{studio.name}</Text>
              <Text style={s.body}>{[studio.district, studio.address].filter(Boolean).join(" · ") || "주소 정보 없음"}</Text>
            </View>
            <Pressable onPress={() => { setStudio(null); setResults([]); }} hitSlop={10}><Text style={s.link}>변경</Text></Pressable>
          </View>
        : <View style={[s.card, { gap: 10 }]}>
            {field("학원명", query, setQuery, "학원 이름을 입력하세요")}
            <Pressable style={s.secondary} onPress={search} disabled={searching}><Text style={s.secondaryText}>{searching ? "검색 중…" : "학원 검색"}</Text></Pressable>
            {results.map(item => (
              <Pressable key={item.id} onPress={() => setStudio(item)} style={s.result} accessibilityRole="button">
                <Text style={s.resultTitle}>{item.name}</Text>
                <Text style={s.body}>{[item.district, item.address].filter(Boolean).join(" · ") || "주소 정보 없음"}</Text>
              </Pressable>
            ))}
          </View>}
      <View style={[s.card, { gap: 14 }]}>
        {field("사업자등록번호", number, v => setNumber(formatNumber(v)), "000-00-00000", true)}
        {field("대표자명", representative, setRepresentative, "등록증과 똑같이")}
        {field("개업일자", openingDate, v => setOpeningDate(formatDate(v)), "YYYY-MM-DD", true)}
        <View style={{ gap: 8 }}>
          <Text style={s.label}>사업자등록증 사진</Text>
          <Pressable style={s.photo} onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="사업자등록증 사진 첨부">
            {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
              : <Text style={s.link}>+ 사진 첨부</Text>}
          </Pressable>
          <Text style={s.body}>심사에만 쓰고, 승인·반려 직후 삭제해요.</Text>
        </View>
      </View>
      <Pressable style={s.consent} onPress={() => setAgreed(v => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
        <MaterialCommunityIcons name={agreed ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={agreed ? palette.brand : palette.sub} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, color: palette.ink }}>(필수) 개인정보 수집·이용 동의</Text>
          <Text style={s.body}>항목: 사업자등록번호, 대표자명, 개업일자, 등록증 사진 · 목적: 학원 관리자 인증(국세청 진위확인 포함) · 보관: 심사 완료 즉시 삭제</Text>
        </View>
      </Pressable>
      <Pressable style={[s.primary, (!ready || busy) && { opacity: 0.4 }]} disabled={!ready || busy} onPress={submit} accessibilityRole="button">
        <Text style={s.primaryText}>{busy ? "제출 중…" : "신청하기"}</Text>
      </Pressable>
    </>
  );

  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      <ScreenHeader title="학원 관리자 신청" onBack={() => router.canGoBack() ? router.back() : router.replace("/")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{content}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.bg },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, borderRadius: 16, padding: 16 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: palette.ink },
  status: { fontSize: 17, fontWeight: "700", color: palette.brand, marginTop: 8, marginBottom: 4 },
  body: { fontSize: 12, lineHeight: 18, color: palette.muted, marginTop: 2 },
  label: { fontSize: 13, fontWeight: "700", color: palette.muted },
  input: { height: 48, borderWidth: 1, borderColor: palette.stroke, borderRadius: 12, paddingHorizontal: 16, fontSize: 15, color: palette.ink, backgroundColor: palette.surface },
  photo: { height: 150, borderWidth: 1, borderStyle: "dashed", borderColor: palette.brandSoft, borderRadius: 12, backgroundColor: palette.surfaceMuted, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  link: { fontSize: 13, fontWeight: "700", color: palette.brand },
  result: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 10 },
  resultTitle: { fontSize: 14, fontWeight: "700", color: palette.ink },
  consent: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 8 },
  kakaoButton: { height: 48, borderRadius: 12, backgroundColor: "#FEE500", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 },
  kakaoText: { fontSize: 15, fontWeight: "700", color: "rgba(0,0,0,0.85)" },
  primary: { minHeight: 48, borderRadius: 12, backgroundColor: palette.brand, alignItems: "center", justifyContent: "center", marginTop: 4 },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  secondary: { minHeight: 48, borderRadius: 12, backgroundColor: palette.brandPale, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: palette.brand, fontSize: 15, fontWeight: "700" },
});
