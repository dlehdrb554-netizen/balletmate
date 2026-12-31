const fs = require("node:fs");
const source = fs.readFileSync("supabase/functions/delete-account/index.ts", "utf8");

function requireText(value, message) {
  if (!value) throw new Error(message);
}

requireText(source.includes("getSupabasePublishableKey()"), "Delete-account must use the publishable key for user verification.");
requireText(source.includes("getSupabaseSecretKey()"), "Delete-account must use the server secret key for privileged cleanup.");
requireText(source.includes("userClient.auth.getUser()"), "The caller JWT must be verified before any deletion.");
requireText(source.includes("confirmation !== true"), "Explicit account-deletion confirmation must remain required.");
requireText(source.includes("MAX_BODY_BYTES = 4 * 1024"), "The 4 KiB request-body cap must remain.");
requireText(source.includes("listFilesRecursively") && source.includes("depth > 8"), "Recursive storage cleanup must remain bounded.");
requireText(!/body\??\.user_id|body\??\.userId/.test(source), "The target user must never be accepted from the request body.");

const orderedSteps = [
  'removeInBatches(adminClient.storage.from("studio-business-documents")',
  'removeInBatches(adminClient.storage.from("community-photos")',
  'storage.from("user-avatars").remove',
  '.from("studio_owner_notices")',
  '.from("studio_owners")',
  'adminClient.auth.admin.deleteUser(userId)',
];
let previous = -1;
for (const step of orderedSteps) {
  const position = source.indexOf(step);
  requireText(position > previous, "Account cleanup order changed or a required cleanup step is missing: " + step);
  previous = position;
}

console.log("Account deletion invariants: PASS");
