import React,{useMemo} from "react";
import {themeStyles} from "../lib/theme";
import {Pressable,ScrollView,StyleSheet,Text,View,useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import * as Linking from "expo-linking";
const POLICY_URL="https://dlehdrb554-netizen.github.io/balletmate/open-source-licenses.html";
const packages=[
 ["React / React DOM","19.1.0","MIT","https://github.com/facebook/react"],
 ["React Native","0.81.5","MIT","https://github.com/facebook/react-native"],
 ["Expo SDK 및 모듈","SDK 54","MIT","https://github.com/expo/expo"],
 ["Supabase JavaScript Client","^2.57.0","MIT","https://github.com/supabase/supabase-js"],
 ["Async Storage","^2.2.0","MIT","https://github.com/react-native-async-storage/async-storage"],
 ["React Native Safe Area Context","~5.6.0","MIT","https://github.com/th3rdwave/react-native-safe-area-context"],
 ["React Native Screens","~4.16.0","MIT","https://github.com/software-mansion/react-native-screens"],
 ["React Native WebView","13.15.0","MIT","https://github.com/react-native-webview/react-native-webview"],
 ["Expo Vector Icons","^15.0.3","MIT","https://github.com/expo/vector-icons"],
 ["React Native Bottom Sheet","5.2.14","MIT","https://github.com/gorhom/react-native-bottom-sheet"],
 ["React Native Gesture Handler","2.28.0","MIT","https://github.com/software-mansion/react-native-gesture-handler"],
 ["React Native Reanimated","3.19.5","MIT","https://github.com/software-mansion/react-native-reanimated"],
 ["SheetJS Community Edition (xlsx)","^0.18.5","Apache-2.0","https://docs.sheetjs.com/docs/miscellany/license/"]
] as const;
export default function Licenses(){
 const dark=useColorScheme()==="dark";const s=useMemo(()=>createS(dark),[dark]);const router=useRouter();
 const open=async()=>{try{await Linking.openURL(POLICY_URL);}catch{}};
 return <SafeAreaView style={s.safe}>
  <View style={s.header}><Pressable onPress={()=>router.back()}><Text style={s.back}>‹ 돌아가기</Text></Pressable><Text style={s.title}>오픈소스 라이선스</Text><Text style={s.subtitle}>발레메이트에 포함된 주요 오픈소스 소프트웨어를 안내합니다.</Text></View>
  <ScrollView contentContainerStyle={s.body}>
   <View style={s.notice}><Text style={s.noticeTitle}>오픈소스 사용 안내</Text><Text style={s.noticeText}>각 라이브러리는 해당 저작권자와 라이선스 조건에 따라 제공됩니다. 원문과 저작권 고지는 공식 저장소에서 확인할 수 있습니다.</Text></View>
   {packages.map(([name,version,license,url])=><Pressable key={name} onPress={()=>Linking.openURL(url)} style={s.row}><View style={{flex:1}}><Text style={s.name}>{name}</Text><Text style={s.version}>선언 버전 {version}</Text><Text style={s.url}>{url}</Text></View><Text style={s.license}>{license}</Text></Pressable>)}
   <Text style={s.sectionTitle}>라이선스별 안내</Text>
   <Text style={s.bodyText}>MIT: 저작권 및 라이선스 고지를 유지하는 조건으로 사용·수정·배포를 허용합니다.</Text>
   <Text style={s.bodyText}>Apache-2.0: 저작권·특허·라이선스 고지 등 라이선스 조건을 따라야 합니다. SheetJS Community Edition은 Apache-2.0을 적용합니다.</Text>
   <Text style={s.note}>이 화면은 직접 선언한 주요 런타임 패키지 기준입니다. 전체 전이 의존성의 개별 고지는 lockfile 기반 라이선스 목록을 추가 검증한 뒤 보완해야 합니다.</Text>
   <Pressable style={s.button} onPress={open}><Text style={s.buttonText}>상세 라이선스 및 저작권 고지 보기 ↗</Text></Pressable>
  </ScrollView>
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:dark?"#101014":"#FAF9FC"},
 header:{paddingHorizontal:18,paddingTop:12,paddingBottom:16,borderBottomWidth:1,borderColor:dark?"#383342":"#EAE7F0"},
 back:{fontSize:13,color:dark?"#B9A8FF":"#653BB7",fontWeight:"800",paddingVertical:6},
 title:{fontSize:21,fontWeight:"900",color:dark?"#F5F3FA":"#252238",marginTop:10},
 subtitle:{fontSize:12,lineHeight:18,color:dark?"#B8B2C4":"#625E70",marginTop:6},
 body:{padding:16,paddingBottom:32},
 notice:{backgroundColor:dark?"#292337":"#F0EDFA",borderRadius:13,padding:14,marginBottom:12},
 noticeTitle:{fontSize:13,fontWeight:"900",color:dark?"#D8CCFF":"#5530A0"},
 noticeText:{fontSize:12,lineHeight:19,color:dark?"#D0CADB":"#625E70",marginTop:5},
 row:{backgroundColor:dark?"#1B1A20":"#FFFFFF",borderWidth:1,borderColor:dark?"#393342":"#EAE7F0",borderRadius:12,padding:12,flexDirection:"row",alignItems:"center",gap:10,marginBottom:8},
 name:{fontSize:13,fontWeight:"800",color:dark?"#F2EEF8":"#252238"},
 version:{fontSize:10,color:dark?"#B8B2C4":"#625E70",marginTop:3},
 url:{fontSize:9,color:dark?"#B9A8FF":"#653BB7",marginTop:3},
 license:{fontSize:11,color:dark?"#C9B9FF":"#653BB7",fontWeight:"900"},
 sectionTitle:{fontSize:14,fontWeight:"900",color:dark?"#F2EEF8":"#252238",marginTop:18,marginBottom:8},
 bodyText:{fontSize:12,lineHeight:20,color:dark?"#D0C9DD":"#514D5D",marginBottom:6},
 note:{fontSize:11,lineHeight:18,color:dark?"#B8B2C4":"#625E70",marginTop:12},
 button:{marginTop:16,padding:14,borderRadius:12,backgroundColor:"#653BB7",alignItems:"center"},
 buttonText:{fontSize:13,fontWeight:"900",color:"#FFFFFF"}
},dark));
