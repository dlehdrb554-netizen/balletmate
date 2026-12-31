import React,{useCallback,useMemo,useRef,useState} from "react";
import {Alert,BackHandler,Modal,Pressable,ScrollView,StyleSheet,Text,View,useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {WebView} from "react-native-webview";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {supabase} from "../lib/supabase";
import {removePushTokenBeforeLogout} from "../lib/push-token";
import {clearPendingConsent,readPendingConsent,recordSignupConsent,SIGNUP_TERMS_VERSION as TERMS_VERSION,SIGNUP_PRIVACY_VERSION as PRIVACY_VERSION} from "../lib/pending-consent";
import {getUserErrorMessage} from "../lib/error-utils";
import {Stack,useFocusEffect,useLocalSearchParams,useRouter} from "expo-router";
import {TERMS_SECTIONS} from "./terms";
import { palette } from "../lib/tokens";
import { Ionicons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";

export const SIGNUP_CONSENT_STORAGE_KEY="balletmate.signupConsent.v1";
const PRIVACY_URL="https://dlehdrb554-netizen.github.io/balletmate/privacy.html";
const OK_GREEN="#18794E";
const C={purple:palette.brand,ink:palette.ink,muted:palette.muted,line:palette.line,pale:palette.brandPale};
const escapeHtml=(value:string)=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const TERMS_HTML=`<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><style>body{font-family:-apple-system,BlinkMacSystemFont,'Noto Sans KR',sans-serif;color:#292536;line-height:1.8;padding:20px;margin:0;word-break:keep-all}h2{font-size:17px;margin:24px 0 8px}p{font-size:14px;white-space:pre-wrap;margin:0}</style></head><body><h1>발레메이트 서비스 이용약관</h1><p>아래 약관 전문을 끝까지 읽어 주세요.</p>${TERMS_SECTIONS.map(([title,body])=>`<h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p>`).join("")}</body></html>`;
const SCROLL_SCRIPT=`(()=>{let sent=false;const check=()=>{const d=document.documentElement,b=document.body;const top=window.pageYOffset||d.scrollTop||b.scrollTop;const height=Math.max(d.scrollHeight,b.scrollHeight);if(top+window.innerHeight>=height-12&&!sent){sent=true;window.ReactNativeWebView.postMessage("BOTTOM");}};window.addEventListener("scroll",check,{passive:true});setTimeout(check,400);setTimeout(check,1200);})();true;`;

export default function SignupConsent(){
 const dark=useColorScheme()==="dark";
 const s=useMemo(()=>styles(dark),[dark]);
 const router=useRouter();
 const params=useLocalSearchParams<{next?:string}>();
 const webViewRef=useRef<WebView<{}>>(null);
 const [activeDoc,setActiveDoc]=useState<"terms"|"privacy"|null>(null);
 const [docReachedEnd,setDocReachedEnd]=useState(false);
 const [termsRead,setTermsRead]=useState(false);
 const [privacyRead,setPrivacyRead]=useState(false);
 const [termsAgreed,setTermsAgreed]=useState(false);
 const [privacyAgreed,setPrivacyAgreed]=useState(false);
 const [ageAgreed,setAgeAgreed]=useState(false);
 const openDoc=(doc:"terms"|"privacy")=>{setDocReachedEnd(false);setActiveDoc(doc);};
 const closeDoc=()=>{if(!docReachedEnd)return;if(activeDoc==="terms"){setTermsRead(true);setTermsAgreed(true);}if(activeDoc==="privacy"){setPrivacyRead(true);setPrivacyAgreed(true);}setActiveDoc(null);};
 const ready=termsRead&&privacyRead&&termsAgreed&&privacyAgreed&&ageAgreed;
 const postAuth=params.next==="post-auth";
 // 동의 저장과 나가기가 겹치거나 두 번 실행되지 않게 한다. 성공하면 화면을 떠나므로 실패했을 때만 푼다.
 const busy=useRef(false);
 // 소셜 로그인 뒤에는 이미 세션이 있으므로, 동의하지 않고 나가면 로그아웃한다.
 const leavePostAuth=useCallback(async()=>{
  if(busy.current)return;
  busy.current=true;
  try{
   // 푸시 토큰 정리는 부가 작업이다. 실패하더라도 필수 동의 거부에 따른 로컬 로그아웃은 진행한다.
   try{await removePushTokenBeforeLogout();}catch(error){console.warn("Push token cleanup before consent exit failed:",error);}
   if(supabase){
    const {error}=await supabase.auth.signOut({scope:"local"});
    if(error){
     const {data}=await supabase.auth.getSession();
     if(data.session)throw error;
    }
   }
   await clearPendingConsent();
   router.replace("/account");
  }catch(error:any){busy.current=false;Alert.alert("로그아웃 실패",getUserErrorMessage(error));}
 },[router]);
 useFocusEffect(useCallback(()=>{
  if(!postAuth)return;
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{void leavePostAuth();return true;});
  return()=>subscription.remove();
 },[postAuth,leavePostAuth]));
 const continueSignup=async()=>{
  if(!ready||busy.current)return;
  busy.current=true;
  const acceptedAt=new Date().toISOString();
  try{
   await AsyncStorage.setItem(SIGNUP_CONSENT_STORAGE_KEY,JSON.stringify({termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION,acceptedAt,age14Confirmed:true}));
   if(postAuth){
    if(!supabase)throw new Error("로그인 정보를 확인할 수 없습니다.");
    const {data:{user},error:sessionError}=await supabase.auth.getUser();
    if(sessionError||!user)throw sessionError||new Error("로그인 정보를 확인할 수 없습니다.");
    await recordSignupConsent(supabase);
    const pending=await readPendingConsent();
    await clearPendingConsent();
    router.replace((pending&&pending.userId===user.id?pending.next:"/onboarding") as any);
   }else if(params.next==="email")router.replace("/signup");
   else if(params.next==="google"||params.next==="kakao")router.replace({pathname:"/account",params:{consentProvider:params.next}});
   else router.replace("/account");
  }catch{busy.current=false;Alert.alert("저장 실패","동의 정보를 저장하지 못했습니다. 다시 시도해 주세요.");}
 };
 // 가입 전 필수 동의 (Figma "계정 — 로그인 · 회원가입 · 회원 정보 등록" ②③, node 179:3168)
 const checkBox=(checked:boolean)=><View style={[s.checkButton,checked&&s.checked]}>{checked&&<Ionicons name="checkmark" size={16} color="#FFFFFF"/>}</View>;
 const consentRow=(title:string,description:string,read:boolean,checked:boolean,onPress:()=>void,last=false)=>(
  <Pressable style={[s.row,last&&{borderBottomWidth:0}]} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{checked,disabled:!read}} accessibilityHint={read?undefined:"약관 전문을 끝까지 읽으면 체크돼요"}>
   {checkBox(checked)}
   <View style={s.rowCopy}><Text style={s.rowTitle}>{title}</Text><Text style={s.rowDescription}>{description}</Text>
    <View style={s.readRow}><Text style={[s.readHint,read&&{color:OK_GREEN}]}>{read?"전문 확인 완료":"전문 읽기"}</Text>{read&&<Ionicons name="checkmark" size={14} color={OK_GREEN}/>}</View>
   </View>
   <Ionicons name="chevron-forward" size={20} color={palette.sub}/>
  </Pressable>
 );
 return <SafeAreaView style={s.safe} edges={["top","bottom"]}>
  {postAuth&&<Stack.Screen options={{gestureEnabled:false}}/>}
  <ScreenHeader title="회원가입" onBack={()=>{if(postAuth)void leavePostAuth();else router.back();}}/>
  <ScrollView contentContainerStyle={s.body}>
   <Text style={s.title}>가입 전 필수 동의</Text>
   <Text style={s.subtitle}>발레메이트 가입을 위해 아래 내용을 확인해 주세요.</Text>
   <View style={s.list}>
    {consentRow("이용 약관 동의 (필수)","서비스 이용 조건 및 회원의 권리·의무",termsRead,termsAgreed,()=>openDoc("terms"))}
    {consentRow("개인정보 수집 동의 (필수)","개인정보 처리 목적·항목·보유기간 확인",privacyRead,privacyAgreed,()=>openDoc("privacy"))}
    <Pressable style={[s.row,{borderBottomWidth:0}]} onPress={()=>setAgeAgreed(v=>!v)} accessibilityRole="checkbox" accessibilityState={{checked:ageAgreed}}>
     {checkBox(ageAgreed)}
     <View style={s.rowCopy}><Text style={s.rowTitle}>만 14세 이상입니다 (필수)</Text><Text style={s.rowDescription}>만 14세 미만은 보호자 동의 등 별도 절차가 필요해요.</Text></View>
    </Pressable>
   </View>
   <View style={s.notice}><Text style={s.noticeTitle}>필수 항목 3개</Text><Text style={s.noticeText}>약관 전문을 열어 마지막까지 스크롤하면 동의 체크가 켜져요. 각 전문을 끝까지 확인한 뒤 체크할 수 있고, 필수 항목에 모두 동의해야 가입 방식 선택으로 넘어가요.</Text></View>
  </ScrollView>
  <View style={s.footer}>
   <Pressable style={[s.primary,!ready&&s.disabled]} disabled={!ready} onPress={continueSignup} accessibilityRole="button" accessibilityState={{disabled:!ready}}><Text style={s.primaryText}>동의하고 가입 방식 선택</Text></Pressable>
  </View>
  <Modal visible={!!activeDoc} animationType="slide" onRequestClose={()=>setActiveDoc(null)}>
   <SafeAreaView style={s.modalSafe} edges={["top","bottom"]}>
    <View style={s.modalHeader}>
     <Pressable onPress={()=>setActiveDoc(null)} hitSlop={8} style={s.modalClose} accessibilityRole="button" accessibilityLabel="닫기"><Ionicons name="close" size={24} color={palette.ink}/></Pressable>
     <Text style={s.modalTitle} numberOfLines={1}>{activeDoc==="terms"?"서비스 이용약관":"개인정보 처리방침"}</Text>
    </View>
    {activeDoc&&<WebView<{}> key={activeDoc} source={activeDoc==="terms"?{html:TERMS_HTML}:{uri:PRIVACY_URL}} ref={webViewRef} onLoadEnd={()=>webViewRef.current?.injectJavaScript(SCROLL_SCRIPT)} onMessage={event=>{if(event.nativeEvent.data==="BOTTOM")setDocReachedEnd(true);}} javaScriptEnabled domStorageEnabled/>}
    <View style={s.modalFooter}><Text style={[s.modalHint,docReachedEnd&&{color:OK_GREEN,fontWeight:"700"}]}>{docReachedEnd?"전문을 끝까지 확인했어요.":"전문을 맨 아래까지 스크롤해 주세요."}</Text><Pressable style={[s.primary,s.modalButton,!docReachedEnd&&s.disabled]} disabled={!docReachedEnd} onPress={closeDoc} accessibilityRole="button" accessibilityState={{disabled:!docReachedEnd}}><Text style={s.primaryText}>확인하고 돌아가기</Text></Pressable></View>
   </SafeAreaView>
  </Modal>
 </SafeAreaView>;
}
const styles=(dark:boolean)=>StyleSheet.create({
 safe:{flex:1,backgroundColor:palette.surface},
 title:{fontSize:22,fontWeight:"700",color:C.ink,lineHeight:30},
 subtitle:{fontSize:13,lineHeight:20,color:C.muted,marginTop:6},
 body:{paddingHorizontal:16,paddingTop:24,paddingBottom:24},
 list:{marginTop:16},
 row:{flexDirection:"row",alignItems:"flex-start",gap:12,paddingVertical:16,borderBottomWidth:1,borderColor:C.line},
 rowCopy:{flex:1,gap:4},
 rowTitle:{fontSize:15,fontWeight:"700",color:C.ink},
 rowDescription:{fontSize:13,lineHeight:19,color:C.muted},
 readRow:{flexDirection:"row",alignItems:"center",gap:4,marginTop:4},
 readHint:{fontSize:13,fontWeight:"700",color:C.purple},
 checkButton:{width:22,height:22,borderRadius:6,borderWidth:1.5,borderColor:palette.stroke,alignItems:"center",justifyContent:"center",marginTop:1,backgroundColor:palette.surface},
 checked:{backgroundColor:C.purple,borderColor:C.purple},
 notice:{paddingHorizontal:16,paddingVertical:14,borderRadius:12,backgroundColor:palette.surfaceMuted,marginTop:16,gap:6},
 noticeTitle:{fontSize:13,fontWeight:"700",color:C.ink},
 noticeText:{fontSize:12,lineHeight:18,color:C.muted},
 footer:{paddingHorizontal:16,paddingTop:12,paddingBottom:16},
 primary:{height:48,borderRadius:12,backgroundColor:C.purple,alignItems:"center",justifyContent:"center"},
 disabled:{opacity:.4},
 primaryText:{fontSize:15,fontWeight:"700",color:"#FFFFFF"},
 modalSafe:{flex:1,backgroundColor:"#FFFFFF"},
 modalHeader:{height:54,flexDirection:"row",alignItems:"center",gap:4,paddingLeft:4,paddingRight:16,borderBottomWidth:1,borderColor:C.line},
 modalClose:{width:44,height:44,alignItems:"center",justifyContent:"center"},
 modalTitle:{flex:1,fontSize:17,fontWeight:"700",color:C.ink},
 modalFooter:{paddingHorizontal:16,paddingTop:12,paddingBottom:16,borderTopWidth:1,borderColor:C.line,backgroundColor:"#FFFFFF"},
 modalHint:{fontSize:12,color:palette.sub,textAlign:"center"},
 modalButton:{marginTop:12}
});
