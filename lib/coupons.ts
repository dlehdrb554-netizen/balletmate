import { supabase } from "./supabase";

export type StudioCoupon = {
  id: string;
  title: string;
  description: string | null;
  discount_text: string | null;
  starts_at: string | null;
  ends_at: string | null;
};

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { savedAt: number; rows: StudioCoupon[] }>();
const inFlight = new Map<string, Promise<StudioCoupon[]>>();

export async function fetchCouponsForStudio(studioId: string): Promise<StudioCoupon[]> {
  if (!supabase) return [];
  const cached = cache.get(studioId);
  if (cached && Date.now() - cached.savedAt < CACHE_MS) return cached.rows;
  const pending = inFlight.get(studioId);
  if (pending) return pending;

  const request = (async () => {
    const now = Date.now();
    const { data, error } = await supabase
      .from("coupons")
      .select("id,title,description,discount_text,starts_at,ends_at")
      .eq("studio_id", studioId)
      .eq("is_active", true)
      .limit(20);
    if (error) throw error;
    const rows = ((data || []) as StudioCoupon[]).filter((coupon) => {
      const start = coupon.starts_at ? new Date(coupon.starts_at).getTime() : null;
      const end = coupon.ends_at ? new Date(coupon.ends_at).getTime() : null;
      return (start === null || (Number.isFinite(start) && start <= now)) &&
        (end === null || (Number.isFinite(end) && end >= now));
    });
    cache.set(studioId, { savedAt: now, rows });
    return rows;
  })().finally(() => {
    if (inFlight.get(studioId) === request) inFlight.delete(studioId);
  });
  inFlight.set(studioId, request);
  return request;
}

const isRunning = (coupon: { starts_at: string | null; ends_at: string | null }, now: number) => {
  const start = coupon.starts_at ? new Date(coupon.starts_at).getTime() : null;
  const end = coupon.ends_at ? new Date(coupon.ends_at).getTime() : null;
  return (start === null || (Number.isFinite(start) && start <= now)) &&
    (end === null || (Number.isFinite(end) && end >= now));
};

let eventIdsCache: { savedAt: number; ids: Set<string> } | null = null;
let eventIdsInFlight: Promise<Set<string>> | null = null;

/** Studios that currently run at least one active 할인·혜택 entry (shown to users as "이벤트"). */
export async function fetchActiveEventStudioIds(): Promise<Set<string>> {
  if (!supabase) return new Set();
  if (eventIdsCache && Date.now() - eventIdsCache.savedAt < CACHE_MS) return eventIdsCache.ids;
  if (eventIdsInFlight) return eventIdsInFlight;
  const client = supabase;
  eventIdsInFlight = (async () => {
    const ids = new Set<string>();
    const now = Date.now();
    const pageSize = 1000;
    for (let from = 0; from < 20000; from += pageSize) {
      const { data, error } = await client
        .from("coupons")
        .select("studio_id,starts_at,ends_at")
        .eq("is_active", true)
        .order("id")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      for (const row of (data || []) as { studio_id: string; starts_at: string | null; ends_at: string | null }[]) {
        if (isRunning(row, now)) ids.add(row.studio_id);
      }
      if (!data || data.length < pageSize) break;
    }
    eventIdsCache = { savedAt: now, ids };
    return ids;
  })().finally(() => { eventIdsInFlight = null; });
  return eventIdsInFlight;
}
