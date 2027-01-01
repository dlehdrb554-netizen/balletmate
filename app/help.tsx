import React, {useMemo, useRef, useState} from "react";
import {themeStyles } from "../lib/theme";
import {Pressable, ScrollView, StyleSheet, Text, View, Linking, useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import { palette } from "../lib/tokens";
import { Ionicons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";
const rows=[
 ["회원가입 없이 학원을 검색할 수 있나요?","네. 지도에서 지역을 검색하고 학원 상세정보를 확인하는 기능은 로그인 없이 이용할 수 있습니다. 찜 목록 동기화 등 일부 기능은 로그인이 필요합니다."],
 ["학원 정보가 잘못되어 있어요.","학원 상세정보 화면의 ‘학원 오류 제보’를 이용해 주세요. 학원명, 잘못된 항목과 수정 내용을 구체적으로 알려주시면 확인 후 반영합니다."],
 ["학원 가격표나 시간표가 보이지 않아요.","학원에서 자료를 등록하지 않았거나 아직 공개되지 않았을 수 있습니다. 학원 관리자 등록·수정 후 공개된 자료를 확인할 수 있습니다."],
 ["학원 정보는 얼마나 최신인가요?","학원 기본정보와 운영자가 등록한 자료는 변경될 수 있습니다. 방문이나 등록 전에는 학원에 직접 연락해 수업 여부와 가격을 확인해 주세요."],
 ["학원을 찜하면 어떤 기능이 있나요?","찜한 학원을 마이페이지에서 모아볼 수 있습니다. 알림 설정에서 해당 학원의 공지사항, 가격표, 시간표 변경 알림을 각각 켜거나 끌 수 있습니다."],
 ["로그인 또는 소셜 로그인이 되지 않아요.","아이디·이메일과 비밀번호를 다시 확인하고 네트워크 연결을 점검해 주세요. Google·카카오 로그인은 해당 계정 인증을 완료한 뒤 앱으로 돌아와야 합니다."],
 ["기존 아이디와 비밀번호로 로그인할 수 있나요?","네. 로그인 화면에서 기존 아이디 또는 이메일과 비밀번호를 입력하면 됩니다. 아이디 로그인에 문제가 있으면 운영자 문의를 이용해 주세요."],
 ["리뷰나 커뮤니티 글은 어떻게 신고하나요?","해당 리뷰나 게시글의 신고 기능을 이용해 사유를 선택해 주세요. 운영자가 신고 내용을 확인하고 운영 기준에 따라 조치합니다."],
 ["학원 관리자 신청은 어떻게 하나요?","학원 상세정보 또는 학원 관리 메뉴에서 신청할 수 있습니다. 공개된 학원 연락처, 공식 블로그·인스타그램 또는 운영자 확인 절차를 통해 학원 관리 권한을 확인합니다."],
 ["회원 탈퇴와 개인정보 문의는 어떻게 하나요?","마이페이지의 내 계정에서 회원 탈퇴를 진행할 수 있습니다. 개인정보 관련 문의는 balletmate.team@gmail.com 으로 보내 주세요."]
];
export default function Help(){
 const isDark=useColorScheme()==="dark";
 const [expanded,setExpanded]=useState<number|null>(null);
 const scrollRef=useRef<React.ElementRef<typeof ScrollView>>(null);
 const scrollY=useRef(0);
 const viewportHeight=useRef(0);
 const s=useMemo(()=>createS(isDark),[isDark]);const router=useRouter();
 // 도움말 (Figma "알림함 · 최근 검색 · 기타 화면" ⑤, node 180:3168)
 return <SafeAreaView style={s.safe} edges={["top","bottom"]}><ScreenHeader title="도움말" onBack={()=>router.back()}/>
  <ScrollView ref={scrollRef} onLayout={event=>{viewportHeight.current=event.nativeEvent.layout.height;}} onScroll={event=>{scrollY.current=event.nativeEvent.contentOffset.y;}} scrollEventThrottle={16} contentContainerStyle={s.body}>
   {rows.map(([a,b],index)=>{const open=expanded===index;return <Pressable key={a} onLayout={event=>{if(!open||viewportHeight.current<=0)return;const {y,height}=event.nativeEvent.layout;const bottom=y+height;const visibleBottom=scrollY.current+viewportHeight.current;if(bottom>visibleBottom)scrollRef.current?.scrollTo({y:Math.max(0,bottom-viewportHeight.current+12),animated:true});}} style={s.item} onPress={()=>setExpanded(current=>current===index?null:index)} accessibilityRole="button" accessibilityState={{expanded:open}}>
    <View style={s.questionRow}><Text style={[s.q,open&&{fontWeight:"700"}]}>{a}</Text><Ionicons name={open?"chevron-up":"chevron-down"} size={18} color={palette.sub}/></View>
    {open&&<Text style={s.a}>{b}</Text>}
   </Pressable>;})}
  </ScrollView>
  <View style={s.footer}>
   <Pressable style={s.contact} onPress={()=>Linking.openURL("mailto:balletmate.team@gmail.com?subject=Balletmate%20%EB%AC%B8%EC%9D%98")} accessibilityRole="button">
    <Ionicons name="mail-outline" size={20} color={palette.muted}/>
    <View style={{flex:1,gap:2}}><Text style={s.contactTitle}>운영자에게 문의하기</Text><Text style={s.contactText}>balletmate.team@gmail.com</Text></View>
    <Ionicons name="chevron-forward" size={18} color={palette.sub}/>
   </Pressable>
  </View>
 </SafeAreaView>}
const createS = (dark:boolean) => StyleSheet.create(themeStyles({safe:{flex:1,backgroundColor:palette.surface},body:{paddingHorizontal:16,paddingBottom:16},item:{paddingVertical:16,borderBottomWidth:1,borderColor:palette.line,gap:8},questionRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12},q:{fontSize:15,lineHeight:21,fontWeight:"500",color:palette.ink,flex:1},a:{fontSize:14,color:palette.muted,lineHeight:22},footer:{paddingHorizontal:16,paddingTop:12,paddingBottom:16},contact:{flexDirection:"row",alignItems:"center",gap:12,paddingHorizontal:16,paddingVertical:14,backgroundColor:palette.surfaceMuted,borderRadius:12},contactTitle:{fontSize:14,fontWeight:"700",color:palette.ink},contactText:{fontSize:13,color:palette.muted}},dark));
