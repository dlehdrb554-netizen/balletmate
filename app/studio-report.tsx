import React, {useMemo, useState} from "react";
import {ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme} from "react-native";
import {SafeAreaView, useSafeAreaInsets} from "react-native-safe-area-context";
import {useLocalSearchParams, useRouter} from "expo-router";
import {supabase} from "../lib/supabase";
import {getUserErrorMessage} from "../lib/error-utils";
import { palette } from "../lib/tokens";

const C={ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line,bg:palette.bg};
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
 const s=useMemo(()=>StyleSheet.create({
  safe:{flex:1,backgroundColor:dark?"#17151D":C.bg},
  header:{height:54,flexDirection:"row",alignItems:"center",paddingHorizontal:18,borderBottomWidth:1,borderBottomColor:dark?"#393342":C.line},
  back:{fontSize:14,fontWeight:"800",color:dark?"#D2C5EA":C.purple},
  title:{fontSize:19,fontWeight:"900",color:dark?"#F3EFFA":C.ink,marginLeft:15},
  intro:{fontSize:13,lineHeight:20,color:dark?"#B9B1C5":C.muted,marginBottom:18},
  label:{fontSize:12,fontWeight:"800",color:dark?"#D9D2E4":C.ink,marginBottom:7},
  field:{marginBottom:15},
  input:{minHeight:46,borderWidth:1,borderColor:dark?"#514568":C.line,borderRadius:11,paddingHorizontal:12,paddingVertical:10,fontSize:14,color:dark?"#F3EFFA":C.ink,backgroundColor:dark?"#24212C":"#FFFFFF"},
  multiline:{minHeight:90,textAlignVertical:"top"},
  provinceWrap:{flexDirection:"row",flexWrap:"wrap",gap:7},
  province:{paddingHorizontal:10,paddingVertical:9,borderRadius:9,borderWidth:1,borderColor:dark?"#514568":C.line},
  provinceOn:{backgroundColor:dark?"#49336B":C.pale,borderColor:C.purple},
  provinceText:{fontSize:11,color:dark?"#D9D2E4":C.muted,fontWeight:"700"},
  hint:{fontSize:11,lineHeight:17,color:dark?"#A9A2B5":C.muted,marginTop:5},
  submit:{height:50,borderRadius:12,backgroundColor:C.purple,alignItems:"center",justifyContent:"center",marginTop:8,marginBottom:Math.max(20,insets.bottom+10)},
  submitText:{fontSize:14,fontWeight:"900",color:"#FFFFFF"}
 }),[dark,insets.bottom]);
 const submit=async()=>{
  if(!supabase){Alert.alert("제보 불가","서버 연결을 확인해 주세요.");return;}
  if(name.trim().length<2||!district.trim()){Alert.alert("필수 정보 확인","학원 이름과 구·군을 입력해 주세요.");return;}
  if(website.trim()&&!/^https:\/\//i.test(website.trim())){Alert.alert("홈페이지 주소","https://로 시작하는 주소를 입력해 주세요.");return;}
  setBusy(true);
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){Alert.alert("로그인 필요","학원 등록 제보는 로그인 후 이용할 수 있습니다.",[{text:"확인",onPress:()=>router.replace("/account")}]);return;}
   const {data,error}=await supabase.rpc("submit_studio_registration_report",{
    p_academy_name:name.trim(),p_province:province,p_district:district.trim(),
    p_neighborhood:neighborhood.trim()||null,p_address_detail:address.trim()||null,
    p_phone:phone.trim()||null,p_website_url:website.trim()||null,p_description:description.trim()||null
   });
   if(error)throw error;
   Alert.alert("제보 접수 완료","학원 정보를 운영팀이 확인한 뒤 등록 여부를 검토합니다. 정확한 주소는 학원 관리자 또는 운영팀이 추후 보완할 수 있어요.",[{text:"확인",onPress:()=>router.back()}]);
  }catch(error:any){Alert.alert("제보 실패",getUserErrorMessage(error,"제보를 접수하지 못했습니다. 잠시 후 다시 시도해 주세요."));}
  finally{setBusy(false);}
 };
 return <SafeAreaView style={s.safe} edges={["top","left","right"]}>
  <View style={s.header}><Pressable onPress={()=>router.back()}><Text style={s.back}>취소</Text></Pressable><Text style={s.title}>학원 등록 제보</Text></View>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
   <ScrollView contentContainerStyle={{padding:18,paddingBottom:8}} keyboardShouldPersistTaps="handled">
    <Text style={s.intro}>검색되지 않는 발레 학원을 알려주세요. 정확한 도로명 주소나 지도 좌표는 지금 입력하지 않아도 됩니다.</Text>
    <View style={s.field}><Text style={s.label}>학원 이름 *</Text><TextInput style={s.input} value={name} onChangeText={setName} placeholder="예: 발레메이트 스튜디오" placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={120}/></View>
    <View style={s.field}><Text style={s.label}>시·도 *</Text><View style={s.provinceWrap}>{PROVINCES.map(item=><Pressable key={item} onPress={()=>setProvince(item)} style={[s.province,province===item&&s.provinceOn]}><Text style={[s.provinceText,province===item&&{color:dark?"#E0D4FF":C.purple}]}>{item}</Text></Pressable>)}</View></View>
    <View style={s.field}><Text style={s.label}>구·군 *</Text><TextInput style={s.input} value={district} onChangeText={setDistrict} placeholder="예: 강남구, 수원시 영통구" placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={80}/></View>
    <View style={s.field}><Text style={s.label}>동네 / 가까운 역 (선택)</Text><TextInput style={s.input} value={neighborhood} onChangeText={setNeighborhood} placeholder="예: 역삼동, 강남역" placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={80}/></View>
    <View style={s.field}><Text style={s.label}>상세 주소 (선택)</Text><TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="알고 있다면 입력해 주세요" placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={300}/></View>
    <View style={s.field}><Text style={s.label}>전화번호 (선택)</Text><TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="학원 공개 전화번호" placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={40}/></View>
    <View style={s.field}><Text style={s.label}>공식 홈페이지 / 블로그 (선택)</Text><TextInput style={s.input} value={website} onChangeText={setWebsite} autoCapitalize="none" keyboardType="url" placeholder="https://..." placeholderTextColor={dark?"#81798D":"#A29EAC"} maxLength={500}/></View>
    <View style={s.field}><Text style={s.label}>추가 설명 (선택)</Text><TextInput style={[s.input,s.multiline]} value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="찾기 쉬운 위치나 학원 특징을 알려주세요." placeholderTextColor={dark?"#81798D":"#A29EAC"}/><Text style={s.hint}>제보 내용은 등록 검토에만 사용하며, 카카오 검색 결과를 자동 저장하지 않습니다.</Text></View>
    <Pressable disabled={busy} style={[s.submit,{opacity:busy?0.7:1}]} onPress={()=>void submit()}>{busy?<ActivityIndicator color="#FFFFFF"/>:<Text style={s.submitText}>학원 등록 제보하기</Text>}</Pressable>
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
