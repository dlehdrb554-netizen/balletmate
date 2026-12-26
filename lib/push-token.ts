import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

const STORED_TOKEN_KEY = "balletmate.push.token.v1";
const LOGOUT_TIMEOUT_MS = 3000;

async function readDeviceToken(): Promise<string | null> {
  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** 알림 권한이 이미 허용된 기기만 현재 회원에게 연결한다. 권한 요청 창은 띄우지 않는다. */
export async function registerPushToken(userId: string): Promise<void> {
  if (!supabase) return;
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== "granted") return;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "기본 알림", importance: Notifications.AndroidImportance.DEFAULT });
    }
    const token = await readDeviceToken();
    if (!token) return;
    // 토큰을 받는 사이에 로그아웃했거나 계정이 바뀌었으면 등록하지 않는다.
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id !== userId) return;
    const { error } = await supabase.from("user_push_tokens").upsert(
      { user_id: userId, expo_push_token: token, platform: Platform.OS, updated_at: new Date().toISOString() },
      { onConflict: "user_id,expo_push_token" },
    );
    if (error) { console.warn("Push token registration failed:", error.message); return; }
    await AsyncStorage.setItem(STORED_TOKEN_KEY, token);
  } catch (error) {
    console.warn("Push registration unavailable:", error);
  }
}

/**
 * 로그아웃 직전에 이 기기의 토큰을 지워, 로그아웃한 계정의 알림이 더 오지 않게 한다.
 * RLS 때문에 반드시 signOut 전에 호출한다. 실패하거나 느려도 로그아웃은 막지 않는다.
 */
export async function removePushTokenBeforeLogout(): Promise<void> {
  const client = supabase;
  if (!client) return;
  const remove = async () => {
    const { data: { session } } = await client.auth.getSession();
    if (!session) return;
    let token = await AsyncStorage.getItem(STORED_TOKEN_KEY);
    if (!token && (await Notifications.getPermissionsAsync()).status === "granted") token = await readDeviceToken();
    if (!token) return;
    const { error } = await client.from("user_push_tokens").delete().eq("user_id", session.user.id).eq("expo_push_token", token);
    if (error) { console.warn("Push token removal failed:", error.message); return; }
    await AsyncStorage.removeItem(STORED_TOKEN_KEY);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([remove(), new Promise<void>(resolve => { timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS); })]);
  } catch (error) {
    console.warn("Push token removal unavailable:", error);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
