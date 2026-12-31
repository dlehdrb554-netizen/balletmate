import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabaseSecretKey } from "../_shared/api-keys.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function constantTimeEqual(left: string, right: string): boolean {
  if (!left || left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index++) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const expected = Deno.env.get("PUSH_DISPATCH_SECRET") ?? "";
  const supplied = req.headers.get("x-push-secret") ?? "";
  if (!constantTimeEqual(supplied, expected)) return json({ error: "Forbidden" }, 403);

  const url = Deno.env.get("SUPABASE_URL");
  const secretKey = getSupabaseSecretKey();
  if (!url || !secretKey) return json({ error: "Server configuration missing" }, 500);

  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: jobs, error: claimError } = await admin.rpc("claim_push_dispatch_jobs", {
    p_limit: 1,
  });
  if (claimError) {
    console.error("[push-queue] claim failed:", claimError.message);
    return json({ error: "Queue claim failed" }, 500);
  }

  const job = Array.isArray(jobs) ? jobs[0] : null;
  if (!job) return json({ ok: true, processed: 0 });

  const dispatchSecret = expected;
  const sendUrl = `${url.replace(/\/$/, "")}/functions/v1/send-push`;
  try {
    const response = await fetch(sendUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-push-secret": dispatchSecret,
        "x-push-queue-worker": dispatchSecret,
        "x-push-job-id": String(job.id),
      },
      body: JSON.stringify(job.payload),
    });
    const responseText = await response.text();
    let result: Record<string, unknown> = {};
    try {
      const parsed: unknown = responseText ? JSON.parse(responseText) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        result = parsed as Record<string, unknown>;
      }
    } catch {
      // A malformed worker response is treated as a retryable failure below.
    }

    const retryableFailures = Number(result.retryableFailures ?? 0);
    const ok = response.ok && result.ok === true && result.queued !== true && Number.isFinite(retryableFailures);
    if (ok && retryableFailures === 0) {
      const { error } = await admin.rpc("complete_push_dispatch_job", { p_job_id: job.id });
      if (error) throw new Error("Queue completion failed: " + error.message);
      return json({ ok: true, processed: 1, job_id: job.id });
    }

    const retryable = response.status >= 500 || response.status === 408
      || response.status === 429 || (response.ok && retryableFailures > 0);
    const detail = typeof result.error === "string"
      ? result.error
      : typeof result.message === "string"
        ? result.message
        : `send-push returned HTTP ${response.status}`;
    const { error } = await admin.rpc("fail_push_dispatch_job", {
      p_job_id: job.id,
      p_error: detail.slice(0, 500),
      p_retryable: retryable,
    });
    if (error) throw new Error("Queue failure update failed: " + error.message);
    return json({ ok: true, processed: 1, retried: retryable, job_id: job.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown worker error";
    const { error: updateError } = await admin.rpc("fail_push_dispatch_job", {
      p_job_id: job.id,
      p_error: message.slice(0, 500),
      p_retryable: true,
    });
    if (updateError) {
      console.error("[push-queue] could not record failure:", updateError.message);
      return json({ error: "Queue failure state could not be saved" }, 500);
    }
    return json({ ok: true, processed: 1, retried: true, job_id: job.id });
  }
});
