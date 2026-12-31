const fs = require("node:fs");
const config = JSON.parse(fs.readFileSync("eas.json", "utf8"));
const sender = fs.readFileSync("supabase/functions/send-push/index.ts", "utf8");
const worker = fs.readFileSync("supabase/functions/process-push-queue/index.ts", "utf8");
const sql = fs.readFileSync("supabase/push_dispatch_queue.sql", "utf8");
const triggerSql = fs.readFileSync("supabase/push_notifications_and_app_notices.sql", "utf8");

function requireText(value, message) {
  if (!value) throw new Error(message);
}

requireText(config.build.preview.env.EXPO_PUBLIC_ADMOB_TEST_MODE === "true", "Preview APK must use test ads.");
requireText(config.build.production.env.EXPO_PUBLIC_ADMOB_TEST_MODE === "false", "Production AAB must use live ads.");
requireText(sender.includes('.from("push_dispatch_jobs")') && sender.includes('onConflict: "idempotency_key"'), "Push requests must be idempotently queued.");
requireText(sender.includes('onConflict: "dispatch_job_id,user_id"'), "In-app notifications must be deduplicated per job and recipient.");
requireText(sender.includes('.from("push_dispatch_deliveries")'), "Push delivery state must be persisted per device token.");
requireText(sender.includes("retryableFailures") && sender.includes("readAllRows"), "Transient failures and result pagination must be handled.");
requireText(worker.includes('rpc("claim_push_dispatch_jobs"') && worker.includes('rpc("fail_push_dispatch_job"'), "Worker must claim jobs and persist retry state.");
requireText(sql.includes("for update skip locked"), "Queue claiming must be concurrency-safe.");
requireText(sql.includes("grant execute on function public.claim_push_dispatch_jobs(integer) to service_role"), "Only service_role may claim jobs.");
requireText(sql.includes("balletmate-push-queue-worker"), "Queue worker must have a scheduled trigger.");
requireText(triggerSql.includes("'idempotency_key'"), "Database notification triggers must supply stable idempotency keys.");

console.log("Push queue and AdMob invariants: PASS");
