import React, {useMemo, useState} from "react";
import {ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import {SafeAreaView, useSafeAreaInsets} from "react-native-safe-area-context";
import {useLocalSearchParams, useRouter} from "expo-router";
import {supabase} from "../lib/supabase";
import {getUserErrorMessage} from "../lib/error-utils";
import ScreenHeader from "../components/ScreenHeader";
import { palette } from "../lib/tokens";
import { WebView } from "react-native-webview";

const C={ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line,bg:palette.bg};
const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY || "";
const TURNSTILE_BASE_URL = "https://dlehdrb554-netizen.github.io";
const createTurnstileHtml = (siteKey:string) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;padding:0;background:transparent;font-family:-apple-system,BlinkMacSystemFont,sans-serif}#turnstile{min-height:70px;display:flex;align-items:center;justify-content:flex-start}</style></head><body><div id="turnstile"></div><script>window.onTurnstileLoad=function(){window.turnstile.render("#turnstile",{sitekey:${JSON.stringify("PLACEHOLDER")},action:"studio_registration",callback:function(token){window.ReactNativeWebView.postMessage(JSON.stringify({type:"success",token:token}));},"expired-callback":function(){window.ReactNativeWebView.postMessage(JSON.stringify({type:"expired"}));},"error-callback":function(){window.ReactNativeWebView.postMessage(JSON.stringify({type:"error"}));}})};</script><script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit" async defer></script></body></html>`.replace(JSON.stringify("PLACEHOLDER"),JSON.stringify(siteKey));
const PROVINCES=["서울시","경기도","인천시","부산시","대구시","광주시","대전시","울산시","세종시","충청남도","충청북도","전라남도","전라북도","경상남도","경상북도","강원도","제주도"];

