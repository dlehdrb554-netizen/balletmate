import { createClient } from "npm:@supabase/supabase-js@2";
import { getRateLimitHashSecret, getSupabasePublishableKey, getSupabaseSecretKey } from "../_shared/api-keys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", ...extraHeaders },
  });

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
  return [...new Uint8Array(signature)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function getClientAddress(req: Request): string {
  // Supabase's edge proxy supplies these headers. Prefer the proxy-populated
  // address and use the final forwarded hop as a fallback.
  return req.headers.get("cf-connecting-ip")?.trim()
    || req.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim()).filter(Boolean).at(-1)
    || "";
}

async function notifyRateLimitEvent(
  url: string,
  alertSecret: string | null,
  clientHash: string,
): Promise<void> {
  if (!alertSecret) {
    console.error("Security alert skipped: SECURITY_ALERT_SHARED_SECRET is not configured.");
    return;
  }
  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(`${url}/functions/v1/security-alert`, {
      method: "POST",
      headers: {
        "x-security-alert-secret": alertSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        event_type: "login.rate_limit_exceeded",
        severity: "warning",
        source: "username-login",
        client_fingerprint: clientHash,
        summary: "로그인 요청이 제한 기준을 초과했습니다. 동일 출처의 반복 시도를 확인하세요.",
        metadata: { window_minutes: 15 },
        dedupe_key: `login-rate-limit:${clientHash}:${bucket}`,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error("Security alert delivery request failed:", response.status);
    }
  } catch (error) {
    console.error("Security alert request unavailable:", error instanceof Error ? error.message : "unknown");
  } finally {
    clearTimeout(timeout);
  }
}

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
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = getSupabaseSecretKey();
  const rateLimitSecret = serviceKey ? getRateLimitHashSecret(serviceKey) : null;
  const anonKey = getSupabasePublishableKey();
  const alertSecret = Deno.env.get("SECURITY_ALERT_SHARED_SECRET") ?? null;
  if (!url || !serviceKey || !anonKey) return json({ error: "Server configuration missing" }, 500);

  try {
    let rawBody: string;
    try {
      rawBody = await readBoundedBody(req, 4096);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      return json({ error: reason === "BODY_TOO_LARGE" ? "요청 크기가 너무 큽니다." : "요청 형식이 올바르지 않습니다." }, reason === "BODY_TOO_LARGE" ? 413 : 400);
    }

    let body: { username?: unknown; password?: unknown };
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
      body = parsed as { username?: unknown; password?: unknown };
    } catch {
      return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
    }

    const username = String(body?.username ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    if (!/^[a-z0-9_]{3,24}$/.test(username) || !password || password.length > 256) {
      return json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, 400);
    }

    const clientAddress = getClientAddress(req);
    if (!clientAddress) {
      return json({ error: "로그인 요청을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요." }, 503);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Rate-limit by a keyed hash so raw IP addresses are never persisted.
    const clientHash = await hashClientAddress(clientAddress, rateLimitSecret!);
    const { data: limits, error: limitError } = await admin.rpc("consume_username_login_rate_limit", {
      p_client_hash: clientHash,
    });
    if (limitError) {
      console.error("Username login rate-limit check failed:", limitError.message);
      return json({ error: "로그인 서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요." }, 503);
    }
    const limit = Array.isArray(limits) ? limits[0] : null;
    if (!limit?.allowed) {
      // Notify once per source and 15-minute window; never include a raw IP address.
      await notifyRateLimitEvent(url, alertSecret, clientHash);
      const resetAt = limit?.reset_at ? new Date(limit.reset_at).getTime() : Date.now() + 60_000;
      const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
      return json(
        { error: "로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요." },
        429,
        { "Retry-After": String(retryAfter) },
      );
    }

    const { data: profile, error: profileError } = await admin
      .from("user_profiles").select("user_id").eq("username", username).maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.user_id) return json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, 401);

    const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.user_id);
    if (userError || !userData.user?.email) {
      return json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, 401);
    }

    const auth = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await auth.auth.signInWithPassword({
      email: userData.user.email,
      password,
    });
    if (error || !data.session) {
      return json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, 401);
    }
    return json({ session: data.session, user: data.user });
  } catch (error) {
    console.error("username-login failed:", error);
    // Do not expose database/provider internals to unauthenticated callers.
    return json({ error: "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
});
