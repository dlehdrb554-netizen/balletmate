import { supabase } from "./supabase";

export type StudioRecord = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  district: string | null;
  address: string | null;
  tags: string[] | null;
  coupon_available: boolean | null;
  adult_classes: boolean | null;
  kids_classes: boolean | null;
  levels: string[] | null;
  days: string[] | null;
  time_slots: string[] | null;
  duration_minutes: number | null;
  rating: number | null;
  description: string | null;
  phone: string | null;
  website_url: string | null;
  source_url: string | null;
  source_name: string | null;
  is_kakao_live_search?: boolean;
  representative_image_path?: string | null;
  verified_at: string | null;
  class_durations?: number[] | null;
};

async function attachStudioLogoPaths(rows: StudioRecord[]): Promise<StudioRecord[]> {
  // Kept as a compatibility wrapper for existing callers; logo data is no longer part of the app.
  return rows;
}

const studioCache = new Map<string, StudioRecord[]>();
const MAX_NETWORK_SEARCHES_PER_APP_SESSION = 40;

function logStudioFallback(stage: string, error: { code?: string; message?: string; details?: string; hint?: string } | null | undefined) {
  if (!error) return;
  console.warn("[studio-search] fallback activated", {
    stage,
    code: error.code ?? null,
    message: error.message ?? "Unknown database error",
    details: error.details ?? null,
    hint: error.hint ?? null,
  });
}

// Prevent unrelated medical, lodging and leisure businesses from database-first search.
export function isExcludedStudioSearchResult(name: string): boolean {
  return /(산부인과|여성의원|비뇨기과|피부과|정형외과|내과|외과|안과|치과|이비인후과|소아과|의원|병원|의료원|보건소|약국|한의원|요양원|산후조리원|모텔|호텔|숙박|사우나|찜질방|목욕탕)/i.test(String(name||""));
}
const networkSearchQuota = ((globalThis as any).__balletmateNetworkSearchQuota ||= { count: 0 }) as { count: number };

