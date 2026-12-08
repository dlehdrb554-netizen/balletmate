import { supabase } from "./supabase";

export type StudioSortCounts = { views: number; favorites: number; reviews: number };

/**
 * 목록 정렬(많이 본 순 · 찜 많은 순 · 리뷰 많은 순)용 집계.
 * Supabase 함수 `get_studio_sort_counts` (supabase/studio_list_sort_counts.sql) 가 필요하다.
 * 함수가 아직 없거나 오류가 나면 예외를 던진다.
 */
export async function fetchStudioSortCounts(studioIds: string[]): Promise<Record<string, StudioSortCounts>> {
  if (!supabase) throw new Error("Supabase is not configured");
  // Only registered studios have uuid ids (Kakao live-search places do not).
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ids = [...new Set(studioIds)].filter(id => UUID.test(id)).slice(0, 500);
  if (!ids.length) return {};
  const { data, error } = await supabase.rpc("get_studio_sort_counts", { p_studio_ids: ids });
  if (error) throw error;
  const result: Record<string, StudioSortCounts> = {};
  for (const row of (data || []) as { studio_id: string; view_count: number; favorite_count: number; review_count: number }[]) {
    result[row.studio_id] = {
      views: Number(row.view_count) || 0,
      favorites: Number(row.favorite_count) || 0,
      reviews: Number(row.review_count) || 0,
    };
  }
  return result;
}
