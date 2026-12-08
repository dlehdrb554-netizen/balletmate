import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import BottomSheet, { BottomSheetFlatList } from "@gorhom/bottom-sheet";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

/**
 * 지도 위 학원 목록 바텀시트 (Figma `mian` › "학원 목록 — 지도 위 바텀시트로 통합").
 * ① 접힘: 하단 탭 위로 "주변 학원 N곳" 헤더만 보임
 * ② 중간 / ③ 펼침: 하단 탭을 덮고 올라옴. 펼침에서는 "지도보기" 버튼으로 접힘으로 돌아감
 * 행(`List / 학원 행`): 학원명, 지역 · 거리, 태그, 쿠폰·이벤트 배지, 저장(하트)·비교(순번 배지) 버튼.
 */

export type StudioListItem = {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  adult: boolean;
  kids: boolean;
  level: string[];
  duration: number;
  coupon: boolean;
};

export type StudioListSheetHandle = {
  collapse: () => void;
};

type Props<T extends StudioListItem> = {
  studios: T[];
  /** "주변 학원" or "검색 결과" */
  titlePrefix: string;
  /** Shown instead of the count when there is nothing to list (loading, error, empty). */
  statusText?: string | null;
  origin: { latitude: number; longitude: number } | null;
  favoriteIds: string[];
  compareIds: string[];
  eventStudioIds: Set<string>;
  /** Height of the collapsed sheet: the header plus the space the floating tab bar covers. */
  collapsedHeight: number;
  bottomInset: number;
  isDark: boolean;
  onPressStudio: (studio: T) => void;
  onToggleFavorite: (studio: T) => void;
  onToggleCompare: (studio: T) => void;
  /** Called when the sheet leaves / returns to the collapsed state (the tab bar hides while it is raised). */
  onRaisedChange?: (raised: boolean) => void;
};

const PURPLE = "#7A5CF8";
const ICONS = {
  save: require("../assets/ui/tab-saved.png"),
  saveActive: require("../assets/ui/tab-saved-active.png"),
  compare: require("../assets/ui/tab-compare.png"),
};

