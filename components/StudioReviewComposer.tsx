/**
 * 리뷰 쓰기 · 수정 (Figma "학원 상세 — 오류 제보 창 · 리뷰 쓰기", 2026-12-18).
 * 항목은 기존과 같다: 별점, 연령, 레벨, 요일, 시간대, 수업 길이, 핸즈온, 좋았던 점, 아쉬웠던 점.
 * 선생님 선택 항목은 넣지 않는다(개인정보). 저장 로직은 explore.tsx 그대로 쓴다.
 */
import React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/tokens";

const RATING_WORDS = ["", "별로예요", "아쉬워요", "보통이에요", "좋아요", "최고예요"];
const MAX = 500;

export type ReviewComposerProps = {
  isDark: boolean; studioName: string; editing: boolean; verified: boolean;
  rating: number; setRating: (v: number) => void;
  ageGroup: string | null; setAgeGroup: (v: string | null) => void;
  level: string | null; setLevel: (v: string | null) => void;
  weekdays: number[]; toggleWeekday: (v: number) => void;
  timeBand: string | null; setTimeBand: (v: string | null) => void;
  duration: number | null; setDuration: (v: number | null) => void;
  handsOn: string | null; setHandsOn: (v: string | null) => void;
  pros: string; setPros: (v: string) => void;
  cons: string; setCons: (v: string) => void;
  onBack: () => void;
  /** 수강 인증 코드 입력 창 열기 (인증 전일 때만 카드가 보인다) */
  onOpenCode?: () => void;
};

function colors(isDark: boolean) {
  return {
    ink: isDark ? "#F4F0FA" : palette.ink, muted: isDark ? "#B9B9C2" : palette.muted, sub: isDark ? "#9C97A8" : palette.sub,
    line: isDark ? "#3B3B44" : palette.line, stroke: isDark ? "#4A4652" : palette.stroke, card: isDark ? "#29292F" : palette.surfaceMuted,
    gap: isDark ? "#17151D" : "#F5F3F8", pale: isDark ? "#2A2340" : palette.brandPale, brandText: isDark ? "#D8C6FF" : palette.brand,
    okFg: isDark ? "#8FE0B0" : "#18794E", okBg: isDark ? "#214536" : "#E4F5EB",
  };
}

function Chip({ label, on, onPress, c }: { label: string; on: boolean; onPress: () => void; c: ReturnType<typeof colors> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ height: 34, minWidth: 40, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? palette.brand : c.stroke, backgroundColor: on ? c.pale : "transparent" }}>
      <Text style={{ fontSize: 13, fontWeight: on ? "700" : "500", color: on ? c.brandText : c.muted }}>{label}</Text>
    </Pressable>
  );
}

