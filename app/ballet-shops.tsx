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
import { trackEvent } from "../lib/analytics";
import { fetchBalletShops, type BalletShop } from "../lib/shops";
import { palette, radius, space } from "../lib/tokens";

type Filter = "all" | "online" | "offline";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "online", label: "온라인" },
  { id: "offline", label: "매장" },
];
const matches = (shop: BalletShop, filter: Filter) =>
  filter === "all" || (filter === "online" ? shop.sells_online : shop.sells_offline);

const openLink = (url: string) => {
  void Linking.openURL(url).catch(() => Alert.alert("링크 열기", "링크를 열 수 없습니다."));
};

/** 설정 화면에서 고른 기본 길찾기 앱의 지도로 주소를 연다. */
const openMap = async (address: string) => {
  const provider = await AsyncStorage.getItem("balletmate.mapProvider.v1").catch(() => null);
  const query = encodeURIComponent(address);
  openLink(
    provider === "google" ? "https://www.google.com/maps/search/?api=1&query=" + query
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
    const place = item.address || item.region;
    const actions = [
      item.website_url && { key: "site", icon: "globe-outline" as const, label: "사이트", run: () => openLink(item.website_url!) },
      item.instagram_url && { key: "instagram", icon: "logo-instagram" as const, label: "인스타그램", run: () => openLink(item.instagram_url!) },
      item.address && { key: "map", icon: "map-outline" as const, label: "지도", run: () => void openMap(item.address!) },
      item.phone && { key: "phone", icon: "call-outline" as const, label: "전화", run: () => openLink("tel:" + item.phone!.replace(/[^0-9+]/g, "")) },
    ].filter(action => !!action);
    return (
      <View style={s.card}>
        <View style={s.cardHead}>
          <Text style={s.name}>{item.name}</Text>
          {item.sells_online ? <Text style={[s.badge, s.badgeOnline]}>온라인</Text> : null}
          {item.sells_offline ? <Text style={s.badge}>매장</Text> : null}
        </View>
        {place ? <Text style={s.place}>{place}</Text> : null}
        {item.items.length ? <Text style={s.items}>{item.items.join(" · ")}</Text> : null}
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
                <Ionicons name={action.icon} size={16} color={palette.brand} />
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
                {failed ? <Pressable onPress={() => { setLoading(true); void load(); }} accessibilityRole="button" style={s.retry}><Text style={s.actionText}>다시 시도</Text></Pressable> : null}
              </View>
            }
          />
        </>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
  chips: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: 4, gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.stroke, backgroundColor: palette.surface, justifyContent: "center" },
  chipOn: { backgroundColor: palette.brandPale, borderColor: palette.brand },
  chipText: { fontSize: 13, fontWeight: "500", color: palette.muted },
  chipTextOn: { color: palette.brand, fontWeight: "700" },
  list: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: 24, gap: space.cardGap },
  card: { backgroundColor: palette.surface, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, padding: space.card },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, marginRight: 2, fontSize: 16, fontWeight: "700", color: palette.ink },
  badge: { fontSize: 11, fontWeight: "700", color: palette.muted, backgroundColor: palette.surfaceMuted, borderRadius: radius.sm, overflow: "hidden", paddingHorizontal: 7, paddingVertical: 3 },
  badgeOnline: { color: palette.brand, backgroundColor: palette.brandPale },
  place: { marginTop: 6, fontSize: 13, lineHeight: 19, color: palette.muted },
  items: { marginTop: 4, fontSize: 13, lineHeight: 19, color: palette.muted },
  note: { marginTop: 8, fontSize: 14, lineHeight: 21, color: palette.ink },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  action: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: palette.stroke, backgroundColor: palette.surface },
  actionPressed: { backgroundColor: palette.brandPale },
  actionText: { fontSize: 13, fontWeight: "700", color: palette.brand },
  emptyBox: { alignItems: "center", paddingTop: 60, gap: 14 },
  empty: { fontSize: 14, color: palette.sub },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
});
