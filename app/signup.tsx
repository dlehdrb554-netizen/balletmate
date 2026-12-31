import React, {useEffect, useMemo, useState} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {themeStyles} from "../lib/theme";
import {Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {AccountField, PasswordRuleList, PrimaryButton} from "../components/AccountFormKit";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import {supabase} from "../lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";
import {SIGNUP_TERMS_VERSION,SIGNUP_PRIVACY_VERSION,recordSignupConsent,savePendingConsent} from "../lib/pending-consent";

const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,line:palette.line,pale:palette.brandPale};
export default function Signup(){
 const isDark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(isDark),[isDark]);
 const router=useRouter();
 useEffect(()=>{let active=true;AsyncStorage.getItem("balletmate.signupConsent.v1").then(value=>{if(active&&!value)router.replace({pathname:"/signup-consent",params:{next:"email"}});}).catch(()=>{if(active)router.replace("/account");});return()=>{active=false;};},[]);
 const [email,setEmail]=useState("");
 const [display,setDisplay]=useState("");
 const [username,setUsername]=useState("");
 const [password,setPassword]=useState("");
 const [confirm,setConfirm]=useState("");
 const [busy,setBusy]=useState(false);
 const [sentTo,setSentTo]=useState<string|null>(null);
 const valid=password.length>=8&&/[A-Z]/.test(password)&&/[a-z]/.test(password)&&/[0-9]/.test(password)&&/[^A-Za-z0-9]/.test(password);
 const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const usernameValid=/^[a-z0-9_]{3,24}$/.test(username.trim().toLowerCase());
 const displayValid=display.trim().length>=2&&display.trim().length<=20;
 const confirmValid=confirm.length>0&&password===confirm;
 const submit=async()=>{
  if(!supabase)return;
  const em=email.trim().toLowerCase(),un=username.trim().toLowerCase(),dn=display.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){Alert.alert("이메일 확인","인증 메일을 받을 이메일 주소를 입력해 주세요.");return;}
  if(!/^[a-z0-9_]{3,24}$/.test(un)){Alert.alert("계정 확인","계정은 영문 소문자, 숫자, 밑줄로 3~24자 입력해 주세요.");return;}
  if(dn.length<2||dn.length>20){Alert.alert("닉네임 확인","닉네임은 2~20자로 입력해 주세요.");return;}
  if(!valid){Alert.alert("비밀번호 확인","비밀번호 조건을 확인해 주세요.");return;}
  if(password!==confirm){Alert.alert("비밀번호 확인","비밀번호가 일치하지 않습니다.");return;}
  setBusy(true);
  try{
   const check=await supabase.functions.invoke("username-availability",{body:{candidate:un}});
   if(check.error)throw check.error;
   if(check.data?.available!==true)throw new Error("이미 사용 중인 계정입니다.");
   const consentRaw=await AsyncStorage.getItem("balletmate.signupConsent.v1");
   if(!consentRaw){router.replace({pathname:"/signup-consent",params:{next:"email"}});return;}
   const consent=JSON.parse(consentRaw);
   if(consent?.age14Confirmed!==true||consent?.termsVersion!==SIGNUP_TERMS_VERSION||consent?.privacyVersion!==SIGNUP_PRIVACY_VERSION||!consent?.acceptedAt){router.replace({pathname:"/signup-consent",params:{next:"email"}});return;}
   const result=await supabase.auth.signUp({email:em,password,options:{data:{username:un,display_name:dn,legal_terms_version:consent.termsVersion,privacy_policy_version:consent.privacyVersion,legal_accepted_at:consent.acceptedAt,age_14_confirmed:true},emailRedirectTo:"balletmate://auth/callback"}});
   if(result.error)throw result.error;
   if(result.data.session){
    try{
     await recordSignupConsent(supabase);
     Alert.alert("가입 완료","회원가입이 완료되었습니다.",[{text:"확인",onPress:()=>router.replace("/") }]);
    }catch{
     if(result.data.user){try{await savePendingConsent({userId:result.data.user.id,next:"/onboarding"});}catch(storageError){console.warn("Pending consent persistence failed:",storageError);}}
     router.replace("/signup-consent?next=post-auth");
    }
   }else setSentTo(em);
  }catch(e:any){Alert.alert("회원가입 실패",getUserErrorMessage(e,"가입을 완료하지 못했습니다."));}
  finally{setBusy(false);}
 };
 // 아이디 중복은 입력을 멈추면 바로 확인해 칸 오른쪽에 ✓ (가입 버튼을 누를 때도 한 번 더 확인)
 const [usernameTaken,setUsernameTaken]=useState<boolean|null>(null);
 useEffect(()=>{
  setUsernameTaken(null);
  const un=username.trim().toLowerCase();
  if(!supabase||!/^[a-z0-9_]{3,24}$/.test(un))return;
  let active=true;
  const timer=setTimeout(()=>{void supabase!.functions.invoke("username-availability",{body:{candidate:un}}).then(({data,error})=>{if(!active)return;if(error||!data){setUsernameTaken(null);return;}setUsernameTaken(data.available!==true);}).catch(()=>{if(active)setUsernameTaken(null);});},400);
  return()=>{active=false;clearTimeout(timer);};
 },[username]);
 // 이메일 인증 메일을 보낸 뒤에는 알림창 대신 같은 내용을 화면으로 보여 준다 (Figma 179:3168 ⑤)
 if(sentTo)return <SafeAreaView style={s.safe} edges={["top","bottom"]}>
  <ScreenHeader title="회원가입" onBack={()=>router.replace("/account")}/>
  <View style={s.sentBody}>
   <View style={s.sentIcon}><Ionicons name="mail-outline" size={26} color={C.purple}/></View>
   <Text style={s.sentTitle}>인증 메일을 보냈어요</Text>
   <Text style={s.sentEmail}>{sentTo}</Text>
   <Text style={s.sentText}>입력한 이메일로 인증 링크를 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.</Text>
  </View>
  <View style={s.footer}><PrimaryButton label="로그인 화면으로" onPress={()=>router.replace("/account")}/></View>
 </SafeAreaView>;
 return <SafeAreaView style={s.safe} edges={["top","bottom"]}>
  <ScreenHeader title="회원가입" onBack={()=>router.back()}/>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":"height"}>
   <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
    <View style={{gap:4}}>
     <Text style={s.desc}>발레메이트 계정을 만들고 학원 정보를 저장해 보세요.</Text>
     <Text style={s.requiredHint}>모든 항목을 입력해 주세요.</Text>
    </View>
    <AccountField label="닉네임" value={display} onChangeText={setDisplay} placeholder="2~20자" maxLength={20} autoCapitalize="none" autoCorrect={false} returnKeyType="next"
     help="2~20자" error={display.length>0&&!displayValid?"닉네임은 2~20자로 입력해 주세요.":null}/>
    <AccountField label="아이디" value={username} onChangeText={value=>setUsername(value.toLowerCase().replace(/[^a-z0-9_]/g,""))} placeholder="영문 소문자·숫자·밑줄 3~24자" maxLength={24} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" returnKeyType="next"
     ok={usernameValid&&usernameTaken===false} help="영문 소문자·숫자·밑줄 3~24자"
     error={username.length>0&&!usernameValid?"영문 소문자·숫자·밑줄로 3~24자 입력해 주세요.":usernameTaken?"이미 사용 중인 계정입니다.":null}/>
    <AccountField label="이메일" value={email} onChangeText={setEmail} placeholder="인증 메일을 받을 이메일" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" maxLength={254} returnKeyType="next"
     help="인증 메일을 받을 주소예요." error={email.length>0&&!emailValid?"이메일 주소 형식을 확인해 주세요.":null}/>
    <AccountField label="비밀번호" value={password} onChangeText={setPassword} placeholder="영문·숫자·특수문자 조합" secure autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="newPassword" returnKeyType="next"
     help={password.length>0?(valid?"✓ 비밀번호 조건을 충족했어요.":"조건을 모두 충족하면 가입할 수 있어요."):undefined}>
     <PasswordRuleList value={password}/>
    </AccountField>
    <AccountField label="비밀번호 확인" value={confirm} onChangeText={setConfirm} placeholder="비밀번호 다시 입력" secure autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="newPassword" returnKeyType="done" onSubmitEditing={submit}
     error={confirm.length>0&&!confirmValid?"비밀번호가 일치하지 않습니다.":null} help={confirmValid?"✓ 비밀번호가 일치합니다.":undefined}/>
   </ScrollView>
   <View style={s.footer}>
    <Text style={s.footerNote}>가입 버튼을 누르면 이메일 인증 링크가 발송돼요.</Text>
    <PrimaryButton label={busy?"가입 처리 중…":"이메일 인증 후 가입"} onPress={submit} disabled={busy||!(emailValid&&usernameValid&&displayValid&&valid&&confirmValid)||usernameTaken===true}/>
   </View>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.surface},
 body:{paddingHorizontal:16,paddingTop:20,paddingBottom:24,gap:16},
 desc:{fontSize:13,color:C.muted,lineHeight:20},
 requiredHint:{fontSize:12,color:palette.sub},
 footer:{paddingHorizontal:16,paddingTop:8,paddingBottom:16,gap:12},
 footerNote:{fontSize:12,color:palette.sub,textAlign:"center",lineHeight:18},
 sentBody:{flex:1,alignItems:"center",paddingHorizontal:24,paddingTop:140,gap:12},
 sentIcon:{width:56,height:56,borderRadius:28,backgroundColor:C.pale,alignItems:"center",justifyContent:"center",marginBottom:4},
 sentTitle:{fontSize:19,fontWeight:"700",color:C.ink,textAlign:"center"},
 sentEmail:{fontSize:14,fontWeight:"700",color:C.purple,textAlign:"center"},
 sentText:{fontSize:13,lineHeight:20,color:C.muted,textAlign:"center"},
},dark));
