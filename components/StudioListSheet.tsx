import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import BottomSheet, { BottomSheetFlatList, BottomSheetFooter, type BottomSheetBackgroundProps, type BottomSheetFooterProps, type BottomSheetHandleProps } from "@gorhom/bottom-sheet";
import Animated, { Extrapolation, FadeIn, interpolate, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { fetchStudioSortCounts, type StudioSortCounts } from "../lib/studioSortCounts";
import { mapSheetSnapPoints } from "../lib/layout";
import { palette } from "../lib/tokens";

/**
 * 지도 위 학원 목록 바텀시트 (Figma `mian` › "학원 목록 — 지도 위 바텀시트로 통합").
 * 목록 모드
 *  ① 접힘: 하단 탭 위로 "주변 학원 N · 거리순" 헤더만 보임
 *  ② 중간 / ③ 펼침: 하단 탭을 덮고 올라옴. 펼침은 검색바·필터까지 덮는 전체 화면. 손잡이를 내리거나 "지도보기"로 접힘
 *  ④ 정렬: "거리순 ⌄"을 누르면 정렬 선택 시트
 * 학원 모드: 핀이나 목록의 학원을 누르면 같은 시트(다시 띄우지 않음)에 그 학원만 보임. 시트가 접혀 있거나 끝까지 올라가 있으면 중간으로.
 *  상세 내용(studioContent)이 오면 그 자리에서 바로 보여줌. "‹ 목록"으로 돌아가면 시트 높이는 그대로, 목록은 보던 스크롤 위치 그대로
 *  학원 모드의 가장 낮은 단계에서는 학원명과 주소까지 보임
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
  /** Raise the list to the middle (e.g. after "현 지도에서 검색"). */
  raise: () => void;
  /** Raise the sheet to full height (e.g. writing a review in the detail). */
  expand: () => void;
};

type SortKey = "distance" | "views" | "favorites" | "reviews";
const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "distance", label: "거리순" },
  { key: "views", label: "많이 본 순" },
  { key: "favorites", label: "찜 많은 순" },
  { key: "reviews", label: "리뷰 많은 순" },
];

type Props<T extends StudioListItem> = {
  studios: T[];
  /** "주변 학원" or "검색 결과" */
  titlePrefix: string;
  /** Shown instead of the count when there is nothing to list (loading, error, empty). */
  statusText?: string | null;
  origin: { latitude: number; longitude: number } | null;
  /** Studio picked on the map or in the list: the sheet shows only this studio. */
  selected: T | null;
  /** The studio's full detail, shown in place of the list (falls back to a short card + "상세 보기"). */
  studioContent?: React.ReactNode;
  /** Sheet colour while the detail is shown. */
  studioBackground?: string;
  /** Actions pinned to the bottom of the visible sheet while the detail is shown (저장 · 비교 · 길찾기 · 전화 문의). */
  studioFooter?: React.ReactNode;
  favoriteIds: string[];
  compareIds: string[];
  eventStudioIds: Set<string>;
  /** Height of the collapsed sheet: the header plus the space the floating tab bar covers. */
  collapsedHeight: number;
  /** Lowest step while a studio's detail is shown, and how much of it is the studio (the rest lies behind the tab bar). */
  studioCollapsedHeight: number;
  studioPeekHeight: number;
  /** Height of the map area; the sheet itself may also cover the search bar above it. */
  mapHeight: number;
  bottomInset: number;
  isDark: boolean;
  onSelectStudio: (studio: T) => void;
  onClearSelected: () => void;
  onOpenDetail: (studio: T) => void;
  onToggleFavorite: (studio: T) => void;
  onToggleCompare: (studio: T) => void;
  /** Called when the list is raised over / lowered from the tab bar (the tab bar hides while it is raised). */
  onRaisedChange?: (raised: boolean) => void;
};

const PURPLE = palette.brand;
const ICONS = {
  save: require("../assets/ui/tab-saved.png"),
  saveActive: require("../assets/ui/tab-saved-active.png"),
  compare: require("../assets/ui/tab-compare.png"),
  chevron: require("../assets/ui/chevron-down.png"),
  map: require("../assets/ui/tab-home.png"),
};

export const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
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

export type Palette = { bg: string; ink: string; muted: string; line: string; tagBg: string; tagInk: string; icon: string; handle: string };

/** Stays visible at full height too: the sheet then covers the search bar, so the handle shows it can be pulled back down. */
function SheetHandle({ style: handleStyle, color }: BottomSheetHandleProps & { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[handleStyle, styles.handleWrap]}>
      <View style={[styles.handleBar, { backgroundColor: color }]} />
    </View>
  );
}

