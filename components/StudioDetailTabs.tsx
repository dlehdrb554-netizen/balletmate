/**
 * 학원 상세 — 수강료 · 시간표 · 리뷰 · 사진 · 소식 탭 (Figma "학원 상세 — 나머지 탭", 2026-12-18).
 *
 * 여백 규칙(B'): 섹션 위아래 28, 제목→내용 16, 카드 안 16, 카드 사이 12, 라벨→값 8, 글자 최소 12px.
 * 개인정보: 선생님 이름은 데이터로 모으거나 보여주지 않는다. 리뷰 본문에 사용자가 쓴 글만 그대로 보인다.
 * 데이터가 없는 항목(홀 이름, 원장 답글, 소식 종류, 수강생 사진)은 화면에 그리지 않는다.
 */
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Image, Linking, Alert, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/tokens";
import type { StudioClass } from "../lib/classes";
import type { StudioPublicPrice, StudioPublicSchedule } from "../lib/studio-public-materials";
import type { StudioCoupon } from "../lib/coupons";

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export type DetailColors = {
  isDark: boolean;
  ink: string; muted: string; sub: string; card: string; line: string; gap: string; chip: string;
};

function tone(c: DetailColors) {
  return {
    brandText: c.isDark ? "#D8C6FF" : palette.brand,
    pale: c.isDark ? "#2A2340" : palette.brandPale,
    stroke: c.isDark ? "#4A4652" : palette.stroke,
    okFg: c.isDark ? "#8FE0B0" : "#18794E",
    okBg: c.isDark ? "#214536" : "#E4F5EB",
    errFg: c.isDark ? "#FFB4AB" : "#C2413A",
    errBg: c.isDark ? "#3A2222" : "#FDECEA",
    star: "#F2B544",
    surface: c.isDark ? "#1D1D22" : "#FFFFFF",
  };
}

const won = (value: number) => value.toLocaleString("ko-KR") + "원";
const manwon = (value: number) => (value % 10000 === 0 ? (value / 10000).toLocaleString("ko-KR") + "만" : value.toLocaleString("ko-KR")) + "원";
const shortDate = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")}` : "";
};
const hhmm = (t?: string | null) => (t ? String(t).slice(0, 5) : "");
const addMinutes = (t: string, minutes: number) => {
  const [h, m] = t.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/* ---------- 공통 조각 ---------- */

function Section({ children, title, right, c }: { children: React.ReactNode; title?: string; right?: React.ReactNode; c: DetailColors }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 28, paddingBottom: 28, gap: 16 }}>
      {!!title && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 17, fontWeight: "700", color: c.ink }}>{title}</Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

function Tag({ text, fg, bg }: { text: string; fg: string; bg: string }) {
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: bg }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: fg }}>{text}</Text>
    </View>
  );
}

function Chips<T extends string>({ items, value, onChange, c }: { items: { id: T; label: string }[]; value: T; onChange: (id: T) => void; c: DetailColors }) {
  const t = tone(c);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {items.map(item => {
        const on = item.id === value;
        return (
          <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", borderWidth: 1, borderColor: on ? palette.brand : t.stroke, backgroundColor: on ? t.pale : "transparent" }}>
            <Text style={{ fontSize: 13, fontWeight: on ? "700" : "500", color: on ? t.brandText : c.muted }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Band({ c }: { c: DetailColors }) {
  return <View style={{ height: 8, backgroundColor: c.gap }} />;
}

function FooterNote({ text, onReport, c }: { text: string; onReport?: () => void; c: DetailColors }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 8, backgroundColor: c.gap }}>
      <Text style={{ fontSize: 12, lineHeight: 18, color: c.sub }}>{text}</Text>
      {onReport && (
        <Pressable onPress={onReport} hitSlop={6} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: c.muted }}>정보가 다르면 알려주세요</Text>
          <Ionicons name="chevron-forward" size={14} color={c.muted} />
        </Pressable>
      )}
    </View>
  );
}

function LinkCard({ label, onPress, c }: { label: string; onPress: () => void; c: DetailColors }) {
  const t = tone(c);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ height: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: t.stroke, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={c.sub} />
    </Pressable>
  );
}

function MoreButton({ label, onPress, c }: { label: string; onPress: () => void; c: DetailColors }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>{label}</Text>
    </Pressable>
  );
}

/* ---------- 수강료 ---------- */

