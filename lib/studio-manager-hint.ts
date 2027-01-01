import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * 마이페이지 첫 화면에서 "학원 관리자" 줄을 바로 맞게 보여 주기 위한 지난 확인 결과.
 * 화면 표시에만 쓴다. 실제 권한은 항상 서버(RLS·RPC)가 판단한다.
 */
const KEY = "balletmate.studio_manager_hint";

/** 저장된 계정과 지금 계정이 다르면 쓰지 않는다. null = 아직 모름. */
export async function readStudioManagerHint(userId: string): Promise<boolean | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || "null");
    return saved?.userId === userId && typeof saved.manager === "boolean" ? saved.manager : null;
  } catch {
    return null;
  }
}

export async function saveStudioManagerHint(userId: string, manager: boolean) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ userId, manager })).catch(() => {});
}

export async function clearStudioManagerHint() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
