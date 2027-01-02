export const unstable_settings = { initialRouteName: "index" };

import React, { useEffect, useRef, useState } from "react";
import { Stack, useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { View, Text, Pressable, StyleSheet, Appearance, Image, useColorScheme, DeviceEventEmitter, type ImageSourcePropType } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../lib/supabase";
import { registerPushToken } from "../lib/push-token";
import { clearPendingConsent, hasSignupConsent, readPendingConsent, savePendingConsent } from "../lib/pending-consent";
import { clearStudioManagerHint } from "../lib/studio-manager-hint";
import * as Notifications from "expo-notifications";
import { trackEvent, trackScreenView } from "../lib/analytics";
import { NavBackdrop, NavBlurTarget, navBlurSupported } from "../components/NavBackdrop";
import { FLOATING_NAV_SIDE, FLOATING_NAV_HEIGHT, floatingNavBottom } from "../lib/layout";
import { palette } from "../lib/tokens";
import { AdMobProvider } from "../components/AdMobBanner";

Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowAlert:true,shouldPlaySound:true,shouldShowBanner:true,shouldShowList:true,shouldSetBadge:false})});


function BottomNavigation(){
  const router=useRouter();
  const pathname=usePathname();
  const params=useGlobalSearchParams<{view?:string;compareCount?:string;next?:string}>();
  const insets=useSafeAreaInsets();
  const dark=useColorScheme()==="dark";
  const [compareCount,setCompareCount]=useState(0);
  // The map's studio list sheet covers the tab bar while it is raised (Figma 학원 목록 ②·③).
  const [mapSheetRaised,setMapSheetRaised]=useState(false);
  // 커뮤니티 글을 연 동안에는 아래 탭을 숨긴다 (댓글 입력창이 맨 아래에 붙도록, Figma 171:3189)
  const [communityPostOpen,setCommunityPostOpen]=useState(false);
  useEffect(()=>{const sub=DeviceEventEmitter.addListener("balletmate:community-post-open",(open:boolean)=>setCommunityPostOpen(!!open));return()=>sub.remove();},[]);
  useEffect(()=>{
    const listener=DeviceEventEmitter.addListener("balletmate:map-sheet-raised",(raised:boolean)=>setMapSheetRaised(!!raised));
    return()=>listener.remove();
  },[]);
  // 비교 화면은 지도 화면(/) 위에 열리므로 주소만으로는 알 수 없다.
  const [compareOpen,setCompareOpen]=useState(false);
  useEffect(()=>{const sub=DeviceEventEmitter.addListener("balletmate:compare-open",(open:boolean)=>setCompareOpen(!!open));return()=>sub.remove();},[]);
  const [avatarUrl,setAvatarUrl]=useState<string|null>(null);
  const [avatarUserId,setAvatarUserId]=useState<string|null>(null);
  useEffect(()=>{
    if(!supabase){setAvatarUserId(null);setAvatarUrl(null);return;}
    const client=supabase;
    let active=true;
    let requestId=0;
    const loadAvatar=async(userId:string|null)=>{
      const currentRequest=++requestId;
      if(!userId){if(active){setAvatarUserId(null);setAvatarUrl(null);}return;}
      try{
        const {data,error}=await client.from("user_profiles").select("avatar_url").eq("user_id",userId).maybeSingle();
        if(active&&currentRequest===requestId)setAvatarUrl(error?null:data?.avatar_url||null);
      }catch{
        if(active&&currentRequest===requestId)setAvatarUrl(null);
      }
    };
    void client.auth.getSession().then(({data})=>{
      if(!active)return;
      const userId=data.session?.user?.id||null;
      setAvatarUserId(userId);
      if(userId)void loadAvatar(userId);else setAvatarUrl(null);
    }).catch(()=>{});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      const userId=session?.user?.id||null;
      setAvatarUserId(userId);
      setAvatarUrl(null);
      if(userId)void loadAvatar(userId);
    });
    const avatarListener=DeviceEventEmitter.addListener("balletmate:profile-avatar-changed",(url:string|null)=>setAvatarUrl(url||null));
    return()=>{active=false;subscription.unsubscribe();avatarListener.remove();};
  },[]);
  useEffect(()=>{
    AsyncStorage.getItem("balletmate.compare.v1").then(raw=>{
      if(!raw)return;
      const parsed=JSON.parse(raw);
      if(Array.isArray(parsed?.ids))setCompareCount(Math.min(3,parsed.ids.length));
    }).catch(()=>{});
  },[]);
  useEffect(()=>{
    const count=Number(params.compareCount);
    if(Number.isFinite(count)&&count>=0)setCompareCount(Math.min(3,count));
  },[params.compareCount]);
  const isMapHome=pathname==="/"&&params.view!=="favorites"&&params.view!=="list";
  const onCompare=pathname==="/"&&compareOpen;
  // 이 화면들은 내용이 화면 맨 아래까지 이어지고 탭 막대가 그 위에 뜬다. 입력 화면 등 나머지는 막대 자리를 따로 비워 버튼이 가리지 않게 한다.
  const floating=pathname==="/"||pathname==="/community"||pathname==="/ballet-shops"||pathname==="/mypage";
  // 지도·저장·비교 탭은 항상 기존 Explore 화면으로 복귀해 WebView 상태를 보존한다.
  const openExploreTab=(next:{view:"map"|"favorites";openCompare?:string})=>{
    if(!next.openCompare)DeviceEventEmitter.emit("balletmate:close-compare");
    const target={pathname:"/" as const,params:{...next,openCompare:next.openCompare}};
    if(pathname==="/")router.setParams(target.params);
    else router.dismissTo(target);
  };
  const items=[
    {key:"map",label:"홈",icon:TAB_ICONS.home,activeIcon:TAB_ICONS.homeActive,active:pathname==="/"&&!onCompare&&params.view!=="favorites",onPress:()=>openExploreTab({view:"map"})},
    {key:"favorites",label:"저장",icon:TAB_ICONS.saved,activeIcon:TAB_ICONS.savedActive,active:pathname==="/"&&!onCompare&&params.view==="favorites",onPress:()=>openExploreTab({view:"favorites"})},
    {key:"compare",label:"비교",icon:TAB_ICONS.compare,active:onCompare,onPress:()=>{if(!onCompare)openExploreTab({view:params.view==="favorites"&&pathname==="/"?"favorites":"map",openCompare:"1"});}},
    {key:"community",label:"커뮤니티",icon:TAB_ICONS.community,activeIcon:TAB_ICONS.communityActive,active:pathname==="/community"||pathname==="/ballet-shops",onPress:()=>router.navigate("/community")},
    {key:"mypage",label:"마이",icon:TAB_ICONS.my,activeIcon:TAB_ICONS.myActive,active:pathname==="/mypage"||pathname==="/account" /* 비로그인 시 마이 → 로그인 화면 */,onPress:()=>router.navigate("/mypage")},
  ] as {key:string;label:string;icon:ImageSourcePropType;activeIcon?:ImageSourcePropType;active:boolean;onPress:()=>void}[];
  const activeColor=palette.brand;
  const inactiveLabel=dark?"#AAA3B5":"#747678";
  const bottom=floatingNavBottom(insets.bottom);
  const pill=<View style={[styles.navPill,floating?{backgroundColor:navBlurSupported?"transparent":dark?"rgba(36,33,44,0.96)":"rgba(255,255,255,0.96)",borderWidth:StyleSheet.hairlineWidth,borderColor:dark?"rgba(255,255,255,0.14)":"rgba(17,17,17,0.08)",elevation:0 /* Android draws elevation through translucent fills */}:{backgroundColor:dark?"#24212C":"#FFFFFF"}]}>
    {floating&&<NavBackdrop dark={dark}/>}
    {items.map(item=>{
      const iconSource=item.active&&item.activeIcon?item.activeIcon:item.icon;
      // Active: Figma's filled "active" variant in brand purple. Inactive: one grey for every tab (the exported 홈 icon is lighter than the rest).
      const tint=item.active?activeColor:dark?"#AAA3B5":"#ABABAB";
      return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected:item.active}} onPress={()=>{void trackEvent("tab_open",{tab_name:item.key});item.onPress();}} style={styles.navItem}>
        <View style={styles.navIconWrap}>
          {item.key==="mypage"&&avatarUserId&&avatarUrl?<Image source={{uri:avatarUrl}} style={[styles.navAvatar,item.active&&{borderColor:activeColor}]} onError={()=>setAvatarUrl(null)}/>:<Image source={iconSource} style={[styles.navIcon,{tintColor:tint}]}/>}
          {item.key==="compare"&&compareCount>0&&<View style={styles.navBadge}><Text style={styles.navBadgeText}>{compareCount}</Text></View>}
        </View>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2 /* 막대 높이가 고정이라 큰 글자 설정에서 줄이 바뀌지 않게 한다 */} style={[styles.navLabel,{color:item.active?activeColor:inactiveLabel}]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
  if(isMapHome&&mapSheetRaised)return null;
  if(pathname==="/community"&&communityPostOpen)return null;
  if(pathname==="/signup-consent"&&params.next==="post-auth")return null;
  if(floating)return <View pointerEvents="box-none" style={{position:"absolute",left:FLOATING_NAV_SIDE,right:FLOATING_NAV_SIDE,bottom}}>{pill}</View>;
  return <View style={{backgroundColor:dark?"#101010":palette.bg,paddingHorizontal:FLOATING_NAV_SIDE,paddingTop:8,paddingBottom:bottom}}>{pill}</View>;
}

