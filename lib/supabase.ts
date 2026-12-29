import { createClient } from "@supabase/supabase-js";
import { secureAuthStorage } from "./secure-auth-storage";

// Public client credentials only. Database access must remain protected by RLS.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || "";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

export const supabaseConfigured = Boolean(url && anonKey);
export const supabase = supabaseConfigured ? createClient(url!, anonKey!, {
  auth: {
    flowType: "pkce",
    storage: secureAuthStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
}) : null;
