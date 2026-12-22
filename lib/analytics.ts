import { Platform } from "react-native";

type AnalyticsParams = Record<string, string | number | boolean | null | undefined>;

async function getAnalytics() {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return null;
  const module = await import("@react-native-firebase/analytics");
  return module.getAnalytics();
}

/** Analytics errors must never interrupt normal app behavior. */
export async function trackEvent(name: string, params: AnalyticsParams = {}) {
  try {
    const instance = await getAnalytics();
    if (instance) {
      const safeParams = Object.fromEntries(
        Object.entries(params).filter(([, value]) => value !== null && value !== undefined),
      );
      await instance.logEvent(name, safeParams);
    }
  } catch {
    // Analytics is non-critical; silently ignore native/configuration errors.
  }
}

export async function trackScreenView(screenName: string) {
  try {
    const instance = await getAnalytics();
    if (instance) {
      await instance.logScreenView({
        screen_name: screenName,
        screen_class: screenName,
      });
    }
  } catch {
    // Screen tracking must not block navigation.
  }
}
