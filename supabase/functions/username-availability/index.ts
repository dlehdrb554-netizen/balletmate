import { createClient } from "npm:@supabase/supabase-js@2";
import { getRateLimitHashSecret, getSupabaseSecretKey } from "../_shared/api-keys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200, extra: Record<string,string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", ...extra } });

async function hashAddress(address: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(address));
  return [...new Uint8Array(signature)].map(v => v.toString(16).padStart(2,"0")).join("");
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
  if (!url || !serviceKey) return json({ error: "Service unavailable" }, 503);
  try {
    let raw: string;
    try {
      raw = await readBoundedBody(req, 1024);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      return json({ error: reason === "BODY_TOO_LARGE" ? "Request too large" : "Invalid request" }, reason === "BODY_TOO_LARGE" ? 413 : 400);
    }
    let body: { candidate?: unknown };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid request" }, 400);
      body = parsed as { candidate?: unknown };
    } catch { return json({ error: "Invalid request" }, 400); }
    if (typeof body.candidate !== "string") return json({ error: "Invalid username" }, 400);
    const candidate = body.candidate.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(candidate)) return json({ available: false }, 200);

    const address = req.headers.get("cf-connecting-ip")?.trim()
      || req.headers.get("x-forwarded-for")?.split(",").map(v => v.trim()).filter(Boolean).at(-1)
      || "";
    if (!address) return json({ error: "Request could not be verified" }, 503);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const clientHash = await hashAddress(address, rateLimitSecret!);
    const { data: limits, error: limitError } = await admin.rpc("consume_username_availability_rate_limit", { p_client_hash: clientHash });
    if (limitError) {
      console.error("Username availability limiter failed:", limitError.message);
      return json({ error: "Availability check temporarily unavailable" }, 503);
    }
    const limit = Array.isArray(limits) ? limits[0] : null;
    if (!limit?.allowed) {
      const resetAt = limit?.reset_at ? new Date(limit.reset_at).getTime() : Date.now() + 60000;
      return json({ error: "Too many username checks. Please try again later." }, 429,
        { "Retry-After": String(Math.max(1, Math.ceil((resetAt-Date.now())/1000))) });
    }
    const { data, error } = await admin.rpc("is_username_available", { candidate });
    if (error) {
      console.error("Username availability lookup failed:", error.message);
      return json({ error: "Availability check temporarily unavailable" }, 503);
    }
    return json({ available: data === true });
  } catch (error) {
    console.error("username-availability failed:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Availability check failed" }, 500);
  }
});
