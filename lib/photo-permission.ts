import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

/**
 * Android는 시스템 사진 선택기가 고른 사진만 넘겨주므로 권한이 필요 없다.
 * app.json에서 저장소 권한을 막아 두어, Android 12 이하에서 권한을 요청하면 항상 거부된다.
 */
export async function requestPhotoLibraryAccess(): Promise<{ granted: boolean; limited: boolean }> {
  if (Platform.OS === "android") return { granted: true, limited: false };
  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  const permission = current.granted ? current : await ImagePicker.requestMediaLibraryPermissionsAsync();
  return { granted: permission.granted, limited: permission.accessPrivileges === "limited" };
}
