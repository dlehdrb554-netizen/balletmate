import AsyncStorage from "@react-native-async-storage/async-storage";

export const SIGNUP_TERMS_VERSION = "2026-12-27";
export const SIGNUP_PRIVACY_VERSION = "2026-12-27";

export type PendingConsent = { userId: string; next: string };
const PENDING_CONSENT_KEY = "balletmate.auth.pendingConsent.v1";

/** 서버의 불변 동의 이력을 기준으로 현재 약관 동의 여부를 확인한다. */
export async function hasSignupConsent(client: any, userId: string): Promise<boolean> {
  const { data, error } = await client
    .from("signup_consent_acceptances")
    .select("id")
    .eq("user_id", userId)
    .eq("terms_version", SIGNUP_TERMS_VERSION)
    .eq("privacy_version", SIGNUP_PRIVACY_VERSION)
    .eq("age_14_confirmed", true)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

/** DB 함수가 현재 약관 버전과 만 14세 확인을 재검증하고 서버 시각으로 기록한다. */
export async function recordSignupConsent(client: any): Promise<void> {
  const { error } = await client.rpc("record_signup_consent", {
    p_terms_version: SIGNUP_TERMS_VERSION,
    p_privacy_version: SIGNUP_PRIVACY_VERSION,
    p_age_14_confirmed: true,
  });
  if (error) throw error;
}

export async function savePendingConsent(pending: PendingConsent): Promise<void> {
  if (!pending.userId || !pending.next.startsWith("/") || pending.next.startsWith("//")) {
    throw new Error("잘못된 동의 복귀 정보입니다.");
  }
  await AsyncStorage.setItem(PENDING_CONSENT_KEY, JSON.stringify(pending));
}

export async function readPendingConsent(): Promise<PendingConsent | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.userId !== "string" || typeof parsed?.next !== "string"
      || !parsed.next.startsWith("/") || parsed.next.startsWith("//")) return null;
    return { userId: parsed.userId, next: parsed.next };
  } catch {
    return null;
  }
}

export async function clearPendingConsent(): Promise<void> {
  await AsyncStorage.removeItem(PENDING_CONSENT_KEY).catch(error => {
    console.warn("Pending consent clear failed:", error);
  });
}
