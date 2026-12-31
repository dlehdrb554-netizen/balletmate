import AsyncStorage from "@react-native-async-storage/async-storage";
import type { User } from "@supabase/supabase-js";

/** 소셜 로그인은 끝났지만 필수 동의를 마치지 않은 회원과, 동의 후 이동할 화면. */
type PendingConsent = { userId: string; next: string };
const PENDING_CONSENT_KEY = "balletmate.auth.pendingConsent.v1";

export const hasSignupConsent = ({ user_metadata: data }: User) =>
  !!(data?.legal_terms_version && data?.privacy_policy_version && data?.legal_accepted_at && data?.age_14_confirmed === true);

export async function savePendingConsent(pending: PendingConsent): Promise<void> {
  await AsyncStorage.setItem(PENDING_CONSENT_KEY, JSON.stringify(pending)).catch(error => console.warn("Pending consent save failed:", error));
}

export async function readPendingConsent(): Promise<PendingConsent | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(PENDING_CONSENT_KEY)) || "null");
  } catch {
    return null;
  }
}

export async function clearPendingConsent(): Promise<void> {
  await AsyncStorage.removeItem(PENDING_CONSENT_KEY).catch(error => console.warn("Pending consent clear failed:", error));
}
