import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState, Platform, View, useWindowDimensions } from "react-native";
import mobileAds, {
  AdsConsent,
  AdsConsentInfo,
  AdsConsentPrivacyOptionsRequirementStatus,
  BannerAd,
  BannerAdSize,
  TestIds,
} from "react-native-google-mobile-ads";

type AdMobStatus = {
  /** 동의를 확인하고 SDK를 초기화해 광고를 요청할 수 있는 상태 */
  ready: boolean;
  /** 이용자가 광고 동의를 다시 고를 수 있는 메뉴를 보여 줘야 하는 지역인지 */
  privacyOptionsRequired: boolean;
  /** 네트워크 문제 등으로 확인하지 못해 다시 시도할 상태 */
  retry: boolean;
};

const INITIAL_STATUS: AdMobStatus = { ready: false, privacyOptionsRequired: false, retry: false };
const AdMobContext = createContext({
  ...INITIAL_STATUS,
  openPrivacyOptions: async () => {},
});
let sdkInitialization: Promise<unknown> | null = null;
let statusCheck: Promise<AdMobStatus> | null = null;

function initializeSdk() {
  if (!sdkInitialization) {
    sdkInitialization = (async () => {
      const testDeviceId = process.env.EXPO_PUBLIC_ADMOB_TEST_DEVICE_ID;
      if (testDeviceId) {
        await mobileAds().setRequestConfiguration({
          testDeviceIdentifiers: [testDeviceId],
        });
      }
      await mobileAds().initialize();
    })().catch((error) => {
      sdkInitialization = null;
      throw error;
    });
  }
  return sdkInitialization;
}

async function applyConsent(info: AdsConsentInfo, consentFailed = false): Promise<AdMobStatus> {
  const privacyOptionsRequired =
    info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  if (!info.canRequestAds) return { ready: false, privacyOptionsRequired, retry: consentFailed };
  try {
    await initializeSdk();
    return { ready: true, privacyOptionsRequired, retry: consentFailed };
  } catch {
    return { ready: false, privacyOptionsRequired, retry: true };
  }
}

function checkAdMobStatus(): Promise<AdMobStatus> {
  if (!statusCheck) {
    statusCheck = (async () => {
      let consentFailed = false;
      try {
        await AdsConsent.gatherConsent();
      } catch {
        // UMP may fail to refresh; the SDK can still use the previous consent state.
        consentFailed = true;
      }
      try {
        return await applyConsent(await AdsConsent.getConsentInfo(), consentFailed);
      } catch {
        return { ...INITIAL_STATUS, retry: true };
      }
    })().finally(() => {
      statusCheck = null;
    });
  }
  return statusCheck;
}

export function AdMobProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState(INITIAL_STATUS);

  useEffect(() => {
    if (!enabled || Platform.OS !== "android") return;
    let active = true;
    void checkAdMobStatus().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  // 인터넷 없이 앱을 켰다면, 앱으로 다시 돌아올 때 한 번 더 확인한다.
  useEffect(() => {
    if (!enabled || !status.retry) return;
    let active = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void checkAdMobStatus().then((next) => {
        if (active) setStatus(next);
      });
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled, status.retry]);

  const openPrivacyOptions = useCallback(async () => {
    setStatus(await applyConsent(await AdsConsent.showPrivacyOptionsForm()));
  }, []);
  const value = useMemo(() => ({ ...status, openPrivacyOptions }), [status, openPrivacyOptions]);

  return <AdMobContext.Provider value={value}>{children}</AdMobContext.Provider>;
}

export function useAdPrivacyOptions() {
  const { privacyOptionsRequired, openPrivacyOptions } = useContext(AdMobContext);
  return { privacyOptionsRequired, openPrivacyOptions };
}

export function AdMobBanner({onHeightChange}:{onHeightChange?:(height:number)=>void}={}) {
  const { ready } = useContext(AdMobContext);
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