const TAB_ICONS={
  home:require("../assets/ui/tab-home.png"),
  homeActive:require("../assets/ui/tab-home-active.png"),
  saved:require("../assets/ui/tab-saved.png"),
  savedActive:require("../assets/ui/tab-saved-active.png"),
  compare:require("../assets/ui/tab-compare.png"),
  community:require("../assets/ui/tab-community.png"),
  communityActive:require("../assets/ui/tab-community-active.png"),
  my:require("../assets/ui/tab-my.png"),
  myActive:require("../assets/ui/tab-my-active.png"),
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router=useRouter();
  const pathname=usePathname();
  const [showSplash,setShowSplash]=useState(true);
  const consentCheckedUserIds=useRef(new Set<string>());
  useEffect(()=>{
    void trackScreenView(pathname);
  },[pathname]);
  useEffect(()=>{
    void trackEvent("app_start");
  },[]);
  useEffect(()=>{
    let active=true;
    let directoryReady=false;
    let minimumElapsed=false;
    const hideWhenReady=()=>{
      if(active&&directoryReady&&minimumElapsed)setShowSplash(false);
    };
    const subscription=DeviceEventEmitter.addListener("balletmate:academy-directory-ready",()=>{
      directoryReady=true;
      hideWhenReady();
    });
    const minimumTimer=setTimeout(()=>{
      minimumElapsed=true;
      hideWhenReady();
    },800);
    // Do not trap users on the splash screen when the network or DB is slow.
    const maximumTimer=setTimeout(()=>setShowSplash(false),2000);
    return()=>{
      active=false;
      subscription.remove();
      clearTimeout(minimumTimer);
      clearTimeout(maximumTimer);
    };
  },[]);
  useEffect(()=>{
    let active=true;
    const handledResponses=new Set<string>();
    const openNotification=async(response:Notifications.NotificationResponse)=>{
      const request=response.notification.request;
      const responseKey=String(request.identifier||"");
      if(responseKey&&handledResponses.has(responseKey))return;
      if(responseKey)handledResponses.add(responseKey);
      const data=(request.content.data||{}) as Record<string,unknown>;
      const notificationId=String(data.notificationId||"");
      try{
        if(notificationId&&supabase){
          const {data:{user},error:userError}=await supabase.auth.getUser();
          if(!userError&&user){
            const {error}=await supabase.from("user_notifications").update({read_at:new Date().toISOString()}).eq("id",notificationId).eq("user_id",user.id).is("dismissed_at",null);
            if(!error)DeviceEventEmitter.emit("balletmate:user-notifications-changed");
          }
        }
      }catch(error){
        console.warn("Notification read-state update failed:",error);
      }
      // 필수 동의를 마치기 전에는 알림으로 동의 화면을 벗어나지 않게 한다.
      const pending=await readPendingConsent();
      const sessionResult=supabase?await supabase.auth.getSession():null;
      const member=sessionResult?.data.session?.user||null;
      if(!active)return;
      if(member&&supabase){
        let consented=false;
        try{consented=await hasSignupConsent(supabase,member.id);}catch(error){console.warn("Notification consent check failed:",error);}
        if(!consented)return;
        if(pending?.userId===member.id)await clearPendingConsent();
      }
      try{
        if(data.studioId)router.navigate({pathname:"/",params:{studioId:String(data.studioId)}});
        else if(data.postId)router.push({pathname:"/community",params:{postId:String(data.postId)}});
        else if(data.noticeId)router.push({pathname:"/mypage",params:{open:"notices",noticeId:String(data.noticeId)}});
        else router.push("/notifications");
      }catch(error){
        console.warn("Notification navigation failed:",error);
      }finally{
        void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
      }
    };
    const subscription=Notifications.addNotificationResponseReceivedListener(response=>{void openNotification(response).catch(error=>console.warn("Notification response handling failed:",error));});
    void Notifications.getLastNotificationResponseAsync().then(response=>{if(response)void openNotification(response).catch(error=>console.warn("Initial notification response handling failed:",error));}).catch(()=>{});
    return()=>{active=false;subscription.remove();};
  },[router]);
  useEffect(()=>{
    // 로그아웃할 때 토큰을 지우므로, 다시 로그인하면 마이페이지를 열지 않아도 이 기기를 등록한다.
    if(!supabase)return;
    let registeredUserId:string|null=null;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"){void clearPendingConsent();void clearStudioManagerHint();}
      const userId=session?.user?.id||null;
      if(userId===registeredUserId)return;
      registeredUserId=userId;
      // 인증 콜백 안에서 Supabase를 바로 호출하면 잠길 수 있어 다음 순서로 미룬다.
      if(userId)setTimeout(()=>{void registerPushToken(userId);},0);
    });
    return()=>subscription.unsubscribe();
  },[router]);
  useEffect(()=>{
    // OAuth callback이 초기 딥링크를 처리할 시간을 주고, 일반 화면에서만 세션 동의를 확인한다.
    const client=supabase;
    if(!client||pathname==="/auth/callback"||pathname==="/signup-consent")return;
    let active=true;
    const timer=setTimeout(()=>{
      void (async()=>{
        try{
          const {data,error}=await client.auth.getSession();
          if(error)throw error;
          const user=data.session?.user;
          if(!user||!active||consentCheckedUserIds.current.has(user.id))return;
          // 조회 실패는 미동의와 다르다. 오류가 나면 동의 화면으로 오인 이동시키지 않고
          // 다음 화면 진입/재실행 시 서버 확인을 다시 시도한다.
          let accepted=false;
          try{accepted=await hasSignupConsent(client,user.id);}
          catch(consentError){
            console.warn("Startup consent verification failed:",consentError);
            return;
          }
          if(!active)return;
          if(!accepted){
            const pending=await readPendingConsent();
            if(!pending||pending.userId!==user.id){
              try{await savePendingConsent({userId:user.id,next:"/"});}catch(storageError){console.warn("Pending consent persistence failed:",storageError);}
            }
            router.replace("/signup-consent?next=post-auth");
          }else{
            consentCheckedUserIds.current.add(user.id);
            const pending=await readPendingConsent();
            if(pending?.userId===user.id)await clearPendingConsent();
          }
        }catch(error){
          console.warn("Startup session verification failed:",error);
        }
      })();
    },500);
    return()=>{active=false;clearTimeout(timer);};
  },[pathname,router]);
  useEffect(()=>{
    const channel=supabase?.channel("root-user-notifications").on("postgres_changes",{event:"*",schema:"public",table:"user_notifications"},()=>{
      DeviceEventEmitter.emit("balletmate:user-notifications-changed");
    }).subscribe();
    return()=>{if(channel&&supabase)void supabase.removeChannel(channel);};
  },[]);
  useEffect(()=>{
    // 자동 로그인을 끈 경우에만. 세션이 없을 때 signOut하면 진행 중인 소셜 로그인의 검증값까지 지워지고,
    // 로그인 콜백으로 앱이 켜진 경우에는 방금 만든 세션을 지우면 안 된다.
    (async()=>{
      if(!supabase||await AsyncStorage.getItem("balletmate.screen_lock")!=="1")return;
      const initialUrl=await Linking.getInitialURL();
      if(initialUrl?.includes("auth/callback"))return;
      const {data}=await supabase.auth.getSession();
      if(data.session)await supabase.auth.signOut({scope:"local"});
    })().catch(()=>{});
    // 2026-12-18: 다크모드 디자인 전까지 앱 전체를 밝은 화면으로 고정 (마이페이지 '화면 모드'도 숨김).
    // 다크모드를 다시 열 때는 아래 한 줄을 지우고 저장된 balletmate.theme.mode를 다시 읽으면 된다.
    try{Appearance.setColorScheme?.("light");}catch{}
  },[]);
  return (
    <AdMobProvider enabled={!showSplash}>
    <GestureHandlerRootView style={{flex:1}}>
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style={showSplash||colorScheme==="dark"?"light":"dark"}/>
      <View style={{flex:1}}><NavBlurTarget><Stack screenOptions={{headerShown:false,animation:"none",freezeOnBlur:false,contentStyle:{backgroundColor:colorScheme==="dark"?"#101010":palette.bg}}}><Stack.Screen name="studio-manager" options={{animation:"none",presentation:"modal",contentStyle:{backgroundColor:colorScheme==="dark"?"#101010":palette.bg}}}/></Stack></NavBlurTarget><BottomNavigation/></View>
      {showSplash&&<View style={styles.splash}><Image source={require("../assets/splash-mark.png")} style={styles.splashLogo} resizeMode="contain"/><Text style={styles.splashBrand}>Balletmate</Text><Text style={styles.splashTagline}>발레 생활을 더 편리하게</Text></View>}
    </SafeAreaProvider>
    </GestureHandlerRootView>
    </AdMobProvider>
  );
}
export function ErrorBoundary({retry}:any){
  const dark=useColorScheme()==="dark";
  return (
    <View style={[styles.crashFallback,dark&&{backgroundColor:"#101010"}]}>
      <Text style={[styles.title,dark&&{color:"#FFFFFF"}]}>앱 화면을 불러오지 못했습니다</Text>
      <Text style={[styles.message,dark&&{color:"#C2BDCC"}]}>일시적인 문제로 화면을 표시하지 못했어요. 다시 시도해 주세요.</Text>
      <Pressable style={styles.button} onPress={retry}>
        <Text style={styles.buttonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}
const styles=StyleSheet.create({
  navPill:{height:FLOATING_NAV_HEIGHT,borderRadius:999,paddingHorizontal:9,paddingVertical:4,flexDirection:"row",alignItems:"center",justifyContent:"space-between",shadowColor:"#000000",shadowOpacity:0.08,shadowRadius:4,shadowOffset:{width:0,height:4},elevation:4},
  navItem:{flex:1,height:49,alignItems:"center",justifyContent:"center",gap:4},
  navIconWrap:{width:24,height:20,alignItems:"center",justifyContent:"center"},
  navIcon:{width:20,height:20},
  navAvatar:{width:20,height:20,borderRadius:10,borderWidth:1.5,borderColor:"#ABABAB"},
  navLabel:{fontSize:12,fontWeight:"700"},
  navBadge:{position:"absolute",top:-4,right:-6,minWidth:14,height:14,paddingHorizontal:3,borderRadius:7,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center"},
  navBadgeText:{fontSize:8,fontWeight:"400",letterSpacing:-0.08,color:"#FFFFFF",includeFontPadding:false},
  splash:{...StyleSheet.absoluteFill,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center",zIndex:100,elevation:100},
  splashLogo:{width:150,height:110,marginBottom:40},
  splashBrand:{fontSize:32,fontWeight:"700",color:"#FFFFFF",letterSpacing:-0.3},
  splashTagline:{fontSize:16,fontWeight:"500",color:"#F1EDFF",marginTop:10},
  crashFallback:{flex:1,backgroundColor:palette.bg,justifyContent:"center",padding:24,gap:14},
  title:{fontSize:20,fontWeight:"700",color:palette.ink},
  message:{fontSize:13,color:palette.muted},
  button:{backgroundColor:palette.brand,borderRadius:12,padding:14,alignItems:"center"},
  buttonText:{color:"#fff",fontWeight:"700"}
});