async function fetchStudiosInternal(): Promise<StudioRecord[]> {
  if (!supabase) return [];
  const client = supabase;
  const key = "all";
  const cached = studioCache.get(key);
  if (cached) { console.info("[BalletmatePerf]", {stage:"directory-cache-hit",rows:cached.length}); return cached; }
  const startedAt=Date.now();
  console.info("[BalletmatePerf]", {stage:"directory-fetch-start"});
  if (networkSearchQuota.count >= MAX_NETWORK_SEARCHES_PER_APP_SESSION) throw new Error("이번 앱 실행 중 지도 검색 한도(40회)에 도달했습니다. 잠시 후 앱을 다시 실행해 주세요.");
  networkSearchQuota.count += 1;

  const selectColumns = "id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at";
  const searchColumns = "search_days,search_time_slots,search_levels,search_class_durations,search_adult,search_kids";
  const PAGE_SIZE = 500;
  const PAGE_CONCURRENCY = 3;
  // Build a fresh Supabase query for every page: range() mutates its builder.
  // Stable secondary ordering prevents equal academy names crossing page boundaries.
  const readPages = async (createQuery: () => any) => {
    const collected: any[] = [];
    const readPage = async (offset: number) => {
      const pageStartedAt=Date.now();
      const page = await createQuery().range(offset, offset + PAGE_SIZE - 1);
      console.info("[BalletmatePerf]", {stage:"directory-page",offset,rows:page.data?.length??0,elapsedMs:Date.now()-pageStartedAt,error:!!page.error});
      return { offset, data: page.data || [], error: page.error };
    };

    const firstPage = await readPage(0);
    if (firstPage.error) return { data: null, error: firstPage.error };
    collected.push(...firstPage.data);
    if (firstPage.data.length < PAGE_SIZE) return { data: collected, error: null };

    for (let offset = PAGE_SIZE; ; offset += PAGE_SIZE * PAGE_CONCURRENCY) {
      const pages = await Promise.all(
        Array.from({ length: PAGE_CONCURRENCY }, (_, index) =>
          readPage(offset + index * PAGE_SIZE)
        )
      );
      for (const page of pages) {
        if (page.error) return { data: null, error: page.error };
        collected.push(...page.data);
        if (page.data.length < PAGE_SIZE) return { data: collected, error: null };
      }
    }
  };
  const result = await readPages(() =>
    client.from("studio_map_search_app_with_source")
      .select(selectColumns + "," + searchColumns)
      .order("name")
      .order("id")
  );

  let rows: StudioRecord[];
  if (result.error) {
    logStudioFallback("map-view-to-studios", result.error);
    const fallback = await readPages(() =>
      client.from("studios").select(selectColumns).eq("is_active", true).order("name").order("id")
    );
    if (fallback.error) {
      logStudioFallback("studios-to-legacy-columns", fallback.error);
      const legacy = await readPages(() =>
        client.from("studios")
          .select("id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at")
          .eq("is_active", true).order("name").order("id")
      );
      if(legacy.error) {
        logStudioFallback("legacy-query-failed", legacy.error);
        throw legacy.error;
      }
      rows=(legacy.data??[]).map((row:any)=>({...row,class_durations:[]})) as StudioRecord[];
    } else rows=(fallback.data??[]).map((row:any)=>({...row,class_durations:[]})) as StudioRecord[];
  } else {
    rows=(result.data??[]).map((row:any)=>({...row,days:[...new Set([...(row.days||[]),...(row.search_days||[])])],time_slots:[...new Set([...(row.time_slots||[]),...(row.search_time_slots||[])])],levels:[...new Set([...(row.levels||[]),...(row.search_levels||[])])],adult_classes:!!row.adult_classes||!!row.search_adult,kids_classes:!!row.kids_classes||!!row.search_kids,class_durations:row.search_class_durations||[]})) as StudioRecord[];
  }
  rows=await attachStudioLogoPaths(rows);
  // Keep the complete academy directory in memory for the lifetime of this app process.
  studioCache.set(key, rows);
  console.info("[BalletmatePerf]", {stage:"directory-fetch-complete",rows:rows.length,elapsedMs:Date.now()-startedAt});
  return rows;
}

 
/**
 * Coalesce simultaneous requests for the same map viewport.
 * Map gestures and screen refreshes can otherwise issue duplicate Supabase reads
 * before the 90-second cache is populated.
 */
const studioNameSearchCache = new Map<string, { savedAt: number; rows: StudioRecord[] }>();
const studioNameSearchInFlight = new Map<string, Promise<StudioRecord[]>>();
const STUDIO_NAME_SEARCH_CACHE_MS = 5 * 60_000;

export function invalidateStudioDirectoryCache(): void {
  studioCache.clear();
  studioNameSearchCache.clear();
}

