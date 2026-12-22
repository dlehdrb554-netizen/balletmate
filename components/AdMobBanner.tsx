import React, { createContext, useContext, useEffect, useState } from "react";
import { Platform, useWindowDimensions } from "react-native";
import mobileAds, {
  AdsConsent,
  BannerAd,
  BannerAdSize,
  TestIds,
} from "react-native-google-mobile-ads";

const AdMobReadyContext = createContext(false);
let initializationPromise: Promise<boolean> | null = null;

async function initializeAdMob(): Promise<boolean> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      try {
        await AdsConsent.gatherConsent();
      } catch {
        // UMP may fail to refresh; the SDK can still use the previous consent state.
      }

      try {
        const { canRequestAds } = await AdsConsent.getConsentInfo();
        if (!canRequestAds) return false;

        const testDeviceId = process.env.EXPO_PUBLIC_ADMOB_TEST_DEVICE_ID;
        if (testDeviceId) {
          await mobileAds().setRequestConfiguration({
            testDeviceIdentifiers: [testDeviceId],
          });
        }

        await mobileAds().initialize();
        return true;
      } catch {
        return false;
      }
    })();
  }

  return initializationPromise;
}

export function AdMobProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled || Platform.OS !== "android") return;
    let active = true;

    void initializeAdMob().then((canLoadAds) => {
      if (active) setReady(canLoadAds);
    });

    return () => {
      active = false;
    };
  }, [enabled]);

  return (
    <AdMobReadyContext.Provider value={ready}>
      {children}
    </AdMobReadyContext.Provider>
  );
}

export function AdMobBanner() {
  const ready = useContext(AdMobReadyContext);
  const { width: screenWidth } = useWindowDimensions();
  if (!ready || Platform.OS !== "android") return null;

  // Keep all development/preview builds on Google's demo inventory by default.
  // Set EXPO_PUBLIC_ADMOB_TEST_MODE=false only after registering test devices.
  const useTestAds =
    __DEV__ || process.env.EXPO_PUBLIC_ADMOB_TEST_MODE !== "false";
  const unitId = useTestAds
    ? TestIds.ADAPTIVE_BANNER
    : "ca-app-pub-4000598976361530/9322877006";

  return (
    <BannerAd
      unitId={unitId}
      size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
      width={Math.max(0, Math.floor(screenWidth - 80))}
      onAdFailedToLoad={(error) => {
        console.warn("[AdMob] Banner failed to load.", error);
      }}
    />
  );
}
