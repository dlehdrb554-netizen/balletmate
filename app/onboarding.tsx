import React, {useEffect, useState, useMemo} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {themeStyles} from "../lib/theme";
import {Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import {supabase} from "../lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { hasOwnerIntent } from "../lib/owner-intent";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";
import { AccountField, PrimaryButton } from "../components/AccountFormKit";
const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,line:palette.line,pale:palette.brandPale};
export default function Onboarding(){
 const isDark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(isDark),[isDark]);const router=useRouter();const [display,setDisplay]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  const checkSession=async()=>{
   if(!supabase){if(active)router.replace("/account");return;}
   try{
    const {data,error}=await supabase.auth.getUser();
    if(!active)return;
    if(error)throw error;
    if(!data.user)router.replace("/account");
   }catch{
    if(active)Alert.alert("로그인 확인 실패","로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.",[{text:"확인",onPress:()=>router.replace("/account")}]);
   }
  };
  void checkSession();
  return()=>{active=false;};
 },[router]);
 const submit=async()=>{
  if(!supabase)return;
  const dn=display.trim();
  if(dn.length<2||dn.length>20){Alert.alert("닉네임 확인","닉네임은 2~20자로 입력해 주세요.");return;}
  setBusy(true);
  try{
   const saved=await supabase.rpc("update_member_display_name",{p_display_name:dn});
   if(saved.error)throw saved.error;
   const auth=await supabase.auth.updateUser({data:{display_name:dn}});
   if(auth.error)throw auth.error;
   const destination=await AsyncStorage.getItem("balletmate.auth.returnTo");
   await AsyncStorage.removeItem("balletmate.auth.returnTo");
   const next=await hasOwnerIntent()?"/owner-apply":destination==="mypage-settings"?"/mypage?open=settings":destination==="mypage"?"/mypage":"/";
   Alert.alert("가입 정보 등록 완료","닉네임이 등록되었습니다.",[{text:"확인",onPress:()=>router.replace(next as any)}]);
  }catch(e:any){Alert.alert("등록 실패",getUserErrorMessage(e,"회원 정보를 등록하지 못했습니다."));}
  finally{setBusy(false);}
 };
 // 회원 정보 등록 (Figma "계정 — 로그인 · 회원가입 · 회원 정보 등록" ⑥, node 179:3168)
 return <SafeAreaView style={s.safe} edges={["top","bottom"]}><ScreenHeader title="회원 정보 등록"/><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":"height"}>
  <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
   <View style={{gap:6}}><Text style={s.title}>가입을 마무리해 주세요</Text><Text style={s.desc}>소셜 인증이 완료되었습니다. 서비스를 이용하려면 닉네임을 등록해 주세요.</Text></View>
   <AccountField label="닉네임" value={display} onChangeText={setDisplay} placeholder="2~20자" maxLength={20} autoCapitalize="none" autoCorrect={false}/>
  </ScrollView>
  <View style={s.footer}><PrimaryButton label={busy?"등록 중…":"회원 정보 등록 완료"} onPress={submit} disabled={busy}/></View>
 </KeyboardAvoidingView></SafeAreaView>}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({safe:{flex:1,backgroundColor:palette.surface},title:{fontSize:22,fontWeight:"700",color:C.ink,lineHeight:30},body:{paddingHorizontal:16,paddingTop:20,paddingBottom:24,gap:16},desc:{fontSize:13,color:C.muted,lineHeight:20},footer:{paddingHorizontal:16,paddingTop:12,paddingBottom:16}},dark));
