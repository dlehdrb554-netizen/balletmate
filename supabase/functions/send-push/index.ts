import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabaseSecretKey } from "../_shared/api-keys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret, x-push-queue-worker, x-push-job-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_DATA_BYTES = 4 * 1024;
const MAX_RECIPIENTS = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

async function readAllRows<T>(query: (from: number, to: number) => any): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await query(offset, offset + 999);
    if (error) throw error;
    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const expected = Deno.env.get("PUSH_DISPATCH_SECRET");
  if (!expected || req.headers.get("x-push-secret") !== expected) return json({ error: "Unauthorized" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = getSupabaseSecretKey();
  if (!url || !serviceKey) return json({ error: "Server configuration missing" }, 500);

  try {
    let rawBody: string;
    try {
      rawBody = await readBoundedBody(req, MAX_REQUEST_BYTES);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      return json({ error: reason === "BODY_TOO_LARGE" ? "Request body too large" : "Invalid request body" }, reason === "BODY_TOO_LARGE" ? 413 : 400);
    }
    let payload: Record<string, unknown> & { data?: Record<string, unknown> };
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ error: "Invalid notification payload" }, 400);
      }
      payload = parsed as Record<string, unknown> & { data?: Record<string, unknown> };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (payload.data !== undefined) {
      if (!payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) {
        return json({ error: "Invalid notification data" }, 400);
      }
      if (new TextEncoder().encode(JSON.stringify(payload.data)).byteLength > MAX_DATA_BYTES) {
        return json({ error: "Notification data too large" }, 413);
      }
    }
    const scope = payload?.scope === "favorites" ? "favorites" : payload?.scope === "admins" ? "admins" : payload?.scope === "all" ? "all" : payload?.scope === "users" ? "users" : null;
    const preference = String(payload?.preference || "");
    const allowed = ["announcements", "favoriteNotices", "favoritePrices", "favoriteSchedules", "adminStudioChanges", "postComments", "bookmarkComments"];
    if (!scope || !allowed.includes(preference)) return json({ error: "Invalid notification payload" }, 400);
    if (scope === "favorites" && (typeof payload.studio_id !== "string" || !UUID_RE.test(payload.studio_id))) {
      return json({ error: "Invalid studio_id" }, 400);
    }
    if (scope === "users") {
      if (payload.user_ids !== undefined && !Array.isArray(payload.user_ids)) {
        return json({ error: "Invalid user_ids" }, 400);
      }
      const requestedIds = Array.isArray(payload.user_ids) ? payload.user_ids : [];
      if (requestedIds.length > MAX_RECIPIENTS) return json({ error: "Recipient limit exceeded" }, 413);
      if (requestedIds.some((id: unknown) => typeof id !== "string" || !UUID_RE.test(id))) {
        return json({ error: "Invalid recipient ID" }, 400);
      }
    }
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const queueWorkerSecret = req.headers.get("x-push-queue-worker") ?? "";
    const isQueueWorker = queueWorkerSecret === expected;
    let queueJobId: string;
    if (isQueueWorker) {
      const suppliedJobId = req.headers.get("x-push-job-id") ?? "";
      if (!UUID_RE.test(suppliedJobId)) return json({ error: "Invalid queue job ID" }, 400);
      queueJobId = suppliedJobId;
    } else {
      const suppliedKey = typeof payload.idempotency_key === "string" ? payload.idempotency_key.trim() : "";
      if (suppliedKey.length > 160) return json({ error: "Invalid idempotency key" }, 400);
      const idempotencyKey = suppliedKey || crypto.randomUUID();
      const { data: insertedJob, error: enqueueError } = await db.from("push_dispatch_jobs")
        .upsert({ idempotency_key: idempotencyKey, payload, status: "pending" },
          { onConflict: "idempotency_key", ignoreDuplicates: true })
        .select("id").maybeSingle();
      if (enqueueError) throw enqueueError;
      let jobId = insertedJob?.id as string | undefined;
      if (!jobId) {
        const { data: existingJob, error: lookupError } = await db.from("push_dispatch_jobs")
          .select("id").eq("idempotency_key", idempotencyKey).maybeSingle();
        if (lookupError || !existingJob) throw lookupError ?? new Error("Could not resolve queued push job");
        jobId = String(existingJob.id);
      }
      return json({ ok: true, queued: true, job_id: jobId }, 202);
    }

    let userIds: string[] = [];
    if (scope === "favorites") {
      const studioId = String(payload?.studio_id || "");
      if (!studioId) return json({ error: "Missing studio_id" }, 400);
      const { data: favorites, error: favoriteError } = await db.from("user_favorites").select("user_id").eq("studio_id", studioId);
      if (favoriteError) throw favoriteError;
      userIds = Array.from(new Set<string>((favorites || []).map((row: any): string => String(row.user_id))));
    } else if (scope === "users") {
      const requested = (Array.isArray(payload?.user_ids) ? payload.user_ids : []) as unknown[];
      const validUserIds: string[] = requested.map((id: unknown) => String(id));
      userIds = [...new Set<string>(validUserIds)];
    } else if (scope === "admins") {
      const { data: admins, error: adminError } = await db.from("admin_users").select("user_id");
      if (adminError) throw adminError;
      userIds = Array.from(new Set<string>((admins || []).map((row: any): string => String(row.user_id))));
    } else {
      const { data: registered, error: registeredError } = await db.from("user_push_tokens").select("user_id");
      if (registeredError) throw registeredError;
      userIds = Array.from(new Set<string>((registered || []).map((row: any): string => String(row.user_id))));
    }
    if (userIds.length > MAX_RECIPIENTS) return json({ error: "Recipient limit exceeded" }, 413);
    if (!userIds.length) return json({ ok: true, recipients: 0, sent: 0 });

    const { data: prefRows, error: prefError } = await db.from("user_notification_preferences")
      .select("user_id,preferences").in("user_id", userIds);
    if (prefError) throw prefError;
    type NotificationPreferences = { pushEnabled?: boolean; [key: string]: unknown };
    const preferenceByUser = new Map<string, NotificationPreferences>();
    for (const row of prefRows || []) {
      const rawPreferences: unknown = (row as any).preferences;
      const preferences: NotificationPreferences =
        rawPreferences !== null && typeof rawPreferences === "object"
          ? (rawPreferences as NotificationPreferences)
          : {};
      preferenceByUser.set(String((row as any).user_id), preferences);
    }
    const defaultEnabled = preference !== "replies";
    userIds = userIds.filter((id: string): boolean => {
      const preferences = preferenceByUser.get(id);
      // The master switch suppresses every push category, independently of
      // each category's saved preference. Missing preference rows stay enabled.
      if (preferences?.pushEnabled === false) return false;
      return preferences ? preferences[preference] !== false : defaultEnabled;
    });
    if (userIds.length > MAX_RECIPIENTS) return json({ error: "Recipient limit exceeded" }, 413);
    if (!userIds.length) return json({ ok: true, recipients: 0, sent: 0 });
    const { data: tokens, error: tokenError } = await db.from("user_push_tokens")
      .select("user_id,expo_push_token").in("user_id", userIds);
    if (tokenError) throw tokenError;

    // Persist one inbox item per recipient before sending push notifications.
    const notificationRows = userIds.map(user_id => ({
      user_id,
      title: String(payload.title || "발레메이트 알림").slice(0, 120),
      body: String(payload.body || "").slice(0, 500),
      kind: String(payload?.data?.kind || preference).slice(0, 80),
      data: payload.data && typeof payload.data === "object" ? payload.data : {},
    }));
    const { data: createdNotifications, error: notificationError } = await db
      .from("user_notifications").insert(notificationRows).select("id,user_id");
    if (notificationError) throw notificationError;
    const notificationByUser = new Map<string, string>();
    for (const row of createdNotifications || []) notificationByUser.set(String(row.user_id), String(row.id));

    const messages = (tokens || []).filter((row: any) => /^(?:ExpoPushToken|ExponentPushToken)\[.+\]$/.test(row.expo_push_token))
      .map((row: any) => ({
        to: row.expo_push_token,
        sound: "default",
        title: String(payload.title || "발레메이트 알림").slice(0, 80),
        body: String(payload.body || "").slice(0, 180),
        data: {
          ...(payload.data && typeof payload.data === "object" ? payload.data : {}),
          notificationId: notificationByUser.get(String(row.user_id)),
        },
        channelId: "default",
      }));
    let sent = 0;
    const invalidTokens: string[] = [];
    const pushErrors: Array<{ status: string; message?: string; code?: string }> = [];
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(batch),
      });
      if (!response.ok) throw new Error("Expo Push API returned HTTP " + response.status);
      const result = await response.json();
      for (let j = 0; j < (result.data || []).length; j++) {
        const ticket = result.data[j];
        if (ticket.status === "ok") sent++;
        else {
          const code = typeof ticket.details?.error === "string" ? ticket.details.error : undefined;
          pushErrors.push({
            status: String(ticket.status || "unknown"),
            message: typeof ticket.message === "string" ? ticket.message.slice(0, 300) : undefined,
            code,
          });
          if (code === "DeviceNotRegistered") invalidTokens.push(batch[j].to);
        }
      }
    }
    if (invalidTokens.length) await db.from("user_push_tokens").delete().in("expo_push_token", invalidTokens);
    return json({ ok: true, recipients: userIds.length, devices: messages.length, sent, failed: pushErrors.length, errors: pushErrors, removedInvalidTokens: invalidTokens.length });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Push dispatch failed" }, 500);
  }
});