export function searchStudiosByName(query:string, options?:{limit?:number;center?:{latitude:number;longitude:number};bounds?:{north:number;south:number;east:number;west:number}}):Promise<StudioRecord[]> {
  if(!supabase)return Promise.resolve([]);
  const term=query.trim().replace(/[%_,()]/g," ").replace(/\s+/g," ").trim();
  if(term.length<2)return Promise.resolve([]);
  const resultLimit=Math.max(1,Math.min(10,Math.floor(options?.limit??10)));
  const center=options?.center;
  const bounds=options?.bounds;
  const spatial=[center?.latitude,center?.longitude,bounds?.north,bounds?.south,bounds?.east,bounds?.west]
    .map(value=>Number.isFinite(value)?Number(value).toFixed(5):"").join(",");
  const cacheKey=term.toLocaleLowerCase("ko-KR")+":"+resultLimit+":"+spatial;
  const cached=studioNameSearchCache.get(cacheKey);
  if(cached&&Date.now()-cached.savedAt<STUDIO_NAME_SEARCH_CACHE_MS){
    console.info("[BalletmateSearchTrace]",{stage:"academy-search-cache-hit",rows:cached.rows.length,queryLength:term.length});
    return Promise.resolve(cached.rows);
  }
  const pending=studioNameSearchInFlight.get(cacheKey);
  if(pending){
    console.info("[BalletmateSearchTrace]",{stage:"academy-search-inflight-join",queryLength:term.length});
    return pending;
  }
  console.info("[BalletmateSearchTrace]",{stage:"academy-search-cache-miss",queryLength:term.length});

  const request=(async()=>{
    const startedAt=Date.now();
    console.info("[BalletmatePerf]", {stage:"academy-query-start",queryLength:term.length,limit:resultLimit});
    const columns="id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at";
    const compact=(value:string)=>value.toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_/-]/g,"");
    const variants=[...new Set([term,compact(term),...term.split(/\s+/).filter(token=>token.length>=2)])];
    const patterns=variants.flatMap(value=>[`name.ilike.%${value}%`,`district.ilike.%${value}%`,`address.ilike.%${value}%`]);
    let data:any[]|null=null;
    const rpcStartedAt=Date.now();
    const rpcResult=await supabase!.rpc("search_studios",{
      p_query:term,p_lat:center?.latitude??null,p_lng:center?.longitude??null,
      p_north:bounds?.north??null,p_south:bounds?.south??null,
      p_east:bounds?.east??null,p_west:bounds?.west??null,p_limit:resultLimit
    });
    console.info("[BalletmatePerf]", {stage:"academy-rpc-complete",elapsedMs:Date.now()-rpcStartedAt,rows:rpcResult.data?.length??0,error:!!rpcResult.error});
    if(!rpcResult.error){
      data=Array.isArray(rpcResult.data)?rpcResult.data:[];
    }else{
      const rpcCode=String((rpcResult.error as any)?.code||"");
      const rpcMessage=String((rpcResult.error as any)?.message||"");
      const functionUnavailable=rpcCode==="PGRST202"||rpcCode==="42883"||/function .*search_studios.*(not found|schema cache)/i.test(rpcMessage);
      if(!functionUnavailable)throw rpcResult.error;
      logStudioFallback("search-studios-rpc",rpcResult.error);
      const fallback=await supabase!.from("studios").select(columns)
        .eq("is_active",true).or(patterns.join(",")).order("name").limit(resultLimit);
      if(fallback.error)throw fallback.error;
      data=fallback.data||[];
    }
    const mappingStartedAt=Date.now();
    const rows=await attachStudioLogoPaths((data||[]).filter((row:any)=>studioMatchesSearchText(term,row)&&!isExcludedStudioSearchResult(row.name))
      .map((row:any)=>({...row,class_durations:[]})) as StudioRecord[]);
    console.info("[BalletmateSearchTrace]",{stage:"academy-search-local-filter-complete",sourceRows:data?.length??0,matchedRows:rows.length,elapsedMs:Date.now()-mappingStartedAt});
    if(studioNameSearchCache.size>=100)studioNameSearchCache.delete(studioNameSearchCache.keys().next().value!);
    studioNameSearchCache.set(cacheKey,{savedAt:Date.now(),rows});
    console.info("[BalletmateSearchTrace]", {stage:"academy-search-complete",rows:rows.length,totalElapsedMs:Date.now()-startedAt});
    return rows;
  })().finally(()=>{
    if(studioNameSearchInFlight.get(cacheKey)===request)studioNameSearchInFlight.delete(cacheKey);
  });
  studioNameSearchInFlight.set(cacheKey,request);
  return request;
}

/**
 * Fetch live Kakao Local suggestions for the current search only.
 * The Kakao REST key stays in the Edge Function; returned coordinates are discarded.
 */

// ASCII, Hangul (jamo, compatibility jamo, syllables), kana, CJK and the middle dot:
// within this set only A-Z has a lowercase form.
const HAS_OTHER_CASED_SCRIPT = /[^\x00-\x7F\u00B7\u1100-\u11FF\u3000-\u318F\u4E00-\u9FFF\uAC00-\uD7A3]/;

