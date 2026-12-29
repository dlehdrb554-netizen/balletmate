import { supabase } from "./supabase";

export type BalletShopStore = { name?: string; address: string };

export type BalletShop = {
  id: string;
  name: string;
  sells_online: boolean;
  /** 방문할 수 있는 오프라인 매장이 있는지 */
  has_store: boolean;
  region: string | null;
  stores: BalletShopStore[];
  note: string | null;
  website_url: string | null;
  instagram_url: string | null;
};

/** 공개된 발레복샵 목록 (supabase/ballet_shops.sql). */
export async function fetchBalletShops(): Promise<BalletShop[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("ballet_shops")
    .select("id,name,sells_online,has_store,region,stores,note,website_url,instagram_url")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data || []) as BalletShop[];
}

/** 커뮤니티에 입구를 보일지 정하는 개수. 표가 아직 없거나 조회에 실패하면 0이라 입구가 숨는다. */
export async function countBalletShops(): Promise<number> {
  if (!supabase) return 0;
  const { count, error } = await supabase.from("ballet_shops").select("id", { count: "exact", head: true }).eq("is_active", true);
  return error ? 0 : count || 0;
}
