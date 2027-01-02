import React, {useEffect, useRef, useState, useMemo} from "react";
import {themeStyles} from "../../lib/theme";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useColorScheme} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { palette } from "../../lib/tokens";
import { hasOwnerIntent } from "../../lib/owner-intent";
import { clearPendingConsent, hasSignupConsent, recordSignupConsent, savePendingConsent, SIGNUP_TERMS_VERSION, SIGNUP_PRIVACY_VERSION } from "../../lib/pending-consent";

export default function AuthCallback(){
 const isDark=useColorScheme()==="dark";
 const styles=useMemo(()=>createStyles(isDark),[isDark]);
 const router=useRouter();
 const params=useLocalSearchParams<{code?:string|string[];error?:string|string[];error_description?:string|string[]}>();
 const [message,setMessage]=useState("로그인 정보를 확인하고 있어요.");
 const [failed,setFailed]=useState(false);
 const [nextRoute,setNextRoute]=useState("/");
 const handled=useRef(false);

 useEffect(()=>{
  let active=true;
  const finish=async(code:string|undefined,errorText?:string)=>{
   if(handled.current||!active)return;
   if(errorText){
    handled.current=true;setFailed(true);setMessage("로그인 인증을 완료하지 못했습니다. 다시 로그인해 주세요.");return;
   }
   if(!code)return;
   handled.current=true;
   if(!supabase){setFailed(true);setMessage("Supabase 설정을 확인할 수 없습니다.");return;}
   const {data:{user},error}=await supabase.auth.exchangeCodeForSession(code);
   // Server acceptance history is authoritative; local pending state only preserves navigation.
   let missingConsent=false;
   let consentVerificationFailed=false;
   if(user&&!error){
    try{
     let accepted=await hasSignupConsent(supabase,user.id);
     // 이메일 인증 가입은 인증 메일 발송 전 화면에서 선택한 버전을 전달받아 서버 기록으로 확정한다.
     const metadata=user.user_metadata||{};
     if(!accepted&&user.app_metadata?.provider==="email"&&metadata.legal_terms_version===SIGNUP_TERMS_VERSION
       &&metadata.privacy_policy_version===SIGNUP_PRIVACY_VERSION&&metadata.age_14_confirmed===true){
      await recordSignupConsent(supabase);
      accepted=await hasSignupConsent(supabase,user.id);
     }
     missingConsent=!accepted;
    }catch(consentError){
     console.warn("Signup consent verification failed:",consentError);
     consentVerificationFailed=true;
    }
   }
   if(consentVerificationFailed){
    if(active){setFailed(true);setMessage("동의 기록을 서버에서 확인하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");}
    return;
   }
   // 처리 중에 다른 화면으로 나가도 동의가 필요한 회원은 끝까지 확인해 동의 화면으로 보낸다.
   if(!active&&!missingConsent)return;
   if(error){setFailed(true);setMessage("로그인 인증을 완료하지 못했습니다. 다시 로그인해 주세요.");}
   else {
     if(user){
      // 아래 조회 중에 앱이 종료돼도 다음 실행 때 동의 화면으로 돌아오도록 먼저 표시해 둔다.
      if(missingConsent){try{await savePendingConsent({userId:user.id,next:"/"});}catch(storageError){console.warn("Pending consent persistence failed:",storageError);}}
      const [profile,admin]=await Promise.all([
       supabase.from("user_profiles").select("username,display_name").eq("user_id",user.id).maybeSingle(),
       supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle()
      ]);
      // 관리자 여부를 확인하지 못해도 동의 기록이 없으면 동의 화면으로 보낸다.
      if(admin.error&&!missingConsent){setFailed(true);setMessage("계정 정보를 확인하지 못했습니다. 다시 로그인해 주세요.");return;}
      const isAdmin=!!admin.data?.user_id;
      const hasCompletedProfile=!!String(profile.data?.display_name||"").trim();
      let next="/";
      if(!isAdmin&&!hasCompletedProfile)next="/onboarding";
      else{
       const destination=await AsyncStorage.getItem("balletmate.auth.returnTo");
       const returnPath=await AsyncStorage.getItem("balletmate.auth.returnToPath");
       if(destination==="owner-apply")next="/owner-apply";
       else if(destination==="mypage")next="/mypage";
       else if(destination==="mypage-settings")next="/mypage?open=settings";
       else if(destination==="studio-manager"){
        const studioId=await AsyncStorage.getItem("balletmate.auth.returnToStudioId");
        const studioName=await AsyncStorage.getItem("balletmate.auth.returnToStudioName");
        if(studioId)next="/studio-manager?studioId="+encodeURIComponent(studioId)+"&studioName="+encodeURIComponent(studioName||"선택한 학원");
       }else if(returnPath&&returnPath.startsWith("/")&&!returnPath.startsWith("//")&&!returnPath.startsWith("/auth/"))next=returnPath;
      }
      // 원장 신청에서 시작한 이메일 가입은 returnTo가 없으므로 표시를 보고 되돌린다.
      if(next==="/"&&await hasOwnerIntent())next="/owner-apply";
      await AsyncStorage.multiRemove(["balletmate.auth.returnTo","balletmate.auth.returnToPath","balletmate.auth.returnToStudioId","balletmate.auth.returnToStudioName"]);
      if(missingConsent){try{await savePendingConsent({userId:user.id,next});}catch(storageError){console.warn("Pending consent persistence failed:",storageError);}router.replace("/signup-consent?next=post-auth");return;}
      if(!missingConsent)await clearPendingConsent();
      setNextRoute(next);
     }
     setMessage("로그인이 완료되었습니다.");
    }
  };
  const codeParam=Array.isArray(params.code)?params.code[0]:params.code;
  const errorParam=Array.isArray(params.error_description)?params.error_description[0]:params.error_description;
  const errorCode=Array.isArray(params.error)?params.error[0]:params.error;
  const runFinish=(code:string|undefined,error?:string)=>{
   void finish(code,error).catch(finishError=>{
    console.warn("OAuth callback processing failed:",finishError);
    if(active){handled.current=true;setFailed(true);setMessage("로그인 정보를 처리하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");}
   });
  };
  if(codeParam)runFinish(codeParam);
  else if(errorParam||errorCode)runFinish(undefined,errorParam||errorCode);
  const subscription=Linking.addEventListener("url",({url})=>{
   const parsed=Linking.parse(url);
   const code=typeof parsed.queryParams?.code==="string"?parsed.queryParams.code:undefined;
   const error=typeof parsed.queryParams?.error_description==="string"?parsed.queryParams.error_description:undefined;
   runFinish(code,error);
  });
  Linking.getInitialURL().then(url=>{
   if(!url||handled.current)return;
   const parsed=Linking.parse(url);
   const code=typeof parsed.queryParams?.code==="string"?parsed.queryParams.code:undefined;
   const error=typeof parsed.queryParams?.error_description==="string"?parsed.queryParams.error_description:undefined;
   runFinish(code,error);
  }).catch(initialUrlError=>console.warn("Initial OAuth URL lookup failed:",initialUrlError));
  return()=>{active=false;subscription.remove();};
 },[params.code,params.error,params.error_description]);

 return <SafeAreaView style={styles.safe}>
  <View style={styles.content}>
   {!failed&&message!=="로그인이 완료되었습니다."?<ActivityIndicator size="large" color={palette.brand}/>:null}
   <Text style={styles.title}>{failed?"로그인에 실패했습니다":message==="로그인이 완료되었습니다."?"로그인 완료":"인증 처리 중"}</Text>
   <Text style={styles.message}>{message}</Text>
   <Pressable style={styles.button} onPress={()=>router.replace(failed?"/account":nextRoute as any)}><Text style={styles.buttonText}>{failed?"계정 화면으로 돌아가기":"계속하기"}</Text></Pressable>
  </View>
 </SafeAreaView>;
}
const createStyles=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.bg},content:{flex:1,alignItems:"center",justifyContent:"center",padding:28},
 title:{fontSize:20,fontWeight:"700",color:palette.ink,marginTop:18},message:{fontSize:13,color:palette.muted,textAlign:"center",lineHeight:20,marginTop:10},
 button:{backgroundColor:palette.brand,borderRadius:13,paddingVertical:14,paddingHorizontal:28,marginTop:26},buttonText:{color:"#fff",fontWeight:"700"}
},dark));;
