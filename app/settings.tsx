/**
 * 설정 (Figma "저장 · 비교 · 메뉴" ⑤, 2026-12-18) — 메인 머리의 ☰ 메뉴 대신 들어가는 화면.
 * 메뉴에서 하단 탭과 겹치던 항목(지도·저장·비교·커뮤니티·마이)은 뺐다.
 * 기본 길찾기 앱은 explore.tsx와 같은 저장값(balletmate.mapProvider.v1)을 쓰고, 바꾸면 이벤트로 알린다.
 */
import React, { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DeviceEventEmitter } from "react-native";
import { supabase } from "../lib/supabase";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";
import { useAdPrivacyOptions } from "../components/AdMobBanner";

const MAP_KEY = "balletmate.mapProvider.v1";
type Provider = "kakao" | "google" | "naver";
const PROVIDERS: { id: Provider; label: string; desc: string }[] = [
  { id: "kakao", label: "카카오맵", desc: "앱이 없으면 웹 길찾기로 열려요" },
  { id: "naver", label: "네이버 지도", desc: "앱이 없으면 설치 페이지로 이동해요" },
  { id: "google", label: "구글 지도", desc: "구글 지도 앱이나 웹으로 열려요" },
];

export default function Settings() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const { privacyOptionsRequired, openPrivacyOptions } = useAdPrivacyOptions();

  useEffect(() => {
    AsyncStorage.getItem(MAP_KEY).then(v => { if (v === "kakao" || v === "google" || v === "naver") setProvider(v); }).catch(() => {});
    let active = true;
    (async () => {
      if (!supabase) return;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active || !session) return;
        setLoggedIn(true);
        const [admin, owner] = await Promise.all([
          supabase.rpc("is_balletmate_admin"),
          supabase.from("studio_owners").select("studio_id").eq("user_id", session.user.id).limit(1),
        ]);
        if (!active) return;
        setIsAdmin(!admin.error && admin.data === true);
        setIsOwner(!owner.error && !!owner.data?.length);
      } catch {}
    })();
    return () => { active = false; };
  }, []);

  const choose = async (next: Provider) => {
    try {
      await AsyncStorage.setItem(MAP_KEY, next);
      setProvider(next);
      setPickerOpen(false);
      DeviceEventEmitter.emit("balletmate:map-provider", next);
    } catch {
      Alert.alert("설정 저장 실패", "기본 지도 앱을 저장하지 못했습니다. 다시 시도해 주세요.");
    }
  };

  const changeAdConsent = async () => {
    try {
      await openPrivacyOptions();
    } catch {
      Alert.alert("광고 설정 열기 실패", "인터넷 연결을 확인한 뒤 다시 시도해 주세요.");
    }
  };

  const row = (label: string, onPress: () => void, value?: string) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={{ flex: 1, fontSize: 15, color: palette.ink }}>{label}</Text>
      {!!value && <Text style={{ fontSize: 13, color: palette.sub }}>{value}</Text>}
      <Ionicons name="chevron-forward" size={16} color={palette.sub} />
    </Pressable>
  );
  const group = (label: string, children: React.ReactNode, first = false) => (
    <View key={label}>
      {!first && <View style={{ height: 8, backgroundColor: "#F5F3F8" }} />}
      <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: palette.sub, paddingBottom: 4 }}>{label}</Text>
        {children}
      </View>
    </View>
  );
  const mypage = (open: "notifications" | "account") => router.push({ pathname: "/mypage", params: { open, from: "settings" } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.surface }}>
      <ScreenHeader title="설정" onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {group("찾기", row("학원 목록 · 지역별 순위", () => router.navigate({ pathname: "/", params: { view: "list" } })), true)}
        {group("지도", row("기본 길찾기 앱", () => setPickerOpen(true), provider === "kakao" ? "카카오맵" : provider === "google" ? "구글 지도" : provider === "naver" ? "네이버 지도" : "고르지 않음"))}
        {group("내 계정", loggedIn
          ? <>{row("알림 설정", () => mypage("notifications"))}{row("계정 · 보안", () => mypage("account"))}</>
          : row("로그인", () => router.push("/account")))}
        {privacyOptionsRequired && group("광고", row("광고 개인정보 설정", () => { void changeAdConsent(); }))}
        {(isOwner || isAdmin) && group("관리", <>
          {isOwner && row("학원 관리자", () => router.push("/studio-manager"))}
          {isAdmin && row("서비스 관리자", () => router.push("/admin"))}
        </>)}
      </ScrollView>

      <Modal visible={pickerOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(37,34,56,0.45)" }} onPress={() => setPickerOpen(false)} accessibilityRole="button" accessibilityLabel="닫기" />
        <View style={{ backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 16), gap: 16 }}>
          <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: palette.stroke }} />
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 19, fontWeight: "700", color: palette.ink }}>기본 길찾기 앱</Text>
            <Text style={{ fontSize: 13, color: palette.muted }}>고른 앱으로 길찾기가 바로 열려요.</Text>
          </View>
          <View>
            {PROVIDERS.map(p => {
              const on = provider === p.id;
              return (
                <Pressable key={p.id} onPress={() => { void choose(p.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: on ? 0 : 1.5, borderColor: palette.stroke, backgroundColor: on ? palette.brand : "transparent" }}>
                    {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#FFFFFF" }} />}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: on ? "700" : "400", color: palette.ink }}>{p.label}</Text>
                    <Text style={{ fontSize: 12, color: palette.sub }}>{p.desc}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