const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const rad = (n: number) => (n * Math.PI) / 180;
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const formatDistance = (km: number) => (km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)}m` : `${km.toFixed(1)}km`);

/** 태그: 연령 · 레벨 · 수업 길이 (최대 3개) */
const tagsFor = (s: StudioListItem) =>
  [s.adult ? "성인" : null, s.kids ? "유아·초등" : null, s.level[0] || null, s.duration > 0 ? `${s.duration}분` : null]
    .filter((tag): tag is string => !!tag)
    .slice(0, 3);

function StudioListSheetInner<T extends StudioListItem>(props: Props<T>, ref: React.Ref<StudioListSheetHandle>) {
  const {
    studios, titlePrefix, statusText, origin, favoriteIds, compareIds, eventStudioIds,
    collapsedHeight, bottomInset, isDark, onPressStudio, onToggleFavorite, onToggleCompare, onRaisedChange,
  } = props;
  const sheetRef = useRef<BottomSheet>(null);
  const [index, setIndex] = useState(0);
  // Rows fade in as soon as the sheet leaves the collapsed state, so nothing shows through the floating tab bar.
  const animatedIndex = useSharedValue(0);
  const listStyle = useAnimatedStyle(() => ({
    opacity: interpolate(animatedIndex.value, [0, 0.12], [0, 1], Extrapolation.CLAMP),
  }));
  const snapPoints = useMemo(() => [collapsedHeight, "50%", "100%"], [collapsedHeight]);
  useImperativeHandle(ref, () => ({ collapse: () => sheetRef.current?.snapToIndex(0) }), []);

  // 거리순 (내 위치가 있으면 내 위치, 없으면 지도 중심 기준)
  const rows = useMemo(() => {
    const withDistance = studios.map(studio => ({
      studio,
      km: origin ? distanceKm(origin.latitude, origin.longitude, studio.lat, studio.lng) : null,
    }));
    if (origin) withDistance.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
    return withDistance;
  }, [studios, origin]);

  const colors = isDark
    ? { bg: "#1C1B22", ink: "#F3EFFA", muted: "#AAA3B5", line: "#2E2B36", tagBg: "#2B2933", tagInk: "#D5D0DE", icon: "#F3EFFA" }
    : { bg: "#FFFFFF", ink: "#212121", muted: "#747678", line: "#F0EEF3", tagBg: "#F4F3F6", tagInk: "#5E5B66", icon: "#212121" };

  const handleChange = useCallback((next: number) => {
    setIndex(next);
    onRaisedChange?.(next > 0);
  }, [onRaisedChange]);

  const renderItem = useCallback(({ item }: { item: { studio: T; km: number | null } }) => {
    const s = item.studio;
    const saved = favoriteIds.includes(s.id);
    const compareOrder = compareIds.indexOf(s.id) + 1;
    const tags = tagsFor(s);
    const hasEvent = eventStudioIds.has(s.id);
    return (
      <Pressable
        onPress={() => onPressStudio(s)}
        accessibilityRole="button"
        accessibilityLabel={`${s.name} 학원 상세 보기`}
        style={({ pressed }) => [styles.row, { borderBottomColor: colors.line }, pressed && { backgroundColor: isDark ? "#24222B" : "#F8F7FA" }]}
      >
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.ink }]}>{s.name}</Text>
          <Pressable
            onPress={() => onToggleFavorite(s)}
            hitSlop={10}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={saved ? "찜 해제" : "찜하기"}
            accessibilityState={{ selected: saved }}
          >
            <Image source={saved ? ICONS.saveActive : ICONS.save} style={[styles.icon, { tintColor: saved ? PURPLE : colors.icon }]} />
          </Pressable>
          <Pressable
            onPress={() => onToggleCompare(s)}
            hitSlop={10}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={compareOrder > 0 ? `비교 ${compareOrder}번, 비교에서 제외` : "비교에 추가"}
            accessibilityState={{ selected: compareOrder > 0 }}
          >
            <Image source={ICONS.compare} style={[styles.icon, { tintColor: colors.icon }]} />
            {compareOrder > 0 && (
              <View style={styles.compareBadge}>
                <Text style={styles.compareBadgeText}>{compareOrder}</Text>
              </View>
            )}
          </Pressable>
        </View>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>
          {[s.area, item.km !== null ? formatDistance(item.km) : null].filter(Boolean).join(" · ")}
        </Text>
        {(tags.length > 0 || s.coupon || hasEvent) && (
          <View style={styles.tags}>
            {tags.map(tag => (
              <View key={tag} style={[styles.tag, { backgroundColor: colors.tagBg }]}>
                <Text style={[styles.tagText, { color: colors.tagInk }]}>{tag}</Text>
              </View>
            ))}
            {tags.length > 0 && (s.coupon || hasEvent) && <View style={{ width: 4 }} />}
            {s.coupon && (
              <View style={[styles.tag, { backgroundColor: isDark ? "#1F3B2D" : "#E7F6EE" }]}>
                <Text style={[styles.tagText, { color: isDark ? "#8FE0B0" : "#147730" }]}>1회 쿠폰</Text>
              </View>
            )}
            {hasEvent && (
              <View style={[styles.tag, { backgroundColor: isDark ? "#3D3218" : "#FCF5DB" }]}>
                <Text style={[styles.tagText, { color: isDark ? "#F2CE73" : "#8A5A2A" }]}>이벤트</Text>
              </View>
            )}
          </View>
        )}
      </Pressable>
    );
  }, [favoriteIds, compareIds, eventStudioIds, colors, isDark, onPressStudio, onToggleFavorite, onToggleCompare]);

  return (
    <>
      <BottomSheet
        ref={sheetRef}
        index={0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        onChange={handleChange}
        animatedIndex={animatedIndex}
        backgroundStyle={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
        handleIndicatorStyle={{ backgroundColor: isDark ? "#4A4654" : "#D9D6E0", width: 36, height: 4 }}
        handleStyle={{ paddingTop: 8, paddingBottom: 0 }}
        style={styles.sheetShadow}
        containerStyle={{ zIndex: 20, elevation: 20 }}
      >
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {titlePrefix} {statusText ? <Text style={[styles.headerStatus, { color: colors.muted }]}>{statusText}</Text> : <Text style={{ color: PURPLE }}>{studios.length}곳</Text>}
          </Text>
          <Text style={[styles.sortLabel, { color: colors.muted }]}>거리순</Text>
        </View>
        <Animated.View style={[{ flex: 1 }, listStyle]} pointerEvents={index === 0 ? "none" : "auto"}>
        <BottomSheetFlatList
          data={rows}
          keyExtractor={(item: { studio: T; km: number | null }) => item.studio.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: bottomInset + 72 }}
          initialNumToRender={12}
          windowSize={7}
        />
        </Animated.View>
      </BottomSheet>
      {index === 2 && (
        <Pressable
          onPress={() => sheetRef.current?.snapToIndex(0)}
          accessibilityRole="button"
          accessibilityLabel="지도 보기"
          style={[styles.mapButton, { bottom: bottomInset + 24, zIndex: 21 }]}
        >
          <Text style={styles.mapButtonText}>지도보기</Text>
        </Pressable>
      )}
    </>
  );
}

const StudioListSheet = forwardRef(StudioListSheetInner) as <T extends StudioListItem>(
  props: Props<T> & { ref?: React.Ref<StudioListSheetHandle> }
) => React.ReactElement;
export default StudioListSheet;

const styles = StyleSheet.create({
  sheetShadow: {
    zIndex: 20,
    shadowColor: "#1A0D40",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 12,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  headerTitle: { fontSize: 16, fontWeight: "700", lineHeight: 22 },
  headerStatus: { fontSize: 13, fontWeight: "500" },
  sortLabel: { fontSize: 13, fontWeight: "500" },
  row: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  iconButton: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  icon: { width: 24, height: 24 },
  compareBadge: {
    position: "absolute", top: -8, right: -6, minWidth: 12, height: 12, borderRadius: 6, paddingHorizontal: 2,
    backgroundColor: PURPLE, alignItems: "center", justifyContent: "center",
  },
  compareBadgeText: { color: "#FFFFFF", fontSize: 9, lineHeight: 12, fontWeight: "700", includeFontPadding: false },
  meta: { fontSize: 12, lineHeight: 16, marginTop: 6 },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 6 },
  tag: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontSize: 11, fontWeight: "500", lineHeight: 14 },
  mapButton: {
    position: "absolute", alignSelf: "center", paddingHorizontal: 18, height: 40, borderRadius: 20,
    backgroundColor: PURPLE, alignItems: "center", justifyContent: "center",
    shadowColor: "#1A0D40", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 8,
  },
  mapButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
