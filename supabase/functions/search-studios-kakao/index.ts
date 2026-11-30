import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS, ...extraHeaders },
  });

const MAX_KAKAO_RESULTS = 30;

async function hashClientAddress(address: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(address));
  return [...new Uint8Array(signature)].map(value => value.toString(16).padStart(2, "0")).join("");
}

const normalize = (value: string) => value.toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_./-]/g, "");

function queryVariants(raw: string): string[] {
  const values = new Set<string>([raw]);
  const compact = raw.replace(/\s+/g, "");
  if (compact !== raw) values.add(compact);
  const withoutGeneric = raw.replace(/(발레|학원|스튜디오|아카데미|무용)/g, "").trim();
  if (withoutGeneric.length >= 2) values.add(withoutGeneric);
  if (/발레/.test(raw) && !/학원/.test(raw)) values.add(raw + " 학원");
  if (/발레/.test(raw) && raw.includes(" ")) values.add(raw.replace(/\s+/g, ""));
  if (/퀸즈|퀸스/i.test(raw)) {
    values.add("퀸즈 발레");
    values.add("퀸스 발레");
    values.add("Queens Ballet");
  }
  if (/더블유|\bW\b|wballet/i.test(raw)) {
    values.add("더블유 발레");
    values.add("W 발레");
    values.add("W Ballet");
  }
  if (/현대무용/.test(raw)) {
    values.add(raw.replace(/현대무용/g, "현대 무용"));
    values.add("현대무용 학원");
  }
  return [...values].map(value => value.trim()).filter((value, index, all) => value.length >= 2 && all.indexOf(value) === index).slice(0, 5);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const kakaoKey = Deno.env.get("KAKAO_REST_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!kakaoKey || !supabaseUrl || !serviceKey) return json({ error: "서버 검색 설정이 누락되었습니다." }, 500);

  let body: { query?: unknown; limit?: unknown };
  try { body = await req.json(); } catch { return json({ error: "검색어를 확인해 주세요." }, 400); }
  const query = String(body?.query ?? "").trim().replace(/\s+/g, " ");
  if (query.length < 2 || query.length > 80) return json({ error: "검색어는 2~80자로 입력해 주세요." }, 400);
  const resultLimit = Math.max(1, Math.min(MAX_KAKAO_RESULTS, Math.floor(Number(body.limit) || MAX_KAKAO_RESULTS)));

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Supabase's edge proxy supplies the client address. Use the final forwarded
  // hop to avoid trusting a caller-controlled first x-forwarded-for entry.
  const forwardedFor = req.headers.get("x-forwarded-for");
  const clientAddress = req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    forwardedFor?.split(",").map(value => value.trim()).filter(Boolean).at(-1) ||
    "";
  if (!clientAddress) return json({ error: "요청 정보를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요." }, 503);


  try {
    const clientHash = await hashClientAddress(clientAddress, serviceKey);
    const { data: limitRows, error: limitError } = await db.rpc("consume_kakao_search_rate_limit", {
      p_client_hash: clientHash,
    });
    if (limitError) {
      console.error("Kakao search rate-limit check failed:", limitError.message);
      return json({ error: "검색 서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요." }, 503);
    }
    const limit = Array.isArray(limitRows) ? limitRows[0] : null;
    if (!limit?.allowed) {
      const resetAt = limit?.reset_at ? new Date(limit.reset_at).getTime() : Date.now() + 60_000;
      const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
      return json(
        { error: "검색 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.", retryAfter },
        429,
        { "Retry-After": String(retryAfter) },
      );
    }
  } catch (error) {
    console.error("Kakao search rate-limit error:", error);
    return json({ error: "검색 서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }


  const found = new Map<string, any>();
  const queries = queryVariants(query).slice(0, 2);
  const errors: string[] = [];

  // Kakao lookups are independent; fetch the first page of two useful variants concurrently.
  const kakaoTasks = queries.length > 1
    ? [{ term: queries[0], page: 1 }, { term: queries[1], page: 1 }]
    : [{ term: queries[0], page: 1 }, { term: queries[0], page: 2 }];
  const kakaoResults = await Promise.all(kakaoTasks.map(async ({ term, page }) => {
    const endpoint = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
    endpoint.searchParams.set("query", term);
    endpoint.searchParams.set("page", String(page));
    endpoint.searchParams.set("size", String(Math.min(15, resultLimit)));
    endpoint.searchParams.set("sort", "accuracy");
    try {
      const response = await fetch(endpoint.toString(), {
        headers: { Authorization: "KakaoAK " + kakaoKey },
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) return { payload: null, error: "Kakao HTTP " + response.status };
      return { payload: await response.json(), error: null };
    } catch (error) {
      return { payload: null, error: error instanceof Error ? error.message : "Kakao request failed" };
    }
  }));
  const requestCount = kakaoTasks.length;
  for (const result of kakaoResults) {
    if (result.error) { errors.push(result.error); continue; }
    for (const item of result.payload?.documents ?? []) {
      if (found.size >= resultLimit) break;
      const id = String(item.id ?? "");
      const name = String(item.place_name ?? "").trim();
      const lat = Number(item.y), lng = Number(item.x);
      if (!id || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const category = String(item.category_name ?? "");
      const text = normalize(name + " " + category);
      const needle = normalize(query);
      const tokens = query.split(/[\\s·ㆍ()_-]+/).map(normalize).filter(token => token.length >= 2 && !["학원","발레","무용"].includes(token));
      const nameAliasMatch =
        (/(퀸즈|퀸스|queens)/i.test(needle) && /(퀸즈|퀸스|queens)/i.test(text)) ||
        (/(더블유|wballet|w발레)/i.test(needle) && /(더블유|wballet|w발레)/i.test(text)) ||
        (/현대무용/.test(needle) && /(현대무용|현대댄스)/.test(text));
      const nameMatch = text.includes(needle) || needle.includes(normalize(name));
      const meaningfulMatch = nameMatch || nameAliasMatch || tokens.some(token => token.length >= 2 && text.includes(token)) || tokens.length === 0;
      if (!meaningfulMatch) continue;
      const relevantName = /(발레|무용|댄스|ballet|dance)/i.test(name);
      const educationCategory = /(발레|무용|댄스)/.test(category);
      const excludedCategory = /(숙박|모텔|호텔|음식|카페|주점|미용|병원|의료|의원|산부인과|약국|치과|한의원|보건|사우나|찜질방|목욕탕|부동산)/.test(category);
      const excludedName = /(산부인과|여성의원|비뇨기과|피부과|정형외과|내과|외과|안과|치과|이비인후과|소아과|의원|병원|의료원|보건소|약국|한의원|요양원|산후조리원|모텔|호텔|숙박|사우나|찜질방|목욕탕)/i.test(name);
      if (excludedCategory || excludedName || (!relevantName && !educationCategory)) continue;
      found.set(id, item);
    }
  }

  // Kakao Local results are returned only for this live response.
  // Never register API response fields in the Balletmate database or shared cache.
  const studios = [...found.entries()].slice(0, resultLimit).map(([placeId, item]) => {
    const address = String(item.road_address_name || item.address_name || "").trim();
    const latitude = Number(item.y);
    const longitude = Number(item.x);
    return {
      id: "kakao:" + placeId,
      name: String(item.place_name || "").trim(),
      latitude,
      longitude,
      district: address.split(/\\s+/).slice(0, 2).join(" ") || null,
      address: address || null,
      tags: [],
      coupon_available: false,
      adult_classes: false,
      kids_classes: false,
      levels: [],
      days: [],
      time_slots: [],
      duration_minutes: null,
      rating: null,
      description: "",
      phone: String(item.phone || "").trim() || null,
      website_url: null,
      source_url: String(item.place_url || "").trim() || null,
      source_name: "Kakao Local Search (live)",
      verified_at: null,
      source_status: "kakao_live",
    };
  }).filter(item => item.name && Number.isFinite(item.latitude) && Number.isFinite(item.longitude));

  const responseBody = {
    query, limit: resultLimit, queries, requestCount, found: found.size,
    registered: 0, studios, errors: errors.slice(0, 5),
  };
  return json(responseBody);
});
