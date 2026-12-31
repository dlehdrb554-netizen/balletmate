import { createClient } from "npm:@supabase/supabase-js@2";
import { getSupabasePublishableKey, getSupabaseSecretKey } from "../_shared/api-keys.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function listFilesRecursively(
  storage: ReturnType<ReturnType<typeof createClient>["storage"]["from"]>,
  folder: string,
  depth = 0,
): Promise<string[]> {
  if (depth > 8) throw new Error("Storage folder nesting limit exceeded");
  const paths: string[] = [];
  let offset = 0;

  for (;;) {
    const { data, error } = await storage.list(folder, { limit: 1000, offset });
    if (error) throw error;
    const entries = data || [];
    for (const entry of entries) {
      if (!entry.name) continue;
      const path = `${folder}/${entry.name}`;
      // Supabase Storage represents folders with a null object id.
      if (entry.id === null) paths.push(...await listFilesRecursively(storage, path, depth + 1));
      else paths.push(path);
    }
    if (entries.length < 1000) break;
    offset += entries.length;
  }
  return paths;
}

async function removeInBatches(
  storage: ReturnType<ReturnType<typeof createClient>["storage"]["from"]>,
  paths: string[],
): Promise<void> {
  for (let index = 0; index < paths.length; index += 100) {
    const { error } = await storage.remove(paths.slice(index, index + 100));
    if (error) throw error;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") {
    return Response.redirect("https://dlehdrb554-netizen.github.io/balletmate/account-deletion.html", 302);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "로그인이 필요합니다." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = getSupabasePublishableKey();
  const serviceRoleKey = getSupabaseSecretKey();
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "계정 삭제 서버 설정이 완료되지 않았습니다." }, 500);
  }

  try {
    // Reject oversized requests before buffering/parsing JSON. Check both the
    // declared length and the actual UTF-8 byte length (headers are not trusted).
    const MAX_BODY_BYTES = 4 * 1024;
    const contentLength = req.headers.get("Content-Length");
    if (contentLength !== null) {
      const declaredLength = Number(contentLength);
      if (!Number.isFinite(declaredLength) || declaredLength < 0) {
        return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
      }
      if (declaredLength > MAX_BODY_BYTES) {
        return json({ error: "요청 크기가 너무 큽니다." }, 413);
      }
    }

    let confirmation: unknown;
    try {
      const reader = req.body?.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BODY_BYTES) {
            await reader.cancel();
            return json({ error: "요청 크기가 너무 큽니다." }, 413);
          }
          chunks.push(value);
        }
      }

      const bodyBytes = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bodyBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes);
      const body = rawBody ? JSON.parse(rawBody) : {};
      confirmation = body?.confirm;
    } catch {
      return json({ error: "요청 형식이 올바르지 않습니다." }, 400);
    }
    if (confirmation !== true) return json({ error: "계정 삭제 확인이 필요합니다." }, 400);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "로그인 정보를 확인할 수 없습니다." }, 401);
    const userId = userData.user.id;

    // Storage and Auth Admin APIs do not share a database transaction.
    // Keep this workflow retry-safe: remove private objects first and delete
    // the Auth identity last. A failed step leaves the account available so
    // the same authenticated request can safely be retried.
    const { data: applications, error: applicationsError } = await adminClient
      .from("studio_owner_applications").select("document_path").eq("user_id", userId);
    if (applicationsError) {
      console.error("Account deletion: owner application lookup failed:", applicationsError.message);
      return json({ error: "학원 관리 신청 자료를 확인하지 못했습니다. 다시 시도해 주세요." }, 500);
    }
    const documentPaths = [...new Set((applications || []).map((row) => row.document_path).filter(Boolean))] as string[];
    if (documentPaths.length) {
      try {
        await removeInBatches(adminClient.storage.from("studio-business-documents"), documentPaths);
      } catch (error) {
        console.error("Account deletion: business document cleanup failed:", error);
        return json({ error: "비공개 사업자 서류를 삭제하지 못했습니다. 다시 시도해 주세요." }, 500);
      }
    }

    // Community attachments may be nested under the member UUID. Walk folders
    // recursively and remove actual objects in bounded batches.
    let photoPaths: string[];
    try {
      photoPaths = await listFilesRecursively(adminClient.storage.from("community-photos"), userId);
      await removeInBatches(adminClient.storage.from("community-photos"), photoPaths);
    } catch (error) {
      console.error("Account deletion: community photo cleanup failed:", error);
      return json({ error: "작성한 커뮤니티 사진을 삭제하지 못했습니다. 다시 시도해 주세요." }, 500);
    }

    const { data: storageBuckets, error: bucketListError } = await adminClient.storage.listBuckets();
    if (bucketListError) {
      console.error("Account deletion: storage bucket lookup failed:", bucketListError.message);
      return json({ error: "프로필 사진 저장소를 확인하지 못했습니다. 다시 시도해 주세요." }, 500);
    }
    if ((storageBuckets || []).some((bucket) => bucket.name === "user-avatars")) {
      const { error: avatarError } = await adminClient.storage.from("user-avatars").remove([`${userId}/profile.jpg`]);
      if (avatarError) {
        console.error("Account deletion: avatar cleanup failed:", avatarError.message);
        return json({ error: "프로필 사진을 삭제하지 못했습니다. 다시 시도해 주세요." }, 500);
      }
    }

    // These rows can have RESTRICT references to auth.users. If a later step
    // fails, repeating the deletes is safe and does not remove public studio data.
    const { error: noticesError } = await adminClient.from("studio_owner_notices")
      .delete().eq("created_by", userId);
    if (noticesError) {
      console.error("Account deletion: notice cleanup failed:", noticesError.message);
      return json({ error: "작성한 학원 공지사항을 정리하지 못했습니다. 다시 시도해 주세요." }, 500);
    }

    const { error: ownershipError } = await adminClient.from("studio_owners")
      .delete().eq("user_id", userId);
    if (ownershipError) {
      console.error("Account deletion: ownership cleanup failed:", ownershipError.message);
      return json({ error: "학원 관리자 권한을 해제하지 못했습니다. 다시 시도해 주세요." }, 500);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) {
      console.error("Account deletion: Auth user deletion failed:", deleteError.message);
      return json({ error: "계정 삭제를 완료하지 못했습니다. 같은 계정으로 다시 시도해 주세요." }, 500);
    }
    return json({ success: true });
  } catch (error) {
    console.error("Account deletion failed unexpectedly:", error);
    return json({ error: "계정 삭제 중 오류가 발생했습니다. 다시 시도해 주세요." }, 500);
  }
});