type PriceRow = { key: string; title: string; meta: string; amount: number; unit: string; image?: string };
type PriceGroup = { name: string; rows: PriceRow[]; tag?: string };

function priceKind(period: string): "정기권" | "횟수권" | "무제한" | "1회 체험" {
  if (/체험|1회권|^1회$/.test(period)) return "1회 체험";
  if (/무제한|자유/.test(period)) return "무제한";
  if (/\d+\s*회권|\d+\s*회\b/.test(period) && !/주\s*\d+\s*회/.test(period)) return "횟수권";
  return "정기권";
}

export function PriceTab(props: {
  c: DetailColors; classes: StudioClass[]; publicPrices: StudioPublicPrice[]; events: StudioCoupon[]; coupon: boolean;
  onOpenImage: (url: string, group?: string[]) => void; onReport: () => void;
}) {
  const { c, classes, publicPrices, events, coupon } = props;
  const t = tone(c);
  const groups = useMemo<PriceGroup[]>(() => {
    const map = new Map<string, PriceRow[]>();
    const push = (name: string, row: PriceRow) => map.set(name, [...(map.get(name) || []), row]);
    classes.filter(item => Number(item.price || 0) > 0).forEach(item => {
      const days = new Set((item.class_sessions || []).map(s => s.weekday)).size;
      push("수업별", {
        key: "class-" + item.id, title: item.title, amount: Number(item.price), unit: "월",
        meta: [item.duration_minutes ? item.duration_minutes + "분" : null, item.level, days ? "주 " + days + "회" : null, item.audience === "kids" ? "키즈" : null].filter(Boolean).join(" · "),
      });
    });
    publicPrices.filter(item => Number(item.amount_krw || 0) > 0).forEach(item => {
      const period = String(item.price_period || "").trim();
      const kind = priceKind(period);
      push(kind, {
        key: "public-" + item.id, title: period || kind, amount: Number(item.amount_krw), image: item.image_url,
        unit: kind === "정기권" ? (/월|달|개월/.test(period) || !period ? "월" : "") : kind === "1회 체험" ? "1회" : "",
        meta: [item.frequency_per_week ? "주 " + item.frequency_per_week + "회" : null].filter(Boolean).join(" · "),
      });
    });
    const order = ["수업별", "정기권", "횟수권", "무제한", "1회 체험"];
    return order.filter(name => map.has(name)).map(name => ({ name, rows: map.get(name)!, tag: name === "1회 체험" && coupon ? "1회 쿠폰 사용 가능" : undefined }));
  }, [classes, publicPrices, coupon]);

  const all = groups.flatMap(g => g.rows);
  const twice = publicPrices.filter(item => item.frequency_per_week === 2 && Number(item.amount_krw || 0) > 0 && priceKind(String(item.price_period || "")) === "정기권").map(item => Number(item.amount_krw));
  const monthly = groups.filter(g => g.name === "수업별" || g.name === "정기권").flatMap(g => g.rows.map(r => r.amount));
  const basis = twice.length ? twice : monthly.length ? monthly : all.map(r => r.amount);
  const range = basis.length ? (Math.min(...basis) === Math.max(...basis) ? manwon(basis[0]) : manwon(Math.min(...basis)) + "~" + manwon(Math.max(...basis))) : "";
  const summaryLabel = twice.length ? "주 2회 한 달 기준" : monthly.length ? "한 달 수강료" : "등록된 가격";
  const imagesOnly = publicPrices.filter(item => !Number(item.amount_krw || 0) && item.image_url);
  const priceImages = publicPrices.filter(item => item.image_url);

  return (
    <View>
      <Section title="수강료" c={c}>
        {!!range && (
          <View style={{ padding: 16, borderRadius: 12, backgroundColor: c.card, gap: 8 }}>
            <Text style={{ fontSize: 13, color: c.muted }}>{summaryLabel}</Text>
            <Text style={{ fontSize: 22, fontWeight: "700", color: c.ink }}>{range}</Text>
            <Text style={{ fontSize: 12, color: c.sub }}>{groups.map(g => (g.name === "정기권" || g.name === "수업별") && g.rows.length > 1 ? g.name + " " + g.rows.length + "종" : g.name).join(" · ")}</Text>
          </View>
        )}
        {groups.map(group => (
          <View key={group.name}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4, paddingBottom: 4 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>{group.name}</Text>
              {!!group.tag && <Tag text={group.tag} fg={t.okFg} bg={t.okBg} />}
            </View>
            {group.rows.map(row => (
              <View key={row.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>{row.title}</Text>
                  {!!row.meta && <Text style={{ fontSize: 12, color: c.sub }}>{row.meta}</Text>}
                </View>
                <Text style={{ fontSize: 16, fontWeight: "700", color: c.ink }}>
                  {!!row.unit && <Text style={{ fontSize: 12, fontWeight: "500", color: c.muted }}>{row.unit} </Text>}
                  {won(row.amount)}
                </Text>
              </View>
            ))}
          </View>
        ))}
        {events.map(event => {
          const end = event.ends_at ? new Date(event.ends_at) : null;
          const endLabel = end && Number.isFinite(end.getTime()) ? `${end.getMonth() + 1}/${end.getDate()}까지` : "상시";
          return (
            <View key={event.id} style={{ padding: 16, borderRadius: 12, backgroundColor: t.pale, gap: 4 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>{event.title}{event.discount_text ? " " + event.discount_text : ""}</Text>
              <Text style={{ fontSize: 12, color: c.muted }}>{[endLabel, event.description].filter(Boolean).join(" · ")}</Text>
            </View>
          );
        })}
        {imagesOnly.length > 0 && !all.length && (
          <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted }}>학원이 가격표를 이미지로 올렸어요. 아래에서 확인해 주세요.</Text>
        )}
        {priceImages.length > 0 && <LinkCard label={priceImages.length > 1 ? `학원이 올린 가격표 이미지 ${priceImages.length}장` : "학원이 올린 가격표 이미지 보기"} onPress={() => props.onOpenImage(priceImages[0].image_url, priceImages.map((item: any) => String(item.image_url)))} c={c} />}
      </Section>
      <FooterNote text="가격은 학원 또는 관리자가 등록한 기준이에요. 등록비·의상비는 학원에 확인해 주세요." onReport={props.onReport} c={c} />
    </View>
  );
}

/* ---------- 시간표 ---------- */

type Slot = { key: string; start: string; end: string; title: string; meta: string };

export function ScheduleTab(props: {
  c: DetailColors; classes: StudioClass[]; publicSchedules: StudioPublicSchedule[];
  onOpenImage: (url: string, group?: string[]) => void; onReport: () => void;
}) {
  const { c, classes, publicSchedules } = props;
  const t = tone(c);
  const byDay = useMemo(() => {
    const days: Slot[][] = [[], [], [], [], [], [], []];
    classes.forEach(item => (item.class_sessions || []).forEach((s, i) => {
      if (s.weekday < 0 || s.weekday > 6 || !s.start_time) return;
      const start = hhmm(s.start_time);
      const end = s.end_time ? hhmm(s.end_time) : item.duration_minutes ? addMinutes(start, Number(item.duration_minutes)) : "";
      days[s.weekday].push({
        key: item.id + "-" + i, start, end, title: item.title,
        meta: [item.level, item.duration_minutes ? item.duration_minutes + "분" : null, item.audience === "kids" ? "키즈" : null, s.note].filter(Boolean).join(" · "),
      });
    }));
    days.forEach(list => list.sort((a, b) => a.start.localeCompare(b.start)));
    return days;
  }, [classes]);
  const today = new Date().getDay();
  const firstDay = byDay[today].length ? today : WEEK_ORDER.find(d => byDay[d].length) ?? 1;
  const [day, setDay] = useState(firstDay);
  const hasSessions = byDay.some(list => list.length);
  const slots = byDay[day] || [];
  const morning = slots.filter(s => s.start < "12:00"), afternoon = slots.filter(s => s.start >= "12:00");
  const sameTime = [...new Set(slots.map(s => s.start).filter((start, i, list) => list.indexOf(start) !== i))];
  const scheduleTexts = publicSchedules.map(item => String(item.schedule_text || "").trim()).filter(Boolean);

  const group = (label: string, list: Slot[]) => list.length > 0 && (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, paddingBottom: 4 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: c.ink }}>{label}</Text>
        <Text style={{ fontSize: 12, color: c.sub }}>{list.length}개 수업</Text>
      </View>
      {list.map(slot => (
        <View key={slot.key} style={{ flexDirection: "row", gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <Text style={{ width: 112, fontSize: 15, fontWeight: "700", color: c.ink }}>{slot.start}{slot.end ? " – " + slot.end : ""}</Text>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>{slot.title}</Text>
            {!!slot.meta && <Text style={{ fontSize: 12, color: c.sub }}>{slot.meta}</Text>}
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <View>
      <Section title="시간표" c={c}>
        {hasSessions ? <>
          <Text style={{ fontSize: 12, color: c.sub, marginTop: -8 }}>점이 있는 요일에 수업이 있어요</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {WEEK_ORDER.map(d => {
              const on = d === day, has = byDay[d].length > 0;
              return (
                <Pressable key={d} disabled={!has} onPress={() => setDay(d)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !has }} accessibilityLabel={DAYS[d] + "요일" + (has ? "" : ", 수업 없음")}
                  style={{ flex: 1, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 3, borderWidth: on ? 0 : 1, borderColor: t.stroke, backgroundColor: on ? palette.brand : "transparent" }}>
                  <Text style={{ fontSize: 15, fontWeight: on ? "700" : "500", color: on ? "#FFFFFF" : has ? c.ink : c.sub }}>{DAYS[d]}</Text>
                  <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: has ? (on ? "#FFFFFF" : palette.brand) : "transparent" }} />
                </Pressable>
              );
            })}
          </View>
          {group("오전", morning)}
          {group("오후", afternoon)}
          {sameTime.length > 0 && (
            <View style={{ padding: 16, borderRadius: 12, backgroundColor: c.card }}>
              <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted }}>{sameTime.join(", ")}에는 수업이 두 개 이상 같이 열려요. 레벨을 확인하고 골라 주세요.</Text>
            </View>
          )}
        </> : publicSchedules.length > 0 ? (
          <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted }}>학원이 시간표를 이미지로 올렸어요. 눌러서 크게 볼 수 있어요.</Text>
        ) : null}
        {scheduleTexts.map((text, i) => (
          <View key={"schedule-text-" + i} style={{ padding: 16, borderRadius: 12, backgroundColor: c.card }}>
            <Text style={{ fontSize: 13, lineHeight: 20, color: c.ink }}>{text}</Text>
          </View>
        ))}
        {publicSchedules.length > 0 && (hasSessions
          ? <LinkCard label="학원이 올린 시간표 이미지 보기" onPress={() => props.onOpenImage(publicSchedules[0].image_url, publicSchedules.filter((item: any) => item.image_url).map((item: any) => String(item.image_url)))} c={c} />
          : publicSchedules.map(item => (
            <Pressable key={"schedule-image-" + item.id} onPress={() => props.onOpenImage(item.image_url, publicSchedules.filter((row: any) => row.image_url).map((row: any) => String(row.image_url)))} accessibilityRole="imagebutton" accessibilityLabel="시간표 이미지 크게 보기">
              <Image source={{ uri: item.image_url }} style={{ width: "100%", height: 260, borderRadius: 12, backgroundColor: c.card }} resizeMode="contain" />
            </Pressable>
          )))}
      </Section>
      <FooterNote text="시간표는 학원 또는 관리자가 등록한 기준이에요. 휴강·변경은 소식 탭을 확인해 주세요." onReport={props.onReport} c={c} />
    </View>
  );
}

