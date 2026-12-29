/**
 * 발레복샵 목록 — 커뮤니티 글에 텍스트로 정리돼 있던 샵을 카드로 보여준다.
 * 데이터는 ballet_shops 표에서 읽으므로 샵을 더하거나 고칠 때 앱을 다시 빌드하지 않아도 된다.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ScreenHeader from "../components/ScreenHeader";
import { rowColors } from "../components/StudioListSheet";
import { trackEvent } from "../lib/analytics";
import { fetchBalletShops, type BalletShop } from "../lib/shops";
import { palette, radius, space } from "../lib/tokens";

type Filter = "all" | "online" | "store";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "online", label: "온라인" },
  { id: "store", label: "오프라인 매장" },
];
const matches = (shop: BalletShop, filter: Filter) =>
  filter === "all" || (filter === "online" ? shop.sells_online : shop.has_store);

const openLink = (url: string) => {
  void Linking.openURL(url).catch(() => Alert.alert("링크 열기", "링크를 열 수 없습니다."));
};

/** 설정 화면에서 고른 기본 길찾기 앱으로 주소를 연다. 좌표가 없으므로 학원 길찾기와 같이 구글은 길찾기, 카카오·네이버는 주소 검색으로 연다. */
const openDirections = async (address: string) => {
  const provider = await AsyncStorage.getItem("balletmate.mapProvider.v1").catch(() => null);
  const query = encodeURIComponent(address);
  openLink(
    provider === "google" ? "https://www.google.com/maps/dir/?api=1&destination=" + query
      : provider === "naver" ? "https://map.naver.com/p/search/" + query
      : "https://map.kakao.com/link/search/" + query,
  );
};

export default function BalletShops() {
  const router = useRouter();
  const [shops, setShops] = useState<BalletShop[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setShops(await fetchBalletShops());
      setFailed(false);
    } catch (error) {
      console.warn("Ballet shops unavailable:", error);
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => shops.filter(shop => matches(shop, filter)), [shops, filter]);
  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace("/community"); };

  const renderShop = ({ item }: { item: BalletShop }) => {
    const actions = [
      item.website_url && { key: "site", icon: "globe-outline" as const, label: "사이트", run: () => openLink(item.website_url!) },
      item.instagram_url && { key: "instagram", icon: "logo-instagram" as const, label: "인스타그램", run: () => openLink(item.instagram_url!) },
    ].filter(action => !!action);
    return (
      <View style={s.row}>
        <View style={s.head}>
          <Text style={s.name}>{item.name}</Text>
          {item.sells_online ? <Text style={s.tag}>온라인</Text> : null}
          {item.has_store ? <Text style={s.tag}>오프라인 매장</Text> : null}
        </View>
        {item.stores.map((store, index) => {
          const storeName = item.stores.length > 1 ? store.name : undefined;
          return (
            <View key={index} style={s.store}>
              <Text style={s.address}>{storeName ? storeName + " · " + store.address : store.address}</Text>
              <Pressable
                onPress={() => { void trackEvent("ballet_shop_open", { shop: item.name, target: "directions" }); void openDirections(store.address); }}
                accessibilityRole="button"
                accessibilityLabel={(storeName || item.name) + " 길찾기"}
                hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
                style={({ pressed }) => [s.directions, pressed && s.actionPressed]}
              >
                <Ionicons name="navigate-outline" size={13} color={palette.muted} />
                <Text style={s.directionsText}>길찾기</Text>
              </Pressable>
            </View>
          );
        })}
        {!item.stores.length && item.region ? <Text style={s.meta}>{item.region}</Text> : null}
        {item.note ? <Text style={s.note}>{item.note}</Text> : null}
        {actions.length ? (
          <View style={s.actions}>
            {actions.map(action => (
              <Pressable
                key={action.key}
                onPress={() => { void trackEvent("ballet_shop_open", { shop: item.name, target: action.key }); action.run(); }}
                accessibilityRole="button"
                accessibilityLabel={item.name + " " + action.label}
                style={({ pressed }) => [s.action, pressed && s.actionPressed]}
              >
                <Ionicons name={action.icon} size={15} color={palette.muted} />
                <Text style={s.actionText}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <ScreenHeader title="발레복샵" onBack={goBack} />
      {loading ? <ActivityIndicator color={palette.brand} style={{ marginTop: 40 }} /> : (
        <>
          {shops.length ? (
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
                {FILTERS.map(option => {
                  const on = option.id === filter;
                  return (
                    <Pressable key={option.id} onPress={() => setFilter(option.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
                      <Text style={[s.chipText, on && s.chipTextOn]}>{option.label} {shops.filter(shop => matches(shop, option.id)).length}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          <FlatList
            data={visible}
            keyExtractor={item => item.id}
            renderItem={renderShop}
            contentContainerStyle={s.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={palette.brand} />}
            ListEmptyComponent={
              <View style={s.emptyBox}>
                <Text style={s.empty}>{failed ? "발레복샵을 불러오지 못했어요." : shops.length ? "여기에 맞는 샵이 없어요." : "아직 등록된 샵이 없어요."}</Text>
                {failed ? <Pressable onPress={() => { setLoading(true); void load(); }} accessibilityRole="button" style={s.retry}><Text style={s.retryText}>다시 시도</Text></Pressable> : null}
              </View>
            }
          />
        </>
      )}
    </SafeAreaView>
  );
}

// 학원 목록 행과 같은 색 (StudioListSheet의 밝은 화면 색)
const list = rowColors(false);

// 이 화면만의 글자 스타일을 만들지 않고 앱에서 쓰는 값을 그대로 쓴다.
// 행·이름·정보·태그: 학원 목록(StudioListSheet의 StudioRow) / 칩: 저장 화면의 정렬 칩 / 소개: 커뮤니티 글 미리보기 / 버튼: 테두리는 학원 상세의 길찾기, 글자는 선택 안 된 칩
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.surface },
  chips: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: 4, gap: 6 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.stroke, justifyContent: "center" },
  chipOn: { backgroundColor: palette.brandPale, borderColor: palette.brand },
  chipText: { fontSize: 13, fontWeight: "500", color: palette.muted },
  chipTextOn: { color: palette.brand, fontWeight: "700" },
  list: { paddingBottom: 24 },
  row: { paddingHorizontal: space.screenX, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: list.line },
  name: { fontSize: 15, fontWeight: "700", lineHeight: 20, color: list.ink, marginRight: 4 },
  meta: { marginTop: 6, fontSize: 12, lineHeight: 16, color: list.muted },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 4, rowGap: 4 },
  store: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  address: { flex: 1, fontSize: 12, lineHeight: 16, color: list.muted },
  directions: { height: 28, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, borderRadius: radius.md, borderWidth: 1, borderColor: palette.stroke },
  directionsText: { fontSize: 12, fontWeight: "500", color: palette.muted },
  tag: { fontSize: 11, fontWeight: "500", lineHeight: 14, color: list.tagInk, backgroundColor: list.tagBg, borderRadius: 6, overflow: "hidden", paddingHorizontal: 6, paddingVertical: 3 },
  note: { marginTop: 8, fontSize: 13, lineHeight: 20, color: palette.muted },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  action: { height: 36, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: palette.stroke },
  actionPressed: { backgroundColor: palette.surfaceMuted },
  actionText: { fontSize: 13, fontWeight: "500", color: palette.muted },
  emptyBox: { alignItems: "center", paddingTop: 60, gap: 14 },
  empty: { fontSize: 14, color: palette.sub },
  retryText: { fontSize: 13, fontWeight: "700", color: palette.brand },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
});