/**
 * Same result as toLocaleLowerCase("ko-KR"), without the locale lookup.
 * On Android that call took ~0.2ms per string (916ms for the 1,946-row index),
 * so running it over the whole directory froze the JS thread.
 */
export function toSearchLowerCase(value: string): string {
  if (HAS_OTHER_CASED_SCRIPT.test(value)) return value.toLowerCase();
  return value.replace(/[A-Z]/g, letter => String.fromCharCode(letter.charCodeAt(0) + 32));
}

export function normalizeStudioSearchText(value: unknown): string {
  return toSearchLowerCase(String(value ?? "")).replace(/[\s·ㆍ()_./-]/g, "");
}

/** Strict substring match across academy name and location fields. */
export function studioMatchesSearchText(query: string, row: {
  name?: string | null; address?: string | null; district?: string | null; area?: string | null;
}): boolean {
  const normalize = normalizeStudioSearchText;
  const needle = normalize(query);
  if (!needle) return false;
  const name = normalize(row.name);
  const location = normalize([row.address, row.district, row.area].filter(Boolean).join(" "));
  if (name.includes(needle) || location.includes(needle)) return true;
  const tokens = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (tokens.length < 2) return false;
  const allInName = tokens.every(token => name.includes(token));
  const regionThenName = location.includes(tokens[0])
    && tokens.slice(1).every(token => name.includes(token));
  const allInLocation = tokens.every(token => location.includes(token));
  return allInName || regionThenName || allInLocation;
}

