import React,{useMemo} from "react";
import {StyleSheet,Text,View,useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {WebView} from "react-native-webview";
import {useRouter} from "expo-router";
import {Pressable} from "react-native";
import {themeStyles} from "../lib/theme";
import { palette } from "../lib/tokens";

const LICENSES_URL="https://dlehdrb554-netizen.github.io/balletmate/open-source-licenses.html";

export default function Licenses(){
 const dark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(dark),[dark]);
 const router=useRouter();
 return <SafeAreaView style={s.safe}>
  <View style={s.header}>
   <Pressable onPress={()=>router.back()}><Text style={s.back}>‹ 돌아가기</Text></Pressable>
   <Text style={s.title}>오픈소스 라이선스</Text>
   <Text style={s.subtitle}>앱에 포함된 오픈소스 구성요소의 버전, 저작권 및 라이선스 전문입니다.</Text>
  </View>
  <WebView
   source={{uri:LICENSES_URL}}
   style={s.web}
   originWhitelist={["https://*"]}
   javaScriptEnabled={false}
   domStorageEnabled={false}
   startInLoadingState
   renderLoading={()=><View style={s.loading}><Text style={s.loadingText}>라이선스 목록을 불러오는 중입니다…</Text></View>}
   renderError={()=><View style={s.loading}><Text style={s.loadingText}>라이선스 목록을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.</Text></View>}
  />
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:dark?"#101014":palette.bg},
 header:{paddingHorizontal:18,paddingTop:12,paddingBottom:14,borderBottomWidth:1,borderColor:dark?"#383342":palette.line},
 back:{fontSize:13,color:dark?palette.brandOnDark:palette.brand,fontWeight:"800",paddingVertical:6},
 title:{fontSize:21,fontWeight:"800",color:dark?"#F5F3FA":palette.ink,marginTop:10},
 subtitle:{fontSize:12,lineHeight:18,color:dark?"#B8B2C4":palette.muted,marginTop:6},
 web:{flex:1,backgroundColor:dark?"#101014":palette.bg},
 loading:{flex:1,alignItems:"center",justifyContent:"center",padding:24,backgroundColor:dark?"#101014":palette.bg},
 loadingText:{fontSize:12,color:dark?"#D0CADB":palette.muted}
},dark));
