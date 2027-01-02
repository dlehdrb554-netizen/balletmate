import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * "학원 원장이신가요?"에서 로그인·가입을 시작했다는 표시.
 * 가입 도중 이메일 인증이나 프로필 등록을 거쳐도 신청 화면으로 돌아오게 하는 용도이며 권한과는 무관하다.
 */
const KEY = "balletmate.owner.intent";
const TTL = 24 * 60 * 60 * 1000;

export async function setOwnerIntent() {
  await AsyncStorage.setItem(KEY, String(Date.now())).catch(() => {});
}
export async function hasOwnerIntent(): Promise<boolean> {
  try {
    const at = Number(await AsyncStorage.getItem(KEY));
    return at > 0 && Date.now() - at < TTL;
  } catch {
    return false;
  }
}
export async function clearOwnerIntent() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
