/**
 * 발레복샵 목록 — 커뮤니티 글에 텍스트로 정리돼 있던 샵을 카드로 보여준다.
 * 데이터는 ballet_shops 표에서 읽으므로 샵을 더하거나 고칠 때 앱을 다시 빌드하지 않아도 된다.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ScreenHeader from "../components/ScreenHeader";
import { rowColors } from "../components/StudioListSheet";
import { trackEvent } from "../lib/analytics";
import { fetchBalletShops, type BalletShop } from "../lib/shops";
import { floatingNavClearance } from "../lib/layout";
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
  const insets = useSafeAreaInsets();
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
    const openSite = item.website_url
      ? () => { void trackEvent("ballet_shop_open", { shop: item.name, target: "site" }); openLink(item.website_url!); }
      : undefined;
    // 행 전체를 눌러도 사이트가 열린다. 안쪽 길찾기를 화면 읽기 기능이 따로 찾을 수 있도록 행은 묶지 않고 화살표에 이름을 붙인다.
    return (
      <Pressable onPress={openSite} disabled={!openSite} accessible={false} style={({ pressed }) => [s.row, pressed && s.pressed]}>
        <View style={s.head}>
          <View style={s.title}>
            <Text style={s.name}>{item.name}</Text>
            {item.sells_online ? <Text style={s.tag}>온라인</Text> : null}
            {item.has_store ? <Text style={s.tag}>오프라인 매장</Text> : null}
          </View>
          {openSite ? (
            <Pressable onPress={openSite} accessibilityRole="link" accessibilityLabel={item.name + " 사이트 열기"} hitSlop={14} style={s.arrow}>
              <Ionicons name="chevron-forward" size={16} color={list.icon} />
            </Pressable>
          ) : null}
        </View>
        {item.stores.map((store, index) => {
          const storeName = item.stores.length > 1 ? store.name : undefined;
          return (
            <View key={index} style={s.store}>
              {storeName ? <Text style={s.storeName}>{storeName}</Text> : null}
              <View style={s.addressRow}>
                <Text style={s.address}>{store.address}</Text>
                <Pressable
                  onPress={() => { void trackEvent("ballet_shop_open", { shop: item.name, target: "directions" }); void openDirections(store.address); }}
                  accessibilityRole="button"
                  accessibilityLabel={(storeName || item.name) + " 길찾기"}
                  hitSlop={8}
                  style={({ pressed }) => pressed && s.pressed}
                >
                  <Text style={s.directionsText}>길찾기</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
        {!item.stores.length && item.region ? <Text style={s.region}>{item.region}</Text> : null}
        {item.note ? <Text style={s.note}>{item.note}</Text> : null}
      </Pressable>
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
            contentContainerStyle={{ paddingBottom: floatingNavClearance(insets.bottom) + 8 }}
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

// 배치는 사용자가 보내 준 매장 목록 이미지(이름 옆 표시, 주소, 이름 줄 오른쪽 끝 화살표, 넓은 간격)를 따르고, 색·글자 크기·둥글기는 앱에서 쓰는 값이다.
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.surface },
  chips: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: 4, gap: 6 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.stroke, justifyContent: "center" },
  chipOn: { backgroundColor: palette.brandPale, borderColor: palette.brand },
  chipText: { fontSize: 13, fontWeight: "500", color: palette.muted },
  chipTextOn: { color: palette.brand, fontWeight: "700" },
  row: { justifyContent: "center", minHeight: 96, marginLeft: space.screenX, paddingRight: space.screenX, paddingVertical: 28, borderBottomWidth: 1, borderBottomColor: list.line },
  pressed: { opacity: 0.6 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 4, rowGap: 4 },
  name: { fontSize: 16, fontWeight: "900", lineHeight: 22, color: list.ink, marginRight: 4 },
  tag: { fontSize: 11, fontWeight: "500", lineHeight: 14, color: list.tagInk, backgroundColor: list.tagBg, borderRadius: 6, overflow: "hidden", paddingHorizontal: 6, paddingVertical: 3 },
  // 화살표 글리프의 옆 여백만큼 당겨 화면 오른쪽 여백에 맞춘다
  arrow: { marginRight: -5 },
  store: { marginTop: 10 },
  storeName: { marginBottom: 2, fontSize: 13, lineHeight: 18, color: list.ink },
  addressRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  address: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: list.muted },
  directionsText: { fontSize: 13, lineHeight: 18, color: palette.brand },
  region: { marginTop: 10, fontSize: 13, lineHeight: 18, color: list.muted },
  note: { marginTop: 8, fontSize: 13, lineHeight: 20, color: palette.muted },
  emptyBox: { alignItems: "center", paddingTop: 60, gap: 14 },
  empty: { fontSize: 14, color: palette.sub },
  retryText: { fontSize: 13, fontWeight: "700", color: palette.brand },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
});
