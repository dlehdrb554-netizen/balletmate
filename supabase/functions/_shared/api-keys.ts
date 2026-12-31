/** Resolve Supabase's new named API keys while retaining a zero-downtime legacy fallback. */
function namedKey(variable: string): string | null {
  const raw = Deno.env.get(variable);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const value = (parsed as Record<string, unknown>).default;
      if (typeof value === "string" && value.length > 0) return value;
    }
  } catch {
    // A malformed new-key environment value must not shadow a working legacy key.
  }
  return null;
}

export function getSupabaseSecretKey(): string | null {
  return namedKey("SUPABASE_SECRET_KEYS")
    ?? Deno.env.get("SUPABASE_SECRET_KEY")
    ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    ?? null;
}

export function getSupabasePublishableKey(): string | null {
  return namedKey("SUPABASE_PUBLISHABLE_KEYS")
    ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    ?? Deno.env.get("SUPABASE_ANON_KEY")
    ?? null;
}

/**
 * Keep existing rate-limit fingerprints stable during the API-key migration.
 * Configure RATE_LIMIT_HASH_SECRET before removing the legacy service-role key.
 */
export function getRateLimitHashSecret(fallbackSecret: string): string {
  return Deno.env.get("RATE_LIMIT_HASH_SECRET")
    ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    ?? fallbackSecret;
}
