import React, {useEffect, useState, useMemo} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {themeStyles } from "../lib/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import { useLocalSearchParams, useRouter, usePathname } from "expo-router";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";
import { removePushTokenBeforeLogout } from "../lib/push-token";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";
import {hasSignupConsent,savePendingConsent} from "../lib/pending-consent";
import {clearOwnerIntent} from "../lib/owner-intent";

const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line,green:"#18875B",yellow:"#FEE500"};
const OAUTH_REDIRECT_URL="balletmate://auth/callback";
const SAVED_ID_KEY="balletmate.saved_login_id";
// 마이페이지의 "앱을 열 때마다 다시 로그인"과 같은 설정. "1"이면 자동 로그인을 쓰지 않는다.
const RELOGIN_KEY="balletmate.screen_lock";

function KakaoSymbol(){
 return <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 4C7 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 6l-.9 3.4c-.1.3.3.6.6.4l4-2.7c.4 0 .7.1 1.1.1 5 0 9-3.1 9-7S17 4 12 4z" fill="#000000" fillOpacity={0.85}/></Svg>;
}

function GoogleMark(){
 return <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
  <Path d="M19.6 10.227c0-.709-.064-1.39-.182-2.045H10v3.868h5.382a4.6 4.6 0 01-1.996 3.018v2.51h3.232c1.891-1.742 2.982-4.305 2.982-7.35z" fill="#4285F4"/>
  <Path d="M10 20c2.7 0 4.964-.895 6.618-2.423l-3.232-2.509c-.895.6-2.04.955-3.386.955-2.605 0-4.81-1.76-5.595-4.123H1.064v2.59A9.996 9.996 0 0010 20z" fill="#34A853"/>
  <Path d="M4.405 11.9A6.01 6.01 0 014.09 10c0-.663.114-1.305.314-1.9V5.51H1.064A9.996 9.996 0 000 10c0 1.614.386 3.14 1.064 4.49L4.405 11.9z" fill="#FBBC05"/>
  <Path d="M10 3.977c1.468 0 2.786.505 3.822 1.496l2.868-2.868C14.959.99 12.695 0 10 0A9.996 9.996 0 001.064 5.51l3.34 2.59C5.192 5.736 7.396 3.977 10 3.977z" fill="#EA4335"/>
 </Svg>;
}

