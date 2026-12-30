import React, {useEffect, useState, useMemo} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {themeStyles} from "../lib/theme";
import {ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import {useRouter} from "expo-router";
import {SafeAreaView} from "react-native-safe-area-context";
import {supabase} from "../lib/supabase";
import { removePushTokenBeforeLogout } from "../lib/push-token";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";
import { AccountField, PasswordRuleList, PrimaryButton } from "../components/AccountFormKit";

const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line};
export default function CompleteProfile(){
 const isDark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(isDark),[isDark]);
 const router=useRouter();
 const [username,setUsername]=useState("");
 const [password,setPassword]=useState("");
 const [confirmPassword,setConfirmPassword]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [signedIn,setSignedIn]=useState(false);
 const [loadFailed,setLoadFailed]=useState(false);

 useEffect(()=>{
  let active=true;
  const load=async()=>{
   if(!supabase){if(active)setLoading(false);return;}
   try{
    const {data:{session},error}=await supabase.auth.getSession();
    if(!active)return;
    if(error)throw error;
    if(!session){setSignedIn(false);setLoading(false);return;}
    setSignedIn(true);
    const {data:profile,error:profileError}=await supabase.from("user_profiles").select("username").eq("user_id",session.user.id).maybeSingle();
    if(!active)return;
    if(profileError)throw profileError;
    if(profile?.username&&!profile.username.startsWith("social_")){
     router.replace("/account");
     return;
    }
    const meta=session.user.user_metadata||{};
    const suggested=String(meta.full_name||meta.name||meta.nickname||"").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,24);
    if(suggested.length>=3)setUsername(suggested);
   }catch(error){
    if(active){console.warn("Complete profile load failed:",error);setLoadFailed(true);}
   }finally{if(active)setLoading(false);}
  };
  void load();
  return()=>{active=false;};
 },[]);

 const submit=async()=>{
  const value=username.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,24}$/.test(value)){
   Alert.alert("아이디 확인","영문 소문자, 숫자, 밑줄(_)을 사용해 3~24자로 입력해 주세요.");
   return;
  }
  const passwordValid=password.length>=8&&/[A-Z]/.test(password)&&/[a-z]/.test(password)&&/[0-9]/.test(password)&&/[^A-Za-z0-9]/.test(password);
  if(!passwordValid){Alert.alert("비밀번호 확인","8자 이상이며 영문 대문자·소문자·숫자·특수문자를 각각 포함해 주세요.");return;}
  if(password!==confirmPassword){Alert.alert("비밀번호 확인","비밀번호가 일치하지 않습니다.");return;}
  if(!supabase)return;
  setSaving(true);
  try{
   const {data:availability,error:checkError}=await supabase.functions.invoke("username-availability",{body:{candidate:value}});
   if(checkError)throw checkError;
   if(availability?.available!==true)throw new Error("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.");
   const {error:updateError}=await supabase.auth.updateUser({password,data:{username:value}});
   if(updateError)throw updateError;
   const {data:{user}}=await supabase.auth.getUser();
   if(!user)throw new Error("로그인 정보를 확인할 수 없습니다.");
   const {data:profile,error:profileError}=await supabase.from("user_profiles").select("username").eq("user_id",user.id).maybeSingle();
   if(profileError)throw profileError;
   if(profile?.username!==value)throw new Error("계정 정보 저장을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.");
   router.replace("/account");
  }catch(error:any){
   Alert.alert("계정 생성 실패",getUserErrorMessage(error,"잠시 후 다시 시도해 주세요."));
  }finally{setSaving(false);}
 };

 if(loading)return <SafeAreaView style={s.safe}><View style={s.center}><ActivityIndicator size="large" color={C.purple}/><Text style={s.muted}>가입 정보를 확인하고 있어요.</Text></View></SafeAreaView>;
 if(loadFailed)return <SafeAreaView style={s.safe}><View style={s.center}><Text style={s.title}>회원 정보를 확인하지 못했어요</Text><Text style={s.muted}>네트워크 상태를 확인한 뒤 다시 로그인해 주세요.</Text><Pressable style={s.button} onPress={()=>router.replace("/account")}><Text style={s.buttonText}>로그인 화면으로</Text></Pressable></View></SafeAreaView>;
 if(!signedIn)return <SafeAreaView style={s.safe}><View style={s.center}><Text style={s.title}>로그인이 필요해요</Text><Pressable style={s.button} onPress={()=>router.replace("/account")}><Text style={s.buttonText}>로그인 화면으로</Text></Pressable></View></SafeAreaView>;

 // 회원 정보 등록 (Figma "계정 — 로그인 · 회원가입 · 회원 정보 등록" ⑥, node 179:3168)
 return <SafeAreaView style={s.safe} edges={["top","bottom"]}>
  <ScreenHeader title="회원 정보 등록"/>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
   <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
    <View style={{gap:6}}>
     <Text style={s.title}>가입을 마무리해 주세요</Text>
     <Text style={s.desc}>소셜 인증이 완료되었습니다. 서비스에서 사용할 내부 계정 아이디를 정하면 가입이 끝나요.</Text>
    </View>
    <AccountField label="사용할 아이디" value={username} onChangeText={setUsername} placeholder="영문 소문자, 숫자, 밑줄" autoCapitalize="none" autoCorrect={false} maxLength={24} help="3~24자 · 영문 소문자, 숫자, 밑줄(_) 사용 가능"/>
    <AccountField label="발레메이트 비밀번호 설정" value={password} onChangeText={setPassword} placeholder="발레메이트 비밀번호" secure autoCapitalize="none" autoCorrect={false}>
     <PasswordRuleList value={password}/>
    </AccountField>
    <AccountField label="비밀번호 확인" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="비밀번호 다시 입력" secure autoCapitalize="none" autoCorrect={false}
     error={confirmPassword.length>0&&password!==confirmPassword?"비밀번호가 일치하지 않습니다.":null}/>
    <View style={s.notice}>
     <Text style={s.noticeTitle}>이미 발레메이트 계정이 있나요?</Text>
     <Text style={s.noticeText}>이미 발레메이트 계정이 있거나 관리자 계정이라면 새 아이디를 만들지 마세요. 로그아웃 후 기존 아이디로 로그인한 다음 내 계정에서 Google 또는 카카오를 연결해야 기존 권한과 데이터가 유지됩니다. 현재 소셜 계정은 별도 계정일 수 있습니다.</Text>
    </View>
   </ScrollView>
   <View style={s.footer}>
    <PrimaryButton label={saving?"저장 중…":"가입 완료"} onPress={submit} disabled={saving}/>
    <Pressable style={s.logout} onPress={async()=>{await removePushTokenBeforeLogout();await supabase?.auth.signOut();router.replace("/account");}} accessibilityRole="button"><Text style={s.logoutText}>다른 계정으로 로그인</Text></Pressable>
   </View>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.surface},content:{paddingHorizontal:16,paddingTop:20,paddingBottom:24,gap:16},
 title:{fontSize:22,fontWeight:"700",color:C.ink,lineHeight:30},
 desc:{fontSize:13,color:C.muted,lineHeight:20},
 notice:{backgroundColor:palette.surfaceMuted,borderRadius:12,paddingHorizontal:16,paddingVertical:14,gap:6},
 noticeTitle:{fontSize:13,fontWeight:"700",color:C.ink},
 noticeText:{fontSize:12,lineHeight:18,color:C.muted},
 footer:{paddingHorizontal:16,paddingTop:12,paddingBottom:8},
 button:{height:48,backgroundColor:C.purple,borderRadius:12,alignItems:"center",justifyContent:"center",marginTop:22,paddingHorizontal:24},
 buttonText:{color:"#fff",fontWeight:"700",fontSize:15},
 logout:{alignItems:"center",paddingVertical:14},logoutText:{fontSize:13,color:C.muted,fontWeight:"500"},
 center:{flex:1,alignItems:"center",justifyContent:"center",padding:24},muted:{color:C.muted,marginTop:12}
},dark));
