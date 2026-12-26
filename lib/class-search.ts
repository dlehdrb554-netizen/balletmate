import { supabase } from "./supabase";
import { toSearchLowerCase } from "./studios";

export type ClassSearchFilters = {
  audiences?: Array<"adult" | "kids">;
  level?: string | null;
  classType?: string | null;
  weekdays?: number[] | null;
  weekdayGroup?: "평일" | "주말" | null;
  timeOfDay?: "오전" | "오후" | null;
  durationMinutes?: number | null;
};

const CACHE_MS = 2 * 60_000;
const MAX_REQUESTS_PER_SESSION = 20;
const cache = new Map<string, { savedAt: number; studioIds: string[] }>();
const inFlight = new Map<string, Promise<string[]>>();
let requestCount = 0;
const nameCache = new Map<string, { savedAt: number; studioIds: string[] }>();
const nameInFlight = new Map<string, Promise<string[]>>();

export async function searchStudioIdsByClassName(query: string): Promise<string[]> {
  if (!supabase) return [];
  const normalized = toSearchLowerCase(query.trim());
  if (normalized.length < 2) return [];
  const cached = nameCache.get(normalized);
  if (cached && Date.now() - cached.savedAt < CACHE_MS) {
    console.info("[BalletmateSearchTrace]",{stage:"class-title-cache-hit",studios:cached.studioIds.length,queryLength:normalized.length});
    return cached.studioIds;
  }
  const existing = nameInFlight.get(normalized);
  if (existing) {
    console.info("[BalletmateSearchTrace]",{stage:"class-title-inflight-join",queryLength:normalized.length});
    return existing;
  }
  console.info("[BalletmateSearchTrace]",{stage:"class-title-cache-miss",queryLength:normalized.length});
  if (requestCount >= MAX_REQUESTS_PER_SESSION) {
    throw new Error("수업명 검색 한도에 도달했습니다. 잠시 후 다시 이용해 주세요.");
  }
  requestCount += 1;
  const request = (async () => {
    const startedAt=Date.now();
    console.info("[BalletmatePerf]",{stage:"class-title-query-start",queryLength:query.trim().length});
    const { data, error } = await supabase
      .from("classes")
      .select("studio_id,title")
      .eq("is_active", true)
      .ilike("title", "%" + query.trim() + "%")
      .limit(100);
    if (error) {
      console.warn("[BalletmateSearchTrace]",{stage:"class-title-query-error",elapsedMs:Date.now()-startedAt,code:error.code??null});
      throw error;
    }
    const filterStartedAt=Date.now();
    const studioIds = [...new Set<string>((data || [])
      .filter((row: any) => toSearchLowerCase(String(row.title || "")).includes(normalized))
      .map((row: any) => row.studio_id)
      .filter((id: any): id is string => typeof id === "string"))];
    nameCache.set(normalized, { savedAt: Date.now(), studioIds });
    console.info("[BalletmateSearchTrace]",{stage:"class-title-query-complete",rows:data?.length??0,studios:studioIds.length,queryElapsedMs:Date.now()-startedAt,filterElapsedMs:Date.now()-filterStartedAt});
    return studioIds;
  })().catch((error) => {
    requestCount = Math.max(0, requestCount - 1);
    throw error;
  }).finally(() => {
    if (nameInFlight.get(normalized) === request) nameInFlight.delete(normalized);
  });
  nameInFlight.set(normalized, request);
  return request;
}

const hasClassFilter = (f: ClassSearchFilters) =>
  !!(f.audiences?.length || f.level || f.classType || f.weekdays?.length || f.weekdayGroup || f.timeOfDay || f.durationMinutes);

function matchesTime(value: string, period: "오전" | "오후") {
  const hour = Number(value.slice(0, 2));
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return false;
  if (period === "오전") return hour >= 5 && hour < 12;
  return hour >= 12;
}

/**
 * Returns studios with at least one class matching every selected class-level filter.
 * A studio matches only when its stored class and schedule data meet every selected filter.
 */
export async function searchStudiosByClassFilters(filters: ClassSearchFilters): Promise<string[]> {
  if (!supabase || !hasClassFilter(filters)) return [];
  const key = JSON.stringify({
    audiences: filters.audiences || [],
    level: filters.level || null,
    classType: filters.classType || null,
    weekdays: filters.weekdays || [],
    weekdayGroup: filters.weekdayGroup || null,
    timeOfDay: filters.timeOfDay || null,
    durationMinutes: filters.durationMinutes ?? null,
  });
  const cached = cache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_MS) return cached.studioIds;
  const existing = inFlight.get(key);
  if (existing) return existing;
  if (requestCount >= MAX_REQUESTS_PER_SESSION) {
    throw new Error("수업 조건 검색 한도에 도달했습니다. 잠시 후 다시 이용해 주세요.");
  }

  requestCount += 1;
  const request = (async () => {
    const { data, error } = await supabase
      .from("classes")
      .select("studio_id,audience,level,class_type,duration_minutes,class_sessions(weekday,start_time)")
      .eq("is_active", true)
      .limit(1000);
    if (error) throw error;

    const ids = new Set<string>();
    for (const row of (data || []) as any[]) {
      if (!row.studio_id) continue;
      if (filters.audiences?.length && row.audience !== "all" && !filters.audiences.includes(row.audience)) continue;
      if (filters.level && !String(row.level || "").trim().includes(filters.level)) continue;
      if (filters.classType && String(row.class_type || "").trim() !== filters.classType) continue;
      if (filters.durationMinutes && Number(row.duration_minutes) !== filters.durationMinutes) continue;

      const sessions = Array.isArray(row.class_sessions) ? row.class_sessions : [];
      if (filters.weekdays?.length || filters.weekdayGroup || filters.timeOfDay) {
        const selectedDays = new Set((filters.weekdays || []).map(Number));
        const selectedTime = filters.timeOfDay;
        const selectedWeekdayGroup = filters.weekdayGroup;
        const hasSelectedWeekdays = !!filters.weekdays?.length;
        const matchingSession = sessions.some((session: any) => {
          const day = Number(session.weekday);
          const dayMatches = hasSelectedWeekdays
            ? selectedDays.has(day)
            : !selectedWeekdayGroup || (selectedWeekdayGroup === "평일" ? day >= 1 && day <= 5 : day === 0 || day === 6);
          const timeMatches = !selectedTime ||
            (typeof session.start_time === "string" && matchesTime(session.start_time, selectedTime));
          return dayMatches && timeMatches;
        });
        if (!matchingSession) continue;
      }
      ids.add(row.studio_id);
    }
    const studioIds = [...ids];
    cache.set(key, { savedAt: Date.now(), studioIds });
    return studioIds;
  })().catch((error) => {
    requestCount = Math.max(0, requestCount - 1);
    throw error;
  }).finally(() => {
    if (inFlight.get(key) === request) inFlight.delete(key);
  });
  inFlight.set(key, request);
  return request;
}
