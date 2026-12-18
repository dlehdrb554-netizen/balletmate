import React, {useMemo} from "react";
import {themeStyles} from "../lib/theme";
import {Pressable, ScrollView, StyleSheet, Text, View, useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useRouter} from "expo-router";
import { palette } from "../lib/tokens";

export const TERMS_SECTIONS: [string,string][] = [
 ["제1조. 발레메이트와 약관의 목적","발레메이트는 발레 학원 정보를 찾고, 이용 경험과 정보를 나누도록 돕는 서비스입니다. 이 약관은 서비스 이용 방법과 회원·운영자의 권리와 책임을 쉽게 안내하기 위해 마련되었습니다. 운영자는 이동규입니다."],
 ["제2조. 제공하는 서비스","발레메이트는 발레 학원 검색과 지도·상세정보, 즐겨찾기, 리뷰, 커뮤니티, 학원 운영자 정보 등록 및 공지 기능을 제공합니다. 기능은 서비스 개선에 따라 추가·변경될 수 있습니다. 현재 발레메이트는 학원 등록·수강 계약, 수강료 결제 또는 수업 예약을 대신 처리하는 서비스가 아닙니다."],
 ["제3조. 회원가입과 계정 관리","회원가입은 서비스가 제공하는 이메일 또는 소셜 인증 절차를 마치고 필요한 정보를 등록하면 완료됩니다. 가입자는 만 14세 이상이어야 합니다. 본인 정보를 정확하게 입력하고 비밀번호와 로그인 수단을 안전하게 관리해 주세요. 다른 사람의 계정을 사용하거나 계정을 양도·대여할 수 없습니다."],
 ["제4조. 위치 기반 검색","이용자가 위치 권한을 허용하고 GPS 기능을 실행하면 앱은 현재 위치를 확인해 현재 위치 표시와 주변 학원 검색에 사용합니다. GPS 좌표와 검색 범위는 단말기에서 기존 학원 데이터와 비교하며 Supabase 서버 또는 카카오 장소 검색 API에 검색 좌표로 보내지 않습니다. 다만 카카오 지도 SDK가 현재 위치로 지도를 이동·표시하는 과정에서 지도 타일 요청에 필요한 대략적인 지도 표시 영역이 카카오에 전달될 수 있습니다. 이용자가 직접 입력한 장소 검색어는 카카오 장소 검색 서비스로 전달됩니다. 백그라운드 위치 추적은 하지 않으며 GPS 좌표를 발레메이트 회원 데이터베이스에 저장하지 않습니다. 위치 권한을 거부하거나 해제해도 직접 지역을 입력하는 검색 등 다른 기능은 이용할 수 있습니다. 상세 내용은 별도의 위치기반서비스 이용약관과 개인정보처리방침을 확인해 주세요."],
 ["제5조. 학원 정보와 이용 전 확인","학원명, 주소, 연락처, 수업, 가격, 시간표, 공지 등은 공개 자료, 지도 서비스, 학원 관계자 또는 이용자 제보 등을 바탕으로 제공됩니다. 정보가 늦게 바뀌거나 실제와 다를 수 있으므로 방문·상담·등록 전에는 해당 학원에 직접 확인해 주세요. 발레메이트는 학원과 이용자 사이의 수강 계약이나 서비스 품질을 보증하지 않습니다."],
 ["제6조. 리뷰와 커뮤니티 이용","리뷰·게시글·댓글·사진은 다른 이용자에게 공개될 수 있습니다. 실제 경험과 확인 가능한 사실을 바탕으로 작성하고, 의견이나 추측은 사실과 구분해 주세요. 게시할 권리가 있는 글과 사진만 등록하고, 사진에 다른 사람이 식별 가능하게 등장하면 필요한 동의를 확인해 주세요."],
 ["제7조. 금지되는 이용","허위·조작 리뷰, 타인 사칭, 욕설·괴롭힘·차별·혐오, 명예훼손, 개인정보 노출, 저작권·초상권 침해, 불법 정보, 사기·스팸·반복 광고, 자동화된 대량 수집, 서비스 공격 및 비정상 접근은 금지됩니다. 다른 회원이나 학원에 피해를 주는 행위도 제한됩니다."],
 ["제8조. 회원 콘텐츠의 권리와 이용","회원이 작성한 콘텐츠의 권리는 원칙적으로 작성자에게 있습니다. 회원은 발레메이트가 콘텐츠를 서비스 안에서 저장·표시·검색하고 신고를 검토하는 데 필요한 범위에서 비독점적으로 이용하는 것을 허락합니다. 서비스 외부의 광고나 별도 상업적 이용이 필요한 경우에는 별도 동의를 받습니다."],
 ["제9조. 신고와 운영 조치","운영자는 신고 또는 자체 확인을 통해 콘텐츠를 검토할 수 있습니다. 약관 위반이나 타인의 권리 침해가 확인되면 사안의 심각성에 따라 수정 요청, 임시 숨김, 삭제, 작성 기능 제한 또는 계정 이용 제한을 할 수 있습니다. 긴급한 개인정보 노출·사기 등은 피해 확산을 막기 위해 먼저 제한한 뒤 안내할 수 있습니다. 조치에 이의가 있으면 문의 이메일로 사유와 함께 의견을 보내 주세요."],
 ["제10조. 학원 운영자 기능","학원 운영자 기능은 해당 학원과의 관계를 확인한 회원에게 제공됩니다. 허위 자료나 권한 없는 정보 등록은 허용되지 않습니다. 운영자는 확인 자료를 검토하고 권한을 승인·보류·해제할 수 있습니다. 학원 운영자가 올린 공개 학원 자료는 계정 탈퇴 후에도 학원 자체 정보로 남을 수 있으며, 개인 식별 정보는 분리하거나 삭제합니다."],
 ["제11조. 서비스 변경과 중단","운영자는 보안, 점검, 장애 대응, 기능 개선 또는 외부 서비스 변경을 위해 서비스 일부를 변경하거나 일시 중단할 수 있습니다. 가능한 경우 사전에 안내하고, 긴급한 상황에서는 사후 안내할 수 있습니다."],
 ["제12조. 회원 탈퇴와 정보 삭제","회원은 앱의 내 계정 화면에서 탈퇴할 수 있고, 앱을 이용할 수 없는 경우 개인정보처리방침에 안내된 웹페이지나 이메일로 삭제를 요청할 수 있습니다. 탈퇴하면 계정과 연결된 개인정보 및 회원 활동 자료는 삭제 절차에 따라 처리됩니다. 법령상 보관 의무가 있거나 다른 이용자에게 필요한 학원 자체의 공개 정보는 개인정보를 분리한 상태로 남을 수 있습니다."],
 ["제13조. 개인정보 보호","개인정보의 수집·이용·제공·보관·삭제와 이용자의 권리는 별도의 개인정보처리방침에 따릅니다. 위치정보와 외부 서비스 처리에 관한 안내도 개인정보처리방침에서 확인할 수 있습니다."],
 ["제14조. 운영자의 책임과 한계","운영자는 서비스가 안정적으로 제공되도록 노력합니다. 다만 외부 지도·인증·클라우드 서비스 장애, 통신 장애, 천재지변 등 통제하기 어려운 사유로 발생한 중단은 법령이 허용하는 범위에서 책임이 제한될 수 있습니다. 학원 정보와 이용자 게시물은 작성·제공 주체의 정보이며, 운영자는 법령상 책임을 부담하는 경우를 제외하고 그 정확성이나 이용자 간 거래·분쟁 결과를 보증하지 않습니다. 고의 또는 중대한 과실 등 법령상 제한할 수 없는 책임은 제외되지 않습니다."],
 ["제15조. 약관 변경","약관을 변경할 때에는 변경 내용과 시행일을 앱 또는 공식 안내 페이지에 게시합니다. 회원에게 불리하거나 중요한 변경은 합리적인 기간을 두고 알립니다. 변경 약관에 동의하지 않는 회원은 이용을 중단하고 탈퇴할 수 있습니다."],
 ["제16조. 문의와 분쟁 해결","서비스 이용 문의 및 약관 관련 의견은 이메일(dlehdrb554@gmail.com)로 보내 주세요. 본 약관은 대한민국 법령에 따라 해석하며, 분쟁은 우선 원만한 협의를 시도하고 협의가 어려운 경우 관계 법령이 정하는 절차에 따릅니다."],
 ["제17조. 운영자 및 시행일","서비스명: 발레메이트\n운영자: 이동규\n문의 이메일: dlehdrb554@gmail.com\n시행일: 2026년 11월 29일"]
];