/** Rank only exact substring matches, with academy names ahead of location matches. */
export function rankStudioSearchResults<T extends {
  name: string; address?: string | null; district?: string | null;
  area?: string | null; tags?: string[] | null;
}>(query: string, rows: T[]): T[] {
  const normalize = normalizeStudioSearchText;
  const needle = normalize(query);
  if (!needle) return [];
  const tokens = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  const score = (row: T) => {
    const name = normalize(row.name);
    const address = normalize(row.address);
    const district = normalize(row.district);
    const area = normalize(row.area);
    const location = [address, district, area].join(" ");
    if (name.includes(needle)) return name === needle ? 1000 : name.startsWith(needle) ? 850 : 700;
    if (location.includes(needle)) return 500;
    if (tokens.length > 1 && tokens.every(token => name.includes(token))) return 650;
    if (tokens.length > 1 && location.includes(tokens[0])
      && tokens.slice(1).every(token => name.includes(token))) return 550;
    if (tokens.length > 1 && tokens.every(token => location.includes(token))) return 450;
    return 0;
  };
  return rows.map((row, index) => ({ row, index, score: score(row) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name, "ko")
      || String(a.row.address || a.row.area || a.row.district || "").localeCompare(String(b.row.address || b.row.area || b.row.district || ""), "ko")
      || a.index - b.index)
    .map(item => item.row);
}

// Coalesce identical requests and cache live suggestions briefly. Kakao data
// remains list-only and is never written to the Balletmate database.
const kakaoStudioSearchInFlight = new Map<string, Promise<StudioRecord[]>>();
const kakaoStudioSearchCache = new Map<string, { savedAt:number; rows:StudioRecord[] }>();
const KAKAO_STUDIO_SEARCH_CACHE_MS = 5 * 60_000;

export async function searchStudiosByKakao(query: string): Promise<StudioRecord[]> {
  if (!supabase) return [];
  const term = query.trim().replace(/\s+/g, " ");
  if (term.length < 2) return [];
  const key = term.toLocaleLowerCase("ko-KR");
  const cached = kakaoStudioSearchCache.get(key);
  if (cached && Date.now()-cached.savedAt < KAKAO_STUDIO_SEARCH_CACHE_MS) return cached.rows;
  const pending = kakaoStudioSearchInFlight.get(key);
  if (pending) return pending;
  const request = (async () => {
    const { data, error } = await supabase!.functions.invoke("search-studios-kakao", { body: { query: term, limit: 30 } });
    if (error) throw error;
    const rows = Array.isArray(data?.studios) ? data.studios : [];
    if (!rows.length && Array.isArray(data?.errors) && data.errors.length) throw new Error(data.errors.join(" · ").slice(0, 240));
    const mapped = rows.filter((row: any) => !isExcludedStudioSearchResult(row?.name)).slice(0, 30).map((row: any) => ({
      ...row,
      // Discard any coordinates returned by an older deployed Edge Function as well.
      latitude: Number.NaN,
      longitude: Number.NaN,
      is_kakao_live_search: true,
    })) as StudioRecord[];
    if(kakaoStudioSearchCache.size>=100)kakaoStudioSearchCache.delete(kakaoStudioSearchCache.keys().next().value!);
    kakaoStudioSearchCache.set(key,{savedAt:Date.now(),rows:mapped});
    return mapped;
  })();
  kakaoStudioSearchInFlight.set(key, request);
  try { return await request; }
  finally { if (kakaoStudioSearchInFlight.get(key) === request) kakaoStudioSearchInFlight.delete(key); }
}


/**
 * Match live Kakao search suggestions to independently stored academy records.
 * Kakao coordinates are deliberately discarded and can never enter map data.
 * Unmatched Kakao results remain list-only; their place URL may open the Kakao page.
 */
export function mergeKakaoSearchResults(
  kakaoRows: StudioRecord[],
  databaseRows: Array<StudioRecord | {
    id:string; name:string; lat?:number; lng?:number; latitude?:number; longitude?:number;
    address?:string|null; area?:string|null; district?:string|null; phone?:string|null;
    [key:string]:any;
  }>,
): StudioRecord[] {
  const normalizeMatch=(value:unknown)=>String(value??"").toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_./-]/g,"");
  const nameCompatible=(left:unknown,right:unknown)=>{
    const a=normalizeMatch(left),b=normalizeMatch(right);
    return !!a&&!!b&&(a===b||((a.length>=4&&b.startsWith(a))||(b.length>=4&&a.startsWith(b))));
  };
  const addressTokens=(value:unknown)=>String(value??"").split(/[\s,]+/).map(normalizeMatch).filter(token=>
    token.length>=2&&!/^(대한민국|한국|서울|서울시|서울특별시|경기|경기도|인천|인천시|부산|부산시|대구|대구시|광주|광주시|대전|대전시|울산|울산시|세종|세종시)$/.test(token)
  );
  const addressScore=(left:unknown,right:unknown)=>{
    const a=normalizeMatch(left),b=normalizeMatch(right);
    if(!a||!b)return 0;
    if(a===b)return 100;
    const rightTokens=new Set(addressTokens(right));
    const shared=addressTokens(left).filter(token=>rightTokens.has(token));
    if(!shared.length)return 0;
    const hasRoad=shared.some(token=>/(로|길)$/.test(token));
    const hasNumber=shared.some(token=>/^\d+(?:-\d+)?$/.test(token));
    const hasNeighborhood=shared.some(token=>/(동|읍|면|리)$/.test(token));
    return shared.length>=2&&hasNumber&&(hasRoad||hasNeighborhood)?100:0;
  };
  const uniqueCandidates=[...new Map<string,typeof databaseRows[number]>(databaseRows.filter(row=>row?.id&&row?.name).map(row=>[String(row.id),row] as const)).values()];
  const output=new Map<string,StudioRecord>();
  for(const kakao of kakaoRows){
    const kakaoAddress=kakao.address||"";
    const kakaoPhone=String(kakao.phone||"").replace(/\D/g,"");
    const ranked=uniqueCandidates.filter(row=>nameCompatible(row.name,kakao.name)).map(row=>{
      const rowAddress=(row as any).address||(row as any).area||(row as any).district||"";
      const rowPhone=String((row as any).phone||"").replace(/\D/g,"");
      const phoneMatch=!!kakaoPhone&&kakaoPhone.length>=8&&rowPhone===kakaoPhone;
      const locationScore=addressScore(rowAddress,kakaoAddress);
      return {row,score:phoneMatch?120+locationScore:locationScore};
    }).filter(item=>item.score>=78).sort((a,b)=>b.score-a.score);
    const winner=ranked[0];
    const unambiguous=!!winner&&winner.score>=98&&(!ranked[1]||winner.score-ranked[1].score>=8);
    if(unambiguous){
      const row=winner.row as any;
      // Return only the canonical row; never copy Kakao name/address/phone/coordinates.
      output.set(String(row.id),{...row,class_durations:row.class_durations||[]} as StudioRecord);
    }else{
      // Keep the live suggestion available to the search list, but make it
      // structurally impossible for it to become a map marker.
      output.set(String(kakao.id),{
        ...kakao,
        latitude:Number.NaN,
        longitude:Number.NaN,
        is_kakao_live_search:true,
        class_durations:[],
      });
    }
  }
  return [...output.values()];
}