export default function StudioReportScreen(){
 const router=useRouter();
 const params=useLocalSearchParams<{academyName?:string}>();
 const insets=useSafeAreaInsets();
 const dark=useColorScheme()==="dark";
 const [name,setName]=useState(String(params.academyName||""));
 const [province,setProvince]=useState("서울시");
 const [district,setDistrict]=useState("");
 const [neighborhood,setNeighborhood]=useState("");
 const [address,setAddress]=useState("");
 const [phone,setPhone]=useState("");
 const [website,setWebsite]=useState("");
 const [description,setDescription]=useState("");
 const [busy,setBusy]=useState(false);
 const [captchaToken,setCaptchaToken]=useState("");
 const [captchaResetKey,setCaptchaResetKey]=useState(0);
 // 학원 등록 제보 (Figma "알림함 · 최근 검색 · 기타 화면" ⑥, node 180:3168) — 칸 48/12, 테두리 칩, 버튼 아래 고정
 const s=useMemo(()=>StyleSheet.create({
  safe:{flex:1,backgroundColor:palette.surface},
  intro:{fontSize:13,lineHeight:20,color:C.muted},
  label:{fontSize:13,fontWeight:"700",color:palette.muted,marginBottom:8},
  field:{},
  input:{minHeight:48,borderWidth:1,borderColor:palette.stroke,borderRadius:12,paddingHorizontal:16,paddingVertical:12,fontSize:15,color:C.ink,backgroundColor:"#FFFFFF"},
  multiline:{minHeight:96,textAlignVertical:"top"},
  provinceWrap:{flexDirection:"row",flexWrap:"wrap",columnGap:6,rowGap:8},
  province:{height:34,paddingHorizontal:12,borderRadius:17,borderWidth:1,borderColor:palette.stroke,justifyContent:"center",backgroundColor:"#FFFFFF"},
  provinceOn:{backgroundColor:C.pale,borderColor:C.purple},
  provinceText:{fontSize:13,color:palette.muted,fontWeight:"500"},
  hint:{fontSize:12,lineHeight:18,color:palette.sub,marginTop:8},
  footer:{paddingHorizontal:16,paddingTop:12,paddingBottom:Math.max(16,insets.bottom+8),borderTopWidth:1,borderTopColor:palette.line,backgroundColor:"#FFFFFF"},
  submit:{height:48,borderRadius:12,backgroundColor:C.purple,alignItems:"center",justifyContent:"center"},
  submitText:{fontSize:15,fontWeight:"700",color:"#FFFFFF"}
 }),[insets.bottom]);
 const submit=async()=>{
  if(!supabase){Alert.alert("제보 불가","서버 연결을 확인해 주세요.");return;}
  if(!TURNSTILE_SITE_KEY){Alert.alert("보안 인증 준비 중","Cloudflare Turnstile 사이트 키 설정이 필요합니다.");return;}
  if(!captchaToken){Alert.alert("자동 등록 방지 확인","Cloudflare 보안 인증을 완료해 주세요.");return;}
  if(name.trim().length<2||!district.trim()){Alert.alert("필수 정보 확인","학원 이름과 구·군을 입력해 주세요.");return;}
  if(website.trim()&&!/^https:\/\//i.test(website.trim())){Alert.alert("홈페이지 주소","https://로 시작하는 주소를 입력해 주세요.");return;}
  setBusy(true);
  try{
   const {data,error}=await supabase.functions.invoke("submit-studio-registration-report",{
    body:{
     academy_name:name.trim(),province,district:district.trim(),
     neighborhood:neighborhood.trim()||null,address_detail:address.trim()||null,
     phone:phone.trim()||null,website_url:website.trim()||null,
     description:description.trim()||null,turnstile_token:captchaToken
    }
   });
   if(error)throw error;
   Alert.alert("제보 접수 완료","학원 정보를 운영팀이 확인한 뒤 등록 여부를 검토합니다. 정확한 주소는 학원 관리자 또는 운영팀이 추후 보완할 수 있어요.",[{text:"확인",onPress:()=>router.back()}]);
  }catch(error:any){setCaptchaToken("");setCaptchaResetKey(value=>value+1);Alert.alert("제보 실패",getUserErrorMessage(error,"제보를 접수하지 못했습니다. 잠시 후 다시 시도해 주세요."));}
  finally{setBusy(false);}
 };
 return <SafeAreaView style={s.safe} edges={["top","left","right"]}>
  <ScreenHeader title="학원 등록 제보" onBack={()=>router.back()}/>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
   <ScrollView contentContainerStyle={{paddingHorizontal:16,paddingTop:20,paddingBottom:24,gap:20}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
    <Text style={s.intro}>검색되지 않는 발레 학원을 알려주세요. 정확한 도로명 주소나 지도 좌표는 지금 입력하지 않아도 됩니다.</Text>
    <View style={s.field}><Text style={s.label}>학원 이름 *</Text><TextInput style={s.input} value={name} onChangeText={setName} placeholder="예: 발레메이트 스튜디오" placeholderTextColor={palette.sub} maxLength={120}/></View>
    <View style={s.field}><Text style={s.label}>시·도 *</Text><View style={s.provinceWrap}>{PROVINCES.map(item=><Pressable key={item} onPress={()=>setProvince(item)} style={[s.province,province===item&&s.provinceOn]} accessibilityRole="radio" accessibilityState={{checked:province===item}}><Text style={[s.provinceText,province===item&&{color:C.purple,fontWeight:"700"}]}>{item}</Text></Pressable>)}</View></View>
    <View style={s.field}><Text style={s.label}>구·군 *</Text><TextInput style={s.input} value={district} onChangeText={setDistrict} placeholder="예: 강남구, 수원시 영통구" placeholderTextColor={palette.sub} maxLength={80}/></View>
    <View style={s.field}><Text style={s.label}>동네 / 가까운 역 (선택)</Text><TextInput style={s.input} value={neighborhood} onChangeText={setNeighborhood} placeholder="예: 역삼동, 강남역" placeholderTextColor={palette.sub} maxLength={80}/></View>
    <View style={s.field}><Text style={s.label}>상세 주소 (선택)</Text><TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="알고 있다면 입력해 주세요" placeholderTextColor={palette.sub} maxLength={300}/></View>
    <View style={s.field}><Text style={s.label}>전화번호 (선택)</Text><TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="학원 공개 전화번호" placeholderTextColor={palette.sub} maxLength={40}/></View>
    <View style={s.field}><Text style={s.label}>공식 홈페이지 / 블로그 (선택)</Text><TextInput style={s.input} value={website} onChangeText={setWebsite} autoCapitalize="none" keyboardType="url" placeholder="https://..." placeholderTextColor={palette.sub} maxLength={500}/></View>
    <View style={s.field}><Text style={s.label}>추가 설명 (선택)</Text><TextInput style={[s.input,s.multiline]} value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="찾기 쉬운 위치나 학원 특징을 알려주세요." placeholderTextColor={palette.sub}/><Text style={s.hint}>제보 내용은 등록 검토에만 사용하며, 카카오 검색 결과를 자동 저장하지 않습니다.</Text></View>
    <View style={s.field}><Text style={s.label}>자동 스팸 방지 확인 *</Text>{TURNSTILE_SITE_KEY?<WebView key={captchaResetKey} source={{html:createTurnstileHtml(TURNSTILE_SITE_KEY),baseUrl:TURNSTILE_BASE_URL}} javaScriptEnabled domStorageEnabled sharedCookiesEnabled thirdPartyCookiesEnabled originWhitelist={["https://*","about:blank","about:srcdoc"]} style={{height:150,backgroundColor:"transparent"}} scrollEnabled={false} onMessage={event=>{try{const message=JSON.parse(event.nativeEvent.data);if(message.type==="success"&&typeof message.token==="string")setCaptchaToken(message.token);else if(message.type==="expired"||message.type==="error")setCaptchaToken("");}catch{setCaptchaToken("");}}} onError={()=>setCaptchaToken("")}/>:<Text style={s.hint}>Cloudflare 사이트 키 설정 후 자동 인증이 표시됩니다.</Text>}<Text style={s.hint}>{captchaToken?"보안 인증 완료":"제보 전 자동 인증을 완료해 주세요."}</Text></View>
   </ScrollView>
   <View style={s.footer}><Pressable disabled={busy||!captchaToken||!TURNSTILE_SITE_KEY} style={[s.submit,{opacity:busy?0.7:(name.trim().length<2||!district.trim()||!captchaToken||!TURNSTILE_SITE_KEY)?0.4:1}]} onPress={()=>void submit()} accessibilityRole="button">{busy?<ActivityIndicator color="#FFFFFF"/>:<Text style={s.submitText}>학원 등록 제보하기</Text>}</Pressable></View>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