export default function Account(){
 const isDark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(isDark),[isDark]);
 const router=useRouter();
 const pathname=usePathname();
 const routeParams=useLocalSearchParams<{returnTo?:string;studioId?:string;studioName?:string;consentProvider?:string}>();
 const [name,setName]=useState("");
 const [pw,setPw]=useState("");
 const [showPassword,setShowPassword]=useState(false);
 const [loading,setLoading]=useState(false);
 const [loadingProvider,setLoadingProvider]=useState<"google"|"kakao"|null>(null);
 const [session,setSession]=useState<any>(null);
 const [display,setDisplay]=useState("");
 const [adminRole,setAdminRole]=useState<boolean|null>(null);
 const [saveId,setSaveId]=useState(false);
 const [autoLogin,setAutoLogin]=useState(true);

 useEffect(()=>{
  void AsyncStorage.multiGet([SAVED_ID_KEY,RELOGIN_KEY]).then(([[,savedId],[,relogin]])=>{
   if(savedId){setName(current=>current||savedId);setSaveId(true);}
   setAutoLogin(relogin!=="1");
  }).catch(()=>{});
 },[]);
 const toggleSaveId=()=>{
  const next=!saveId;setSaveId(next);
  if(!next)void AsyncStorage.removeItem(SAVED_ID_KEY).catch(()=>{});
 };
 const toggleAutoLogin=()=>{
  const next=!autoLogin;setAutoLogin(next);
  void AsyncStorage.setItem(RELOGIN_KEY,next?"0":"1").catch(()=>setAutoLogin(!next));
 };
 const afterLogin=routeParams.returnTo==="owner-apply"?"/owner-apply":"/";

 useEffect(()=>{
  if(!supabase)return;
  void supabase.auth.getSession().then(({data,error})=>{if(error)throw error;setSession(data.session);}).catch(error=>{console.warn("Account session load failed:",error);setSession(null);});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>setSession(nextSession));
  return()=>subscription.unsubscribe();
 },[]);

 // 이 화면 위에 필수 동의 화면이 떠 있으면 세션이 갱신돼도 이동하지 않는다.
 useEffect(()=>{
  if(!session?.user||!routeParams.returnTo||pathname==="/signup-consent"||!supabase)return;
  let active=true;
  void (async()=>{
   let consented=false;
   try{consented=await hasSignupConsent(supabase,session.user.id);}
   catch(error){
    console.warn("Return-route consent check failed:",error);
    if(active)Alert.alert("동의 확인 지연","서버에서 동의 기록을 확인하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");
    return;
   }
   if(!active)return;
   if(!consented){
    try{await savePendingConsent({userId:session.user.id,next:afterLogin});}catch(error){console.warn("Pending consent persistence failed:",error);}
    router.replace("/signup-consent?next=post-auth");
    return;
   }
   if(routeParams.returnTo==="owner-apply"){router.replace("/owner-apply");return;}
   if(routeParams.returnTo==="studio-manager"&&routeParams.studioId){
    router.replace({pathname:"/studio-manager",params:{studioId:routeParams.studioId,studioName:routeParams.studioName||"선택한 학원"}});
    return;
   }
   router.replace(routeParams.returnTo==="mypage-settings"?"/mypage?open=settings":"/mypage");
  })();
  return()=>{active=false;};
 },[session,routeParams.returnTo,routeParams.studioId,routeParams.studioName,pathname,router]);

 useEffect(()=>{
  let active=true;
  if(session?.user&&supabase){
   Promise.all([
    supabase.from("user_profiles").select("username, display_name").eq("user_id",session.user.id).maybeSingle(),
    supabase.rpc("is_balletmate_admin")
   ]).then(([profile,role])=>{
    if(!active)return;
    if(profile.error)throw profile.error;
    if(role.error)throw role.error;
    const metadata=session.user.user_metadata||{};
    const username=profile.data?.username||"";
    const displayName=profile.data?.display_name||"";
    const isAdmin=!role.error&&role.data===true;
    // Keep the internal social_* username private; show only the app display name.
    setDisplay(isAdmin?"관리자":displayName||(username.startsWith("social_")?"발레메이트 회원":username)||"회원");
    setAdminRole(isAdmin);
   }).catch(error=>{if(!active)return;console.warn("Account profile load failed:",error);setDisplay("회원");setAdminRole(false);});
  }else {setDisplay("");setAdminRole(null);}
  return()=>{active=false;};
 },[session]);

 const signInSocial=async(provider:"google"|"kakao")=>{
  if(!supabase){Alert.alert("설정 확인","Supabase 설정을 확인하세요.");return;}
  setLoadingProvider(provider);
  try{
   if(routeParams.returnTo)await AsyncStorage.setItem("balletmate.auth.returnTo",routeParams.returnTo);
   else{await AsyncStorage.removeItem("balletmate.auth.returnTo");await clearOwnerIntent();}
   if(routeParams.returnTo==="studio-manager"){
    if(routeParams.studioId)await AsyncStorage.setItem("balletmate.auth.returnToStudioId",routeParams.studioId);
    if(routeParams.studioName)await AsyncStorage.setItem("balletmate.auth.returnToStudioName",routeParams.studioName);
   }
   // Return to the exact screen that initiated OAuth instead of resetting to the app root.
   if(pathname&&pathname!=="/auth/callback")await AsyncStorage.setItem("balletmate.auth.returnToPath",pathname);
   const {data,error}=await supabase.auth.signInWithOAuth({
    provider,
    options:{
     redirectTo:OAUTH_REDIRECT_URL,
     skipBrowserRedirect:true,
    }
   });
   if(error)throw error;
   if(!data.url)throw new Error("로그인 주소를 만들지 못했습니다. Supabase 제공자 설정을 확인하세요.");
   await Linking.openURL(data.url);
  }catch(error:any){
   Alert.alert("소셜 로그인 실패",getUserErrorMessage(error,"잠시 후 다시 시도해 주세요."));
  }finally{setLoadingProvider(null);}
 };

 useEffect(()=>{
  const next=routeParams.consentProvider;
  if(next==="email"){router.replace("/signup");return;}
  if(next==="google"||next==="kakao")void signInSocial(next);
 },[routeParams.consentProvider]);

 const linkSocial=async(provider:"google"|"kakao")=>{
  if(!supabase)return;
  setLoadingProvider(provider);
  try{
   const {data,error}=await supabase.auth.linkIdentity({
    provider,
    options:{
     redirectTo:OAUTH_REDIRECT_URL,
     skipBrowserRedirect:true,
    }
   });
   if(error)throw error;
   if(!data.url)throw new Error("연결 주소를 만들지 못했습니다.");
   await Linking.openURL(data.url);
  }catch(error:any){
   Alert.alert("계정 연결 실패",getUserErrorMessage(error,"잠시 후 다시 시도해 주세요."));
  }finally{setLoadingProvider(null);}
 };

 const submitLegacyLogin=async()=>{
  if(!supabase){Alert.alert("설정 확인","Supabase 설정을 확인하세요.");return;}
  const username=name.trim().toLowerCase();
  if((username.includes("@")?!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username):!/^[a-z0-9_]{3,24}$/.test(username))||!pw){Alert.alert("입력 확인","아이디 또는 이메일과 비밀번호를 입력해 주세요.");return;}
  setLoading(true);
  try{
   if(username.includes("@")){
    const {error}=await supabase.auth.signInWithPassword({email:username,password:pw});
    if(error)throw error;
   }else{
    const {data,error}=await supabase.functions.invoke("username-login",{body:{username,password:pw}});
    if(error){let detail=error.message;try{const response=(error as any).context;const payload=response?.clone?await response.clone().json():null;if(payload?.error)detail=String(payload.error);}catch{}throw new Error(detail);}
    if(!data?.session?.access_token||!data?.session?.refresh_token)throw new Error(data?.error||"로그인 정보를 확인할 수 없습니다.");
    const {error:setSessionError}=await supabase.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
    if(setSessionError)throw setSessionError;
   }
   const {data:{user},error:userError}=await supabase.auth.getUser();
   if(userError||!user)throw userError||new Error("로그인 정보를 확인할 수 없습니다.");
   // 아이디만 저장한다. 비밀번호는 저장하지 않는다.
   if(saveId)await AsyncStorage.setItem(SAVED_ID_KEY,username).catch(()=>{});
   if(!routeParams.returnTo)await clearOwnerIntent();
   let consented=false;
   try{consented=await hasSignupConsent(supabase,user.id);}
   catch(consentError){
    console.warn("Signup consent verification failed:",consentError);
    Alert.alert("동의 확인 지연","로그인은 완료됐지만 동의 기록을 확인하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");
    return;
   }
   if(!consented){
    try{await savePendingConsent({userId:user.id,next:afterLogin});}catch(storageError){console.warn("Pending consent persistence failed:",storageError);}
    router.replace("/signup-consent?next=post-auth");
   }
  }catch(error:any){
   Alert.alert("로그인 실패",getUserErrorMessage(error,"아이디와 비밀번호를 확인해 주세요."));
  }finally{setLoading(false);}
 };

 const logout=async()=>{
  if(!supabase)return;
  await removePushTokenBeforeLogout();
  const {error}=await supabase.auth.signOut();
  if(error)Alert.alert("로그아웃 실패",getUserErrorMessage(error));
 };
 const deleteAccount=()=>{
  const client=supabase;
  if(!client)return;
  Alert.alert(
   "회원 탈퇴",
   "계정을 영구 삭제합니다. 프로필·즐겨찾기·작성한 리뷰·커뮤니티 글과 댓글·사진·알림 정보 및 학원 관리 신청 정보가 삭제되고 학원 관리자 권한도 해제됩니다. 공개 학원 정보와 학원에 등록된 가격표·시간표 등은 학원 자료로 남을 수 있으며, Google·카카오 계정 자체는 삭제되지 않습니다. 되돌릴 수 없습니다. 계속할까요?",
   [
    {text:"취소",style:"cancel"},
    {text:"영구 탈퇴",style:"destructive",onPress:async()=>{
     setLoading(true);
     try{
      const {data,error}=await client.functions.invoke("delete-account",{body:{confirm:true}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||"계정 삭제 결과를 확인할 수 없습니다.");
      await client.auth.signOut({scope:"local"});
      setSession(null);
      Alert.alert("탈퇴 완료","회원 계정 삭제가 완료되었습니다.");
     }catch(error:any){
      Alert.alert("탈퇴 실패",getUserErrorMessage(error,"계정을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요."));
     }finally{setLoading(false);}
    }}
   ]
  );
 };
 const identities=(session?.user?.identities||[]) as Array<{provider?:string}>;
 const connected=(provider:string)=>identities.some(identity=>identity.provider===provider);

 return <SafeAreaView style={s.safe}>
  <ScreenHeader onBack={()=>router.back()} border={!!session}/>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":"height"}>
   <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
    {session&&<Text style={s.brand}>Balletmate<Text style={{color:C.purple}}>.</Text></Text>}
    <Text style={[s.title,!session&&{marginTop:8}]}>{session?"내 계정":"Balletmate 시작하기"}</Text>
    <Text style={s.sub}>{session?"로그인 정보와 연결된 계정을 관리할 수 있어요." :"소셜 계정으로 간편하게 시작하거나 기존 계정으로 로그인하세요."}</Text>
    {session?
     <View style={s.card}>
      <View style={s.avatar}><MaterialCommunityIcons name="human-female-dance" size={30} color={C.purple} /></View>
      <Text style={s.name}>{display||"회원"}</Text>
      <Text style={s.sub}>{adminRole===true?"관리자 계정 · 관리자 권한 확인됨":adminRole===false?"일반 회원 계정":"계정 권한 확인 중"}</Text>
{adminRole===true&&<Pressable style={s.primary} onPress={()=>router.push("/admin")}><Text style={s.primaryText}>관리자 페이지</Text></Pressable>}
      <View style={s.connectedBox}>
       <Text style={s.connectedTitle}>소셜 계정 연결</Text>
       <View style={{gap:8,marginTop:12}}>
        <Pressable style={[s.kakaoButton,!!loadingProvider&&{opacity:.6}]} disabled={!!loadingProvider||connected("kakao")} onPress={()=>linkSocial("kakao")} accessibilityRole="button" accessibilityLabel={connected("kakao")?"카카오 계정 연결됨":"카카오 계정 연결"} accessibilityState={{disabled:!!loadingProvider||connected("kakao")}}>
         <KakaoSymbol/><Text style={s.kakaoText}>{connected("kakao")?"카카오 연결됨":loadingProvider==="kakao"?"카카오 연결 중…":"카카오 계정 연결"}</Text>
        </Pressable>
        <Pressable style={[s.googleButton,!!loadingProvider&&{opacity:.6}]} disabled={!!loadingProvider||connected("google")} onPress={()=>linkSocial("google")} accessibilityRole="button" accessibilityLabel={connected("google")?"Google 계정 연결됨":"Google 계정 연결"} accessibilityState={{disabled:!!loadingProvider||connected("google")}}>
         <GoogleMark/><Text style={s.googleText} numberOfLines={1}>{connected("google")?"Google 연결됨":loadingProvider==="google"?"Google 연결 중…":"Google 계정 연결"}</Text>
        </Pressable>
       </View>
      </View>
      <Pressable style={s.primary} disabled={loading} onPress={logout}><Text style={s.primaryText}>로그아웃</Text></Pressable>
      <Pressable style={s.deleteAccount} disabled={loading} onPress={deleteAccount}><Text style={s.deleteAccountText}>{loading?"처리 중…":"회원 탈퇴"}</Text></Pressable>
     </View>
     :
     // 로그인 (Figma "계정 — 로그인 · 회원가입 · 회원 정보 등록" ①, node 179:3168)
     <View style={{marginTop:24}}>
      <Pressable style={[s.kakaoButton,!!loadingProvider&&{opacity:.6}]} disabled={!!loadingProvider} onPress={()=>signInSocial("kakao")} accessibilityRole="button" accessibilityLabel={loadingProvider==="kakao"?"카카오 로그인 중":"카카오로 계속하기"} accessibilityState={{disabled:!!loadingProvider}}>
       <KakaoSymbol/><Text style={s.kakaoText}>{loadingProvider==="kakao"?"카카오 로그인 중…":"카카오로 계속하기"}</Text>
      </Pressable>
      <Pressable style={[s.googleButton,!!loadingProvider&&{opacity:.6}]} disabled={!!loadingProvider} onPress={()=>signInSocial("google")} accessibilityRole="button" accessibilityLabel="Google 계정으로 계속하기" accessibilityState={{disabled:!!loadingProvider}}>
       <GoogleMark/><Text style={s.googleText} numberOfLines={1}>Google로 계속하기</Text>
      </Pressable>
      <View style={s.separator}><View style={s.separatorLine}/><Text style={s.separatorText}>또는 아이디·이메일로 로그인</Text><View style={s.separatorLine}/></View>
      <TextInput style={s.input} value={name} onChangeText={setName} placeholder="아이디 또는 이메일" placeholderTextColor={palette.sub} autoCapitalize="none" autoCorrect={false} maxLength={254} returnKeyType="next" accessibilityLabel="아이디 또는 이메일"/>
      <View style={[s.input,{flexDirection:"row",alignItems:"center",marginTop:8,paddingRight:4}]}><TextInput style={{flex:1,height:"100%",padding:0,fontSize:15,color:C.ink}} value={pw} onChangeText={setPw} placeholder="비밀번호" placeholderTextColor={palette.sub} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} onSubmitEditing={submitLegacyLogin} returnKeyType="go" accessibilityLabel="비밀번호"/><Pressable onPress={()=>setShowPassword(value=>!value)} hitSlop={8} accessibilityRole="button" accessibilityLabel={showPassword?"비밀번호 숨기기":"비밀번호 표시"} accessibilityState={{selected:showPassword}} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}><MaterialCommunityIcons name={showPassword?"eye-off-outline":"eye-outline"} size={22} color={palette.sub}/></Pressable></View>
      <View style={{flexDirection:"row",gap:20,marginTop:4}}>
       {([["아이디 저장",saveId,toggleSaveId],["자동 로그인",autoLogin,toggleAutoLogin]] as const).map(([label,checked,onPress])=><Pressable key={label} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{checked}} style={{flexDirection:"row",alignItems:"center",gap:6,minHeight:44}}><MaterialCommunityIcons name={checked?"checkbox-marked":"checkbox-blank-outline"} size={20} color={checked?palette.brand:palette.sub}/><Text style={s.linkText}>{label}</Text></Pressable>)}
      </View>
      <Pressable style={[s.primary,{marginTop:4},(loading||!name.trim()||!pw)&&{opacity:.4}]} disabled={loading} onPress={submitLegacyLogin} accessibilityRole="button"><Text style={s.primaryText}>{loading?"로그인 중…":"로그인"}</Text></Pressable>
      <View style={s.linkRow}>
       <Pressable onPress={()=>router.push("/forgot-password")} accessibilityRole="button" hitSlop={6}><Text style={s.linkText}>비밀번호를 잊으셨나요?</Text></Pressable>
       <View style={s.linkDivider}/>
       <Pressable onPress={async()=>{const consent=await AsyncStorage.getItem("balletmate.signupConsent.v1");router.push(consent?"/signup":{pathname:"/signup-consent",params:{next:"email"}});}} accessibilityRole="button" hitSlop={6}><Text style={s.linkText}>이메일로 회원가입</Text></Pressable>
      </View>
      <Pressable onPress={()=>router.push("/owner-apply")} accessibilityRole="button" style={{minHeight:56,borderWidth:1,borderColor:palette.brand,borderRadius:12,backgroundColor:palette.brandPale,paddingHorizontal:16,paddingVertical:10,marginBottom:12,justifyContent:"center"}}>
       <Text style={{fontSize:14,fontWeight:"700",color:palette.ink}}>학원 원장이신가요?</Text>
       <Text style={{fontSize:12,color:palette.muted,marginTop:2}}>학원 관리자 인증 신청하기</Text>
      </Pressable>
     </View>
    }
    <View style={s.info}>
     <Text style={s.infoTitle}>계정 사용 안내</Text>
     <Text style={s.note}>• 학원 탐색은 로그인 없이 계속 이용할 수 있어요.</Text>
     <Text style={s.note}>• 로그인하면 찜 목록을 기기 간 동기화할 수 있어요.</Text>
     <Text style={s.note}>• 기존 아이디 계정도 계속 로그인할 수 있어요.</Text>
     {!session&&<Text style={[s.note,{marginTop:8}]}>카카오·Google은 해당 계정으로 인증하므로 별도 이메일 인증 없이 가입·로그인할 수 있어요. 이메일 가입은 인증 링크 확인이 필요해요.</Text>}
    </View>
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}

