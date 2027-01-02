// 국세청 사업자등록정보 진위확인. 서비스 운영자만 호출할 수 있고, 인증키는 NTS_SERVICE_KEY 시크릿에만 둔다.
import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabasePublishableKey, getSupabaseSecretKey } from "../_shared/api-keys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "로그인이 필요합니다." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const publishable = getSupabasePublishableKey();
  const secret = getSupabaseSecretKey();
  if (!url || !publishable || !secret) return json({ error: "서버 설정이 완료되지 않았습니다." }, 500);

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const userClient = createClient(url, publishable, { ...options, global: { headers: { Authorization: authorization } } });
  const { data: isAdmin, error: adminError } = await userClient.rpc("is_balletmate_admin");
  if (adminError || isAdmin !== true) return json({ error: "관리자 권한이 필요합니다." }, 403);

  const body = await req.json().catch(() => null);
  const id = String(body?.applicationId || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "요청 형식이 올바르지 않습니다." }, 400);

  const serviceKey = Deno.env.get("NTS_SERVICE_KEY");
  if (!serviceKey) return json({ configured: false });

  const admin = createClient(url, secret, options);
  const { data: app, error } = await admin.from("studio_owner_applications")
    .select("business_registration_number,representative_name,opening_date,status").eq("id", id).maybeSingle();
  if (error || !app) return json({ error: "신청을 찾을 수 없습니다." }, 404);
  if (!app.business_registration_number || !app.representative_name || !app.opening_date) {
    return json({ error: "조회할 사업자 정보가 없습니다." }, 400);
  }

  try {
    // 공공데이터포털의 '일반 인증키'는 Encoding/Decoding 두 형태가 있어 어느 쪽을 넣어도 동작하게 한다.
    const key = serviceKey.includes("%") ? serviceKey : encodeURIComponent(serviceKey);
    const response = await fetch(`https://api.odcloud.kr/api/nts-businessman/v1/validate?serviceKey=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        businesses: [{
          b_no: app.business_registration_number,
          start_dt: String(app.opening_date).replace(/-/g, ""),
          p_nm: app.representative_name,
        }],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("NTS HTTP " + response.status);
    const row = (await response.json())?.data?.[0];
    if (!row) throw new Error("NTS empty response");
    const result = {
      matched: row.valid === "01",
      status: String(row.status?.b_stt || ""),
      checked_at: new Date().toISOString(),
    };
    const { error: saveError } = await admin.from("studio_owner_applications").update({ nts_result: result }).eq("id", id);
    if (saveError) throw saveError;
    return json({ configured: true, result });
  } catch (cause) {
    console.error("verify-business failed:", cause instanceof Error ? cause.message : "unknown");
    return json({ error: "국세청 조회에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 502);
  }
});