export function StudioReviewComposer(p: ReviewComposerProps) {
  const c = colors(p.isDark);
  const group = (label: string, children: React.ReactNode, note?: string) => (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>{label}</Text>
        {!!note && <Text style={{ fontSize: 12, color: c.sub }}>{note}</Text>}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, rowGap: 8 }}>{children}</View>
    </View>
  );
  const single = (items: string[], value: string | null, set: (v: string | null) => void) =>
    items.map(item => <Chip key={item} label={item} on={value === item} onPress={() => set(value === item ? null : item)} c={c} />);
  const field = (value: string, set: (v: string) => void, placeholder: string) => (
    <View style={{ gap: 6 }}>
      <TextInput value={value} onChangeText={v => set(v.slice(0, MAX))} placeholder={placeholder} placeholderTextColor={c.sub} multiline maxLength={MAX} textAlignVertical="top"
        style={{ minHeight: 112, borderRadius: 12, borderWidth: 1, borderColor: value.trim() ? palette.brand : c.stroke, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 15, lineHeight: 22, color: c.ink }} />
      <Text style={{ alignSelf: "flex-end", fontSize: 12, color: c.sub }}>{value.length} / {MAX}</Text>
    </View>
  );
  const band = <View style={{ height: 8, backgroundColor: c.gap }} />;
  const section = { paddingHorizontal: 16, paddingTop: 28, paddingBottom: 28 } as const;

  return (
    <View>
      <View style={{ height: 54, paddingLeft: 4, paddingRight: 16, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: c.line }}>
        <Pressable onPress={p.onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel="뒤로" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="chevron-back" size={24} color={c.ink} />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>{p.editing ? "리뷰 수정" : "리뷰 쓰기"}</Text>
      </View>

      <View style={[section, { gap: 20 }]}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ fontSize: 19, fontWeight: "700", color: c.ink }}>{p.studioName}</Text>
            {p.verified && <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: c.okBg }}><Text style={{ fontSize: 12, fontWeight: "700", color: c.okFg }}>수강 인증</Text></View>}
          </View>
          <Text style={{ fontSize: 12, color: c.sub }}>{p.verified ? "수강 인증이 확인돼서 리뷰에 배지가 붙어요." : "실제 수강 경험을 바탕으로 써 주세요."}</Text>
          {!p.verified && !!p.onOpenCode && (
            <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 12, paddingVertical: 14, borderRadius: 12, backgroundColor: c.okBg }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>학원에서 받은 인증 코드가 있나요?</Text>
                <Text style={{ fontSize: 12, color: c.muted }}>넣으면 리뷰에 '수강 인증' 배지가 붙어요</Text>
              </View>
              <Pressable onPress={p.onOpenCode} accessibilityRole="button" style={{ height: 34, paddingHorizontal: 12, borderRadius: 8, justifyContent: "center", borderWidth: 1, borderColor: c.stroke, backgroundColor: p.isDark ? "#1D1D22" : "#FFFFFF" }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>코드 넣기</Text>
              </Pressable>
            </View>
          )}
        </View>
        <View style={{ alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {[1, 2, 3, 4, 5].map(v => (
              <Pressable key={v} onPress={() => p.setRating(v)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`별점 ${v}점`} accessibilityState={{ selected: v <= p.rating }}>
                <Text style={{ fontSize: 40, lineHeight: 48, color: v <= p.rating ? "#F2B544" : c.stroke }}>★</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>{RATING_WORDS[p.rating] || ""}</Text>
        </View>
      </View>
      {band}

      <View style={[section, { gap: 20 }]}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>어떤 수업을 들으셨나요?</Text>
          <Text style={{ fontSize: 12, color: c.sub }}>선택 사항이에요. 다른 분들이 시간·반을 고를 때 도움이 돼요.</Text>
        </View>
        {group("연령", single(["유아", "초등", "청소년", "성인"], p.ageGroup, p.setAgeGroup))}
        {group("레벨", single(["입문", "초급", "중급", "고급"], p.level, p.setLevel))}
        {group("요일", [{ l: "월", v: 1 }, { l: "화", v: 2 }, { l: "수", v: 3 }, { l: "목", v: 4 }, { l: "금", v: 5 }, { l: "토", v: 6 }, { l: "일", v: 0 }].map(d =>
          <Chip key={d.l} label={d.l} on={p.weekdays.includes(d.v)} onPress={() => p.toggleWeekday(d.v)} c={c} />), "여러 개 선택")}
        {group("시간대", single(["오전", "오후"], p.timeBand, p.setTimeBand))}
        {group("수업 길이", [40, 50, 60, 70, 80, 90].map(v =>
          <Chip key={v} label={v + "분"} on={p.duration === v} onPress={() => p.setDuration(p.duration === v ? null : v)} c={c} />))}
        {group("핸즈온(자세 교정)", single(["자주 해요", "가끔 해요", "안 해요"], p.handsOn, p.setHandsOn))}
      </View>
      {band}

      <View style={[section, { gap: 16 }]}>
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>후기를 남겨 주세요</Text>
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>좋았던 점</Text>
          {field(p.pros, p.setPros, "수업 분위기, 지도 방식, 시설 등 좋았던 점을 적어 주세요.")}
        </View>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>아쉬웠던 점</Text>
            <Text style={{ fontSize: 12, color: c.sub }}>선택</Text>
          </View>
          {field(p.cons, p.setCons, "개선되었으면 하는 점을 적어 주세요.")}
        </View>
        <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: c.card }}>
          <Text style={{ fontSize: 12, lineHeight: 18, color: c.muted }}>연락처·이메일·계좌번호 같은 개인정보와 욕설·비방은 등록할 수 없어요.</Text>
        </View>
      </View>
    </View>
  );
}

/** 화면 아래 고정 버튼 (상세 하단 행동 바 자리에 들어간다) */
export function ReviewComposerFooter(p: { isDark: boolean; editing: boolean; submitting: boolean; disabled: boolean; bottomPad: number; onSubmit: () => void; onCancelEdit?: () => void }) {
  const c = colors(p.isDark);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(16, p.bottomPad), gap: 4, backgroundColor: p.isDark ? "#1D1D22" : "#FFFFFF", borderTopWidth: 1, borderTopColor: c.line }}>
      <Pressable onPress={p.onSubmit} disabled={p.disabled || p.submitting} accessibilityRole="button" accessibilityState={{ disabled: p.disabled || p.submitting }}
        style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand, opacity: p.disabled || p.submitting ? 0.4 : 1 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>{p.submitting ? (p.editing ? "수정 중…" : "등록 중…") : (p.editing ? "수정 완료" : "리뷰 등록")}</Text>
      </Pressable>
      {p.editing && !!p.onCancelEdit && (
        <Pressable onPress={p.onCancelEdit} disabled={p.submitting} accessibilityRole="button" style={{ height: 40, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>수정 취소</Text>
        </Pressable>
      )}
    </View>
  );
}
