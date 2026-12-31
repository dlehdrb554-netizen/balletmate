const fs = require("node:fs");
const client = fs.readFileSync("lib/supabase.ts", "utf8");
const helper = fs.readFileSync("supabase/functions/_shared/api-keys.ts", "utf8");

function requireText(value, message) {
  if (!value) throw new Error(message);
}

requireText(
  client.indexOf("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY") < client.indexOf("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
  "Mobile app must prefer the publishable key and retain the anon-key fallback.",
);
requireText(helper.includes('namedKey("SUPABASE_SECRET_KEYS")'), "Edge Functions must prefer the named secret-key environment.");
requireText(helper.includes('namedKey("SUPABASE_PUBLISHABLE_KEYS")'), "Edge Functions must prefer the named publishable-key environment.");
requireText(helper.includes('Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")'), "Legacy service-role fallback must remain during rollout.");
requireText(helper.includes('Deno.env.get("SUPABASE_ANON_KEY")'), "Legacy anon fallback must remain during rollout.");
requireText(helper.includes('Deno.env.get("RATE_LIMIT_HASH_SECRET")'), "Rate-limit fingerprints need a stable secret during key rotation.");

const privilegedFunctions = [
  "delete-account",
  "search-studios-kakao",
  "security-alert",
  "send-push",
  "submit-studio-registration-report",
  "username-availability",
  "username-login",
];
for (const name of privilegedFunctions) {
  const source = fs.readFileSync("supabase/functions/" + name + "/index.ts", "utf8");
  requireText(source.includes("../_shared/api-keys.ts"), name + " is missing the shared key resolver.");
}

console.log("Supabase API-key migration invariants: PASS");