const inFlightStudioSearches = new Map<string, Promise<StudioRecord[]>>();

export function fetchStudios(): Promise<StudioRecord[]> {
  const key = "all";
  const existing = inFlightStudioSearches.get(key);
  if (existing) return existing;

  const requestsBeforeStart = networkSearchQuota.count;
  const pendingRequest = fetchStudiosInternal();
  // The async function reserves its quota synchronously before its first await.
  const reservedQuota = networkSearchQuota.count > requestsBeforeStart;
  const request = pendingRequest
    .catch((error) => {
      // A transient network/DB failure should not consume the user's session quota.
      if (reservedQuota) networkSearchQuota.count = Math.max(0, networkSearchQuota.count - 1);
      throw error;
    })
    .finally(() => {
      if (inFlightStudioSearches.get(key) === request) {
        inFlightStudioSearches.delete(key);
      }
    });
  inFlightStudioSearches.set(key, request);
  return request;
}


/** Fetch only academies inside the visible map bounds, without loading the full directory. */
export async function fetchStudiosInBounds(bounds: {
  latitude:number; longitude:number; latitudeDelta:number; longitudeDelta:number;
}): Promise<StudioRecord[]> {
  if(!supabase)return [];
  const minLat=Math.max(-90,bounds.latitude-Math.abs(bounds.latitudeDelta)/2);
  const maxLat=Math.min(90,bounds.latitude+Math.abs(bounds.latitudeDelta)/2);
  const minLng=Math.max(-180,bounds.longitude-Math.abs(bounds.longitudeDelta)/2);
  const maxLng=Math.min(180,bounds.longitude+Math.abs(bounds.longitudeDelta)/2);
  const columns="id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at";
  const derivedColumns="search_days,search_time_slots,search_levels,search_class_durations,search_adult,search_kids";
  const fetchAllPages=async(buildQuery:(from:number,to:number)=>any)=>{
    const all:any[]=[];
    const pageSize=500;
    for(let offset=0;;offset+=pageSize){
      const {data,error}=await buildQuery(offset,offset+pageSize-1);
      if(error)throw error;
      const page=data||[];
      all.push(...page);
      if(page.length<pageSize)break;
    }
    return all;
  };
  const buildBoundsQuery=(query:any,from:number,to:number)=>query
    .gte("latitude",minLat).lte("latitude",maxLat)
    .gte("longitude",minLng).lte("longitude",maxLng)
    .order("name").order("id").range(from,to);
  let rows:any[];
  try{
    rows=await fetchAllPages((from,to)=>buildBoundsQuery(
      supabase!.from("studio_map_search_app_with_source").select(columns+","+derivedColumns),from,to
    ));
  }catch(error){
    logStudioFallback("fetch-studios-in-bounds-view",error as any);
    const fallbackRows=await fetchAllPages((from,to)=>buildBoundsQuery(
      supabase!.from("studios").select(columns).eq("is_active",true),from,to
    ));
    return attachStudioLogoPaths(fallbackRows.map((row:any)=>({...row,class_durations:[]})) as StudioRecord[]);
  }
  return attachStudioLogoPaths(rows.map((row:any)=>({
    ...row,
    days:[...new Set([...(row.days||[]),...(row.search_days||[])])],
    time_slots:[...new Set([...(row.time_slots||[]),...(row.search_time_slots||[])])],
    levels:[...new Set([...(row.levels||[]),...(row.search_levels||[])])],
    adult_classes:!!row.adult_classes||!!row.search_adult,
    kids_classes:!!row.kids_classes||!!row.search_kids,
    class_durations:row.search_class_durations||[],
  })) as StudioRecord[]);
}

