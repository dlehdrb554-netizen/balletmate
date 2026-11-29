import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const expected = Deno.env.get("PUSH_DISPATCH_SECRET");
  if (!expected || req.headers.get("x-push-secret") !== expected) return json({ error: "Unauthorized" }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Server configuration missing" }, 500);

  try {
    const payload = await req.json();
    const scope = payload?.scope === "favorites" ? "favorites" : payload?.scope === "admins" ? "admins" : payload?.scope === "all" ? "all" : payload?.scope === "users" ? "users" : null;
    const preference = String(payload?.preference || "");
    const allowed = ["announcements", "favoriteNotices", "favoritePrices", "favoriteSchedules", "adminStudioChanges", "postComments", "bookmarkComments"];
    if (!scope || !allowed.includes(preference)) return json({ error: "Invalid notification payload" }, 400);
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    let userIds: string[] = [];
    if (scope === "favorites") {
      const studioId = String(payload?.studio_id || "");
      if (!studioId) return json({ error: "Missing studio_id" }, 400);
      const { data: favorites, error: favoriteError } = await db.from("user_favorites").select("user_id").eq("studio_id", studioId);
      if (favoriteError) throw favoriteError;
      userIds = Array.from(new Set<string>((favorites || []).map((row: any): string => String(row.user_id))));
    } else if (scope === "users") {
      const requested = (Array.isArray(payload?.user_ids) ? payload.user_ids : []) as unknown[];
      const validUserIds: string[] = requested.map((id: unknown) => String(id)).filter((id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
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
    const { data: unreadRows, error: unreadError } = await db
      .from("user_notifications").select("id,user_id").in("user_id", userIds).is("read_at", null).is("dismissed_at", null);
    if (unreadError) throw unreadError;
    const unreadByUser = new Map<string, number>();
    for (const row of unreadRows || []) {
      const id = String(row.user_id);
      unreadByUser.set(id, (unreadByUser.get(id) || 0) + 1);
    }
    const notificationByUser = new Map<string, string>();
    for (const row of createdNotifications || []) notificationByUser.set(String(row.user_id), String(row.id));

    const messages = (tokens || []).filter((row: any) => /^(?:ExpoPushToken|ExponentPushToken)\[.+\]$/.test(row.expo_push_token))
      .map((row: any) => ({
        to: row.expo_push_token,
        sound: "default",
        title: String(payload.title || "발레메이트 알림").slice(0, 80),
        body: String(payload.body || "").slice(0, 180),
        badge: unreadByUser.get(String(row.user_id)) || 0,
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
