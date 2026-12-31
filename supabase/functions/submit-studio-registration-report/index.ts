import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabasePublishableKey, getSupabaseSecretKey } from "../_shared/api-keys.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

const EXPECTED_HOSTNAME = "dlehdrb554-netizen.github.io";
const EXPECTED_ACTION = "studio_registration";
const clean = (value: unknown, max: number) => {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (text.length > max) throw new Error("입력 가능한 글자 수를 초과했습니다.");
  return text;
};

async function readBoundedBody(req: Request, maxBytes: number): Promise<string> {
  const lengthHeader = req.headers.get("content-length");
  if (lengthHeader !== null) {
    if (!/^\d+$/.test(lengthHeader)) throw new Error("INVALID_CONTENT_LENGTH");
    if (Number(lengthHeader) > maxBytes) throw new Error("BODY_TOO_LARGE");
  }
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST 요청만 허용됩니다." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = getSupabasePublishableKey();
  const serviceRoleKey = getSupabaseSecretKey();
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !turnstileSecret) {
    console.error("Studio report configuration missing:", {
      supabaseUrl: !!supabaseUrl, anonKey: !!anonKey,
      serviceRoleKey: !!serviceRoleKey, turnstileSecret: !!turnstileSecret,
    });
    return json({ error: "제보 보안 설정이 완료되지 않았습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await readBoundedBody(req, 12_000);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
    body = parsed as Record<string, unknown>;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    return json({ error: reason === "BODY_TOO_LARGE" ? "제보 내용이 너무 큽니다." : "요청 형식이 올바르지 않습니다." }, reason === "BODY_TOO_LARGE" ? 413 : 400);
  }

  const token = typeof body.turnstile_token === "string" ? body.turnstile_token.trim() : "";
  if (!token || token.length > 2048) return json({ error: "자동 스팸 방지 인증을 완료해 주세요." }, 400);

  let academyName: string | null;
  let province: string | null;
  let district: string | null;
  let neighborhood: string | null;
  let addressDetail: string | null;
  let phone: string | null;
  let websiteUrl: string | null;
  let description: string | null;
  try {
    academyName = clean(body.academy_name, 120);
    province = clean(body.province, 40);
    district = clean(body.district, 80);
    neighborhood = clean(body.neighborhood, 80);
    addressDetail = clean(body.address_detail, 300);
    phone = clean(body.phone, 40);
    websiteUrl = clean(body.website_url, 500);
    description = clean(body.description, 1000);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "입력값을 확인해 주세요." }, 400);
  }
  if (!academyName || academyName.length < 2 || !province || !district) {
    return json({ error: "학원 이름, 시·도, 구·군은 필수 입력 항목입니다." }, 400);
  }
  if (websiteUrl && !/^https:\/\//i.test(websiteUrl)) {
    return json({ error: "홈페이지는 HTTPS 주소로 입력해 주세요." }, 400);
  }

  // Turnstile tokens are single-use and expire after five minutes.
  // The native client cannot bypass this server-side verification.
  try {
    const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: turnstileSecret,
        response: token,
        idempotency_key: crypto.randomUUID(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!verification.ok) {
      console.error("Turnstile Siteverify HTTP error:", verification.status);
      return json({ error: "보안 인증을 확인하지 못했습니다. 다시 인증해 주세요." }, 503);
    }
    const result = await verification.json();
    if (result.success !== true || result.action !== EXPECTED_ACTION || result.hostname !== EXPECTED_HOSTNAME) {
      console.warn("Turnstile verification rejected:", {
        success: result.success, action: result.action, hostname: result.hostname,
        errorCodes: result["error-codes"],
      });
      return json({ error: "보안 인증이 만료되었거나 유효하지 않습니다. 다시 인증해 주세요." }, 400);
    }
  } catch (error) {
    console.error("Turnstile verification failed:", error);
    return json({ error: "보안 인증 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }

  // Authentication is optional. Ignore the SDK's default anon-key bearer,
  // but verify any actual user access token before attaching a submitter ID.
  let submitterId: string | null = null;
  const authorization = req.headers.get("authorization") || "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
  if (bearer && bearer !== anonKey) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await userClient.auth.getUser();
    if (error || !data.user) return json({ error: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." }, 401);
    submitterId = data.user.id;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.rpc("submit_studio_registration_report_public", {
    p_submitter_id: submitterId,
    p_academy_name: academyName,
    p_province: province,
    p_district: district,
    p_neighborhood: neighborhood,
    p_address_detail: addressDetail,
    p_phone: phone,
    p_website_url: websiteUrl,
    p_description: description,
  });
  if (error) {
    if (/이미 접수되어 검토 중/.test(error.message)) return json({ error: error.message }, 409);
    if (/입력해 주세요|초과했습니다/.test(error.message)) return json({ error: error.message }, 400);
    console.error("Studio registration report insert failed:", error.message);
    return json({ error: "제보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }

  return json({ success: true, report_id: data });
});
