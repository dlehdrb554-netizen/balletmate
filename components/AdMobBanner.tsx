import React, { createContext, useContext, useEffect, useState } from "react";
import { AppState, Platform, View, useWindowDimensions } from "react-native";
import mobileAds, {
  AdsConsent,
  BannerAd,
  BannerAdSize,
  TestIds,
} from "react-native-google-mobile-ads";

const AdMobReadyContext = createContext(false);
let initializationPromise: Promise<boolean | null> | null = null;

/** true: 광고 가능, false: 동의에 따라 광고 불가, null: 네트워크 문제 등으로 확인 실패 */
async function initializeAdMob(): Promise<boolean | null> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      let consentFailed = false;
      try {
        await AdsConsent.gatherConsent();
      } catch {
        // UMP may fail to refresh; the SDK can still use the previous consent state.
        consentFailed = true;
      }

      try {
        const { canRequestAds } = await AdsConsent.getConsentInfo();
        if (!canRequestAds) return consentFailed ? null : false;

        const testDeviceId = process.env.EXPO_PUBLIC_ADMOB_TEST_DEVICE_ID;
        if (testDeviceId) {
          await mobileAds().setRequestConfiguration({
            testDeviceIdentifiers: [testDeviceId],
          });
        }

        await mobileAds().initialize();
        return true;
      } catch {
        return null;
      }
    })().then((result) => {
      // 실패한 결과는 남기지 않아 다음에 다시 확인할 수 있게 한다.
      if (result === null) initializationPromise = null;
      return result;
    });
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

    let needsRetry = false;
    const check = () => {
      needsRetry = false;
      void initializeAdMob().then((canLoadAds) => {
        if (!active) return;
        needsRetry = canLoadAds === null;
        setReady(canLoadAds === true);
      });
    };
    check();
    // 인터넷 없이 앱을 켰다면, 앱으로 다시 돌아올 때 한 번 더 확인한다.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && needsRetry) check();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled]);

  return (
    <AdMobReadyContext.Provider value={ready}>
      {children}
    </AdMobReadyContext.Provider>
  );
}

export function AdMobBanner({onHeightChange}:{onHeightChange?:(height:number)=>void}={}) {
  const ready = useContext(AdMobReadyContext);
  const { width: screenWidth } = useWindowDimensions();
  const [loaded, setLoaded] = useState(false);
  if (!ready || Platform.OS !== "android") return null;

  // Keep every build, including closed-testing store builds, on Google's demo
  // inventory so that testers cannot generate invalid clicks on the real unit.
  // For the public release, set EXPO_PUBLIC_ADMOB_TEST_MODE=false in the
  // production profile of eas.json.
  const useTestAds =
    __DEV__ || process.env.EXPO_PUBLIC_ADMOB_TEST_MODE !== "false";
  const unitId = useTestAds
    ? TestIds.ADAPTIVE_BANNER
    : "ca-app-pub-3260761655971004/7800824030";

  return (
    <View pointerEvents="box-none" onLayout={event=>onHeightChange?.(Math.ceil(event.nativeEvent.layout.height))} style={{position:"absolute",left:0,right:0,bottom:4,alignItems:"center",justifyContent:"center"}}>
      <View style={loaded?undefined:{position:"absolute",opacity:0}}>
        <BannerAd
          unitId={unitId}
          size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
          width={Math.max(0, Math.floor(screenWidth - 80))}
          onAdLoaded={() => setLoaded(true)}
          onAdFailedToLoad={(error) => {
            setLoaded(false);
            console.warn("[AdMob] Banner failed to load.", error);
          }}
        />
      </View>
    </View>
  );
}
