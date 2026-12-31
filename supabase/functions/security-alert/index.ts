import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabaseSecretKey } from "../_shared/api-keys.ts";

type SecurityEvent = {
  event_type: string;
  severity: "info" | "warning" | "critical";
  source: string;
  actor_user_id?: string | null;
  client_fingerprint?: string | null;
  request_id?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  dedupe_key?: string | null;
};


function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] ?? char);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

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
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = getSupabaseSecretKey();
  const sharedSecret = Deno.env.get("SECURITY_ALERT_SHARED_SECRET");
  if (!url || !serviceKey || !sharedSecret) {
    return json({ error: "Server configuration missing" }, 500);
  }

  // This endpoint uses a dedicated server-to-server secret, never a client API key.
  const suppliedSecret = req.headers.get("x-security-alert-secret") ?? "";
  if (suppliedSecret.length !== sharedSecret.length) {
    return json({ error: "Forbidden" }, 403);
  }
  let mismatch = 0;
  for (let i = 0; i < sharedSecret.length; i++) {
    mismatch |= suppliedSecret.charCodeAt(i) ^ sharedSecret.charCodeAt(i);
  }
  if (mismatch !== 0) return json({ error: "Forbidden" }, 403);

  try {
    let raw: string;
    try {
      raw = await readBoundedBody(req, 8192);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      return json({ error: reason === "BODY_TOO_LARGE" ? "Payload too large" : "Invalid request body" }, reason === "BODY_TOO_LARGE" ? 413 : 400);
    }
    let event: SecurityEvent;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid event" }, 400);
      event = parsed as SecurityEvent;
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    if (!event || !/^[a-z][a-z0-9_.-]{1,79}$/.test(event.event_type)
      || !["info", "warning", "critical"].includes(event.severity)
      || typeof event.source !== "string" || event.source.length < 1 || event.source.length > 80
      || typeof event.summary !== "string" || event.summary.length < 1 || event.summary.length > 500) {
      return json({ error: "Invalid event" }, 400);
    }
    if (event.actor_user_id && !/^[0-9a-f-]{36}$/i.test(event.actor_user_id)) return json({ error: "Invalid actor" }, 400);
    if (event.client_fingerprint && !/^[a-f0-9]{64}$/.test(event.client_fingerprint)) return json({ error: "Invalid fingerprint" }, 400);
    if (event.request_id && event.request_id.length > 128) return json({ error: "Invalid request id" }, 400);
    if (event.dedupe_key && event.dedupe_key.length > 160) return json({ error: "Invalid dedupe key" }, 400);

    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
      ? event.metadata : {};
    if (JSON.stringify(metadata).length > 4096) return json({ error: "Metadata too large" }, 413);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const row = {
      event_type: event.event_type,
      severity: event.severity,
      source: event.source,
      actor_user_id: event.actor_user_id ?? null,
      client_fingerprint: event.client_fingerprint ?? null,
      request_id: event.request_id ?? null,
      summary: event.summary,
      metadata,
      dedupe_key: event.dedupe_key ?? null,
    };

    let insertedId: number | null = null;
    let inserted = true;
    const { data, error } = await admin.from("security_event_logs").insert(row).select("id").maybeSingle();
    if (error?.code === "23505" && event.dedupe_key) {
      inserted = false;
    } else if (error) {
      console.error("security event insert failed:", error.message);
      return json({ error: "Event persistence failed" }, 500);
    } else {
      insertedId = data?.id ?? null;
    }

    if (!inserted) return json({ ok: true, deduplicated: true });

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("SECURITY_ALERT_FROM");
    const to = Deno.env.get("SECURITY_ALERT_TO") ?? "dlehdrb554@gmail.com";
    if (!resendKey || !from) {
      await admin.from("security_event_logs").update({
        notification_status: "failed",
        notification_error: "Email provider is not configured",
      }).eq("id", insertedId);
      return json({ ok: true, logged: true, email_configured: false });
    }

    if (event.severity === "info") {
      await admin.from("security_event_logs").update({ notification_status: "suppressed" }).eq("id", insertedId);
      return json({ ok: true, logged: true, notified: false });
    }

    const subject = `[${event.severity === "critical" ? "긴급" : "주의"}] 발레메이트 보안 경보: ${event.event_type}`;
    const safeSeverity = escapeHtml(event.severity);
    const safeEventType = escapeHtml(event.event_type);
    const safeSummary = escapeHtml(event.summary);
    const safeSource = escapeHtml(event.source);
    const safeRequest = escapeHtml(event.request_id ?? "-");
    const html = `<h2>발레메이트 보안 경보</h2><p><b>위험도:</b> ${safeSeverity}</p><p><b>유형:</b> ${safeEventType}</p><p><b>시각:</b> ${new Date().toISOString()}</p><p><b>출처:</b> ${safeSource}</p><p><b>내용:</b> ${safeSummary}</p><p><b>요청 ID:</b> ${safeRequest}</p><p>비밀번호, 인증 토큰, 개인정보 원문은 메일에 포함하지 않았습니다.</p>`;

    const mail = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });

    if (!mail.ok) {
      const detail = (await mail.text()).slice(0, 400);
      await admin.from("security_event_logs").update({
        notification_status: "failed",
        notification_error: `Resend HTTP ${mail.status}: ${detail}`,
      }).eq("id", insertedId);
      return json({ ok: true, logged: true, notified: false });
    }

    await admin.from("security_event_logs").update({ notification_status: "sent", notification_error: null }).eq("id", insertedId);
    return json({ ok: true, logged: true, notified: true });
  } catch (error) {
    console.error("security-alert failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Security event processing failed" }, 500);
  }
});
