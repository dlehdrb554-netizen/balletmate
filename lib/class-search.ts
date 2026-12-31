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
const NAME_REQUEST_WINDOW_MS = 60_000;
const MAX_NAME_REQUESTS_PER_WINDOW = 20;
const MAX_NAME_CACHE_ENTRIES = 100;
const CLASS_ROWS_PAGE_SIZE = 1000;
let classRowsCache: { savedAt: number; rows: any[] } | null = null;
let classRowsInFlight: { promise: Promise<any[]>; invalidated: boolean } | null = null;
let nameCacheEpoch = 0;
let nameRequestTimes: number[] = [];
const nameCache = new Map<string, { savedAt: number; studioIds: string[] }>();
const nameInFlight = new Map<string, Promise<string[]>>();

export async function searchStudioIdsByClassName(query: string): Promise<string[]> {
  if (!supabase) return [];
  const normalized = toSearchLowerCase(query.trim());
  if (normalized.length < 2) return [];
  const now = Date.now();
  for (const [key, value] of nameCache) if (now - value.savedAt >= CACHE_MS) nameCache.delete(key);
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
  const requestedAt = Date.now();
  nameRequestTimes = nameRequestTimes.filter((time) => requestedAt - time < NAME_REQUEST_WINDOW_MS);
  if (nameRequestTimes.length >= MAX_NAME_REQUESTS_PER_WINDOW) {
    throw new Error("수업명 검색 한도에 도달했습니다. 잠시 후 다시 이용해 주세요.");
  }
  nameRequestTimes.push(requestedAt);
  const requestEpoch = nameCacheEpoch;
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
    if (requestEpoch === nameCacheEpoch) {
      if (!nameCache.has(normalized) && nameCache.size >= MAX_NAME_CACHE_ENTRIES) {
        const oldestKey = nameCache.keys().next().value;
        if (oldestKey) nameCache.delete(oldestKey);
      }
      nameCache.set(normalized, { savedAt: Date.now(), studioIds });
    }
    console.info("[BalletmateSearchTrace]",{stage:"class-title-query-complete",rows:data?.length??0,studios:studioIds.length,queryElapsedMs:Date.now()-startedAt,filterElapsedMs:Date.now()-filterStartedAt});
    return studioIds;
  })().catch((error) => {
    const index = nameRequestTimes.indexOf(requestedAt);
    if (index >= 0) nameRequestTimes.splice(index, 1);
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

/** Invalidate shared filter and keyword caches after an owner changes class data. */
export function invalidateClassSearchCache() {
  classRowsCache = null;
  const pending = classRowsInFlight;
  if (pending) pending.invalidated = true;
  classRowsInFlight = null;
  nameCacheEpoch += 1;
  nameCache.clear();
  nameInFlight.clear();
}

/** Every filter combination shares a complete, paginated class snapshot. */
async function loadClassRows(): Promise<any[]> {
  if (!supabase) return [];
  if (classRowsCache && Date.now() - classRowsCache.savedAt < CACHE_MS) return classRowsCache.rows;
  if (classRowsInFlight) return classRowsInFlight.promise;
  const client = supabase;
  const requestState = { invalidated: false, promise: Promise.resolve([] as any[]) };
  const request = (async () => {
    const rows: any[] = [];
    for (let offset = 0; ; offset += CLASS_ROWS_PAGE_SIZE) {
      const { data, error } = await client
        .from("classes")
        .select("studio_id,audience,level,class_type,duration_minutes,class_sessions(weekday,start_time)")
        .eq("is_active", true)
        .range(offset, offset + CLASS_ROWS_PAGE_SIZE - 1);
      if (error) throw error;
      const page = data || [];
      rows.push(...page);
      if (page.length < CLASS_ROWS_PAGE_SIZE) break;
    }
    if (requestState.invalidated) return loadClassRows();
    classRowsCache = { savedAt: Date.now(), rows };
    return rows;
  })().finally(() => {
    if (classRowsInFlight === requestState) classRowsInFlight = null;
  });
  requestState.promise = request;
  classRowsInFlight = requestState;
  return request;
}

/**
 * Returns studios with at least one class matching every selected class-level filter.
 * A studio matches only when its stored class and schedule data meet every selected filter.
 */
export async function searchStudiosByClassFilters(filters: ClassSearchFilters): Promise<string[]> {
  if (!supabase || !hasClassFilter(filters)) return [];
  const ids = new Set<string>();
  for (const row of await loadClassRows()) {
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
  return [...ids];
}
