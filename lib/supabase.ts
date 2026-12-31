import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

// Public client credentials only. Database access must remain protected by RLS.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || "";
const publicKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim()
  || "";

export const supabaseConfigured = Boolean(url && publicKey);
export const supabase = supabaseConfigured ? createClient(url!, publicKey!, {
  auth: {
    flowType: "pkce",
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
}) : null;