export default function Terms(){
 const isDark=useColorScheme()==="dark";
 const s=useMemo(()=>createS(isDark),[isDark]);
 const router=useRouter();
 return <SafeAreaView style={s.safe}>
  <View style={s.header}>
   <Pressable onPress={()=>router.back()}><Text style={s.back}>‹ 돌아가기</Text></Pressable>
   <Text style={s.title}>서비스 이용약관</Text>
   <Text style={s.subtitle}>발레메이트를 이용하기 전에 알아둘 내용을 안내합니다.</Text>
  </View>
  <ScrollView contentContainerStyle={s.body}>
   <View style={s.notice}><Text style={s.noticeTitle}>쉽게 읽는 이용 안내</Text><Text style={s.noticeText}>학원 정보는 등록 전에 직접 확인해 주세요. 위치 검색은 선택 기능이며, 리뷰와 게시글은 다른 이용자에게 공개될 수 있습니다.</Text></View>
   {TERMS_SECTIONS.map(([title,body])=><View key={title} style={s.section}><Text style={s.heading}>{title}</Text><Text selectable style={s.text}>{body}</Text></View>)}
   <View style={s.policyLink}>
    <Text style={s.policyHint}>개인정보, 위치정보, 외부 서비스 이용 및 회원 탈퇴 방법은 개인정보처리방침에서 확인할 수 있습니다.</Text>
    <Pressable onPress={()=>router.push("/location-terms")}><Text style={s.policyButton}>위치기반서비스 이용약관 확인 ›</Text></Pressable>
    <Pressable onPress={()=>router.push("/privacy")}><Text style={s.policyButton}>개인정보처리방침 확인 ›</Text></Pressable>
    <Pressable onPress={()=>router.push("/licenses")}><Text style={s.policyButton}>오픈소스 라이선스 확인 ›</Text></Pressable>
   </View>
  </ScrollView>
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:dark?"#101014":palette.bg},
 header:{paddingHorizontal:18,paddingTop:12,paddingBottom:16,borderBottomWidth:1,borderColor:dark?"#383342":palette.line},
 back:{fontSize:13,color:dark?palette.brandOnDark:palette.brand,fontWeight:"800",paddingVertical:6},
 title:{fontSize:22,fontWeight:"900",color:dark?"#F5F3FA":palette.ink,marginTop:10},
 subtitle:{fontSize:12,lineHeight:18,color:dark?"#B8B2C4":palette.muted,marginTop:6},
 body:{padding:17,paddingBottom:36},
 notice:{backgroundColor:dark?"#292337":"#F0EDFA",borderRadius:13,padding:14,marginBottom:8},
 noticeTitle:{fontSize:13,fontWeight:"900",color:dark?"#D8CCFF":"#5530A0"},
 noticeText:{fontSize:12,lineHeight:19,color:dark?"#D0CADB":palette.muted,marginTop:5},
 section:{marginTop:19},
 heading:{fontSize:14,fontWeight:"900",color:dark?"#F2EEF8":palette.ink,marginBottom:7},
 text:{fontSize:12,lineHeight:21,color:dark?"#D0C9DD":"#514D5D"},
 policyLink:{marginTop:28,padding:16,borderRadius:13,backgroundColor:dark?"#24212D":"#F0EDFA"},
 policyHint:{fontSize:12,lineHeight:19,color:dark?"#C9C3D8":palette.muted},
 policyButton:{fontSize:13,fontWeight:"900",color:dark?"#B6A8FF":"#6650C8",marginTop:11}
},dark));