/** Fetch a small set of canonical academy rows by ID without loading the full directory. */
export async function fetchStudiosByIds(studioIds: string[]): Promise<StudioRecord[]> {
  if (!supabase || !studioIds.length) return [];
  const ids=[...new Set(studioIds.filter(id=>typeof id==="string"&&id.length>0))].slice(0,10);
  if(!ids.length)return [];
  const columns="id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at";
  const derivedColumns="search_days,search_time_slots,search_levels,search_class_durations,search_adult,search_kids";
  const derived=await supabase.from("studio_map_search_app_with_source")
    .select(columns+","+derivedColumns).in("id",ids).limit(10);
  if(!derived.error){
    return attachStudioLogoPaths((derived.data||[]).map((row:any)=>({
      ...row,
      days:[...new Set([...(row.days||[]),...(row.search_days||[])])],
      time_slots:[...new Set([...(row.time_slots||[]),...(row.search_time_slots||[])])],
      levels:[...new Set([...(row.levels||[]),...(row.search_levels||[])])],
      adult_classes:!!row.adult_classes||!!row.search_adult,
      kids_classes:!!row.kids_classes||!!row.search_kids,
      class_durations:row.search_class_durations||[],
    })) as StudioRecord[]);
  }
  logStudioFallback("fetch-studios-by-ids-view",derived.error);
  const fallback=await supabase.from("studios").select(columns).in("id",ids).eq("is_active",true).limit(10);
  if(fallback.error)throw fallback.error;
  return attachStudioLogoPaths((fallback.data||[]).map((row:any)=>({...row,class_durations:[]})) as StudioRecord[]);
}

/** Fetch the canonical academy row by primary key before opening its detail panel. */
export async function fetchStudioById(studioId: string): Promise<StudioRecord | null> {
  if (!supabase) return null;
  const baseColumns = "id,name,latitude,longitude,district,address,tags,coupon_available,adult_classes,kids_classes,levels,days,time_slots,duration_minutes,rating,description,phone,website_url,source_url,source_name,verified_at";
  const initialDetail = await supabase.from("studios").select(baseColumns + ",representative_image_path")
    .eq("id", studioId).eq("is_active", true).maybeSingle();
  let data: any = initialDetail.data;
  let error: any = initialDetail.error;
  // Representative-image SQL is an optional enhancement; older DB schemas must still open details.
  if (error && /representative_image_path|column .* does not exist/i.test(error.message)) {
    const fallbackDetail = await supabase.from("studios").select(baseColumns)
      .eq("id", studioId).eq("is_active", true).maybeSingle();
    data = fallbackDetail.data;
    error = fallbackDetail.error;
  }
  if (error) throw error;
  if (!data) return null;

  // Derived map data is optional; view errors must not invalidate canonical details.
  const derived = await supabase.from("studio_map_search_app_with_source")
    .select("search_days,search_time_slots,search_class_durations")
    .eq("id", studioId).maybeSingle();
  if (derived.error) console.warn("Studio derived map fields unavailable:", derived.error.message);
  const extra = derived.data as any;
  return {
    ...data,
    days: [...new Set([...(data.days || []), ...(extra?.search_days || [])])],
    time_slots: [...new Set([...(data.time_slots || []), ...(extra?.search_time_slots || [])])],
        class_durations: extra?.search_class_durations || [],
  } as StudioRecord;
}