/** Background whose top corners square off at full height. */
function SheetBackground({ style, animatedIndex, color }: BottomSheetBackgroundProps & { color: string }) {
  const radius = useAnimatedStyle(() => {
    const r = interpolate(animatedIndex.value, [1.6, 2], [20, 0], Extrapolation.CLAMP);
    return { borderTopLeftRadius: r, borderTopRightRadius: r };
  });
  return <Animated.View pointerEvents="none" style={[style, { backgroundColor: color }, radius]} />;
}

/** 학원 한 줄 — 지도 목록 시트와 저장 화면이 같이 쓴다 (Figma "List / 학원 행"). */
export function StudioRow<T extends StudioListItem>({
  studio: s, km, saved, compareOrder, hasEvent, colors, isDark, bordered, onPress, onToggleFavorite, onToggleCompare,
}: {
  studio: T; km: number | null; saved: boolean; compareOrder: number; hasEvent: boolean; colors: Palette; isDark: boolean; bordered: boolean;
  onPress?: (studio: T) => void; onToggleFavorite: (studio: T) => void; onToggleCompare: (studio: T) => void;
}) {
  const tags = tagsFor(s);
  return (
    <Pressable
      onPress={onPress ? () => onPress(s) : undefined}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={onPress ? `${s.name} 선택` : undefined}
      style={({ pressed }) => [styles.row, bordered && { borderBottomWidth: 1, borderBottomColor: colors.line }, pressed && { backgroundColor: isDark ? "#24222B" : "#F8F7FA" }]}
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
        {[s.area, km !== null ? formatDistance(km) : null].filter(Boolean).join(" · ")}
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
}

export const rowColors = (isDark: boolean): Palette => isDark
  ? { bg: "#1C1B22", ink: "#F3EFFA", muted: "#AAA3B5", line: "#2E2B36", tagBg: "#2B2933", tagInk: "#D5D0DE", icon: "#F3EFFA", handle: "#4A4654" }
  : { bg: "#FFFFFF", ink: "#212121", muted: "#747678", line: "#F0EEF3", tagBg: "#F4F3F6", tagInk: "#5E5B66", icon: "#212121", handle: "#D9D6E0" };

function StudioListSheetInner<T extends StudioListItem>(props: Props<T>, ref: React.Ref<StudioListSheetHandle>) {
  const {
    studios, titlePrefix, statusText, origin, selected, studioContent, studioBackground, studioFooter, favoriteIds, compareIds, eventStudioIds,
    collapsedHeight, studioCollapsedHeight, studioPeekHeight, mapHeight, bottomInset, isDark,
    onSelectStudio, onClearSelected, onOpenDetail, onToggleFavorite, onToggleCompare, onRaisedChange,
  } = props;
  const sheetRef = useRef<BottomSheet>(null);
  const [index, setIndex] = useState(selected ? 1 : 0);
  const [sortKey, setSortKey] = useState<SortKey>("distance");
  const [sortOpen, setSortOpen] = useState(false);
  const [sortCounts, setSortCounts] = useState<Record<string, StudioSortCounts>>({});
  const mode: "list" | "studio" = selected ? "studio" : "list";
  // At the lowest step the tab bar is back, so the detail shows only the studio's name and address
  // and the rest, including the action footer, gives way to a plain fill behind the tab bar.
  const collapsedFill = <View pointerEvents="none" style={{ height: Math.max(0, studioCollapsedHeight - studioPeekHeight), backgroundColor: studioBackground ?? palette.bg }} />;
  // One sheet for both the list and a picked studio: collapsed / half / full.
  const lowestStep = mode === "studio" && studioContent ? studioCollapsedHeight : collapsedHeight;
  const snapPoints = useMemo(() => mapSheetSnapPoints(lowestStep, mapHeight), [lowestStep, mapHeight]);
  useImperativeHandle(ref, () => ({
    collapse: () => sheetRef.current?.snapToIndex(0),
    raise: () => sheetRef.current?.snapToIndex(1),
    expand: () => sheetRef.current?.snapToIndex(2),
  }), []);
  const listRef = useRef<any>(null);
  const listOffset = useRef(0);
  const restoreOffset = useRef<number | null>(null);

  // Rows fade in as soon as the list leaves the collapsed state, so nothing shows through the floating tab bar.
  const animatedIndex = useSharedValue(0);
  const listStyle = useAnimatedStyle(() => ({
    opacity: interpolate(animatedIndex.value, [0, 0.12], [0, 1], Extrapolation.CLAMP),
  }));

  // List → studio: the studio card rests at the middle (from collapsed it rises, from full it lowers so the map shows).
  // Studio → list: the sheet stays where it is and the list comes back at the scroll position it had.
  const indexRef = useRef(0);
  const sheetTraceStartedAt=useRef(0);
  // Starts as "list" so a sheet that mounts with a studio already picked still rises to show it.
  const previousMode = useRef<"list" | "studio">("list");
  useEffect(() => {
    const modeChanged = previousMode.current !== mode;
    if(mode==="studio"&&selected){sheetTraceStartedAt.current=Date.now();console.info("[BalletmateDetailTrace]",{stage:"map-sheet-detail-commit",studioId:selected.id,hasStudioContent:!!studioContent,at:sheetTraceStartedAt.current});}
    previousMode.current = mode;
    if (mode === "studio") {
      // Raise for every newly selected studio, not only list → studio.
      // A previously selected detail may have been collapsed by the user.
      const frame = requestAnimationFrame(() => {console.info("[BalletmateDetailTrace]",{stage:"map-sheet-snap-request",studioId:selected?.id??null,elapsedMs:sheetTraceStartedAt.current?Date.now()-sheetTraceStartedAt.current:null,at:Date.now()});sheetRef.current?.snapToIndex(1);});
      return () => cancelAnimationFrame(frame);
    }
    if (modeChanged) {
      // The list is mounted again (so the sheet scrolls it, not the detail); restore where it was once rows are laid out.
      restoreOffset.current = listOffset.current;
    }
  }, [mode, selected?.id]);

  const handleChange = useCallback((next: number) => {
    console.info("[BalletmateDetailTrace]",{stage:"map-sheet-index-change",studioId:selected?.id??null,index:next,elapsedMs:sheetTraceStartedAt.current?Date.now()-sheetTraceStartedAt.current:null,at:Date.now()});
    setIndex(next);
    indexRef.current = next;
    onRaisedChange?.(next > 0);
    // Collapsing the sheet only hides it; keep the selected studio so it can be reopened.
  }, [onRaisedChange, selected?.id]);

  // Popularity sorts need per-studio counts from Supabase.
  const studioIdsKey = useMemo(() => studios.map(s => s.id).join(","), [studios]);
  // A new result set or order starts from the top.
  useEffect(() => { listOffset.current = 0; }, [studioIdsKey, sortKey]);
  useEffect(() => {
    if (sortKey === "distance") return;
    let active = true;
    fetchStudioSortCounts(studioIdsKey ? studioIdsKey.split(",") : [])
      .then(counts => { if (active) setSortCounts(counts); })
      .catch(() => {
        if (!active) return;
        setSortKey("distance");
        Alert.alert("정렬", "이 정렬은 아직 준비 중이에요. 거리순으로 보여드릴게요.");
      });
    return () => { active = false; };
  }, [sortKey, studioIdsKey]);

  const rows = useMemo(() => {
    const withDistance = studios.map(studio => ({
      studio,
      km: origin ? distanceKm(origin.latitude, origin.longitude, studio.lat, studio.lng) : null,
    }));
    const byDistance = (a: { km: number | null }, b: { km: number | null }) => (a.km ?? 0) - (b.km ?? 0);
    if (sortKey === "distance") {
      if (origin) withDistance.sort(byDistance);
    } else {
      const field = sortKey;
      withDistance.sort((a, b) => ((sortCounts[b.studio.id]?.[field] ?? 0) - (sortCounts[a.studio.id]?.[field] ?? 0)) || byDistance(a, b));
    }
    return withDistance;
  }, [studios, origin, sortKey, sortCounts]);
  const selectedKm = selected && origin ? distanceKm(origin.latitude, origin.longitude, selected.lat, selected.lng) : null;

  const colors: Palette = isDark
    ? { bg: "#1C1B22", ink: "#F3EFFA", muted: "#AAA3B5", line: "#2E2B36", tagBg: "#2B2933", tagInk: "#D5D0DE", icon: "#F3EFFA", handle: "#4A4654" }
    : { bg: "#FFFFFF", ink: "#212121", muted: "#747678", line: "#F0EEF3", tagBg: "#F4F3F6", tagInk: "#5E5B66", icon: "#212121", handle: "#D9D6E0" };

  const renderItem = useCallback(({ item }: { item: { studio: T; km: number | null } }) => (
    <StudioRow
      studio={item.studio}
      km={item.km}
      saved={favoriteIds.includes(item.studio.id)}
      compareOrder={compareIds.indexOf(item.studio.id) + 1}
      hasEvent={eventStudioIds.has(item.studio.id)}
      colors={colors}
      isDark={isDark}
      bordered
      onPress={onSelectStudio}
      onToggleFavorite={onToggleFavorite}
      onToggleCompare={onToggleCompare}
    />
  ), [favoriteIds, compareIds, eventStudioIds, colors, isDark, onSelectStudio, onToggleFavorite, onToggleCompare]);

  const sortLabel = SORT_OPTIONS.find(option => option.key === sortKey)?.label ?? "거리순";

  return (
    <>
      <BottomSheet
        ref={sheetRef}
        // Opens at the middle if a studio is already picked when the sheet appears (e.g. coming back to the map).
        index={mode === "studio" ? 1 : 0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        enableHandlePanningGesture={true}
        enableContentPanningGesture={true}
        onChange={handleChange}
        onAnimate={(fromIndex,toIndex,fromPosition,toPosition)=>console.info("[BalletmateDetailTrace]",{stage:"map-sheet-animate",studioId:selected?.id??null,fromIndex,toIndex,fromPosition,toPosition,elapsedMs:sheetTraceStartedAt.current?Date.now()-sheetTraceStartedAt.current:null,at:Date.now()})}
        animatedIndex={animatedIndex}
        handleComponent={handleProps => <SheetHandle {...handleProps} color={colors.handle} />}
        backgroundComponent={backgroundProps => <SheetBackground {...backgroundProps} color={mode === "studio" && studioContent ? (studioBackground ?? colors.bg) : colors.bg} />}
        footerComponent={mode === "studio" && selected && studioContent && studioFooter ? (footerProps: BottomSheetFooterProps) => <BottomSheetFooter {...footerProps}>{index === 0 ? collapsedFill : studioFooter}</BottomSheetFooter> : undefined}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
        style={styles.sheetShadow}
        containerStyle={{ zIndex: 20, elevation: 20 }}
      >
        {mode === "studio" && selected && studioContent && studioContent}
        {mode === "studio" && selected && !studioContent && (
          <Animated.View key={selected.id} entering={FadeIn.duration(180)}>
            <View style={styles.studioTop}>
              <Pressable onPress={onClearSelected} hitSlop={10} style={styles.backButton} accessibilityRole="button" accessibilityLabel="학원 목록으로 돌아가기">
                <Image source={ICONS.chevron} style={[styles.backIcon, { tintColor: colors.muted }]} />
                <Text style={[styles.backText, { color: colors.muted }]}>목록</Text>
              </Pressable>
            </View>
            <StudioRow
              studio={selected}
              km={selectedKm}
              saved={favoriteIds.includes(selected.id)}
              compareOrder={compareIds.indexOf(selected.id) + 1}
              hasEvent={eventStudioIds.has(selected.id)}
              colors={colors}
              isDark={isDark}
              bordered={false}
              onPress={onOpenDetail}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={onToggleCompare}
            />
            <Pressable onPress={() => onOpenDetail(selected)} style={styles.detailButton} accessibilityRole="button" accessibilityLabel={`${selected.name} 상세 보기`}>
              <Text style={styles.detailButtonText}>상세 보기</Text>
            </Pressable>
          </Animated.View>
        )}
        {mode === "list" && (
        <View style={{ flex: 1 }}>
            <View style={styles.header}>
              <Text style={[styles.headerTitle, { color: colors.ink }]}>
                {titlePrefix} {statusText ? <Text style={[styles.headerStatus, { color: colors.muted }]}>{statusText}</Text> : <Text style={{ color: PURPLE }}>{studios.length}</Text>}
              </Text>
              {/* Nothing to sort before the first search, while loading, on error, or with no results. */}
              {!statusText && studios.length > 0 && (
              <Pressable onPress={() => setSortOpen(true)} hitSlop={10} style={styles.sortButton} accessibilityRole="button" accessibilityLabel={`정렬: ${sortLabel}`}>
                <Text style={[styles.sortLabel, { color: colors.muted }]}>{sortLabel}</Text>
                <Image source={ICONS.chevron} style={[styles.sortChevron, { tintColor: colors.muted }]} />
              </Pressable>
              )}
            </View>
            <Animated.View style={[{ flex: 1 }, listStyle]} pointerEvents={index === 0 ? "none" : "auto"}>
              <BottomSheetFlatList
                ref={listRef}
                onContentSizeChange={() => {
                  const offset = restoreOffset.current;
                  if (offset === null || offset <= 0) { restoreOffset.current = null; return; }
                  restoreOffset.current = null;
                  requestAnimationFrame(() => listRef.current?.scrollToOffset?.({ offset, animated: false }));
                }}
                onScrollEndDrag={(event: { nativeEvent: { contentOffset: { y: number } } }) => { listOffset.current = event.nativeEvent.contentOffset.y; }}
                onMomentumScrollEnd={(event: { nativeEvent: { contentOffset: { y: number } } }) => { listOffset.current = event.nativeEvent.contentOffset.y; }}
                data={rows}
                keyExtractor={(item: { studio: T; km: number | null }) => item.studio.id}
                renderItem={renderItem}
                contentContainerStyle={{ paddingBottom: bottomInset + 72 }}
                initialNumToRender={12}
                // Row heights differ (tags wrap in or not). If the order or a row's height changes while the list is scrolled deep,
                // FlatList's estimated spacer above the window can flip between two sizes forever, so the rows jump up and down
                // without a touch. Rows are still rendered in batches while scrolling, but never swapped for a spacer.
                disableVirtualization
              />
            </Animated.View>
        </View>
        )}
      </BottomSheet>
      {/* The tab bar is hidden whenever the list is raised, so "지도보기" takes its place. */}
      {mode === "list" && index > 0 && (
        <Pressable
          onPress={() => sheetRef.current?.snapToIndex(0)}
          accessibilityRole="button"
          accessibilityLabel="지도 보기"
          style={[styles.mapButton, { bottom: bottomInset + 24, zIndex: 21 }]}
        >
          <Image source={ICONS.map} style={styles.mapButtonIcon} />
          <Text style={styles.mapButtonText}>지도보기</Text>
        </Pressable>
      )}
      <Modal visible={sortOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setSortOpen(false)}>
        <Pressable style={styles.sortDim} onPress={() => setSortOpen(false)} accessibilityRole="button" accessibilityLabel="정렬 닫기" />
        <View style={[styles.sortSheet, { backgroundColor: colors.bg, paddingBottom: bottomInset + 20 }]}>
          <Text style={[styles.sortTitle, { color: colors.ink }]}>정렬</Text>
          {SORT_OPTIONS.map(option => {
            const active = option.key === sortKey;
            return (
              <Pressable
                key={option.key}
                onPress={() => { setSortKey(option.key); setSortOpen(false); }}
                style={styles.sortOption}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.sortOptionText, { color: active ? PURPLE : colors.ink, fontWeight: active ? "700" : "400" }]}>{option.label}</Text>
                {active && <Text style={styles.sortCheck}>✓</Text>}
              </Pressable>
            );
          })}
        </View>
      </Modal>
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
  handleWrap: { width: "100%", minHeight: 32, alignItems: "center", justifyContent: "center" },
  handleBar: { width: 36, height: 4, borderRadius: 2 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  headerTitle: { fontSize: 16, fontWeight: "700", lineHeight: 22 },
  headerStatus: { fontSize: 13, fontWeight: "500" },
  sortButton: { flexDirection: "row", alignItems: "center", gap: 2 },
  sortLabel: { fontSize: 13, fontWeight: "500" },
  sortChevron: { width: 12, height: 12 },
  row: { paddingHorizontal: 16, paddingVertical: 14 },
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
  studioTop: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 6 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 6, paddingRight: 8 },
  backIcon: { width: 16, height: 16, transform: [{ rotate: "90deg" }] },
  backText: { fontSize: 13, fontWeight: "500" },
  detailButton: { marginHorizontal: 16, marginTop: 2, height: 44, borderRadius: 12, backgroundColor: PURPLE, alignItems: "center", justifyContent: "center" },
  detailButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  mapButton: {
    position: "absolute", alignSelf: "center", paddingHorizontal: 18, height: 40, borderRadius: 20,
    backgroundColor: PURPLE, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center",
    shadowColor: "#1A0D40", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 8,
  },
  mapButtonIcon: { width: 16, height: 16, tintColor: "#FFFFFF" },
  mapButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  sortDim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(20,15,31,0.45)" },
  sortSheet: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 20 },
  sortTitle: { fontSize: 17, fontWeight: "700", paddingHorizontal: 20, paddingBottom: 8 },
  sortOption: { height: 52, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sortOptionText: { fontSize: 15 },
  sortCheck: { color: PURPLE, fontSize: 16, fontWeight: "700" },
});