/* ---------- 리뷰 ---------- */

type ReviewFilter = "all" | "verified" | "오전" | "오후";

export function ReviewsTab(props: {
  c: DetailColors; reviews: any[]; loading: boolean; failed: boolean; myUserId?: string | null;
  onWrite: () => void; onEdit: (item: any) => void; onDelete: (item: any) => void; onReport: (id: string) => void;
  cleanText: (value: any) => string;
}) {
  const { c, reviews } = props;
  const t = tone(c);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [limit, setLimit] = useState(10);
  const count = reviews.length;
  const avg = count ? reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count : 0;
  const answered = reviews.filter(r => r.hands_on_frequency);
  const bars = (["자주 해요", "가끔 해요", "안 해요"] as const).map(label => ({ label, rate: answered.length ? answered.filter(r => r.hands_on_frequency === label).length / answered.length : 0 }));
  const verifiedCount = reviews.filter(r => !!r.verified_at).length;
  const chips: { id: ReviewFilter; label: string }[] = [
    { id: "all", label: "전체" },
    ...(verifiedCount ? [{ id: "verified" as const, label: "수강 인증 " + verifiedCount }] : []),
    ...(reviews.some(r => r.time_band === "오전") ? [{ id: "오전" as const, label: "오전" }] : []),
    ...(reviews.some(r => r.time_band === "오후") ? [{ id: "오후" as const, label: "오후" }] : []),
  ];
  const shown = reviews.filter(r => filter === "all" ? true : filter === "verified" ? !!r.verified_at : r.time_band === filter);

  if (props.loading && !count) return <ActivityIndicator color={palette.brand} style={{ margin: 32 }} />;
  if (!count && props.failed) return (
    <Section title="리뷰" c={c}>
      <Text style={{ fontSize: 13, color: c.muted, textAlign: "center", paddingVertical: 12 }}>리뷰를 불러오지 못했어요. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.</Text>
    </Section>
  );
  if (!count) return (
    <Section title="리뷰" c={c}>
      <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: c.ink }}>아직 리뷰가 없어요</Text>
        <Text style={{ fontSize: 13, color: c.muted, textAlign: "center" }}>다녀보셨다면 요일·시간대·핸즈온을 남겨 주세요.{"\n"}다른 분들께 큰 도움이 돼요.</Text>
      </View>
      <Pressable onPress={props.onWrite} accessibilityRole="button" style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.brand }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>첫 리뷰 쓰기</Text>
      </Pressable>
    </Section>
  );

  return (
    <View>
      <Section title={"리뷰 " + count} c={c}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 20, padding: 16, borderRadius: 12, backgroundColor: c.card }}>
          <View style={{ alignItems: "center", gap: 4 }}>
            <Text style={{ fontSize: 30, fontWeight: "700", color: c.ink }}>{avg.toFixed(1)}</Text>
            <Text style={{ fontSize: 12, color: t.star }}>{"★".repeat(Math.round(avg))}{"☆".repeat(5 - Math.round(avg))}</Text>
            {verifiedCount > 0 && <Text style={{ fontSize: 12, color: c.sub }}>수강 인증 {verifiedCount}</Text>}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.muted }}>핸즈온(자세 교정)</Text>
            {answered.length ? bars.map(bar => (
              <View key={bar.label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ width: 56, fontSize: 12, color: c.muted }}>{bar.label}</Text>
                <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.isDark ? "#38383F" : "#E4DFEC", overflow: "hidden" }}>
                  <View style={{ width: `${Math.round(bar.rate * 100)}%`, height: 6, borderRadius: 3, backgroundColor: palette.brand }} />
                </View>
                <Text style={{ width: 34, textAlign: "right", fontSize: 12, fontWeight: "700", color: c.ink }}>{Math.round(bar.rate * 100)}%</Text>
              </View>
            )) : <Text style={{ fontSize: 12, color: c.sub }}>아직 답한 리뷰가 없어요</Text>}
          </View>
        </View>
        <Pressable onPress={props.onWrite} accessibilityRole="button" style={{ height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: t.stroke }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>수강 경험 리뷰 쓰기</Text>
        </Pressable>
      </Section>
      <Band c={c} />
      <Section title="전체 리뷰" c={c}>
        {chips.length > 1 && <Chips items={chips} value={filter} onChange={id => { setFilter(id); setLimit(10); }} c={c} />}
        {shown.slice(0, limit).map(item => {
          const mine = !!props.myUserId && item.user_id === props.myUserId;
          const meta = [item.age_group, item.level,
            Array.isArray(item.weekdays) && item.weekdays.length ? item.weekdays.map((d: number) => DAYS[d]).join("·") : null,
            item.time_band, item.duration_minutes ? item.duration_minutes + "분" : null,
            item.hands_on_frequency ? "핸즈온 " + item.hands_on_frequency : null].filter(Boolean).join(" · ");
          const pros = props.cleanText(item.pros), cons = props.cleanText(item.cons), body = props.cleanText(item.content);
          return (
            <View key={String(item.id)} style={{ padding: 16, borderRadius: 12, borderWidth: 1, borderColor: c.line, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 12, color: t.star }}>{"★".repeat(Number(item.rating))}{"☆".repeat(5 - Number(item.rating))}</Text>
                {!!item.verified_at && <Tag text="수강 인증" fg={t.okFg} bg={t.okBg} />}
                {mine && <Tag text="내 리뷰" fg={t.brandText} bg={t.pale} />}
                <View style={{ flex: 1 }} />
                <Text style={{ fontSize: 12, color: c.sub }}>{shortDate(item.created_at)}</Text>
              </View>
              {!!meta && <Text style={{ fontSize: 12, color: c.sub }}>{meta}</Text>}
              {pros || cons ? <>
                {!!pros && <View style={{ flexDirection: "row", gap: 8 }}><Text style={{ fontSize: 13, fontWeight: "700", color: t.brandText }}>좋아요</Text><Text style={{ flex: 1, fontSize: 14, lineHeight: 21, color: c.ink }}>{pros}</Text></View>}
                {!!cons && <View style={{ flexDirection: "row", gap: 8 }}><Text style={{ fontSize: 13, fontWeight: "700", color: c.muted }}>아쉬워요</Text><Text style={{ flex: 1, fontSize: 14, lineHeight: 21, color: c.ink }}>{cons}</Text></View>}
              </> : <Text style={{ fontSize: 14, lineHeight: 21, color: c.ink }}>{body || "내용 없음"}</Text>}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
                {mine && <>
                  <Pressable onPress={() => props.onEdit(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel="내 리뷰 수정" style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center" }}><Text style={{ fontSize: 12, fontWeight: "700", color: t.brandText }}>수정</Text></Pressable>
                  <Pressable onPress={() => props.onDelete(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel="내 리뷰 삭제" style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center" }}><Text style={{ fontSize: 12, fontWeight: "700", color: t.errFg }}>삭제</Text></Pressable>
                </>}
                <Pressable onPress={() => props.onReport(String(item.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel="리뷰 신고" style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center" }}><Text style={{ fontSize: 12, color: c.sub }}>신고</Text></Pressable>
              </View>
            </View>
          );
        })}
        {!shown.length && <Text style={{ fontSize: 13, color: c.muted }}>조건에 맞는 리뷰가 없어요.</Text>}
        {shown.length > limit && <MoreButton label={`리뷰 ${Math.min(10, shown.length - limit)}개 더 보기`} onPress={() => setLimit(l => l + 10)} c={c} />}
      </Section>
    </View>
  );
}

/* ---------- 사진 ---------- */

export function PhotosTab(props: {
  c: DetailColors; images: any[]; loading: boolean; failedIds: string[];
  onOpen: (url: string) => void; onFail: (id: string) => void; onOwner: () => void;
}) {
  const { c } = props;
  const [limit, setLimit] = useState(12);
  const list = props.images.filter(item => item?.image_url);
  if (props.loading && !list.length) return <ActivityIndicator color={palette.brand} style={{ margin: 32 }} />;
  return (
    <View>
      <Section title={list.length ? "사진 " + list.length : "사진"} c={c}>
        {list.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, borderRadius: 12, overflow: "hidden" }}>
            {list.slice(0, limit).map(item => {
              const id = String(item.id);
              const failed = props.failedIds.includes(id);
              return (
                <Pressable key={id} disabled={failed} onPress={() => props.onOpen(item.image_url)} accessibilityRole="imagebutton" accessibilityLabel="사진 크게 보기"
                  style={{ width: "32.5%", flexGrow: 1, maxWidth: "33.4%", aspectRatio: 1, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
                  {failed ? <Ionicons name="image-outline" size={20} color={c.sub} />
                    : <Image source={{ uri: item.image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" onError={() => props.onFail(id)} />}
                  {item.is_representative && !failed && (
                    <View style={{ position: "absolute", left: 6, top: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.5)" }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>대표</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 20 }}>
            <Ionicons name="images-outline" size={28} color={c.sub} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>아직 등록된 사진이 없어요</Text>
          </View>
        )}
        {list.length > limit && <MoreButton label={`사진 ${list.length - limit}장 더 보기`} onPress={() => setLimit(l => l + 24)} c={c} />}
      </Section>
      <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 8, backgroundColor: c.gap }}>
        <Text style={{ fontSize: 12, lineHeight: 18, color: c.sub }}>학원이 올린 사진이에요. 학원 관리자라면 사진을 직접 올리고 대표 사진을 고를 수 있어요.</Text>
        <Pressable onPress={props.onOwner} hitSlop={6} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: c.muted }}>학원 관리자 등록하기</Text>
          <Ionicons name="chevron-forward" size={14} color={c.muted} />
        </Pressable>
      </View>
    </View>
  );
}

/* ---------- 소식 ---------- */

const BLOG = /(blog\.naver\.com|m\.blog\.naver\.com|blog\.daum\.net|tistory\.com)/i;

export function NoticesTab(props: {
  c: DetailColors; notices: any[]; loading: boolean; hasMore: boolean; events: StudioCoupon[];
  description: string; websiteUrl?: string | null; sourceUrl?: string | null;
  cleanText: (value: any) => string; onReport: () => void;
}) {
  const { c, notices, events } = props;
  const t = tone(c);
  const [open, setOpen] = useState<string | null>(null);
  const blog = props.websiteUrl && BLOG.test(props.websiteUrl) ? props.websiteUrl : props.sourceUrl && BLOG.test(props.sourceUrl) ? props.sourceUrl : null;
  const homepage = props.websiteUrl && !BLOG.test(props.websiteUrl) ? props.websiteUrl : null;
  const openUrl = (url: string) => Linking.openURL(url).catch(() => Alert.alert("링크 열기", "페이지를 열 수 없어요."));
  const description = props.description && props.description !== "등록된 소개가 없습니다." ? props.description : "";

  return (
    <View>
      <Section title="학원 소식" c={c}>
        {events.map(event => {
          const fmt = (iso?: string | null) => { const d = iso ? new Date(iso) : null; return d && Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()}` : ""; };
          const period = [fmt(event.starts_at), fmt(event.ends_at)].filter(Boolean).join(" ~ ");
          return (
            <View key={"event-" + event.id} style={{ padding: 16, borderRadius: 12, backgroundColor: t.pale, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Tag text="진행 중 이벤트" fg="#FFFFFF" bg={palette.brand} />
                {!!period && <Text style={{ fontSize: 12, color: c.muted }}>{period}</Text>}
              </View>
              <Text style={{ fontSize: 16, fontWeight: "700", color: c.ink }}>{event.title}{event.discount_text ? " " + event.discount_text : ""}</Text>
              {!!event.description && <Text style={{ fontSize: 13, lineHeight: 20, color: c.muted }}>{props.cleanText(event.description)}</Text>}
            </View>
          );
        })}
        {notices.length > 0 ? (
          <View>
            {notices.map(item => {
              const id = String(item?.id ?? "notice");
              const expanded = open === id;
              return (
                <Pressable key={"notice-" + id} onPress={() => setOpen(expanded ? null : id)} accessibilityRole="button" accessibilityState={{ expanded }}
                  style={{ paddingVertical: 16, gap: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Tag text="공지" fg={c.muted} bg={c.chip} />
                    <Text numberOfLines={expanded ? undefined : 1} style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: "700", color: c.ink }}>{props.cleanText(item?.title) || "공지"}</Text>
                    <Text style={{ fontSize: 12, color: c.sub }}>{shortDate(item?.created_at)}</Text>
                  </View>
                  <Text numberOfLines={expanded ? undefined : 2} style={{ fontSize: 13, lineHeight: 20, color: c.muted }}>{props.cleanText(item?.body) || "내용이 없어요."}</Text>
                </Pressable>
              );
            })}
            {props.loading && <ActivityIndicator color={palette.brand} style={{ marginTop: 16 }} />}
            {!props.loading && !props.hasMore && notices.length > 3 && <Text style={{ fontSize: 12, color: c.sub, textAlign: "center", marginTop: 16 }}>모든 소식을 확인했어요.</Text>}
          </View>
        ) : props.loading ? <ActivityIndicator color={palette.brand} /> : !events.length && (
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 20 }}>
            <Ionicons name="megaphone-outline" size={28} color={c.sub} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: c.ink }}>아직 올라온 소식이 없어요</Text>
          </View>
        )}
      </Section>
      {(!!description || !!homepage || !!blog) && <>
        <Band c={c} />
        <Section title="학원 소개" c={c}>
          {!!description && <Text style={{ fontSize: 14, lineHeight: 22, color: c.ink }}>{description}</Text>}
          {!!homepage && <LinkCard label="공식 홈페이지" onPress={() => openUrl(homepage)} c={c} />}
          {!!blog && <LinkCard label="공식 블로그" onPress={() => openUrl(blog)} c={c} />}
        </Section>
      </>}
      <FooterNote text="소식은 학원 관리자가 올려요. 일정이 바뀌면 이 탭에 먼저 올라와요." onReport={props.onReport} c={c} />
    </View>
  );
}