const createS = (dark:boolean) => StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.surface},
 content:{paddingHorizontal:16,paddingTop:12,paddingBottom:36},
 back:{color:C.muted,paddingVertical:12,fontSize:13,fontWeight:"700"},
 brand:{fontSize:24,fontWeight:"700",letterSpacing:-0.6,color:C.ink,marginTop:22},
 title:{fontSize:22,fontWeight:"700",letterSpacing:-0.4,color:C.ink,marginTop:12,lineHeight:30},
 sub:{fontSize:13,color:C.muted,marginTop:9,lineHeight:20},
 card:{backgroundColor:"#FFFFFF",borderRadius:12,borderWidth:1,borderColor:C.line,padding:16,marginTop:24},
 kakaoButton:{height:48,borderRadius:12,backgroundColor:"#FEE500",flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},
 kakaoText:{fontSize:15,fontWeight:"700",color:"rgba(0,0,0,0.85)"},
 linkRow:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:12,paddingVertical:16},
 linkText:{fontSize:13,fontWeight:"500",color:palette.muted},
 linkDivider:{width:1,height:12,backgroundColor:palette.line},
 socialRow:{flexDirection:"column",alignItems:"stretch",justifyContent:"center",gap:12,marginTop:16,marginBottom:6},
 socialItem:{minWidth:52,alignItems:"center",gap:7},
  socialButton:{width:"100%",height:48,alignItems:"center",justifyContent:"center",padding:0},



  googleButton:{width:"100%",height:48,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10,paddingHorizontal:16,borderRadius:12,borderWidth:1,borderColor:"#747775",backgroundColor:"#FFFFFF",marginTop:8},
  googleButtonDark:{backgroundColor:"#131314",borderColor:"#8E918F"},
  googleText:{fontSize:15,lineHeight:20,fontWeight:"700",letterSpacing:0,color:"#1F1F1F"},
  googleTextDark:{color:"#E3E3E3"},
  kakaoOfficialImage:{width:"100%",height:48},
  socialIconButton:{width:52,height:52,borderRadius:26,alignItems:"center",justifyContent:"center",borderWidth:1},
 googleIconCircle:{backgroundColor:"#FFFFFF",borderColor:"#DADCE0"},
 googleMark:{fontSize:23,fontWeight:"700",color:"#4285F4"},
 socialLabel:{fontSize:12,fontWeight:"700",color:dark?"#A1A1AA":C.muted},
 note:{fontSize:12,color:palette.muted,lineHeight:18,marginTop:4},
 separator:{flexDirection:"row",alignItems:"center",gap:12,marginTop:20,marginBottom:16},
 separatorLine:{height:1,backgroundColor:C.line,flex:1},
 separatorText:{fontSize:12,color:palette.sub,fontWeight:"400"},
 legacyLink:{alignItems:"center",paddingVertical:15},
 legacyLinkText:{fontSize:13,fontWeight:"700",color:C.purple},
 legacyTitle:{fontSize:16,fontWeight:"700",color:C.ink,marginBottom:4},
 label:{fontSize:12,color:C.ink,fontWeight:"700",marginTop:15,marginBottom:8},
 input:{height:48,borderWidth:1,borderColor:palette.stroke,borderRadius:12,paddingHorizontal:14,fontSize:15,color:C.ink,backgroundColor:dark?"#242429":"#FFFFFF"},
 primary:{backgroundColor:C.purple,height:48,borderRadius:12,alignItems:"center",justifyContent:"center",marginTop:20},
 primaryText:{color:"#FFFFFF",fontSize:15,fontWeight:"700"},
 avatar:{height:58,width:58,borderRadius:19,backgroundColor:C.pale,alignItems:"center",justifyContent:"center",alignSelf:"center"},
 name:{fontSize:20,color:C.ink,fontWeight:"700",textAlign:"center",marginTop:12},
 connectedBox:{backgroundColor:C.pale,padding:14,borderRadius:16,marginTop:20},
 connectedTitle:{fontSize:13,fontWeight:"700",color:C.purple,marginBottom:4},
 info:{backgroundColor:palette.surfaceMuted,paddingHorizontal:16,paddingVertical:14,borderRadius:12,marginTop:8},
 infoTitle:{fontSize:13,fontWeight:"700",color:C.ink,marginBottom:4},
 deleteAccount:{minHeight:44,alignItems:"center",justifyContent:"center",paddingVertical:10,marginTop:8},
 deleteAccountText:{fontSize:13,color:"#B33A45",fontWeight:"700"},
 legalLinks:{flexDirection:"row",justifyContent:"center",alignItems:"center",gap:10,marginTop:20},
 legalLink:{fontSize:12,color:C.purple,fontWeight:"700"}
},dark));
