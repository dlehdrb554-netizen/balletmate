import React, {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import BottomSheet, {BottomSheetFooter, BottomSheetScrollView} from "@gorhom/bottom-sheet";
import * as Clipboard from "expo-clipboard";
import {Gesture, GestureDetector, GestureHandlerRootView} from "react-native-gesture-handler";
import ReanimatedAnimated, {runOnJS,useSharedValue,useAnimatedStyle,withSpring} from "react-native-reanimated";
import {themeStyles } from "../lib/theme";
import { floatingNavClearance, mapSheetCollapsedHeight, studioCollapsedHeight, studioPeekEstimate } from "../lib/layout";
import StudioListSheet, { StudioRow, rowColors, distanceKm as rowDistanceKm, type StudioListSheetHandle } from "../components/StudioListSheet";
import CompareToast from "../components/CompareToast";

const UI_ICONS={
  wordmark:require("../assets/ui/wordmark.png"),
  menu:require("../assets/ui/menu.png"),
  search:require("../assets/ui/search.png"),
  filter:require("../assets/ui/filter.png"),
  filterActive:require("../assets/ui/filter-active.png"),
  chevronDown:require("../assets/ui/chevron-down.png"),
  chevronDownActive:require("../assets/ui/chevron-down-active.png"),
  menuBadge:require("../assets/ui/menu-badge.png"),
  bell:require("../assets/ui/bell.png"),
  settings:require("../assets/ui/settings.png"),
  refresh:require("../assets/ui/refresh.png"),
  locate:require("../assets/ui/locate.png"),
};
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRootNavigationState, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ActivityIndicator, Animated, AppState, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, type ScrollViewInstance, type TextInputInstance, StyleSheet, Text, TextInput, View, Platform, Alert, Image, ToastAndroid, useColorScheme, useWindowDimensions, PanResponder, DeviceEventEmitter, PermissionsAndroid} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomPadding } from "../hooks/useBottomPadding";
type Region = {latitude:number;longitude:number;latitudeDelta:number;longitudeDelta:number};
import { fetchStudios, fetchStudioById, fetchStudiosByIds, searchStudiosByName, isExcludedStudioSearchResult, normalizeStudioSearchText, studioMatchesSearchText, rankStudioSearchResults, StudioRecord } from "../lib/studios";
import { fetchClassesForStudio, StudioClass } from "../lib/classes";
import { searchStudiosByClassFilters, searchStudioIdsByClassName } from "../lib/class-search";
// Prevent duplicate review prompts across Explore remounts.
let reviewPromptInFlight = false;
const GUEST_FAVORITES_KEY = "balletmate.favorites.v1";
const ACCOUNT_FAVORITES_KEY = "balletmate.accountFavorites.v1";
import { fetchActiveEventStudioIds, fetchCouponsForStudio, type StudioCoupon } from "../lib/coupons";
import { fetchStudioPublicPrices, StudioPublicPrice, fetchStudioPublicSchedules, StudioPublicSchedule } from "../lib/studio-public-materials";
import { supabase, supabaseConfigured } from "../lib/supabase";
import * as Location from "expo-location";
import KakaoMap, { KakaoMapHandle } from "../components/KakaoMap";
import { trackEvent } from "../lib/analytics";
import { palette } from "../lib/tokens";
import { PriceTab, ScheduleTab, ReviewsTab, PhotosTab, NoticesTab } from "../components/StudioDetailTabs";
import ReviewReportSheet from "../components/ReviewReportSheet";
import StudioInfoReportSheet from "../components/StudioInfoReportSheet";
import AttendanceCodeSheet from "../components/AttendanceCodeSheet";
import { StudioReviewComposer, ReviewComposerFooter } from "../components/StudioReviewComposer";

type Studio = {
  id: string; name: string; lat: number; lng: number; area: string;
  tags: string[]; coupon: boolean; adult: boolean; kids: boolean;
  level: string[]; days: string[]; time: string; duration: number; rating: number;
  description: string; address?: string; phone?: string; websiteUrl?: string; representativeImageUrl?: string; representativeImagePath?: string; sourceUrl?: string; sourceName?: string; isKakaoLiveSearch?: boolean; verifiedAt?: string; classDurations?: number[];
};
const LEGACY_ACADEMY_SEARCH_CACHE_KEY="balletmate.academy-search-cache.v1";
let legacySearchCacheCleanup:Promise<void>|null=null;
const clearLegacyAcademySearchCache=()=>{
  if(!legacySearchCacheCleanup)legacySearchCacheCleanup=AsyncStorage.removeItem(LEGACY_ACADEMY_SEARCH_CACHE_KEY)
    .catch(error=>console.warn("Legacy academy search cache cleanup failed:",error));
  return legacySearchCacheCleanup;
};
const cleanPublicText=(value:string|null|undefined)=>String(value||"").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").split(" ").filter(Boolean).join(" ");
const getStudioLoadErrorMessage=(error:any)=>{
  const status=Number(error?.context?.status??error?.status);
  if(status===429)return "요청이 잠시 지연되고 있어요. 잠시 후 다시 시도해 주세요.";
  return getUserErrorMessage(error,"학원 정보를 불러오지 못했어요. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
};
type SearchIndexEntry={studio:Studio;normalizedName:string;normalizedLocation:string};

// One pass over the local index, retaining only the best 10 candidates.
// This avoids normalizing every row repeatedly and sorting the full match set on each keystroke.
const findSearchIndexMatches=(query:string,index:SearchIndexEntry[],limit=10,ranked=false):SearchIndexEntry[]=>{
  const needle=normalizeStudioSearchText(query);
  if(!needle||limit<=0)return [];
  const tokens=query.trim().split(/\s+/).map(normalizeStudioSearchText).filter(Boolean);
  const top:Array<{entry:SearchIndexEntry;score:number}>=[];
  for(const entry of index){
    if(isExcludedStudioSearchResult(entry.studio.name))continue;
    const name=entry.normalizedName,location=entry.normalizedLocation;
    const nameContains=name.includes(needle),locationContains=location.includes(needle);
    const allInName=tokens.length>1&&tokens.every(token=>name.includes(token));
    const regionThenName=tokens.length>1&&location.includes(tokens[0])&&tokens.slice(1).every(token=>name.includes(token));
    const allInLocation=tokens.length>1&&tokens.every(token=>location.includes(token));
    if(ranked?!(nameContains||locationContains||allInName||regionThenName||allInLocation):!(nameContains||locationContains||(tokens.length>1&&allInLocation)))continue;
    let score=ranked
      ?nameContains?(name===needle?1000:name.startsWith(needle)?850:700)
        :locationContains?500:allInName?650:regionThenName?550:450
      :name.startsWith(needle)?1:0;
    let position=top.length;
    while(position>0&&top[position-1].score<score)position--;
    if(position>=limit)continue;
    top.splice(position,0,{entry,score});
    if(top.length>limit)top.pop();
  }
  return top.map(item=>item.entry);
};
type SearchOverlayFieldProps={
  initialValue:string; searchIndex:SearchIndexEntry[]; isDark:boolean;
  inputRef:React.RefObject<TextInputInstance|null>; styles:any;
  onValueChange:(value:string)=>void; onSubmit:(query:string)=>void; onCancel:()=>void;
};
const SearchOverlayField=React.memo(function SearchOverlayField({
  initialValue,searchIndex,isDark,inputRef,styles,onValueChange,onSubmit,onCancel
}:SearchOverlayFieldProps){
  const [query,setQuery]=useState(initialValue);
  useEffect(()=>{setQuery(initialValue);},[initialValue]);
  const suggestions=useMemo(()=>{
    const startedAt=Date.now();
    const matches=findSearchIndexMatches(query,searchIndex,10,false);
    console.info("[BalletmateSearchTrace]",{stage:"autocomplete-match-complete",queryLength:query.length,indexRows:searchIndex.length,suggestions:matches.length,elapsedMs:Date.now()-startedAt,at:Date.now()});
    return matches;
  },[query,searchIndex]);
  const changeQuery=(value:string)=>{
    const startedAt=Date.now();
    setQuery(value);
    onValueChange(value);
    console.info("[BalletmateSearchTrace]",{stage:"autocomplete-input-change",queryLength:value.length,elapsedMs:Date.now()-startedAt,at:Date.now()});
  };
  const chooseSuggestion=(studio:Studio)=>{changeQuery(studio.name);onSubmit(studio.name);};
  return <>
    <View style={styles.searchSheetHeader}>
      <View style={[styles.searchOverlayInputBox,{backgroundColor:isDark?"#24212C":"#FFFFFF",borderColor:isDark?"#514568":"#E1DFEA"}]}>
        <Image source={UI_ICONS.search} style={{width:24,height:24}}/>
        <TextInput ref={inputRef} value={query} onChangeText={changeQuery}
          onSubmitEditing={()=>{const value=query.trim();if(value)onSubmit(value);}}
          returnKeyType="search" placeholder="학원명, 지역, 수업명을 검색해보세요"
          placeholderTextColor={isDark?"#AAA3B5":"#706E7B"}
          style={[styles.searchOverlayInput,{color:isDark?"#FFFFFF":palette.ink,backgroundColor:"transparent"}]}
          autoCorrect={false} autoCapitalize="none"/>
        {!!query&&<Pressable onPress={()=>changeQuery("")} hitSlop={9}><Ionicons name="close-circle" size={19} color={isDark?"#B9B1C5":COLORS.muted}/></Pressable>}
      </View>
      <Pressable onPress={onCancel} hitSlop={8} style={styles.searchSheetCancel}><Text style={{fontSize:14,fontWeight:"700",color:isDark?"#D2C5EA":COLORS.purple}}>취소</Text></Pressable>
    </View>
    {!!query.trim()&&<FlatList data={suggestions} keyExtractor={item=>item.studio.id}
      keyboardShouldPersistTaps="always" style={{maxHeight:320,flexGrow:0}}
      contentContainerStyle={{paddingHorizontal:18,paddingBottom:8}}
      ItemSeparatorComponent={()=><View style={{height:1,backgroundColor:isDark?"#393342":COLORS.line}}/>}
      renderItem={({item})=><Pressable onPress={()=>chooseSuggestion(item.studio)}
        style={{minHeight:52,justifyContent:"center",paddingVertical:8,paddingHorizontal:2}}>
        <Text numberOfLines={1} style={{fontSize:14,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>{item.studio.name}</Text>
        <Text numberOfLines={1} style={{fontSize:11,marginTop:3,color:isDark?"#B9B1C5":COLORS.muted}}>{item.studio.address||item.studio.area||"지역 정보 없음"}</Text>
      </Pressable>}
      ListEmptyComponent={<View style={{paddingHorizontal:4,paddingVertical:18}}><Text style={{fontSize:12,color:isDark?"#B9B1C5":COLORS.muted}}>등록된 학원이 없습니다. 아래에서 학원 정보 제보를 이용해 주세요.</Text></View>}
    />}
  </>;
});

const mapStudioRecord = (r: StudioRecord): Studio => {
  const hasPublicAddressCoordinates=String(r.source_name||"").includes("주소기반산업지원서비스");
  return {
  id:r.id,name:r.name,lat:!hasPublicAddressCoordinates||r.latitude===null||r.latitude===undefined?NaN:Number(r.latitude),lng:!hasPublicAddressCoordinates||r.longitude===null||r.longitude===undefined?NaN:Number(r.longitude),area:r.district||"지역 정보 없음",
  address:r.address||undefined,tags:r.tags||[],coupon:!!r.coupon_available,
  adult:!!r.adult_classes,kids:!!r.kids_classes,level:r.levels||[],days:r.days||[],
  time:(r.time_slots||[]).join(" · "),duration:r.duration_minutes||0,rating:Number(r.rating||0),
  description:r.description||"등록된 소개가 없습니다.",phone:r.phone||undefined,
  websiteUrl:r.website_url||undefined,representativeImagePath:r.representative_image_path||undefined,representativeImageUrl:r.representative_image_path&&supabase?supabase.storage.from(r.representative_image_path.includes("/gallery/")?"studio-public-materials":"studio-representative-images").getPublicUrl(r.representative_image_path).data.publicUrl:undefined,sourceUrl:r.source_url||undefined,
   sourceName:r.source_name||undefined,isKakaoLiveSearch:!!r.is_kakao_live_search,verifiedAt:r.verified_at||undefined,
   classDurations:r.class_durations||[]
  };
};

const PROVINCES=["서울시","경기도","인천시","부산시","대구시","광주시","대전시","울산시","세종시","충청남도","충청북도","전라남도","전라북도","경상남도","경상북도","강원도","제주도"];
const PROVINCE_ALIASES:Record<string,string>={
 "서울":"서울시","서울시":"서울시","서울특별시":"서울시",
 "부산":"부산시","부산시":"부산시","부산광역시":"부산시",
 "대구":"대구시","대구시":"대구시","대구광역시":"대구시",
 "인천":"인천시","인천시":"인천시","인천광역시":"인천시",
 "광주":"광주시","광주시":"광주시","광주광역시":"광주시",
 "대전":"대전시","대전시":"대전시","대전광역시":"대전시",
 "울산":"울산시","울산시":"울산시","울산광역시":"울산시",
 "세종":"세종시","세종시":"세종시","세종특별자치시":"세종시",
 "경기":"경기도","경기도":"경기도","강원":"강원도","강원도":"강원도","강원특별자치도":"강원도",
 "충북":"충청북도","충청북도":"충청북도","충남":"충청남도","충청남도":"충청남도",
 "전북":"전라북도","전라북도":"전라북도","전북특별자치도":"전라북도",
 "전남":"전라남도","전라남도":"전라남도","경북":"경상북도","경상북도":"경상북도",
 "경남":"경상남도","경상남도":"경상남도","제주":"제주도","제주도":"제주도","제주특별자치도":"제주도"
};
const UNPREFIXED_CITY_PROVINCES:Record<string,string>={
 "수원":"경기도","성남":"경기도","의정부":"경기도","안양":"경기도","부천":"경기도","광명":"경기도","평택":"경기도","동두천":"경기도","안산":"경기도","고양":"경기도","과천":"경기도","구리":"경기도","남양주":"경기도","오산":"경기도","시흥":"경기도","군포":"경기도","의왕":"경기도","하남":"경기도","용인":"경기도","파주":"경기도","이천":"경기도","안성":"경기도","김포":"경기도","화성":"경기도","광주":"경기도","양주":"경기도","포천":"경기도","여주":"경기도","연천":"경기도","가평":"경기도","양평":"경기도",
 "천안":"충청남도","공주":"충청남도","보령":"충청남도","아산":"충청남도","서산":"충청남도","논산":"충청남도","계룡":"충청남도","당진":"충청남도","금산":"충청남도","부여":"충청남도","서천":"충청남도","청양":"충청남도","홍성":"충청남도","예산":"충청남도","태안":"충청남도",
 "청주":"충청북도","충주":"충청북도","제천":"충청북도","보은":"충청북도","옥천":"충청북도","영동":"충청북도","증평":"충청북도","진천":"충청북도","괴산":"충청북도","음성":"충청북도","단양":"충청북도",
 "전주":"전라북도","군산":"전라북도","익산":"전라북도","정읍":"전라북도","남원":"전라북도","김제":"전라북도","완주":"전라북도","진안":"전라북도","무주":"전라북도","장수":"전라북도","임실":"전라북도","순창":"전라북도","고창":"전라북도","부안":"전라북도",
 "목포":"전라남도","여수":"전라남도","순천":"전라남도","나주":"전라남도","광양":"전라남도","담양":"전라남도","곡성":"전라남도","구례":"전라남도","고흥":"전라남도","보성":"전라남도","화순":"전라남도","장흥":"전라남도","강진":"전라남도","해남":"전라남도","영암":"전라남도","무안":"전라남도","함평":"전라남도","영광":"전라남도","장성":"전라남도","완도":"전라남도","진도":"전라남도","신안":"전라남도",
 "포항":"경상북도","경주":"경상북도","김천":"경상북도","안동":"경상북도","구미":"경상북도","영주":"경상북도","영천":"경상북도","상주":"경상북도","문경":"경상북도","경산":"경상북도","의성":"경상북도","청송":"경상북도","영양":"경상북도","영덕":"경상북도","청도":"경상북도","고령":"경상북도","성주":"경상북도","칠곡":"경상북도","예천":"경상북도","봉화":"경상북도","울진":"경상북도","울릉":"경상북도",
 "창원":"경상남도","진주":"경상남도","통영":"경상남도","사천":"경상남도","김해":"경상남도","밀양":"경상남도","거제":"경상남도","양산":"경상남도","의령":"경상남도","함안":"경상남도","창녕":"경상남도","고성":"경상남도","남해":"경상남도","하동":"경상남도","산청":"경상남도","함양":"경상남도","거창":"경상남도","합천":"경상남도",
 "춘천":"강원도","원주":"강원도","강릉":"강원도","동해":"강원도","태백":"강원도","속초":"강원도","삼척":"강원도","홍천":"강원도","횡성":"강원도","영월":"강원도","평창":"강원도","정선":"강원도","철원":"강원도","화천":"강원도","양구":"강원도","인제":"강원도","양양":"강원도"
};
const METRO_PROVINCES=["서울시","부산시","대구시","인천시","광주시","대전시","울산시","세종시"];
const parseArea=(area:string)=>{
 const parts=String(area||"").trim().split(/\s+/).filter(Boolean);
 const first=parts[0]||"",normalizedFirst=first.replace(/(시|군)$/,""),province=parts.length===1?(UNPREFIXED_CITY_PROVINCES[normalizedFirst]||PROVINCE_ALIASES[first]||PROVINCE_ALIASES[normalizedFirst]||first):(PROVINCE_ALIASES[first]||PROVINCE_ALIASES[normalizedFirst]||UNPREFIXED_CITY_PROVINCES[normalizedFirst]||first);
 if(!PROVINCES.includes(province))return {province:"",city:"",detail:""};
 if(METRO_PROVINCES.includes(province)){
  const districtPattern=province==="세종시"?/(구|군|읍|면|동)$/:/(구|군)$/;
  const district=parts.slice(1).find(token=>districtPattern.test(token))||"";
  return {province,city:"",detail:district};
 }
 const inferredUnprefixedCity=UNPREFIXED_CITY_PROVINCES[normalizedFirst]===province;
 const cityToken=parts.slice(1).find(token=>/(시|군)$/.test(token))||"";
 const city=first.startsWith("세종")?"세종시":(cityToken||(inferredUnprefixedCity?normalizedFirst+"시":(parts[1]&&!/(구|군|도|시)$/.test(parts[1])?parts[1]+"시":"")));
 const district=parts.slice(1).find(token=>/(구|군)$/.test(token)&&token!==cityToken)||"";
 return {province,city,detail:district};
};
const canonicalArea=(area:string)=>{
 const parsed=parseArea(area);
 if(parsed.province==="기타")return String(area||"").trim().replace(/\s+/g," ");
 return [parsed.province,parsed.city,parsed.detail].filter(Boolean).join(" ");
};
const districtOptionLabel=(area:string,citySelected:string)=>{const parsed=parseArea(area);const detail=parsed.detail||(parsed.province==="세종시"?"세종 전체":"시 전체");return citySelected==="전체"&&parsed.city?parsed.city+" "+detail:detail;};

const INITIAL: Region = {latitude:37.5665,longitude:126.9780,latitudeDelta:0.06,longitudeDelta:0.06};
const distanceKm=(lat1:number,lon1:number,lat2:number,lon2:number)=>{const rad=(n:number)=>n*Math.PI/180;const dLat=rad(lat2-lat1),dLon=rad(lon2-lon1);const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLon/2)**2;return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));};
const WEEKDAY_OPTIONS=[{label:"월",value:1},{label:"화",value:2},{label:"수",value:3},{label:"목",value:4},{label:"금",value:5},{label:"토",value:6},{label:"일",value:0}] as const;
const FILTER_SECTIONS=[
  {key:"age",label:"연령"},
  {key:"level",label:"레벨"},
  {key:"classType",label:"수업 유형"},
  {key:"day",label:"요일"},
  {key:"time",label:"시간대"},
  {key:"duration",label:"수업 길이"},
  {key:"distance",label:"거리"},
  {key:"promo",label:"프로모션"},
] as const;
type FilterSectionKey=typeof FILTER_SECTIONS[number]["key"];

const COLORS = {ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,bg:palette.bg,line:palette.line,white:"#FFFFFF",pink:"#F7EFFF"};

function Chip({label,active,onPress}: {label:string;active?:boolean;onPress:()=>void}) {
  const isDark=useColorScheme()==="dark";
  const styles=useMemo(()=>createStyles(isDark),[isDark]);
  return <Pressable onPress={onPress} style={[styles.chip,active&&styles.chipActive]}><Text style={[styles.chipText,active&&styles.chipTextActive]}>{label}</Text></Pressable>;
}
export default function Home() {
 const isDark=useColorScheme()==="dark";
 const styles=useMemo(()=>createStyles(isDark),[isDark]);
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const routeParams = useLocalSearchParams<{studioId?:string;studioTab?:string;searchQuery?:string;view?:string;openCompare?:string;compareCount?:string}>();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // 학원 목록 바텀시트: 접힘 높이 = 하단 탭이 가리는 영역 + 헤더(손잡이 + "주변 학원 N곳", 글자 크기에 따라 커짐). 지도 위 버튼·카드는 그 위에 놓인다.
  const mapListSheetCollapsedHeight=mapSheetCollapsedHeight(insets.bottom,fontScale);
  // 학원을 고른 시트의 가장 낮은 단계: 손잡이부터 주소 줄까지. 글자 크기와 이름 길이에 따라 달라 실제 높이를 잰다.
  const [studioPeekMeasured,setStudioPeekMeasured]=useState<{key:string;height:number}|null>(null);
  const listSheetRef=useRef<StudioListSheetHandle|null>(null);
  const [mapListSheetRaised,setMapListSheetRaised]=useState(false);
  const [compareResultOpen,setCompareResultOpen]=useState(false);
  // 비교 화면에서 연 상세인지 (지도 시트가 아니라 비교 화면 위의 창으로 보여준다)
  const [detailOverCompare,setDetailOverCompare]=useState(false);
  const detailInSheetRef=useRef(true);
  const [compareToast,setCompareToast]=useState<{name:string;count:number}|null>(null);
  const [mapWrapHeight,setMapWrapHeight]=useState(0);
  const openDetailRef=useRef<((studio:Studio)=>void)|null>(null);
  // Closing a detail that was shown in the map sheet (×, back button) also clears the highlighted pin.
  const detailWasOpenOnMap=useRef(false);
  const modalBottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 24 : 0);
  const modalAvailableHeight = Math.max(1, windowHeight - insets.top - modalBottomInset - 16);
  const modalSheetHeight = Math.min(windowHeight * 0.88, modalAvailableHeight);
  const modalSheetStyle = {
    // The sheet itself covers the system navigation area, so nothing shows under it.
    height: modalSheetHeight + modalBottomInset,
    maxHeight: modalSheetHeight + modalBottomInset,
    minHeight: 0,
    flexShrink: 1,
    padding: 16,
    paddingBottom: 12 + modalBottomInset,
  } as const;
  const bottomInsetPadding = useBottomPadding(0);
  const map = useRef<KakaoMapHandle | null>(null);
  const syncLocationPermissionRef=useRef<((requestPermissionOnStartup:boolean)=>Promise<void>)|null>(null);
  const [unreadNotificationCount,setUnreadNotificationCount]=useState(0);
  const refreshUnreadNotificationCount=useCallback(async()=>{
    if(!supabase){setUnreadNotificationCount(0);return;}
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setUnreadNotificationCount(0);return;}
    const {count,error}=await supabase.from("user_notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null).is("dismissed_at",null);
    if(!error)setUnreadNotificationCount(count||0);
  },[]);
  useFocusEffect(useCallback(()=>{void refreshUnreadNotificationCount();},[refreshUnreadNotificationCount]));
  useEffect(()=>{
    const subscription=DeviceEventEmitter.addListener("balletmate:user-notifications-changed",()=>{
      void refreshUnreadNotificationCount();
    });
    return()=>subscription.remove();
  },[refreshUnreadNotificationCount]);
  useEffect(()=>{void clearLegacyAcademySearchCache();},[]);
  const [studios,setStudios]=useState<Studio[]>([]);
  const [backendState,setBackendState]=useState<"loading"|"connected"|"empty"|"error">(supabaseConfigured?"empty":"error");
  const [hasMapSearchRequested,setHasMapSearchRequested]=useState(false);
  const [backendErrorMessage,setBackendErrorMessage]=useState("학원 정보를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
  const [region,setRegion]=useState(INITIAL);
  const [mapMoved,setMapMoved]=useState(false);
  const [mapGesturePending,setMapGesturePending]=useState(false);
  const [areaSearchSubmitting,setAreaSearchSubmitting]=useState(false);
  const areaSearchLoadingRef=useRef(false);
  const [search,setSearch]=useState("");
  const searchInputValueRef=useRef("");
  const [searchHasText,setSearchHasText]=useState(false);
  const handleSearchInputChange=useCallback((value:string)=>{
    searchInputValueRef.current=value;
    const hasText=!!value.trim();
    setSearchHasText(current=>current===hasText?current:hasText);
  },[]);
 const [searchFocused,setSearchFocused]=useState(false);
 const [committedSearch,setCommittedSearch]=useState("");
 const [recentSearches,setRecentSearches]=useState<string[]>([]);
 const searchInputRef=useRef<TextInputInstance|null>(null);
 const MAX_RECENT=10;
 const RECENT_SEARCH_KEY="recent_searches_v1";
  const [classSearchIds,setClassSearchIds]=useState<string[]>([]);
  const [globalSearchStudios,setGlobalSearchStudios]=useState<Studio[]>([]);
  const [searchMatches,setSearchMatches]=useState<Studio[]>([]);
  const [regionSearchCandidates,setRegionSearchCandidates]=useState<{key:string;label:string;studios:Studio[];center:Region}[]>([]);
  const [regionSearchOpen,setRegionSearchOpen]=useState(false);
  const [searchSubmitting,setSearchSubmitting]=useState(false);
  const areaSearchRequestId=useRef(0);
  const searchSubmitRequestId=useRef(0);
  const searchTraceRef=useRef({requestId:0,startedAt:0});
  const searchOverlayOpenRef=useRef(false);
  const searchOverlayTransitionStartedAtRef=useRef(0);
  const traceSearch=(stage:string,detail:Record<string,unknown>={})=>{
    const trace=searchTraceRef.current;
    console.info("[BalletmateSearchTrace]",{requestId:trace.requestId,stage,elapsedMs:trace.startedAt?Date.now()-trace.startedAt:0,at:Date.now(),...detail});
  };
  const [pendingMapTarget,setPendingMapTarget]=useState<Region|null>(null);
  const [classSearchLoading,setClassSearchLoading]=useState(false);
  const [selected,setSelected]=useState<Studio|null>(null);
  const searchOverlayCardBackRef=useRef(false);
  const [selectedCardHeight,setSelectedCardHeight]=useState(190);

  // The route parameter is the single source of truth for map/list/favorites.
  // Do not mirror it in useState: mirrored state can leave the tab highlight and content out of sync.
  const view: "map"|"list"|"favorites" = routeParams.view==="favorites" ? "favorites" : routeParams.view==="list" ? "list" : "map";
  useEffect(()=>{traceSearch("route-view-committed",{view,overlayOpen:searchOverlayOpenRef.current,activeRequest:searchSubmitRequestId.current});},[view]);
  // While the list sheet is raised it covers the floating tab bar (Figma ②·③); tell the root layout to hide it.
  const mapListSheetCovering=view==="map"&&mapListSheetRaised&&!compareResultOpen;
  useEffect(()=>{
    const show=Keyboard.addListener("keyboardDidShow",()=>{traceSearch("keyboard-shown");});
    const hide=Keyboard.addListener("keyboardDidHide",()=>{traceSearch("keyboard-hidden");});
    return()=>{show.remove();hide.remove();};
  },[]);
  useEffect(()=>{traceSearch(searchSubmitting?"search-loading-visible":"search-loading-hidden",{overlayOpen:searchOverlayOpenRef.current});},[searchSubmitting]);
  useEffect(()=>{
    const startedAt=searchOverlayTransitionStartedAtRef.current;
    traceSearch(searchFocused?"search-overlay-visible":"search-overlay-hidden",{
      overlayOpen:searchOverlayOpenRef.current,
      transitionElapsedMs:startedAt?Date.now()-startedAt:0
    });
    searchOverlayTransitionStartedAtRef.current=0;
  },[searchFocused]);

  useFocusEffect(useCallback(()=>{
    DeviceEventEmitter.emit("balletmate:map-sheet-raised",mapListSheetCovering);
    return()=>{DeviceEventEmitter.emit("balletmate:map-sheet-raised",false);};
  },[mapListSheetCovering]));
  // 하단 탭 막대에 비교 화면이 열려 있는지 알리고, 다른 탭을 누르면 비교 화면을 닫는다.
  useFocusEffect(useCallback(()=>{
    DeviceEventEmitter.emit("balletmate:compare-open",compareResultOpen);
    return()=>{DeviceEventEmitter.emit("balletmate:compare-open",false);};
  },[compareResultOpen]));
  useEffect(()=>{const sub=DeviceEventEmitter.addListener("balletmate:close-compare",()=>setCompareResultOpen(false));return()=>sub.remove();},[]);
  const setView = useCallback((next: "map"|"list"|"favorites")=>{
    router.setParams({view:next,openCompare:undefined});
  },[router]);
  const enterMap=useCallback(()=>{
    if(view==="map"){traceSearch("map-route-noop-already-map");return;}
    traceSearch("map-route-change-requested",{from:view,to:"map"});
    setView("map");
  },[setView,view]);
  const selectRegionCandidate=(candidate:(typeof regionSearchCandidates)[number])=>{
    const firstTarget=candidate.studios.find(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng));
    setRegionSearchOpen(false);setRegionSearchCandidates([]);
    setHasMapSearchRequested(true);
    setSearchMatches(candidate.studios);setGlobalSearchStudios(candidate.studios);
    setSearchFocused(false);setSelected(null);setAreaLocked(false);setMapMoved(false);
    setSearchedRegion(candidate.center);setRegion(candidate.center);setPendingMapTarget(candidate.center);
    setSearchSubmitting(false);enterMap();
  };

  const [selectedListRegion,setSelectedListRegion]=useState("전체");
  const [rankMode,setRankMode]=useState<"views"|"favorites">("views");
  const [visibleListCount,setVisibleListCount]=useState(25);
  const [regionPickerOpen,setRegionPickerOpen]=useState(false);
  const [regionProvince,setRegionProvince]=useState("전체");
  const [regionCity,setRegionCity]=useState("전체");
  const [expandedProvince,setExpandedProvince]=useState<string|null>(null);
  const [expandedCity,setExpandedCity]=useState<string|null>(null);
  const [directoryAreas,setDirectoryAreas]=useState<string[]>([]);
  const [directoryStudios,setDirectoryStudios]=useState<Studio[]>([]);
  const [popularViewRank,setPopularViewRank]=useState<any[]>([]);
  const [favoriteRank,setFavoriteRank]=useState<any[]>([]);
  const [rankLoading,setRankLoading]=useState(false);
  const [selectedRankStudio,setSelectedRankStudio]=useState<Studio|null>(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [isAdminUser,setIsAdminUser]=useState(false);
  const [isStudioOwner,setIsStudioOwner]=useState(false);
  const [permissionsReady,setPermissionsReady]=useState(false);
  const refreshAdminAccess=async()=>{
    if(!supabase){setIsAdminUser(false);setIsStudioOwner(false);setPermissionsReady(true);return;}
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session){setIsAdminUser(false);setIsStudioOwner(false);return;}
      const [adminResult,ownerResult]=await Promise.all([
        supabase.rpc("is_balletmate_admin"),
        supabase.from("studio_owners").select("studio_id").eq("user_id",session.user.id).limit(1)
      ]);
      setIsAdminUser(!adminResult.error&&adminResult.data===true);
      setIsStudioOwner(!ownerResult.error&&!!ownerResult.data?.length);
    }catch{
      setIsAdminUser(false);
      setIsStudioOwner(false);
    }finally{setPermissionsReady(true);}
  };
  useEffect(()=>{if(!supabase)return;void refreshAdminAccess();const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void refreshAdminAccess();});return()=>subscription.unsubscribe();},[]);
  const [filterOpen,setFilterOpen]=useState(false);
  const [filterFocus,setFilterFocus]=useState<FilterSectionKey|null>(null);
  const [filterCurrent,setFilterCurrent]=useState<FilterSectionKey>("age");
  const filterScrollRef=useRef<ScrollViewInstance|null>(null);
  const filterSectionY=useRef<Partial<Record<FilterSectionKey,number>>>({});
  const filterTabsRef=useRef<ScrollViewInstance|null>(null);
  const filterTabX=useRef<Partial<Record<FilterSectionKey,number>>>({});
  const openFilters=(focus:FilterSectionKey|null)=>{setFilterFocus(focus);setFilterCurrent(focus||"age");setFilterOpen(true);};
  const scrollFilterTo=(key:FilterSectionKey,animated=true)=>{
    const y=filterSectionY.current[key];
    filterTabLockUntil.current=Date.now()+600;
    if(y!==undefined)filterScrollRef.current?.scrollTo({y:Math.max(0,y-8),animated});
    setFilterCurrent(key);
  };
  const [detailStudio,setDetailStudio]=useState<Studio|null>(null);
   const [failedRepresentativeImageUrl,setFailedRepresentativeImageUrl]=useState<string|null>(null);
  const [detailCanonicalLoading,setDetailCanonicalLoading]=useState(false);
  const [detailCanonicalError,setDetailCanonicalError]=useState<string|null>(null);
  const [reportOpen,setReportOpen]=useState(false);
  const [attendanceCodeOpen,setAttendanceCodeOpen]=useState(false);
  const [studioClasses,setStudioClasses]=useState<StudioClass[]>([]);
  const [classesLoading,setClassesLoading]=useState(false);
  const [studioPublicPrices,setStudioPublicPrices]=useState<StudioPublicPrice[]>([]);
  const [studioPublicSchedules,setStudioPublicSchedules]=useState<StudioPublicSchedule[]>([]);
  const [studioOwnerNotices,setStudioOwnerNotices]=useState<any[]>([]);
  const [studioOwnerNoticesHasMore,setStudioOwnerNoticesHasMore]=useState(false);
  const [studioOwnerNoticesLoading,setStudioOwnerNoticesLoading]=useState(false);
  const studioOwnerNoticesOffset=useRef(0);
  const studioOwnerNoticesLoadingRef=useRef(false);
  const detailRequestId=useRef(0);
  const detailTrace=useRef<{requestId:number;studioId:string;startedAt:number;surface:string;layoutLogged:boolean}|null>(null);
  const [detailExpanded,setDetailExpanded]=useState(false);
  const [detailFailedParts,setDetailFailedParts]=useState<("수업"|"가격표"|"시간표")[]>([]);
  const [detailTab,setDetailTab]=useState<"home"|"price"|"schedule"|"reviews"|"photos"|"notices">("home");
  const [detailShowTop,setDetailShowTop]=useState(false);
  const detailScrollRef=useRef<any>(null);
  const handleDetailScroll=useCallback((event:any)=>{const y=event?.nativeEvent?.contentOffset?.y??0;setDetailShowTop(y>420);},[]);
  const [studioReviews,setStudioReviews]=useState<any[]>([]);
  const [studioGalleryImages,setStudioGalleryImages]=useState<any[]>([]);
  const [failedGalleryImageIds,setFailedGalleryImageIds]=useState<string[]>([]);
  const [photoViewerUrl,setPhotoViewerUrl]=useState<string|null>(null);
  const [photoViewerImages,setPhotoViewerImages]=useState<string[]>([]);
  const [photoViewerIndex,setPhotoViewerIndex]=useState(0);
  const photoViewerImagesRef=useRef<string[]>([]);
  const photoViewerIndexRef=useRef(0);
  const photoViewerScale=useSharedValue(1);
  const photoViewerBaseScale=useSharedValue(1);
  const photoViewerPinch=useMemo(()=>Gesture.Pinch().onUpdate(event=>{photoViewerScale.value=Math.min(4,Math.max(1,photoViewerBaseScale.value*event.scale));}).onEnd(()=>{if(photoViewerScale.value<1.05){photoViewerScale.value=withSpring(1);photoViewerBaseScale.value=1;}else photoViewerBaseScale.value=photoViewerScale.value;}),[]);
  const photoViewerAnimatedStyle=useAnimatedStyle(()=>({transform:[{scale:photoViewerScale.value}]}));
  const changePhotoViewer=(direction:number)=>{
    const images=photoViewerImagesRef.current;
    const next=Math.max(0,Math.min(images.length-1,photoViewerIndexRef.current+direction));
    if(next===photoViewerIndexRef.current)return;
    photoViewerIndexRef.current=next;setPhotoViewerIndex(next);setPhotoViewerUrl(images[next]);
    photoViewerScale.value=1;photoViewerBaseScale.value=1;
  };
  const photoViewerSwipe=useMemo(()=>Gesture.Pan().activeOffsetX([-24,24]).failOffsetY([-28,28]).onEnd(event=>{
    if(Math.abs(event.translationX)>65)runOnJS(changePhotoViewer)(event.translationX<0?1:-1);
  }),[]);
  const photoViewerGesture=useMemo(()=>Gesture.Simultaneous(photoViewerPinch,photoViewerSwipe),[photoViewerPinch,photoViewerSwipe]);
  // 사진 크게 보기 (Figma 149:2677 ③④): 학원 사진은 전체를 넘겨 보고, 가격표·시간표 이미지는 그 묶음만 보여 준다.
  const [photoViewerLabel,setPhotoViewerLabel]=useState<string|null>(null);
  const [photoViewerHint,setPhotoViewerHint]=useState(false);
  const photoViewerStripRef=useRef<ScrollViewInstance|null>(null);
  const showPhotoViewerIndex=useCallback((next:number)=>{
    const images=photoViewerImagesRef.current;
    if(next<0||next>=images.length||next===photoViewerIndexRef.current)return;
    photoViewerIndexRef.current=next;setPhotoViewerIndex(next);setPhotoViewerUrl(images[next]);
    photoViewerScale.value=1;photoViewerBaseScale.value=1;
  },[photoViewerScale,photoViewerBaseScale]);
  const openPhotoViewer=useCallback((url:string,group?:string[],label?:string)=>{
    const images=group&&group.length?[...new Set(group)]:[...new Set(studioGalleryImages.filter(item=>item?.image_url&&!failedGalleryImageIds.includes(String(item.id))).map(item=>String(item.image_url)))];
    const list=images.includes(url)?images:[...images,url],initial=Math.max(0,list.indexOf(url));
    setPhotoViewerLabel(label||null);setPhotoViewerHint(true);
    photoViewerImagesRef.current=list;photoViewerIndexRef.current=initial;
    setPhotoViewerImages(list);setPhotoViewerIndex(initial);setPhotoViewerUrl(list[initial]||url);
    photoViewerScale.value=1;photoViewerBaseScale.value=1;
  },[studioGalleryImages,failedGalleryImageIds]);
  const closePhotoViewer=useCallback(()=>{setPhotoViewerUrl(null);setPhotoViewerLabel(null);setPhotoViewerImages([]);photoViewerImagesRef.current=[];photoViewerIndexRef.current=0;photoViewerScale.value=1;photoViewerBaseScale.value=1;},[]);
  const [studioGalleryLoading,setStudioGalleryLoading]=useState(false);
  const [reviewsLoading,setReviewsLoading]=useState(false);
  const [reviewsFailed,setReviewsFailed]=useState(false);
  const [reviewsRetry,setReviewsRetry]=useState(0);
  const [reviewRating,setReviewRating]=useState(5);
  const [reviewPros,setReviewPros]=useState("");
  const [reviewCons,setReviewCons]=useState("");
  const [reviewAgeGroup,setReviewAgeGroup]=useState<string|null>(null);
  const [reviewLevel,setReviewLevel]=useState<string|null>(null);
  const [reviewWeekdays,setReviewWeekdays]=useState<number[]>([]);
  const [reviewTimeBand,setReviewTimeBand]=useState<"오전"|"오후"|null>(null);
  const [reviewDuration,setReviewDuration]=useState<number|null>(null);
  const [reviewHandsOn,setReviewHandsOn]=useState<"자주 해요"|"가끔 해요"|"안 해요"|null>(null);
  const [reviewComposerOpen,setReviewComposerOpen]=useState(false);
  const [editingReviewId,setEditingReviewId]=useState<string|null>(null);
  const [reviewSubmitting,setReviewSubmitting]=useState(false);
  const [reviewUserId,setReviewUserId]=useState<string|null>(null);
  const [reviewReportTarget,setReviewReportTarget]=useState<string|null>(null);
  const [reviewVerified,setReviewVerified]=useState(false);
  const [mapProvider,setMapProvider]=useState<"google"|"kakao"|"naver"|null>(null);
  const [mapSettingsOpen,setMapSettingsOpen]=useState(false);
  const [pendingDirectionsStudio,setPendingDirectionsStudio]=useState<Studio|null>(null);
  const selectedStudioForGesture=useRef<Studio|null>(null);
  selectedStudioForGesture.current=selected;
  const openDetailAction=useRef<(studio:Studio)=>void>(()=>{});
  const openSelectedStudioFromCard=useCallback(()=>{const studio=selectedStudioForGesture.current;if(studio)openDetailAction.current(studio);},[]);
  const selectedCardGesture=useMemo(()=>Gesture.Pan()
    .activeOffsetY([-14,14])
    .failOffsetX([-12,12])
    .maxPointers(1)
    .onEnd(event=>{if(event.translationY < -45)runOnJS(openSelectedStudioFromCard)();}),[openSelectedStudioFromCard]);
  const detailSheetRef=useRef<BottomSheet|null>(null);
  useEffect(()=>{if(detailStudio)detailSheetRef.current?.snapToIndex(detailExpanded?1:0);},[detailStudio?.id]);
  useEffect(()=>{
    if(!detailStudio)return;
    const trace=detailTrace.current;
    if(!trace||trace.studioId!==detailStudio.id)return;
    console.info("[BalletmateDetailTrace]",{stage:"detail-state-committed",requestId:trace.requestId,studioId:trace.studioId,surface:trace.surface,elapsedMs:Date.now()-trace.startedAt,at:Date.now()});
    let secondFrame=0;
    const firstFrame=requestAnimationFrame(()=>{
      console.info("[BalletmateDetailTrace]",{stage:"detail-first-frame",requestId:trace.requestId,studioId:trace.studioId,surface:trace.surface,elapsedMs:Date.now()-trace.startedAt,at:Date.now()});
      secondFrame=requestAnimationFrame(()=>console.info("[BalletmateDetailTrace]",{stage:"detail-second-frame",requestId:trace.requestId,studioId:trace.studioId,surface:trace.surface,elapsedMs:Date.now()-trace.startedAt,at:Date.now()}));
    });
    return()=>{cancelAnimationFrame(firstFrame);if(secondFrame)cancelAnimationFrame(secondFrame);};
  },[detailStudio?.id]);
   useEffect(()=>{if(!reviewComposerOpen)return;if(view==="map"&&!detailOverCompare)listSheetRef.current?.expand();else detailSheetRef.current?.snapToIndex(1);},[reviewComposerOpen]);
  useEffect(()=>{setDetailShowTop(false);detailScrollRef.current?.scrollTo({y:0,animated:false});},[detailTab,detailStudio?.id]);
  useEffect(()=>{detailScrollRef.current?.scrollTo({y:0,animated:false});},[reviewComposerOpen]);
  useEffect(()=>{AsyncStorage.getItem("balletmate.mapProvider.v1").then(value=>{if(value==="google"||value==="kakao"||value==="naver")setMapProvider(value);}).catch(()=>{});
    // 설정 화면(app/settings.tsx)에서 바꾸면 바로 반영
    const sub=DeviceEventEmitter.addListener("balletmate:map-provider",(value:string)=>{if(value==="google"||value==="kakao"||value==="naver")setMapProvider(value);});
    return()=>sub.remove();},[]);
  const saveStudioReview=async()=>{
    const client=supabase;
    if(!client){Alert.alert("리뷰 등록 실패","서버 연결을 확인할 수 없습니다.");return;}
    setReviewSubmitting(true);
    try{
      const {data:{session}}=await client.auth.getSession();
      if(!session){Alert.alert("로그인 필요","리뷰 작성은 로그인 후 이용할 수 있습니다.",[{text:"취소",style:"cancel"},{text:"로그인",onPress:()=>router.push("/account")}]);return;}
      const {data:memberProfile,error:memberProfileError}=await client.from("user_profiles").select("display_name").eq("user_id",session.user.id).maybeSingle();
      if(memberProfileError)throw memberProfileError;
      if(!String(memberProfile?.display_name||"").trim()){Alert.alert("회원정보 등록 필요","리뷰를 작성하려면 회원정보 등록을 완료해 주세요.",[{text:"취소",style:"cancel"},{text:"등록하기",onPress:()=>router.push("/onboarding")}]);return;}
      const combinedReview=[reviewPros.trim()?"좋았던 점: "+reviewPros.trim():"",reviewCons.trim()?"아쉬웠던 점: "+reviewCons.trim():""].filter(Boolean).join("\n\n");
      if(combinedReview.length<5){Alert.alert("리뷰 내용 확인","좋았던 점 또는 아쉬웠던 점을 5자 이상 작성해 주세요.");return;}
      if(reviewPros.trim().length+reviewCons.trim().length>900){Alert.alert("리뷰 길이 확인","좋았던 점과 아쉬웠던 점을 합쳐 900자 이내로 작성해 주세요.");return;}
      if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(combinedReview)||/01[016789][ -]?[0-9]{3,4}[ -]?[0-9]{4}/.test(combinedReview)||/[0-9]{6}-?[1-4][0-9]{6}/.test(combinedReview)||/(^|[^가-힣])(시발|씨발|병신|개새끼|좆같|씹새|지랄|꺼져|죽어)([^가-힣]|$)/i.test(combinedReview)){Alert.alert("작성 내용 확인","전화번호·이메일 등 개인정보와 욕설·비방 표현은 작성할 수 없습니다.");return;}
      const studioId=detailStudio?.id;
      if(!studioId)throw new Error("리뷰를 등록할 학원 정보를 확인할 수 없습니다.");
      const isEditing=!!editingReviewId;
      const {error}=await client.from("studio_reviews").upsert({studio_id:studioId,user_id:session.user.id,rating:reviewRating,content:combinedReview,pros:reviewPros.trim(),cons:reviewCons.trim(),age_group:reviewAgeGroup,level:reviewLevel,weekdays:reviewWeekdays,time_band:reviewTimeBand,duration_minutes:reviewDuration,hands_on_frequency:reviewHandsOn,updated_at:new Date().toISOString()},{onConflict:"studio_id,user_id"});
      if(error)throw error;

      // 저장 성공과 목록 새로고침을 분리한다. 후속 조회 실패로 저장 실패를 표시하지 않는다.
      setReviewPros("");setReviewCons("");setReviewAgeGroup(null);setReviewLevel(null);setReviewWeekdays([]);setReviewTimeBand(null);setReviewDuration(null);setReviewHandsOn(null);
      setEditingReviewId(null);setReviewComposerOpen(false);
      Alert.alert(isEditing?"리뷰 수정 완료":"리뷰 등록 완료",isEditing?"리뷰가 수정되었습니다.":"학원 리뷰가 등록되었습니다.");

      try{
        const {data,error:loadError}=await client.from("studio_reviews").select("id,studio_id,user_id,rating,content,pros,cons,age_group,level,weekdays,time_band,duration_minutes,hands_on_frequency,created_at,updated_at").eq("studio_id",studioId).order("created_at",{ascending:false}).limit(100);
        if(loadError)throw loadError;
        let verifiedAtByUser=new Map<string,string>();
        const {data:verificationRows,error:verificationLoadError}=await client.rpc("list_studio_review_verification_badges",{p_studio_id:studioId});
        if(verificationLoadError)console.warn("Review verification refresh failed:",verificationLoadError.message);
        else verifiedAtByUser=new Map((verificationRows||[]).map((row:any)=>[String(row.user_id),row.verified_at]));
        const {data:blocks,error:blocksError}=await client.from("community_user_blocks").select("blocked_user_id").eq("blocker_id",session.user.id);
        if(blocksError)console.warn("Review block-list refresh failed:",blocksError.message);
        const blockedIds=(blocks||[]).map((row:any)=>String(row.blocked_user_id));
        setStudioReviews((data||[]).filter((row:any)=>!blockedIds.includes(String(row.user_id))).map((row:any)=>({...row,verified_at:verifiedAtByUser.get(String(row.user_id))||null})).sort((a:any,b:any)=>Number(!!b.verified_at)-Number(!!a.verified_at)));
      }catch(refreshError:any){console.warn("Review saved, but list refresh failed:",refreshError?.message||refreshError);}
    }catch(error:any){
      const detail=[error?.message,error?.code?("코드: "+error.code):null,error?.details].filter(Boolean).join("\n");
      Alert.alert("리뷰 등록 실패",getUserErrorMessage(error,detail||"잠시 후 다시 시도해 주세요."));
    }finally{setReviewSubmitting(false);}
  };
  const REVIEW_RULES_KEY="balletmate.studioReviewRules.v1";
  const openReviewComposer=async()=>{
    if(!detailStudio)return;
    const client=supabase;
    if(!client){Alert.alert("로그인 필요","리뷰 작성은 로그인 후 이용할 수 있습니다.");return;}
    const {data:{session}}=await client.auth.getSession();
    if(!session){Alert.alert("로그인 필요","리뷰 작성은 로그인 후 이용할 수 있습니다.",[{text:"취소",style:"cancel"},{text:"로그인",onPress:()=>router.push("/account")}]);return;}
    try{
      const accepted=await AsyncStorage.getItem(REVIEW_RULES_KEY);
      if(accepted==="1"){setReviewComposerOpen(true);return;}
      Alert.alert("리뷰 작성 안내","실제 수강 경험을 바탕으로 작성해 주세요.\n\n• 좋았던 점과 아쉬웠던 점을 구분해 주세요.\n• 전화번호·이메일·계좌번호 등 개인정보는 작성할 수 없습니다.\n• 욕설·비방·허위 정보·광고성 내용은 제한됩니다.\n• 신고된 리뷰는 관리자 검토 후 숨김 또는 복구될 수 있습니다.",[
        {text:"취소",style:"cancel"},
        {text:"확인하고 작성",onPress:()=>{void AsyncStorage.setItem(REVIEW_RULES_KEY,"1").then(()=>setReviewComposerOpen(true)).catch(()=>Alert.alert("안내 확인 실패","잠시 후 다시 시도해 주세요."));}}
      ]);
    }catch{Alert.alert("안내 확인 실패","리뷰 작성 안내를 불러오지 못했습니다.");}
  };
  const beginStudioReviewEdit=(item:any)=>{
    setEditingReviewId(String(item.id));setReviewRating(Math.max(1,Math.min(5,Number(item.rating)||5)));
    setReviewPros(String(item.pros||item.content||"").replace(/^좋았던 점:\s*/,""));setReviewCons(String(item.cons||"").replace(/^아쉬웠던 점:\s*/,""));
    setReviewAgeGroup(item.age_group||null);setReviewLevel(item.level||null);setReviewWeekdays(Array.isArray(item.weekdays)?item.weekdays.map(Number):[]);
    setReviewTimeBand(item.time_band==="오전"||item.time_band==="오후"?item.time_band:null);setReviewDuration(item.duration_minutes?Number(item.duration_minutes):null);
    setReviewHandsOn(item.hands_on_frequency||null);void openReviewComposer();
  };
  const cancelStudioReviewEdit=()=>{setEditingReviewId(null);setReviewRating(5);setReviewPros("");setReviewCons("");setReviewAgeGroup(null);setReviewLevel(null);setReviewWeekdays([]);setReviewTimeBand(null);setReviewDuration(null);setReviewHandsOn(null);setReviewComposerOpen(false);};
  const deleteStudioReview=(item:any)=>{
    const client=supabase;
    const ownerId=reviewUserId;
    const studioId=detailStudio?.id;
    if(!client||!ownerId||!studioId||String(item.user_id)!==ownerId)return;
    Alert.alert("리뷰 삭제","작성한 리뷰를 삭제할까요? 삭제 후 복구할 수 없습니다.",[
      {text:"취소",style:"cancel"},
      {text:"삭제",style:"destructive",onPress:async()=>{
        setReviewSubmitting(true);
        try{
          const {data:{session}}=await client.auth.getSession();
          if(!session||session.user.id!==ownerId)throw new Error("로그인 상태를 확인해 주세요.");
          const {data:deletedRows,error}=await client.from("studio_reviews").delete().eq("id",item.id).eq("studio_id",studioId).eq("user_id",session.user.id).select("id");
          if(error)throw error;
          if(!deletedRows||deletedRows.length!==1)throw new Error("DB에서 리뷰가 삭제되지 않았습니다. 리뷰 삭제 권한을 확인해 주세요.");
          setStudioReviews(rows=>rows.filter(row=>String(row.id)!==String(item.id)));
          if(editingReviewId===String(item.id))cancelStudioReviewEdit();
          Alert.alert("삭제 완료","리뷰가 삭제되었습니다.");
        }catch(error:any){Alert.alert("리뷰 삭제 실패",getUserErrorMessage(error,"리뷰를 삭제하지 못했습니다."));}
        finally{setReviewSubmitting(false);}
      }}
    ]);
  };
  const startStudioReviewSubmission=async()=>{
    const client=supabase;
    if(!client){Alert.alert("리뷰","서버 연결을 확인할 수 없습니다.");return;}
    try{
      const {data:{session}}=await client.auth.getSession();
      if(!session){Alert.alert("로그인 필요","리뷰 작성은 로그인 후 이용할 수 있습니다.",[{text:"취소",style:"cancel"},{text:"로그인",onPress:()=>router.push("/account")}]);return;}
      const {data:acceptance,error}=await client.from("service_terms_acceptances").select("terms_version").eq("user_id",session.user.id).eq("terms_version","2026-11-26-ads-1").maybeSingle();
      if(error)throw error;
      if(acceptance){await saveStudioReview();return;}
      Alert.alert("서비스 이용약관 동의","리뷰를 등록하거나 수정하려면 서비스 이용약관에 동의해야 합니다.",[
        {text:"취소",style:"cancel"},
        {text:"약관 보기",onPress:()=>router.push("/terms")},
        {text:"동의하고 리뷰 등록",onPress:async()=>{
          try{
            const {error:acceptError}=await client.from("service_terms_acceptances").insert({user_id:session.user.id,terms_version:"2026-11-26-ads-1"});
            if(acceptError&&acceptError.code!=="23505")throw acceptError;
            await saveStudioReview();
          }catch(error:any){const detail=[error?.message,error?.code?("코드: "+error.code):null].filter(Boolean).join("\n");Alert.alert("약관 동의 실패",getUserErrorMessage(error,detail||"약관 동의를 처리하지 못했습니다."));}
        }}
      ]);
    }catch(error:any){const detail=[error?.message,error?.code?("코드: "+error.code):null,error?.details].filter(Boolean).join("\n");Alert.alert("약관 확인 실패",getUserErrorMessage(error,detail||"서비스 이용약관 동의 정보를 확인할 수 없습니다."));}
  };

  useEffect(()=>{
    const client=supabase;
    const studioId=detailStudio?.id;
    if(!client||!studioId||(detailTab!=="notices"&&detailTab!=="home"))return;
    let active=true;
    studioOwnerNoticesOffset.current=0;
    studioOwnerNoticesLoadingRef.current=false;
    setStudioOwnerNotices([]);
    setStudioOwnerNoticesHasMore(false);
    setStudioOwnerNoticesLoading(true);
    void (async()=>{
      try{
        const {data,error}=await client.from("studio_owner_notices").select("id,title,body,created_at,created_by")
          .eq("studio_id",studioId).eq("is_active",true).order("created_at",{ascending:false}).range(0,9);
        if(error)throw error;
        if(active){
          const rows=data||[];
          const ids=[...new Set(rows.map((row:any)=>row.created_by).filter(Boolean))];
          const profiles=ids.length?await client.rpc("get_public_member_profiles",{p_user_ids:ids}):{data:[],error:null};
          const profileMap=new Map<string,any>((profiles.data||[]).map((profile:any)=>[profile.user_id,profile]));
          setStudioOwnerNotices(rows.map((row:any)=>({...row,author_display_name:profileMap.get(row.created_by)?.display_name||null,author_avatar_url:profileMap.get(row.created_by)?.avatar_url||null})));
          studioOwnerNoticesOffset.current=rows.length;
          setStudioOwnerNoticesHasMore(rows.length===10);
        }
      }catch{if(active){setStudioOwnerNotices([]);setStudioOwnerNoticesHasMore(false);}}
      finally{if(active)setStudioOwnerNoticesLoading(false);}
    })();
    return()=>{active=false;};
  },[detailStudio?.id,detailTab]);

  const loadMoreStudioOwnerNotices=async()=>{
    const client=supabase;
    const studioId=detailStudio?.id;
    if(!client||!studioId||detailTab!=="notices"||studioOwnerNoticesLoadingRef.current||!studioOwnerNoticesHasMore)return;
    studioOwnerNoticesLoadingRef.current=true;
    setStudioOwnerNoticesLoading(true);
    const from=studioOwnerNoticesOffset.current;
    try{
      const {data,error}=await client.from("studio_owner_notices").select("id,title,body,created_at,created_by")
        .eq("studio_id",studioId).eq("is_active",true).order("created_at",{ascending:false}).range(from,from+9);
      if(error)throw error;
      const rows=data||[];
      const ids=[...new Set(rows.map((row:any)=>row.created_by).filter(Boolean))];
      const profiles=ids.length?await client.rpc("get_public_member_profiles",{p_user_ids:ids}):{data:[],error:null};
      const profileMap=new Map<string,any>((profiles.data||[]).map((profile:any)=>[profile.user_id,profile]));
      setStudioOwnerNotices(current=>[...current,...rows.map((row:any)=>({...row,author_display_name:profileMap.get(row.created_by)?.display_name||null,author_avatar_url:profileMap.get(row.created_by)?.avatar_url||null}))]);
      studioOwnerNoticesOffset.current=from+rows.length;
      setStudioOwnerNoticesHasMore(rows.length===10);
    }catch(error){console.warn("Older studio notices could not be loaded:",error);}
    finally{studioOwnerNoticesLoadingRef.current=false;setStudioOwnerNoticesLoading(false);}
  };
  useEffect(()=>{if(compareResultOpen)void trackEvent("comparison_view");},[compareResultOpen]);
  useEffect(()=>{
    // Wait until Expo Router has mounted the root navigator before consuming URL actions.
    if(routeParams.openCompare==="1"&&rootNavigationState?.key){
      setCompareResultOpen(true);
      router.setParams({openCompare:undefined});
    }
  },[routeParams.openCompare,rootNavigationState?.key,router]);
  const [favoriteIds,setFavoriteIds]=useState<string[]>([]);
  const [favoriteStudios,setFavoriteStudios]=useState<Studio[]>([]);
  const [savedSort,setSavedSort]=useState<"distance"|"recent">("distance");
  const [favoritesReady,setFavoritesReady]=useState(false);
  const guestFavoritesRef=useRef<{ids:string[];studios:Studio[]}>({ids:[],studios:[]});
  const [compareIds,setCompareIds]=useState<string[]>([]);
  const compareIdsRef=useRef<string[]>([]);
  const compareRemovalLockRef=useRef(false);
  const studioCardTapRef=useRef<{id:string;timer:ReturnType<typeof setTimeout>|null}>({id:"",timer:null});
  useEffect(()=>()=>{if(studioCardTapRef.current.timer)clearTimeout(studioCardTapRef.current.timer);},[]);
  const [compareCache,setCompareCache]=useState<Studio[]>([]);
  const [compareReady,setCompareReady]=useState(false);
  const [compareClassData,setCompareClassData]=useState<Record<string,StudioClass[]>>({});
  const [compareCouponStates,setCompareCouponStates]=useState<Record<string,"available"|"none"|"unverified">>({});
  const [comparePriceData,setComparePriceData]=useState<Record<string,StudioPublicPrice[]>>({});
  const [compareScheduleData,setCompareScheduleData]=useState<Record<string,StudioPublicSchedule[]>>({});
  const [compareClassLoading,setCompareClassLoading]=useState(false);
  const [compareMaterialError,setCompareMaterialError]=useState<string|null>(null);
  const lastMapBackPress=useRef(0);
  useFocusEffect(useCallback(()=>{
    return()=>{setSearchFocused(false);Keyboard.dismiss();};
  },[]));
  useFocusEffect(useCallback(()=>{
    const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
      // Close transient UI before handling map-level back navigation.
      if(attendanceCodeOpen){setAttendanceCodeOpen(false);return true;}
      if(reportOpen){setReportOpen(false);return true;}
      if(reviewReportTarget){setReviewReportTarget(null);return true;}
      if(mapSettingsOpen){setMapSettingsOpen(false);setPendingDirectionsStudio(null);return true;}
      if(menuOpen){setMenuOpen(false);return true;}
      if(compareResultOpen){setCompareResultOpen(false);return true;}
      if(regionPickerOpen){if(expandedCity){setExpandedCity(null);return true;}if(expandedProvince){setExpandedProvince(null);return true;}setRegionPickerOpen(false);return true;}
      if(filterOpen){setFilterOpen(false);return true;}
      if(searchFocused){traceSearch("hardware-back-close-overlay");closeSearchOverlay();return true;}
      if(searchOverlayCardBackRef.current){traceSearch("hardware-back-restore-overlay");
        if(detailStudio){detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);setDetailTab("home");setDetailShowTop(false);}
        setSelected(null);
        // submitSearch already dismissed the keyboard before showing results.
        listSheetRef.current?.collapse();
        restoreSearchOverlay();
        return true;
      }
      if(detailStudio){detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);setDetailTab("home");setDetailShowTop(false);return true;}
      if(selected){setSelected(null);return true;}
      // 전체 높이의 시트는 검색바까지 덮으므로 먼저 시트를 내린다.
      if(mapListSheetCovering){listSheetRef.current?.collapse();return true;}
      if(view!=="map"){traceSearch("hardware-back-enter-map",{fromView:view});enterMap();return true;}
      if(Platform.OS==="android"){
        const now=Date.now();
        if(now-lastMapBackPress.current<2000){BackHandler.exitApp();return true;}
        lastMapBackPress.current=now;
        ToastAndroid.show("버튼을 한 번 더 누르면 종료됩니다",ToastAndroid.SHORT);
        return true;
      }
      return false;
    });
    return()=>subscription.remove();
  },[attendanceCodeOpen,reportOpen,reviewReportTarget,mapSettingsOpen,menuOpen,compareResultOpen,regionPickerOpen,expandedProvince,expandedCity,filterOpen,detailStudio,searchFocused,selected,view,enterMap,mapListSheetCovering]));
  useEffect(()=>{
    if(!compareResultOpen||compareIds.length<2){setCompareMaterialError(null);setCompareClassLoading(false);return;}
    let active=true;
    setCompareMaterialError(null);
    setCompareClassLoading(true);
    Promise.all(compareIds.map(async id=>{
      const [classes,prices,coupons]=await Promise.all([
        fetchClassesForStudio(id),fetchStudioPublicPrices(id),
        fetchCouponsForStudio(id).then(rows=>({status:rows.length?"available" as const:"none" as const})).catch(()=>({status:"unverified" as const}))
      ]);
      return [id,{classes,prices,couponStatus:coupons.status}] as const;
    })).then(entries=>{
      if(!active)return;
      const records=Object.fromEntries(entries);
      setCompareClassData(Object.fromEntries(Object.entries(records).map(([id,value])=>[id,value.classes])));
      setComparePriceData(Object.fromEntries(Object.entries(records).map(([id,value])=>[id,value.prices])));
      setCompareCouponStates(Object.fromEntries(Object.entries(records).map(([id,value])=>[id,value.couponStatus])));
      setCompareScheduleData({});
    }).catch(error=>{
      if(active){
        console.warn("Comparison materials unavailable:",error);
        setCompareMaterialError("가격표 또는 수업 정보를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 비교 창을 다시 열어 주세요.");
      }
    })
      .finally(()=>{if(active)setCompareClassLoading(false);});
    return()=>{active=false;};
  },[compareResultOpen,compareIds]);
  const [adult,setAdult]=useState(false);
  const [kids,setKids]=useState(false);
  const [coupon,setCoupon]=useState(false);
  const [eventOnly,setEventOnly]=useState(false);
  const [eventStudioIds,setEventStudioIds]=useState<Set<string>>(()=>new Set());
  const [detailEvents,setDetailEvents]=useState<StudioCoupon[]>([]);
  useEffect(()=>{
    // Loaded on open as well: map pins mark studios with a running event (promotion badge).
    // Re-fetched when the event filter is turned on so the filter uses fresh data.
    let active=true;
    fetchActiveEventStudioIds().then(ids=>{if(active)setEventStudioIds(ids);}).catch(error=>{console.warn("Event studios unavailable:",error?.message||error);});
    return()=>{active=false;};
  },[eventOnly]);
  const [level,setLevel]=useState<string|null>(null);
  const [dayFilters,setDayFilters]=useState<string[]>([]);
  const [timeFilter,setTimeFilter]=useState<string|null>(null);

  const [durationFilter,setDurationFilter]=useState<number|null>(null);
  const [classTypeFilter,setClassTypeFilter]=useState<string|null>(null);
  const [classTypeOptions,setClassTypeOptions]=useState<string[]>([]);
  const [classFilterIds,setClassFilterIds]=useState<string[]>([]);
  const [classFilterLoading,setClassFilterLoading]=useState(false);
  const [classFilterFailed,setClassFilterFailed]=useState(false);
  const [classFilterRetry,setClassFilterRetry]=useState(0);
  const [maxDistance,setMaxDistance]=useState<number|null>(null);
  const [locationLoading,setLocationLoading]=useState(false);
  const locationRequestId=useRef(0);
  const locationPermissionSyncId=useRef(0);
  const locationDisclosureAcceptedRef=useRef(false);
  const [locationDisclosureOpen,setLocationDisclosureOpen]=useState(false);
  const locationWarmupGeneration=useRef(0);
  const warmedLocationRef=useRef<Location.LocationObject|null>(null);
  const locationWarmupRef=useRef<Promise<Location.LocationObject|null>|null>(null);
  const startLocationWarmup=()=>{
    if(!locationWarmupRef.current){
      const generation=locationWarmupGeneration.current;
      let timeout:ReturnType<typeof setTimeout>|null=null;
      let task:Promise<Location.LocationObject|null>;      const positionRequest=Promise.race([
        Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced}),
        new Promise<Location.LocationObject>((_,reject)=>{
          timeout=setTimeout(()=>reject(new Error("Location request timed out")),12000);
        })
      ]);
      task=positionRequest
        .then(position=>{
          if(generation===locationWarmupGeneration.current)warmedLocationRef.current=position;
          return position;
        })
        .catch(error=>{console.warn("Location warm-up unavailable:",error);return null;})
        .finally(()=>{
          if(timeout)clearTimeout(timeout);
          if(locationWarmupRef.current===task)locationWarmupRef.current=null;
        });
      locationWarmupRef.current=task;
    }
    return locationWarmupRef.current;
  };
  const [locationGranted,setLocationGranted]=useState(false);
  const [currentLocation,setCurrentLocation]=useState<{latitude:number;longitude:number}|null>(null);
  const [searchedRegion,setSearchedRegion]=useState(INITIAL);
  const [areaLocked,setAreaLocked]=useState(false);
  useEffect(()=>{
    const client=supabase;
    const studioId=detailStudio?.id;
    if(!client||!studioId||(detailTab!=="photos"&&detailTab!=="home"))return;
    let active=true;
    setStudioGalleryImages([]);setFailedGalleryImageIds([]);setStudioGalleryLoading(true);
    client.from("studio_gallery_images").select("id,image_path,created_at").eq("studio_id",studioId).eq("is_active",true).order("created_at",{ascending:false}).limit(60).then(({data,error})=>{
      if(!active)return;
      if(error){console.warn("Studio gallery unavailable:",error.message);setStudioGalleryImages([]);}
      else {
        const representativePath=detailStudio?.representativeImagePath||null;
        const galleryRows=(data||[]).map((item:any)=>({...item,image_url:client.storage.from("studio-public-materials").getPublicUrl(item.image_path).data.publicUrl}));
        if(representativePath&&!galleryRows.some((item:any)=>item.image_path===representativePath)){
          const bucket=representativePath.includes("/gallery/")?"studio-public-materials":"studio-representative-images";
          galleryRows.unshift({id:"representative-"+representativePath,image_path:representativePath,created_at:null,image_url:client.storage.from(bucket).getPublicUrl(representativePath).data.publicUrl,is_representative:true});
        }
        setStudioGalleryImages(galleryRows.map((item:any)=>({...item,is_representative:item.image_path===representativePath||!!item.is_representative})));
      }
      setStudioGalleryLoading(false);
    });
    return()=>{active=false;};
  },[detailStudio?.id,detailStudio?.representativeImagePath,detailTab]);

  useEffect(()=>{
    const client=supabase;
    const studioId=detailStudio?.id;
    if(!client||!studioId||(detailTab!=="reviews"&&detailTab!=="home"&&detailTab!=="price"&&detailTab!=="schedule"))return;
    let active=true;
    setReviewVerified(false);
    setReviewsLoading(true);
    setReviewsFailed(false);
    (async()=>{
      try{
        const {data:authData}=await client.auth.getSession();
        const userId=authData.session?.user.id||null;
        if(active)setReviewUserId(userId);
        let blockedIds:string[]=[];
        if(userId){
          const {data:blocks,error:blockError}=await client.from("community_user_blocks").select("blocked_user_id").eq("blocker_id",userId);
          if(blockError)throw blockError;
          blockedIds=(blocks||[]).map((row:any)=>String(row.blocked_user_id));
        }else if(active)setReviewVerified(false);
        const {data,error}=await client.from("studio_reviews")
          .select("id,studio_id,user_id,rating,content,pros,cons,age_group,level,weekdays,time_band,duration_minutes,hands_on_frequency,created_at,updated_at")
          .eq("studio_id",studioId).order("created_at",{ascending:false}).limit(100);
        if(!active)return;
        if(error)throw error;
        const {data:verificationRows,error:verificationLoadError}=await client.rpc("list_studio_review_verification_badges",{p_studio_id:studioId});
        if(verificationLoadError)throw verificationLoadError;
        const verifiedAtByUser=new Map((verificationRows||[]).map((row:any)=>[String(row.user_id),row.verified_at]));
        if(active)setReviewVerified(!!verifiedAtByUser.get(String(userId||"")));
        const rows=(data||[]).filter((row:any)=>!blockedIds.includes(String(row.user_id))).map((row:any)=>({...row,verified_at:verifiedAtByUser.get(String(row.user_id))||null}));
        setStudioReviews(rows.sort((a:any,b:any)=>Number(!!b.verified_at)-Number(!!a.verified_at)));
        const mine=rows.find((row:any)=>row.user_id===userId);
        if(mine){setReviewRating(Number(mine.rating));}
        else{setReviewRating(5);}
      }catch(error){if(active){console.warn("Studio reviews unavailable:",error);setStudioReviews([]);setReviewsFailed(true);}}
      finally{if(active)setReviewsLoading(false);}
    })();
    return()=>{active=false;};
  },[detailStudio?.id,detailTab,reviewsRetry]);

  useEffect(()=>{
    if(!supabase)return;
    let active=true;
    supabase.from("classes").select("class_type").eq("is_active",true).not("class_type","is",null).limit(300)
      .then(({data,error})=>{
        if(!active||error)return;
        setClassTypeOptions([...new Set((data||[]).map((row:any)=>String(row.class_type||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ko")));
      });
    return()=>{active=false;};
  },[]);

  const hasClassLevelFilters=!!(adult||kids||classTypeFilter||level||dayFilters.length||timeFilter||durationFilter!==null);
  useEffect(()=>{
    if(!supabase||!hasClassLevelFilters){setClassFilterIds([]);setClassFilterLoading(false);setClassFilterFailed(false);return;}
    let active=true;
    const timer=setTimeout(()=>{
      setClassFilterLoading(true);
      setClassFilterFailed(false);
      searchStudiosByClassFilters({
        audiences:[adult?"adult":null,kids?"kids":null].filter((value):value is "adult"|"kids"=>value!==null),
        classType:classTypeFilter,level,weekdays:dayFilters.flatMap(label=>{const day=WEEKDAY_OPTIONS.find(option=>option.label===label);return day?[day.value]:[];}),
        timeOfDay:timeFilter as "오전"|"오후"|null,
        durationMinutes:durationFilter,
      }).then(ids=>{if(active)setClassFilterIds(ids);})
        .catch(error=>{if(active){setClassFilterIds([]);setClassFilterFailed(true);console.warn("Class filter search failed:",error);}})
        .finally(()=>{if(active)setClassFilterLoading(false);});
    },250);
    return()=>{active=false;clearTimeout(timer);};
  },[adult,kids,classTypeFilter,level,dayFilters,timeFilter,durationFilter,hasClassLevelFilters,classFilterRetry]);

  // Class-name keyword lookup runs only after explicit search submission.
  // Typing must stay local so each keystroke cannot trigger a database request.

  const deferredSearch=useDeferredValue(search);
  const mergedStudios=useMemo(()=>[...new Map([...studios,...directoryStudios,...globalSearchStudios].map(studio=>[studio.id,studio])).values()],[studios,directoryStudios,globalSearchStudios]);
  const searchableStudios=useMemo(()=>[...new Map([...studios,...directoryStudios].map(studio=>[studio.id,studio])).values()],[studios,directoryStudios]);
  const searchableStudioIndex=useMemo(()=>{
    const startedAt=Date.now();
    const index=searchableStudios.map(studio=>({
      studio,
      normalizedName:normalizeStudioSearchText(studio.name),
      normalizedLocation:normalizeStudioSearchText([studio.address,studio.area].filter(Boolean).join(" "))
    }));
    console.info("[BalletmateSearchTrace]",{stage:"search-index-build",rows:index.length,elapsedMs:Date.now()-startedAt,at:Date.now()});
    return index;
  },[searchableStudios]);
  const normalizedSearch=deferredSearch.trim().toLowerCase();
  const mapSearchFilter=committedSearch.trim().toLowerCase();
  const classSearchIdSet=useMemo(()=>new Set(classSearchIds),[classSearchIds]);
  const classFilterIdSet=useMemo(()=>new Set(classFilterIds),[classFilterIds]);
  const hasActiveMapFilters=!!(adult||kids||coupon||eventOnly||level||dayFilters.length>0||timeFilter||durationFilter!==null||classTypeFilter||maxDistance!==null);
  // A submitted text search already owns its exact, capped result set. Re-filtering
  // the entire 1,946-row directory here delayed the first visible result by ~2.1s.
  const useCommittedSearchResults=!!mapSearchFilter&&hasMapSearchRequested&&!hasActiveMapFilters
    &&!hasClassLevelFilters&&!areaLocked&&maxDistance===null;
  const results=useMemo(()=>{
    const startedAt=Date.now();
    if(useCommittedSearchResults){
      console.info("[BalletmateSearchTrace]",{stage:"result-list-filter-complete",sourceRows:searchMatches.length,resultRows:searchMatches.length,elapsedMs:Date.now()-startedAt,fastPath:true});
      return searchMatches;
    }
    const filtered=mergedStudios.filter(s=>{
    if(mapSearchFilter && !studioMatchesSearchText(mapSearchFilter,s) && !classSearchIdSet.has(s.id)) return false;
    if((adult||kids)&&!((adult&&s.adult)||(kids&&s.kids)))return false;
    if(coupon&&!s.coupon)return false;
    if(eventOnly&&!eventStudioIds.has(s.id))return false;
    if(hasClassLevelFilters&&!classFilterIdSet.has(s.id))return false;
    if(level&&!s.level.includes(level))return false;

    if(durationFilter!==null&&!(s.classDurations?.length?s.classDurations.includes(durationFilter):s.duration===durationFilter))return false;
    if(maxDistance!==null&&(!Number.isFinite(s.lat)||!Number.isFinite(s.lng)||distanceKm(region.latitude,region.longitude,s.lat,s.lng)>maxDistance))return false;
    if(areaLocked){
      if(!Number.isFinite(s.lat)||!Number.isFinite(s.lng))return false;
      const latSpan=searchedRegion.latitudeDelta/2;
      const lngSpan=searchedRegion.longitudeDelta/2;
      if(Math.abs(s.lat-searchedRegion.latitude)>latSpan||Math.abs(s.lng-searchedRegion.longitude)>lngSpan)return false;
    }
    return true;
    });
    console.info("[BalletmateSearchTrace]",{stage:"result-list-filter-complete",sourceRows:mergedStudios.length,resultRows:filtered.length,elapsedMs:Date.now()-startedAt,areaLocked,hasClassLevelFilters});
    return filtered;
  },[mergedStudios,mapSearchFilter,classSearchIdSet,searchMatches,hasMapSearchRequested,useCommittedSearchResults,adult,kids,coupon,eventOnly,eventStudioIds,level,dayFilters,timeFilter,durationFilter,hasClassLevelFilters,classFilterIdSet,maxDistance,areaLocked,searchedRegion,region]);
  const mapMarkers=useMemo(()=>{
    const startedAt=Date.now();
    // Active filters take precedence over previously committed search pins.
    const markerSource=hasActiveMapFilters?results:(!areaLocked&&searchMatches.length?searchMatches:results);
    const visible=new Map((hasMapSearchRequested?markerSource:[]).map(studio=>[studio.id,studio]));
    if(selected&&(!hasActiveMapFilters||results.some(studio=>studio.id===selected.id)))visible.set(selected.id,selected);
    // Keep the complete result set in the list, but bound WebView marker updates.
    // Large viewport searches can contain hundreds of records; serializing every pin
    // on each map update blocks gestures and makes the next overlay search feel frozen.
    const markers=[...visible.values()].filter(studio=>!studio.isKakaoLiveSearch&&Number.isFinite(studio.lat)&&Number.isFinite(studio.lng)&&Math.abs(studio.lat)<=90&&Math.abs(studio.lng)<=180).slice(0,120)
      .map(studio=>({id:studio.id,name:studio.name,area:studio.area,latitude:studio.lat,longitude:studio.lng,saved:favoriteIds.includes(studio.id),promotion:studio.coupon||eventStudioIds.has(studio.id)}));
    console.info("[BalletmateSearchTrace]",{stage:"map-marker-build-complete",sourceRows:visible.size,markerCount:markers.length,elapsedMs:Date.now()-startedAt});
    return markers;
  },[results,searchMatches,areaLocked,selected,hasMapSearchRequested,hasActiveMapFilters,favoriteIds,eventStudioIds]);
  const searchedStudioIds=useMemo(()=>hasActiveMapFilters?[]:searchMatches.map(item=>item.id),[searchMatches,hasActiveMapFilters]);
  const handleMapRegionChange=useCallback((next:Region,source:"programmatic"|"user"="user")=>{
    traceSearch(source==="programmatic"?"map-region-change-complete":"map-user-region-change-complete",{source});
    setRegion(next);
    if(source==="programmatic")return;
    setMapGesturePending(false);
    areaSearchRequestId.current++;searchSubmitRequestId.current++;setSearchSubmitting(false);setAreaSearchSubmitting(false);setMapMoved(true);
    // Move the sheet only after the map gesture ends, avoiding competition for the active touch.
    if(!detailStudio)listSheetRef.current?.collapse();
    // If the user moves the map while a bounds request is pending, invalidate its
    // loading lock too; otherwise the area-search button remains disabled forever.
    if(areaSearchLoadingRef.current){
      areaSearchLoadingRef.current=false;
      setAreaSearchSubmitting(false);
      setBackendState(current=>current==="loading"?"empty":current);
    }
  },[detailStudio]);
  // Pans (no zoom change, no new search) so the studio sits in the middle of the map area the studio sheet leaves visible.
  const centerStudioAboveSheet=useCallback((studio:Studio)=>{
    // The studio card rests at the sheet's middle snap point (50% of the map area), so centre it in the top half.
    const shift=mapWrapHeight>0?region.latitudeDelta*0.25:0;
    map.current?.panTo(studio.lat-shift,studio.lng);
  },[mapWrapHeight,region.latitudeDelta]);
  const handleMapMarkerPress=useCallback((id:string)=>{
    const studio=results.find(item=>item.id===id)||globalSearchStudios.find(item=>item.id===id);
    if(!studio)return;
    if(studio.isKakaoLiveSearch){
      if(studio.sourceUrl)void Linking.openURL(studio.sourceUrl).catch(()=>Alert.alert("카카오맵 연결","장소 페이지를 열 수 없습니다."));
      return;
    }
    // The list sheet switches straight to this studio's detail (same sheet, list hidden).
    setSelected(studio);
    centerStudioAboveSheet(studio);
    openDetailRef.current?.(studio);
  },[results,globalSearchStudios,centerStudioAboveSheet]);
  const allListAreas=useMemo(()=>[...new Set([...directoryAreas,...studios.map(studio=>studio.area)].filter(area=>area&&area!=="지역 정보 없음").map(canonicalArea))].sort((a,b)=>a.localeCompare(b,"ko")),[directoryAreas,studios]);
  const directoryLoadRequestId=useRef(0);
  const directoryLoadedRef=useRef(false);
  const loadAcademyDirectory=useCallback(async():Promise<Studio[]>=>{
    const requestId=++directoryLoadRequestId.current;
    const loadStartedAt=Date.now();
    console.info("[BalletmateSearchTrace]",{stage:"directory-load-start",requestId,at:loadStartedAt});
    setBackendState("loading");
    try{
      const fetchStartedAt=Date.now();
      const rows=await fetchStudios();
      console.info("[BalletmateSearchTrace]",{stage:"directory-fetch-consumed",requestId,rows:rows.length,elapsedMs:Date.now()-fetchStartedAt});
      if(requestId!==directoryLoadRequestId.current){console.info("[BalletmateSearchTrace]",{stage:"directory-load-stale",requestId});return [];}
      const mapStartedAt=Date.now();
      const mapped=rows.map(mapStudioRecord);
      console.info("[BalletmateSearchTrace]",{stage:"directory-record-mapping-complete",requestId,rows:mapped.length,elapsedMs:Date.now()-mapStartedAt,totalElapsedMs:Date.now()-loadStartedAt});
      directoryLoadedRef.current=true;
      setDirectoryAreas([...new Set(rows.map(row=>row.district||"").filter(Boolean))]);
      setDirectoryStudios(mapped);
      setBackendState(mapped.length?"connected":"empty");
      DeviceEventEmitter.emit("balletmate:academy-directory-ready");
      return mapped;
    }catch(error){
      if(requestId!==directoryLoadRequestId.current)return [];
      directoryLoadedRef.current=false;
      setBackendState("error");
      setBackendErrorMessage(getStudioLoadErrorMessage(error));
      DeviceEventEmitter.emit("balletmate:academy-directory-ready");
      return [];
    }
  },[]);
  // Search uses the server result set first; full directory data is loaded on demand.
  useEffect(()=>()=>{directoryLoadRequestId.current+=1;},[]);
  // Warm the complete local academy index while the map is first shown.
  // Search/autocomplete must not wait for the user to visit the list screen.
  // The directory loader coalesces through the shared studios cache and runs only once.
  useEffect(()=>{
    if((view==="map"||view==="list")&&!directoryLoadedRef.current&&backendState!=="loading"&&backendState!=="error"){
      void loadAcademyDirectory();
    }
  },[view,backendState,loadAcademyDirectory]);
  const listDistricts=useMemo(()=>allListAreas.filter(area=>{const parsed=parseArea(area);return PROVINCES.includes(parsed.province)&&(regionProvince==="전체"||parsed.province===regionProvince)&&(regionCity==="전체"||parsed.city===regionCity);}),[allListAreas,regionProvince,regionCity]);
  const regionGroups=useMemo(()=>{
    const groups:{province:string;cities:{city:string;areas:string[]}[]}[]=[];
    const byProvince=new Map<string,{province:string;cities:{city:string;areas:string[]}[]}>();
    for(const area of listDistricts){
      const parsed=parseArea(area);
      let provinceGroup=byProvince.get(parsed.province);
      if(!provinceGroup){provinceGroup={province:parsed.province,cities:[]};byProvince.set(parsed.province,provinceGroup);groups.push(provinceGroup);}
      const cityGroup=provinceGroup.cities.find(item=>item.city===parsed.city);
      if(cityGroup)cityGroup.areas.push(area);
      else provinceGroup.cities.push({city:parsed.city,areas:[area]});
    }
    const provinceOrder=PROVINCES;
    groups.sort((a,b)=>provinceOrder.indexOf(a.province)-provinceOrder.indexOf(b.province));
    for(const group of groups)group.cities.sort((a,b)=>a.city.localeCompare(b.city,"ko"));
    return groups;
  },[listDistricts]);
  const handleRegionPickerBack=()=>{
    if(expandedCity){
      if(expandedCity==="__districts__"){
        setExpandedCity(null);setExpandedProvince(null);setRegionProvince("전체");setRegionCity("전체");
      }else{setExpandedCity(null);setRegionCity("전체");}
      return;
    }
    if(expandedProvince){setExpandedProvince(null);setRegionProvince("전체");setRegionCity("전체");return;}
    setRegionPickerOpen(false);
  };
  // Only the list screen shows these rows. Filtering all 1,946 rows while the map is showing
  // froze the JS thread ~1.8s before a search result's detail opened and again when search closed.
  const directoryResults=useMemo(()=>view!=="list"?[]:[...new Map([...directoryStudios,...globalSearchStudios].map(studio=>[studio.id,studio])).values()].filter(s=>{
    if(normalizedSearch&&!studioMatchesSearchText(normalizedSearch,s)&&!classSearchIdSet.has(s.id))return false;
    if((adult||kids)&&!((adult&&s.adult)||(kids&&s.kids)))return false;
    if(coupon&&!s.coupon)return false;
    if(eventOnly&&!eventStudioIds.has(s.id))return false;
    if(hasClassLevelFilters&&!classFilterIdSet.has(s.id))return false;
    if(level&&!s.level.includes(level))return false;
    if(durationFilter!==null&&!(s.classDurations?.length?s.classDurations.includes(durationFilter):s.duration===durationFilter))return false;
    if(maxDistance!==null&&distanceKm(region.latitude,region.longitude,s.lat,s.lng)>maxDistance)return false;
    return true;
  }),[view,directoryStudios,globalSearchStudios,normalizedSearch,classSearchIdSet,adult,kids,coupon,eventOnly,eventStudioIds,hasClassLevelFilters,classFilterIdSet,level,dayFilters,timeFilter,durationFilter,maxDistance,region]);
  const listRows=useMemo(()=>{
    const rows=view==="favorites"?favoriteStudios:directoryResults.filter(studio=>selectedListRegion!=="전체"?canonicalArea(studio.area)===selectedListRegion:(regionProvince==="전체"||parseArea(studio.area).province===regionProvince)&&(regionCity==="전체"||parseArea(studio.area).city===regionCity));
    return [...rows].sort((a,b)=>distanceKm(region.latitude,region.longitude,a.lat,a.lng)-distanceKm(region.latitude,region.longitude,b.lat,b.lng));
   },[view,favoriteStudios,directoryResults,region,selectedListRegion,regionProvince,regionCity]);
   // 저장 화면: 가까운 순(내 위치, 없으면 지도 가운데) / 최근 저장 순(favoriteIds 뒤쪽이 최근)
   const savedRows=useMemo(()=>{
    const origin=locationGranted&&currentLocation?currentLocation:{latitude:region.latitude,longitude:region.longitude};
    const order=new Map(favoriteIds.map((id,index)=>[id,index]));
    const rows=favoriteStudios.map(studio=>({studio,km:Number.isFinite(studio.lat)&&Number.isFinite(studio.lng)?rowDistanceKm(origin.latitude,origin.longitude,studio.lat,studio.lng):null}));
    return savedSort==="recent"?rows.sort((a,b)=>(order.get(b.studio.id)??-1)-(order.get(a.studio.id)??-1)):rows.sort((a,b)=>(a.km??Infinity)-(b.km??Infinity));
   },[favoriteStudios,favoriteIds,savedSort,locationGranted,currentLocation,region.latitude,region.longitude]);
   const visibleListRows=useMemo(()=>listRows.slice(0,visibleListCount),[listRows,visibleListCount]);
   useEffect(()=>{setVisibleListCount(25);},[view,selectedListRegion,regionProvince,regionCity,search,adult,kids,coupon,eventOnly,hasClassLevelFilters,level,dayFilters,timeFilter,durationFilter,maxDistance]);
   const loadMoreListRows=useCallback(()=>{setVisibleListCount(current=>Math.min(current+25,listRows.length));},[listRows.length]);
  useEffect(()=>{
    if(view!=="list"||!supabase)return;
    let active=true;setRankLoading(true);
    Promise.all([
      supabase.rpc("get_studio_popular_views_rank",{p_region:selectedListRegion}),
      supabase.rpc("get_studio_favorite_rank",{p_region:selectedListRegion})
    ]).then(([viewsRes,favoritesRes])=>{
      if(!active)return;
      setPopularViewRank(viewsRes.error?[]:(viewsRes.data||[]).filter((r:any)=>selectedListRegion!=="전체"||((regionProvince==="전체"||parseArea(directoryStudios.find(studio=>studio.id===r.studio_id)?.area||"").province===regionProvince)&&(regionCity==="전체"||parseArea(directoryStudios.find(studio=>studio.id===r.studio_id)?.area||"").city===regionCity))));
      setFavoriteRank(favoritesRes.error?[]:(favoritesRes.data||[]).filter((r:any)=>selectedListRegion!=="전체"?canonicalArea(directoryStudios.find(studio=>studio.id===r.studio_id)?.area||"")===selectedListRegion:((regionProvince==="전체"||parseArea(directoryStudios.find(studio=>studio.id===r.studio_id)?.area||"").province===regionProvince)&&(regionCity==="전체"||parseArea(directoryStudios.find(studio=>studio.id===r.studio_id)?.area||"").city===regionCity))));
    }).finally(()=>{if(active)setRankLoading(false);});
    return()=>{active=false;};
  },[view,selectedListRegion,regionProvince,regionCity,studios,directoryStudios]);
  const rankItems=rankMode==="views"?popularViewRank.filter((r:any)=>Number(r.view_count)>10):favoriteRank;
  const REGIONAL_SEARCH:Record<string,{latitude:number;longitude:number}> = {
    "화곡":{latitude:37.5416,longitude:126.8466},"화곡동":{latitude:37.5416,longitude:126.8466},"화곡역":{latitude:37.5423,longitude:126.8403},
    "까치산":{latitude:37.5317,longitude:126.8489},"까치산역":{latitude:37.5317,longitude:126.8489},
    "천호":{latitude:37.5386,longitude:127.1238},"천호동":{latitude:37.5386,longitude:127.1238},"천호역":{latitude:37.5386,longitude:127.1238},
    "미아사거리":{latitude:37.6131,longitude:127.0300},"미아사거리역":{latitude:37.6131,longitude:127.0300},
    "강서구":{latitude:37.5509,longitude:126.8495},"양천구":{latitude:37.5169,longitude:126.8664},"목동":{latitude:37.5260,longitude:126.8750},
    "마곡":{latitude:37.5600,longitude:126.8265},"발산":{latitude:37.5580,longitude:126.8370},"등촌":{latitude:37.5507,longitude:126.8640},
    "송파":{latitude:37.5145,longitude:127.1059},"잠실":{latitude:37.5133,longitude:127.1000},"강남":{latitude:37.4979,longitude:127.0276},
    "홍대":{latitude:37.5563,longitude:126.9236},"합정":{latitude:37.5495,longitude:126.9137},"신촌":{latitude:37.5551,longitude:126.9368},
    "은평구":{latitude:37.6027,longitude:126.9291},"종로":{latitude:37.5729,longitude:126.9794},"광화문":{latitude:37.5720,longitude:126.9769},
    "성수":{latitude:37.5446,longitude:127.0557},"건대":{latitude:37.5404,longitude:127.0692},"왕십리":{latitude:37.5614,longitude:127.0370},
    "백석":{latitude:37.6584,longitude:126.7932},"백석동":{latitude:37.6584,longitude:126.7932},"백석역":{latitude:37.6584,longitude:126.7932},
    "월롱":{latitude:37.7964,longitude:126.7928},"월롱면":{latitude:37.7964,longitude:126.7928},"월롱역":{latitude:37.7964,longitude:126.7928},
    "파주":{latitude:37.7599,longitude:126.7800},"운정":{latitude:37.7250,longitude:126.7550},"금촌":{latitude:37.7667,longitude:126.7745},
    "일산":{latitude:37.6584,longitude:126.7900},"정발산":{latitude:37.6740,longitude:126.7730},"주엽":{latitude:37.6700,longitude:126.7610},"대화":{latitude:37.6760,longitude:126.7470},
    "분당":{latitude:37.3780,longitude:127.1130},"판교":{latitude:37.3948,longitude:127.1112},"수원":{latitude:37.2636,longitude:127.0286},"용인":{latitude:37.2411,longitude:127.1776},
    "평택":{latitude:36.9920,longitude:127.1128},"안성":{latitude:37.0080,longitude:127.2798},"오산":{latitude:37.1499,longitude:127.0775},"화성":{latitude:37.1995,longitude:126.8310},
    "인천":{latitude:37.4563,longitude:126.7052},"부천":{latitude:37.5034,longitude:126.7660},"김포":{latitude:37.6153,longitude:126.7156},"구리":{latitude:37.5943,longitude:127.1295},"남양주":{latitude:37.6360,longitude:127.2165},
    "춘천":{latitude:37.8813,longitude:127.7298},"강릉":{latitude:37.7519,longitude:128.8761},"대전":{latitude:36.3504,longitude:127.3845},"세종":{latitude:36.4800,longitude:127.2890},"청주":{latitude:36.6424,longitude:127.4890},
    "천안":{latitude:36.8151,longitude:127.1139},"아산":{latitude:36.7898,longitude:127.0017},"전주":{latitude:35.8242,longitude:127.1480},"광주":{latitude:35.1595,longitude:126.8526},"대구":{latitude:35.8714,longitude:128.6014},
    "부산":{latitude:35.1796,longitude:129.0756},"울산":{latitude:35.5384,longitude:129.3114},"창원":{latitude:35.2281,longitude:128.6811},"제주":{latitude:33.4996,longitude:126.5312}
  };
  const loadRecentSearches=useCallback(async()=>{
    try{
      const current=await AsyncStorage.getItem(RECENT_SEARCH_KEY);
      const legacy=current===null?await AsyncStorage.getItem("recent_searches"):null;
      const parsed=JSON.parse(current??legacy??"[]");
      const values=Array.isArray(parsed)?parsed.filter((item:any)=>typeof item==="string"&&item.trim()).map((item:string)=>item.trim().replace(/\s+/g," ").normalize("NFC")):[];
      const seen=new Set<string>();
      const unique=values.filter((item:string)=>{
        const key=item.toLocaleLowerCase("ko-KR");
        if(seen.has(key))return false;
        seen.add(key);
        return true;
      }).slice(0,MAX_RECENT);
      setRecentSearches(unique);
      if(current===null||JSON.stringify(values)!==JSON.stringify(unique)){
        await AsyncStorage.setItem(RECENT_SEARCH_KEY,JSON.stringify(unique));
      }
    }catch{setRecentSearches([]);}
  },[]);
  // Load history before the first tap so opening the search overlay does no disk I/O.
  useEffect(()=>{void loadRecentSearches();},[loadRecentSearches]);
  const saveRecentSearch=useCallback(async(keyword:string)=>{
    const normalized=keyword.trim().replace(/\s+/g," ").normalize("NFC");
    if(!normalized)return;
    let parsed:any[]=[];
    try{
      const prev=await AsyncStorage.getItem(RECENT_SEARCH_KEY);
      const value=JSON.parse(prev||"[]");
      parsed=Array.isArray(value)?value:[];
    }catch{}
    const key=normalized.toLocaleLowerCase("ko-KR");
    const values=parsed.filter((item:any)=>typeof item==="string"&&item.trim());
    const next=[normalized,...values.filter((item:string)=>item.trim().replace(/\s+/g," ").normalize("NFC").toLocaleLowerCase("ko-KR")!==key)].slice(0,MAX_RECENT);
    await AsyncStorage.setItem(RECENT_SEARCH_KEY,JSON.stringify(next));
    setRecentSearches(next);
  },[]);
  const deleteRecentSearch=async(keyword:string)=>{
    const next=recentSearches.filter(item=>item!==keyword);
    setRecentSearches(next);
    await AsyncStorage.setItem(RECENT_SEARCH_KEY,JSON.stringify(next)).catch(()=>{});
  };
  const clearAllRecent=()=>{
    Alert.alert("최근 검색어 전체 삭제","저장된 검색어를 모두 삭제할까요?",[
      {text:"취소",style:"cancel"},
      {text:"전체 삭제",style:"destructive",onPress:()=>{
        setRecentSearches([]);
        void AsyncStorage.removeItem(RECENT_SEARCH_KEY);
        void AsyncStorage.removeItem("recent_searches");
      }}
    ]);
  };
  const openSearchOverlay=()=>{
    searchOverlayTransitionStartedAtRef.current=Date.now();
    searchOverlayOpenRef.current=true;
    traceSearch("overlay-open",{view,searchHasText:!!search.trim(),activeRequest:searchSubmitRequestId.current});
    searchInputValueRef.current=search;
    setSearchHasText(!!search.trim());
    setSearchFocused(true);
  };
  const closeSearchOverlay=useCallback(()=>{
    searchOverlayTransitionStartedAtRef.current=Date.now();
    traceSearch("overlay-close",{activeRequest:searchSubmitRequestId.current});
    searchOverlayOpenRef.current=false;
    // Invalidate pending work immediately, but let the native Modal disappear
    // before clearing map/result state. Clearing all map arrays in the same
    // React commit can stall the back transition on lower-end devices.
    const closeRequestId=++searchSubmitRequestId.current;
    areaSearchRequestId.current++;
    areaSearchLoadingRef.current=false;
    searchOverlayCardBackRef.current=false;
    setSearchFocused(false);
    // Clear the query in the same commit that hides the modal, so the map never shows the old text.
    setSearch("");
    searchInputValueRef.current="";
    setSearchHasText(false);
    Keyboard.dismiss();
    // Reset the heavier map/result state on the next frame, after the modal is gone.
    // Keep the supplemental directory rows cached: clearing them forces the large
    // merged directory and list selectors to recompute on the back-navigation frame.
    requestAnimationFrame(()=>{
      if(searchOverlayOpenRef.current||searchSubmitRequestId.current!==closeRequestId)return;
      const cleanupStartedAt=Date.now();
      traceSearch("overlay-close-cleanup-start");
      setSearchSubmitting(false);
      setClassSearchLoading(false);
      setAreaSearchSubmitting(false);
      setCommittedSearch("");
      setSearchMatches([]);
      setClassSearchIds([]);
      setGlobalSearchStudios([]);
      setHasMapSearchRequested(false);
      setAreaLocked(false);
      setMapMoved(false);
      setMapGesturePending(false);
      requestAnimationFrame(()=>traceSearch("overlay-close-cleanup-committed",{cleanupMs:Date.now()-cleanupStartedAt}));
    });
  },[]);
  const restoreSearchOverlay=()=>{
    if(!searchOverlayCardBackRef.current)return;
    searchOverlayTransitionStartedAtRef.current=Date.now();
    searchOverlayCardBackRef.current=false;
    // Restore the same mounted search modal and query without focusing the input.
    // The next Android back press therefore closes the modal, not just the keyboard.
    setSearchFocused(true);
  };
  const closeRegionSearch=()=>{
    setRegionSearchOpen(false);
    restoreSearchOverlay();
  };
  const submitSearch=async(queryOverride?:string)=>{
    const openedFromSearchOverlay=searchFocused||searchOverlayCardBackRef.current;
    if(openedFromSearchOverlay)searchOverlayCardBackRef.current=true;
    const requestId=++searchSubmitRequestId.current;
    // A new text search supersedes any in-flight viewport scan. They must never
    // compete to update the same result arrays or keep each other in a loading state.
    areaSearchRequestId.current++;
    if(areaSearchLoadingRef.current){areaSearchLoadingRef.current=false;setAreaSearchSubmitting(false);}
    const searchStartedAt=Date.now();
    searchTraceRef.current={requestId,startedAt:searchStartedAt};
    const logSearchTiming=(stage:string,detail:Record<string,unknown>={})=>console.info("[BalletmateSearchTrace]",{requestId,stage,elapsedMs:Date.now()-searchStartedAt,at:Date.now(),...detail});
    logSearchTiming("submit-start",{queryLength:(queryOverride??searchInputValueRef.current??search).length,openedFromSearchOverlay,view,overlayOpen:searchOverlayOpenRef.current});
    setSearchSubmitting(true);
    Keyboard.dismiss();
    logSearchTiming("keyboard-dismiss-requested");
    // Remove the previous query's visible result sheet immediately. A new query
    // must never leave stale map results visible while its remote lookup runs.
    listSheetRef.current?.collapse();
    logSearchTiming("previous-result-sheet-collapse-requested",{hasSheetRef:!!listSheetRef.current});
    // Close the input sheet before async search work; results use their own modal.
    setSearchFocused(false);
    searchOverlayOpenRef.current=false;
    logSearchTiming("overlay-dismissed-for-submit");
    const query=(queryOverride??searchInputValueRef.current??search).trim();
    setCommittedSearch(query);
    searchInputValueRef.current=query;
    setSearch(query);
    setSearchHasText(!!query);
    // A new query must never inherit the previous query's selected academy/results.
    setSelected(null);
    setGlobalSearchStudios([]);
    setSearchMatches([]);
    setClassSearchIds([]);
    setHasMapSearchRequested(false);
    if(!query){logSearchTiming("submit-empty");setAreaLocked(false);setSearchSubmitting(false);if(!searchOverlayOpenRef.current)setSearchFocused(false);return;}
    logSearchTiming("query-committed",{queryLength:query.length});
    void trackEvent("academy_search_submit",{query_length:Math.min(query.length,100)});
    void saveRecentSearch(query).catch(error=>console.warn("Recent search save failed:",error));

    // Start local matching and owned-data lookups in the same turn; keyboard
    // dismissal and the map transition must not add an artificial frame delay.
    if(requestId!==searchSubmitRequestId.current)return;
    const q=query.toLowerCase();
    const regionKey=Object.keys(REGIONAL_SEARCH).sort((a,b)=>b.length-a.length).find(key=>q.includes(key));
    let searchIndex=searchableStudioIndex;
    // Text search is independent from the full-directory viewport scan.
    // Never start or await another full fetch here: use the ready local index
    // when available and otherwise query the compact server search immediately.
    const localSearchStartedAt=Date.now();
    logSearchTiming("local-index-start",{indexCount:searchIndex.length});
    const localMatches=findSearchIndexMatches(query,searchIndex,10,true).map(entry=>entry.studio);
    logSearchTiming("local-index-complete",{count:localMatches.length,indexCount:searchIndex.length,elapsedMs:Date.now()-localSearchStartedAt});
    // Resolve region names only from academy addresses/coordinates already stored on-device.
    // This intentionally avoids geocoding and any map remount or SDK reinitialization.
    const regionQuery=(query.trim().split(/\s+/).pop()||query).toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_/-]/g,"");
    // Known named areas already have a direct coordinate target below.
    // Only scan academy addresses for an administrative suffix when no academy
    // name/location matched; otherwise brand names ending in "리" trigger a
    // pointless full-directory scan (e.g. "발레블리").
    const shouldSearchRegion=!regionKey&&!localMatches.length&&/(구|군|동|읍|면|리)$/.test(regionQuery);
    const regionSource=shouldSearchRegion?[...new Map([...studios,...directoryStudios,...globalSearchStudios]
      .filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)&&Math.abs(item.lat)<=90&&Math.abs(item.lng)<=180)
      .map(item=>[item.id,item])).values()]:[];
    const regionGroups=new Map<string,{label:string;studios:Studio[]}>();
    if(shouldSearchRegion&&regionQuery.length>=2){
      logSearchTiming("region-scan-start",{sourceCount:regionSource.length,regionQuery});
      for(const item of regionSource){
        const address=String(item.address||item.area||"").replace(/,/g," ").split(/\s+/).filter(Boolean);
        const matchedIndex=address.findIndex(token=>token.toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_/-]/g,"").includes(regionQuery));
        if(matchedIndex<0)continue;
        const matchedToken=address[matchedIndex];
        const isDistrict=/(구|군)$/.test(matchedToken);
        const isNeighborhood=/(동|읍|면|리)$/.test(matchedToken);
        if(!isDistrict&&!isNeighborhood)continue;
        const prefix=address.slice(0,matchedIndex+1);
        const provinceToken=prefix.find(token=>/^(서울|서울시|서울특별시|부산|부산시|부산광역시|인천|인천시|인천광역시|대구|대구시|대구광역시|광주|광주시|광주광역시|대전|대전시|대전광역시|울산|울산시|울산광역시|세종|세종시|세종특별자치시)$/.test(token));
        const shortProvince=provinceToken?.replace(/특별시|광역시|특별자치시/g,"")||"";
        const labelParts=isNeighborhood?prefix.slice(-3):[shortProvince||(prefix[0]===matchedToken?"":prefix[0]),matchedToken];
        const label=labelParts.filter(Boolean).join(" ");
        const key=label.replace(/\s/g,"");
        const group=regionGroups.get(key)||{label,studios:[]};
        group.studios.push(item);
        regionGroups.set(key,group);
      }
      logSearchTiming("region-scan-complete",{groupCount:regionGroups.size,sourceCount:regionSource.length});
    }
    const candidates=[...regionGroups.entries()].map(([key,group])=>{
      const latitudes=group.studios.map(item=>item.lat),longitudes=group.studios.map(item=>item.lng);
      const minLat=Math.min(...latitudes),maxLat=Math.max(...latitudes),minLng=Math.min(...longitudes),maxLng=Math.max(...longitudes);
      return {key,label:group.label,studios:group.studios,center:{latitude:(minLat+maxLat)/2,longitude:(minLng+maxLng)/2,latitudeDelta:Math.max(0.009,Math.min(0.12,(maxLat-minLat)*1.6+0.012)),longitudeDelta:Math.max(0.009,Math.min(0.12,(maxLng-minLng)*1.6+0.012))}};
    }).sort((a,b)=>Number(!a.label.startsWith("서울"))-Number(!b.label.startsWith("서울"))||a.label.localeCompare(b.label,"ko"));
    if(candidates.length>1){
      setRegionSearchCandidates(candidates);setRegionSearchOpen(true);setSearchSubmitting(false);if(!searchOverlayOpenRef.current)setSearchFocused(false);
      return;
    }
    if(candidates.length===1){
      selectRegionCandidate(candidates[0]);
      return;
    }
    // Only the first result batch may navigate/animate the map. Later database/class responses enrich the list only.
    let mapTransitionCommitted=false;
    const applyMapSearchResults=(items:Studio[])=>{
      logSearchTiming("result-batch-received",{count:items.length,mapTransitionCommitted,overlayOpen:searchOverlayOpenRef.current});
      if(mapTransitionCommitted){
        setSearchMatches(current=>[...new Map([...current,...items].map(item=>[item.id,item])).values()].slice(0,10));
        setGlobalSearchStudios(current=>[...new Map([...current,...items].map(item=>[item.id,item])).values()].slice(0,10));
        logSearchTiming("late-result-batch-merged",{count:items.length});
        return;
      }
      mapTransitionCommitted=true;
      logSearchTiming("first-map-transition-commit",{count:items.length});
      setHasMapSearchRequested(true);
      const limitedItems=items.slice(0,10);
      const valid=limitedItems.filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)&&Math.abs(item.lat)<=90&&Math.abs(item.lng)<=180);
      const firstTarget=valid.find(item=>!item.isKakaoLiveSearch);
      setSearchMatches(limitedItems);
      setGlobalSearchStudios(limitedItems);
      if(searchOverlayOpenRef.current){
        logSearchTiming("results-arrived-while-overlay-open",{count:limitedItems.length,skipNavigation:true});
        return;
      }
      // A single owned academy result should open its detail directly; do not
      // expand the intermediate result-list sheet. Multiple results keep the
      // existing list flow.
      const singleResultTarget=limitedItems.length===1&&!limitedItems[0].isKakaoLiveSearch
        ?limitedItems[0]:null;
      if(!searchOverlayOpenRef.current)setSearchFocused(false);
      setSelected(null);
      setAreaLocked(false);
      setMapMoved(false);
      logSearchTiming("map-route-transition-requested",{singleResult:!!singleResultTarget});
      enterMap();
      if(singleResultTarget){
        setSelected(singleResultTarget);
        searchOverlayCardBackRef.current=openedFromSearchOverlay;
        logSearchTiming("single-result-detail-open-scheduled",{studioId:singleResultTarget.id});
        const openSingleResult=()=>{
          if(requestId!==searchSubmitRequestId.current)return;
          logSearchTiming("single-result-detail-open",{studioId:singleResultTarget.id});
          openDetailRef.current?.(singleResultTarget);
        };
        // Already on the map: open in this same commit. Otherwise allow the map route to
        // commit first so the existing map-sheet detail surface is selected instead of
        // briefly mounting the standalone modal.
        if(view==="map")openSingleResult();
        else requestAnimationFrame(()=>requestAnimationFrame(openSingleResult));
      }else{
        requestAnimationFrame(()=>{
          const current=requestId===searchSubmitRequestId.current;
          logSearchTiming("result-sheet-expand-frame",{currentRequest:current,hasSheetRef:!!listSheetRef.current});
          if(current)listSheetRef.current?.expand();
        });
      }
      // Commit exactly one camera target. Previously a single result first set a
      // broad target and immediately replaced it with a detail target, scheduling
      // two map effects and redundant region callbacks in the same search.
      const singleResultHasCoordinates=!!singleResultTarget&&valid.some(item=>item.id===singleResultTarget.id);
      const cameraTarget=singleResultHasCoordinates?singleResultTarget:firstTarget;
      if(cameraTarget){
        const next:Region={
          latitude:cameraTarget.lat,
          longitude:cameraTarget.lng,
          latitudeDelta:singleResultHasCoordinates?0.009:0.018,
          longitudeDelta:singleResultHasCoordinates?0.009:0.018
        };
        logSearchTiming("map-target-selected",{studioId:cameraTarget.id,singleResult:singleResultHasCoordinates,hasValidCoordinates:true});
        setSearchedRegion(next);
        setRegion(next);
        setPendingMapTarget(next);
      }
    };
    if(!localMatches.length){
      logSearchTiming("no-local-match-remote-path");
      setSearchMatches([]);
      setGlobalSearchStudios([]);
      
      if(!searchOverlayOpenRef.current)setSearchFocused(false);
      setSelected(null);
      setAreaLocked(false);
      enterMap();
    }

    // A complete directory hit is authoritative and can return immediately.
    // Partial search results are only a fast preview; still query the server for
    // the remaining exact matches so the first cached row cannot hide other results.
    if(localMatches.length){
      applyMapSearchResults(localMatches);
      setSearchSubmitting(false);
      if(directoryLoadedRef.current){
        setSearchSubmitting(false);
        void searchStudioIdsByClassName(query).then(async ids=>{
          // submitSearch already cleared the ids; an empty result must not re-render the screen.
          if(requestId!==searchSubmitRequestId.current||!ids.length)return;
          setClassSearchIds(ids);
          const knownIds=new Set([...studios,...directoryStudios].map(studio=>studio.id));
          const missingIds=ids.filter(id=>!knownIds.has(id)).slice(0,10);
          const classOnlyRows=missingIds.length?await fetchStudiosByIds(missingIds).catch(()=>[]):[];
          if(requestId!==searchSubmitRequestId.current)return;
          const classOnly=[...studios,...directoryStudios,...classOnlyRows.map(mapStudioRecord)]
            .filter(studio=>ids.includes(studio.id)&&!studioMatchesSearchText(query,studio));
          if(!classOnly.length)return;
          setSearchMatches(current=>[...new Map([...current,...classOnly].map(studio=>[studio.id,studio])).values()].slice(0,10));
          setGlobalSearchStudios(current=>[...new Map([...current,...classOnly].map(studio=>[studio.id,studio])).values()].slice(0,10));
        }).catch(error=>console.warn("Supplemental class title search failed:",error));
        return;
      }
    }

    // 조회에 실패한 것을 "등록된 학원이 없다"고 안내하지 않도록 구분한다.
    let searchFailed=false;
    if(supabase&&query.length>=2){
      // Search only Balletmate-owned academy and class data. Never call Kakao Local API.
      logSearchTiming("owned-data-search-start",{academyDatabase:true,classTitle:true});
      const dbStartedAt=Date.now();
      const dbPromise=searchStudiosByName(query,{limit:10}).then(rows=>{logSearchTiming("academy-query-consumed",{rows:rows.length,elapsedMs:Date.now()-dbStartedAt});return rows;}).catch(error=>{
        console.warn("Database studio search failed:",error);
        searchFailed=true;
        return [] as StudioRecord[];
      });
      const classStartedAt=Date.now();
      const classPromise=searchStudioIdsByClassName(query).then(ids=>{logSearchTiming("class-title-query-consumed",{studios:ids.length,elapsedMs:Date.now()-classStartedAt});return ids;}).catch(error=>{
        console.warn("Class title search failed:",error);
        searchFailed=true;
        return [] as string[];
      });
      let databaseResultReady=false;
      // Class-title matches can publish immediately if their own-data query wins the race.
      void classPromise.then(async ids=>{
        if(requestId!==searchSubmitRequestId.current||databaseResultReady||!ids.length)return;
        setClassSearchIds(ids);
        const known=[...studios,...directoryStudios];
        const knownIds=new Set(known.map(studio=>studio.id));
        const missing=ids.filter(id=>!knownIds.has(id)).slice(0,10);
        const fetched=missing.length?(await fetchStudiosByIds(missing).catch(()=>[])).map(mapStudioRecord):[];
        if(requestId!==searchSubmitRequestId.current||databaseResultReady)return;
        const classOnly=[...known,...fetched].filter(studio=>
          ids.includes(studio.id)&&!studioMatchesSearchText(query,studio)&&
          !isExcludedStudioSearchResult(studio.name));
        if(!classOnly.length)return;
        logSearchTiming("early-class-results-ready",{count:classOnly.length});
        applyMapSearchResults(classOnly.slice(0,10));
        setSearchSubmitting(false);
      }).catch(error=>console.warn("Early class-title search publish failed:",error));
      const dbRows=await dbPromise;
      databaseResultReady=true;
      if(requestId!==searchSubmitRequestId.current)return;
      const databaseMatches=rankStudioSearchResults(query,[...new Map([
        ...localMatches,
        ...dbRows.map(mapStudioRecord),
      ].filter(studio=>studioMatchesSearchText(query,studio)&&!isExcludedStudioSearchResult(studio.name))
        .map(studio=>[studio.id,studio])).values()]).slice(0,10);
      logSearchTiming("owned-academy-results-ready",{count:databaseMatches.length});
      if(databaseMatches.length){
        applyMapSearchResults(databaseMatches);
        setSearchSubmitting(false);
        // Class-name lookup enriches the visible results but never delays the first batch.
        void classPromise.then(async ids=>{
          if(requestId!==searchSubmitRequestId.current||!ids.length)return;
          setClassSearchIds(ids);
          const known=[...studios,...directoryStudios,...databaseMatches];
          const knownIds=new Set(known.map(studio=>studio.id));
          const missing=ids.filter(id=>!knownIds.has(id)).slice(0,10);
          const fetched=missing.length?(await fetchStudiosByIds(missing).catch(()=>[])).map(mapStudioRecord):[];
          if(requestId!==searchSubmitRequestId.current)return;
          const additions=[...known,...fetched].filter(studio=>
            ids.includes(studio.id)&&!studioMatchesSearchText(query,studio)&&
            !isExcludedStudioSearchResult(studio.name));
          if(!additions.length)return;
          setSearchMatches(current=>[...new Map([...current,...additions].map(studio=>[studio.id,studio])).values()].slice(0,10));
          setGlobalSearchStudios(current=>[...new Map([...current,...additions].map(studio=>[studio.id,studio])).values()].slice(0,10));
        }).catch(error=>console.warn("Supplemental class title search failed:",error));
        return;
      }

      const classIds=await classPromise;
      if(requestId!==searchSubmitRequestId.current)return;
      setClassSearchIds(classIds);
      if(classIds.length){
        const known=[...studios,...directoryStudios];
        const knownIds=new Set(known.map(studio=>studio.id));
        const missing=classIds.filter(id=>!knownIds.has(id)).slice(0,10);
        const fetched=missing.length?(await fetchStudiosByIds(missing).catch(()=>{searchFailed=true;return [];})).map(mapStudioRecord):[];
        if(requestId!==searchSubmitRequestId.current)return;
        const classMatches=[...known,...fetched].filter(studio=>
          classIds.includes(studio.id)&&!isExcludedStudioSearchResult(studio.name));
        if(classMatches.length){
          applyMapSearchResults(classMatches.slice(0,10));
          setSearchSubmitting(false);
          return;
        }
      }
    }

    if(regionKey){
      const point=REGIONAL_SEARCH[regionKey];
      const next={latitude:point.latitude,longitude:point.longitude,latitudeDelta:0.035,longitudeDelta:0.035};
      setHasMapSearchRequested(true);
      setPendingMapTarget(next);setRegion(next);setSearchedRegion(next);setAreaLocked(true);setMapMoved(false);
      setSelected(null);setGlobalSearchStudios([]);setSearchMatches([]);enterMap();
      setSearchSubmitting(false);if(!searchOverlayOpenRef.current)setSearchFocused(false);searchOverlayCardBackRef.current=false;
      searchSubmitRequestId.current++;
      return;
    }

    if(requestId!==searchSubmitRequestId.current)return;
    logSearchTiming(searchFailed?"owned-data-search-failed":"owned-data-no-results");
    setSearchSubmitting(false);
    if(!searchOverlayOpenRef.current)setSearchFocused(false);
    searchOverlayCardBackRef.current=false;
    if(searchFailed){
      Alert.alert("검색하지 못했어요","네트워크 연결을 확인한 뒤 다시 시도해 주세요.",[
        {text:"닫기",style:"cancel"},
        {text:"다시 검색",onPress:()=>{void submitSearchRef.current(query);}}
      ]);
      return;
    }
    Alert.alert("검색 결과 없음","등록된 학원이나 수업 정보가 없습니다. 찾는 학원이 없다면 학원 정보 제보를 이용해 주세요.");
    return;

  };
  const submitSearchRef=useRef(submitSearch);submitSearchRef.current=submitSearch;
  const readLocationPermission=async()=>{
    // Android's PackageManager runtime state is authoritative after process restart.
    let foreground:Location.LocationPermissionResponse|null=null;
    try{foreground=await Location.getForegroundPermissionsAsync();}catch(error){console.warn("Expo foreground permission read failed:",error);}
    let nativeGranted=false;
    let nativeReadSucceeded=false;
    if(Platform.OS==="android"){
      try{
        const [fine,coarse]=await Promise.all([
          PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
          PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION)
        ]);
        nativeGranted=fine||coarse;
        nativeReadSucceeded=true;
      }catch(error){console.warn("Android native location permission check failed:",error);}
    }
    const expoGranted=!!(foreground?.granted||foreground?.status==="granted");
    const foregroundGranted=Platform.OS==="android"&&nativeReadSucceeded?nativeGranted:expoGranted;
    return {
      granted:foregroundGranted,
      foregroundGranted,
      canAskAgain:foregroundGranted?true:(foreground?.canAskAgain??true),
      status:foregroundGranted?"granted":(foreground?.status??"undetermined"),
      nativeGranted
    };
  };
  const requestLocationPermission=async()=>{
    if(Platform.OS==="android"){
      // Do not gate this on Expo's cached status. After process death its snapshot
      // can disagree with Android's actual runtime permission state.
      const result=await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
      ]);
      return Object.values(result).some(value=>value===PermissionsAndroid.RESULTS.GRANTED);
    }
    const result=await Location.requestForegroundPermissionsAsync();
    return result.granted||result.status==="granted";
  };
  const syncLocationPermission=async(requestPermissionOnStartup:boolean)=>{
    const syncId=++locationPermissionSyncId.current;
    let permission=await readLocationPermission();
    if(syncId!==locationPermissionSyncId.current)return;
    // Do not access location until the in-app disclosure has been accepted.
    if(!locationDisclosureAcceptedRef.current){
      setLocationGranted(false);
      setCurrentLocation(null);
      return;
    }
    if(!permission.granted&&requestPermissionOnStartup){
      try{await requestLocationPermission();}
      catch(error){console.warn("Startup location permission request failed:",error);}
      if(syncId!==locationPermissionSyncId.current)return;
      // Always read again from the OS after the permission dialog closes.
      permission=await readLocationPermission();
      if(syncId!==locationPermissionSyncId.current)return;
    }
    const granted=permission.foregroundGranted;
    setLocationGranted(granted);
    if(!granted){
      setCurrentLocation(null);
      warmedLocationRef.current=null;
      return;
    }

    // Show a recent OS-cached fix immediately, then refresh it in the background.
    const cached=await Location.getLastKnownPositionAsync({maxAge:600000,requiredAccuracy:2000}).catch(()=>null);
    if(syncId!==locationPermissionSyncId.current)return;
    if(cached){
      warmedLocationRef.current=cached;
      setCurrentLocation({latitude:cached.coords.latitude,longitude:cached.coords.longitude});
    }
    // Re-run GPS warm-up on every foreground return. Reuse an in-flight request
    // to avoid duplicate native location requests.
    void startLocationWarmup().then(fresh=>{
      if(syncId!==locationPermissionSyncId.current||!fresh)return;
      setCurrentLocation({latitude:fresh.coords.latitude,longitude:fresh.coords.longitude});
    });
  };
  syncLocationPermissionRef.current=syncLocationPermission;
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem("balletmate.locationDisclosureAccepted.v4").then(value=>{
      if(!active||value!=="1")return;
      locationDisclosureAcceptedRef.current=true;
      void syncLocationPermissionRef.current?.(false).catch(error=>console.warn("Location permission refresh failed:",error));
    }).catch(()=>{});
    return()=>{active=false;};
  },[]);

  // Cancel unapplied camera commands when leaving the map. Location refresh is
  // reserved for app foreground transitions, not internal tab navigation.
  useFocusEffect(useCallback(()=>{
    if(view!=="map")return;
    return()=>setPendingMapTarget(null);
  },[view]));

  // Request permission on startup when absent; re-read OS state on every app resume.
  useEffect(()=>{
    let active=true;
    void syncLocationPermission(false).catch(error=>{
      if(active)console.warn("Initial location permission sync failed:",error);
    });
    return()=>{
      active=false;
      locationPermissionSyncId.current++;
    };
  },[]);
  useEffect(()=>{
    const subscription=AppState.addEventListener("change",state=>{
      if(state==="active"){
        void syncLocationPermission(false).catch(error=>{
          console.warn("Location permission resync failed:",error);
        });
      }else{
        // Invalidate all native GPS work on background/inactive. A hung request from
        // before a crash or app switch must never block the next foreground request.
        locationPermissionSyncId.current++;
        locationRequestId.current++;
        locationWarmupGeneration.current++;
        locationWarmupRef.current=null;
        warmedLocationRef.current=null;
        setLocationLoading(false);
      }
    });
    return()=>subscription.remove();
  },[]);
  const locate=async()=>{
    const requestId=++locationRequestId.current;
    setLocationLoading(true);
    let movedWithCachedLocation=false;
    const moveToPosition=(position:Location.LocationObject)=>{
      if(requestId!==locationRequestId.current)return;
      const latitude=position.coords.latitude;
      const longitude=position.coords.longitude;
      const target={latitude,longitude,latitudeDelta:0.018,longitudeDelta:0.018};
      // GPS starts a fresh nearby search; do not carry over the previous text query.
      searchSubmitRequestId.current++;
      areaSearchRequestId.current++;
      if(areaSearchLoadingRef.current){
        areaSearchLoadingRef.current=false;
        setAreaSearchSubmitting(false);
        setBackendState(current=>current==="loading"?"empty":current);
      }
      Keyboard.dismiss();
      setSearch("");
      setCommittedSearch("");
      setClassSearchIds([]);
      setGlobalSearchStudios([]);
      setSearchMatches([]);
      setClassSearchLoading(false);
      setSearchSubmitting(false);
      
      setSearchFocused(false);
      setSelected(null);
      setHasMapSearchRequested(true);
      const applyNearbyDirectory=(directory:Studio[])=>{
        if(requestId!==locationRequestId.current)return;
        const nearbyStudios=directory.filter(studio=>
          Number.isFinite(studio.lat)&&Number.isFinite(studio.lng)
          &&Math.abs(studio.lat-target.latitude)<=target.latitudeDelta/2
          &&Math.abs(studio.lng-target.longitude)<=target.longitudeDelta/2
          &&!isExcludedStudioSearchResult(studio.name)
        );
        setGlobalSearchStudios(nearbyStudios);
        setBackendState(nearbyStudios.length?"connected":"empty");
      };
      if(directoryLoadedRef.current){
        applyNearbyDirectory(directoryStudios);
      }else{
        // Load the general academy directory without sending GPS coordinates or
        // a GPS-derived viewport to Supabase, then filter the returned records locally.
        setGlobalSearchStudios([]);
        void loadAcademyDirectory().then(applyNearbyDirectory);
      }
      setRegion(target);
      setSearchedRegion(target);
      setAreaLocked(false);
      setLocationGranted(true);
      setCurrentLocation({latitude,longitude});
      setMapMoved(false);
      setPendingMapTarget(target);
    };
    try {
      // Check the OS permission first. Do not show the permission prompt again
      // when startup or a previous session has already granted location access.
      let permission=await readLocationPermission();
      if(requestId!==locationRequestId.current)return;
      if(!locationDisclosureAcceptedRef.current){
        setLocationLoading(false);
        setLocationDisclosureOpen(true);
        return;
      }
      if(!permission.granted){
        if(Platform.OS==="android"){
          // Reconcile Android's runtime permission state directly. This also repairs
          // stale Expo permission snapshots after process death / Settings changes.
          await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
          ]).catch(error=>console.warn("Native location permission request failed:",error));
        }else{
          await Location.requestForegroundPermissionsAsync().catch(error=>console.warn("Location permission request failed:",error));
        }
        if(requestId!==locationRequestId.current)return;
        permission=await readLocationPermission();
      }
      if(requestId!==locationRequestId.current)return;
      if(!permission.granted){
        setLocationGranted(false);
        Alert.alert(
          "위치 권한 필요",
          permission.canAskAgain
            ? "현재 위치로 지도를 이동하려면 위치 권한을 허용해 주세요. 설정에서 권한을 확인할 수도 있습니다."
            : "기기 설정에서 발레메이트의 위치 권한을 허용한 뒤 다시 시도해 주세요.",
          [
            {text:"취소",style:"cancel"},
            {text:"설정 열기",onPress:()=>{void Linking.openSettings();}}
          ]
        );
        return;
      }

      setLocationGranted(true);
      const servicesEnabled=await Location.hasServicesEnabledAsync().catch(()=>true);
      if(!servicesEnabled){Alert.alert("위치 서비스 꺼짐","기기의 위치 서비스를 켠 뒤 다시 시도해 주세요.");return;}
      // Use the position warmed during app startup (or the OS cache) before waiting for GPS.
      let cached=warmedLocationRef.current;
      if(!cached||Date.now()-cached.timestamp>120000){
        cached=await Location.getLastKnownPositionAsync({maxAge:600000,requiredAccuracy:2000});
      }
      if(requestId!==locationRequestId.current)return;
      if(cached){
        warmedLocationRef.current=cached;
        moveToPosition(cached);
        movedWithCachedLocation=true;
      }

      try{
        // Reuse an in-flight startup GPS request instead of starting a duplicate request.
        const fresh=await startLocationWarmup();
        if(requestId!==locationRequestId.current)return;
        if(fresh)moveToPosition(fresh);
        else if(!movedWithCachedLocation)throw new Error("No cached or fresh location available");
      }catch(currentError){
        if(!movedWithCachedLocation)throw currentError;
        console.warn("Fresh location update unavailable; keeping cached position:",currentError);
      }
    } catch {
      if(requestId===locationRequestId.current){
        Alert.alert("위치 확인 실패","현재 위치를 가져오지 못했습니다. 위치 서비스 설정을 확인하거나 지도를 직접 이동해 이용해주세요.");
      }
    } finally {
      if(requestId===locationRequestId.current)setLocationLoading(false);
    }
  };
  // 화면에 보이는 즐겨찾기의 주인. null이면 로그인하지 않은 상태에서 저장한 목록이다.
  const favoriteOwner=useRef<string|null>(null);
  const favoriteSession=useRef<string|null>(null);
  useEffect(()=>{
    const parseIds=(value:unknown)=>Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==="string"))]:[];
    const parseJson=(raw:string|null)=>{try{return JSON.parse(raw||"null");}catch{return null;}};
    Promise.all([AsyncStorage.getItem(GUEST_FAVORITES_KEY),AsyncStorage.getItem(ACCOUNT_FAVORITES_KEY)]).then(([guestRaw,accountRaw])=>{
      const guestIds=parseIds(parseJson(guestRaw));
      const account=parseJson(accountRaw);
      guestFavoritesRef.current={ids:guestIds,studios:[]};
      favoriteOwner.current=typeof account?.userId==="string"?account.userId:null;
      setFavoriteIds(favoriteOwner.current?parseIds(account.ids):guestIds);
      setFavoriteStudios([]);
    }).catch(()=>{}).finally(()=>{AsyncStorage.removeItem("balletmate.favoriteStudios.v1").catch(()=>{});setFavoritesReady(true);});
  },[]);
  // 계정 즐겨찾기를 비로그인 목록과 따로 저장해, 로그아웃하거나 다른 계정으로 바꿔도 섞이지 않게 한다.
  useEffect(()=>{
    if(!favoritesReady)return;
    const userId=favoriteOwner.current;
    AsyncStorage.setItem(GUEST_FAVORITES_KEY,JSON.stringify(guestFavoritesRef.current.ids)).catch(()=>{});
    if(userId)AsyncStorage.setItem(ACCOUNT_FAVORITES_KEY,JSON.stringify({userId,ids:favoriteIds})).catch(()=>{});
    else AsyncStorage.removeItem(ACCOUNT_FAVORITES_KEY).catch(()=>{});
  },[favoriteIds,favoritesReady]);
  useEffect(()=>{
    AsyncStorage.getItem("balletmate.compare.v1").then(raw=>{
      if(!raw)return;
      const parsed=JSON.parse(raw);
      if(!parsed||!Array.isArray(parsed.ids))return;
      const restoredIds=[...new Set<string>((parsed.ids as unknown[]).filter((id): id is string=>typeof id==="string"))].slice(0,3);
      compareIdsRef.current=restoredIds;
      setCompareIds(restoredIds);
      // Purge legacy persisted studio snapshots; only independent record IDs remain on-device.
      setCompareCache([]);
    }).catch(()=>{}).finally(()=>setCompareReady(true));
  },[]);
  useEffect(()=>{
    if(compareReady){
      AsyncStorage.setItem("balletmate.compare.v1",JSON.stringify({ids:compareIds})).catch(()=>{});
    }
  },[compareIds,compareReady]);
  useEffect(()=>{
    if(!compareReady||!compareIds.length)return;
    let active=true;
    void Promise.all(compareIds.map(async id=>{
      const existing=studios.find(studio=>studio.id===id)||favoriteStudios.find(studio=>studio.id===id);
      if(existing)return existing;
      try{const row=await fetchStudioById(id);return row?mapStudioRecord(row):null;}
      catch(error){console.warn("Compare studio lookup failed:",error);return null;}
    })).then(rows=>{
      if(active)setCompareCache(rows.filter((studio):studio is Studio=>!!studio));
    });
    return()=>{active=false;};
  },[compareIds,compareReady,studios,favoriteStudios]);
  const favoriteStudioLookupAttemptedRef=useRef<Set<string>>(new Set());
  const favoriteSyncUser=useRef<string|null>(null);
  useEffect(()=>{
    if(!favoritesReady||!favoriteIds.length)return;
    let active=true;
    const missingIds=favoriteIds.filter(id=>!favoriteStudios.some(studio=>studio.id===id)&&!favoriteStudioLookupAttemptedRef.current.has(id));
    if(!missingIds.length)return;
    missingIds.forEach(id=>favoriteStudioLookupAttemptedRef.current.add(id));
    const owner=favoriteOwner.current;
    let settled=false;
    void Promise.all(missingIds.map(async id=>{
      try{const row=await fetchStudioById(id);return row?mapStudioRecord(row):null;}
      catch(error){console.warn("Favorite studio lookup failed:",error);return null;}
    })).then(rows=>{
      if(!active||owner!==favoriteOwner.current)return;
      settled=true;
      setFavoriteStudios(current=>{
        const byId=new Map([...current,...rows.filter((studio):studio is Studio=>!!studio)].map(studio=>[studio.id,studio]));
        const next=favoriteIds.map(id=>byId.get(id)).filter((studio):studio is Studio=>!!studio);
        if(!owner){const {ids}=guestFavoritesRef.current;guestFavoritesRef.current={ids,studios:next.filter(studio=>ids.includes(studio.id))};}
        return next;
      });
    });
    // 조회가 끝나기 전에 목록이 바뀌면 다음 실행에서 다시 조회한다.
    return()=>{active=false;if(!settled)missingIds.forEach(id=>favoriteStudioLookupAttemptedRef.current.delete(id));};
  },[favoriteIds,favoritesReady,favoriteStudios]);
  useEffect(()=>{
    const client=supabase;
    if(!client||!favoritesReady)return;
    let active=true;
    let syncVersion=0;
    let syncingUid:string|null=null;
    const showGuestFavorites=()=>{
      favoriteOwner.current=null;
      setFavoriteIds([...guestFavoritesRef.current.ids]);
      setFavoriteStudios(guestFavoritesRef.current.studios);
    };
    const syncForSession=async(session:any)=>{
      const uid=session?.user?.id||null;
      favoriteSession.current=uid;
      if(!uid){
        syncVersion++;
        syncingUid=null;
        favoriteSyncUser.current=null;
        showGuestFavorites();
        return;
      }
      if(favoriteSyncUser.current===uid||syncingUid===uid)return;
      const requestVersion=++syncVersion;
      syncingUid=uid;
      favoriteSyncUser.current=null;
      if(favoriteOwner.current&&favoriteOwner.current!==uid)showGuestFavorites();
      const isCurrent=()=>active&&requestVersion===syncVersion;
      try{
        const {data:memberProfile,error:profileError}=await client.from("user_profiles").select("display_name").eq("user_id",uid).maybeSingle();
        if(!isCurrent())return;
        if(profileError)throw profileError;
        if(!String(memberProfile?.display_name||"").trim())return;
        const {data:remote,error}=await client.from("user_favorites").select("studio_id,studio_snapshot").eq("user_id",uid);
        if(!isCurrent())return;
        if(error)throw error;
        const remoteRows=remote||[];
        const remoteStudios=remoteRows.map((r:any)=>r.studio_snapshot).filter((s:any)=>s&&typeof s.id==="string");
        const remoteIds=[...new Set(remoteRows.map((r:any)=>r.studio_id).filter((id:any)=>typeof id==="string"))];
        const remoteIdSet=new Set(remoteIds);
        const {ids:localIds,studios:localStudios}=guestFavoritesRef.current;
        const mergedIds=[...new Set([...remoteIds,...localIds])];
        const mergedStudios=[...remoteStudios,...localStudios.filter((studio:any)=>!remoteIdSet.has(studio.id))];
        favoriteSyncUser.current=uid;
        favoriteOwner.current=uid;
        // 이미 조회해 둔 학원 정보는 버리지 않는다. 다시 조회하지 않으므로 버리면 목록에 나타나지 않는다.
        setFavoriteStudios(current=>{
          const byId=new Map([...current,...mergedStudios].map(studio=>[studio.id,studio]));
          return mergedIds.map(id=>byId.get(id)).filter((studio):studio is Studio=>!!studio);
        });
        setFavoriteIds(mergedIds);
        if(localIds.length){
          try{
            // 앱을 막 켠 뒤에는 학원 정보가 아직 없을 수 있어, 계정에 옮기기 전에 채운다. 없어진 학원은 건너뛴다.
            const byId=new Map(localStudios.map(studio=>[studio.id,studio]));
            const moving=await Promise.all(localIds.filter(id=>!remoteIdSet.has(id)).map(async id=>{
              const known=byId.get(id);if(known)return known;
              const row=await fetchStudioById(id);return row?mapStudioRecord(row):null;
            }));
            if(!isCurrent())return;
            // 정보를 불러오는 사이 즐겨찾기를 해제한 학원은 옮기지 않는다.
            const movingStudios=moving.filter((studio):studio is Studio=>!!studio&&guestFavoritesRef.current.ids.includes(studio.id));
            setFavoriteStudios(current=>[...current,...movingStudios.filter(studio=>!current.some(item=>item.id===studio.id))]);
            const localRows=movingStudios.map(studio=>({
              user_id:uid,studio_id:studio.id,studio_snapshot:studio,updated_at:new Date().toISOString(),
            }));
            if(localRows.length){
              const {error:mergeError}=await client.from("user_favorites").upsert(localRows,{onConflict:"user_id,studio_id"});
              if(mergeError)throw mergeError;
            }
            // 계정으로 옮긴 목록은 이 기기의 비로그인 목록에서 비워, 다음 계정에 합쳐지지 않게 한다.
            const guest=guestFavoritesRef.current;
            guestFavoritesRef.current={ids:guest.ids.filter(id=>!localIds.includes(id)),studios:guest.studios.filter(studio=>!localIds.includes(studio.id))};
            if(!favoriteOwner.current)showGuestFavorites();
            await AsyncStorage.setItem(GUEST_FAVORITES_KEY,JSON.stringify(guestFavoritesRef.current.ids));
          }catch(mergeError){console.warn("Guest favorite merge skipped:",mergeError);}
        }
      }catch(e){
        if(isCurrent()){
          favoriteSyncUser.current=null;
          console.warn("Favorite sync skipped:",e);
        }
      }finally{
        if(syncingUid===uid)syncingUid=null;
      }
    };
    client.auth.getSession().then(({data})=>{if(active)void syncForSession(data.session);});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{void syncForSession(session);});
    return()=>{active=false;syncVersion++;subscription.unsubscribe();};
  },[favoritesReady]);

  // Use the full in-memory directory and filter map bounds on-device.
  const searchArea=async()=>{
    if(areaSearchLoadingRef.current)return;
    const searchStartedAt=Date.now();
    const requestLabel=areaSearchRequestId.current+1;
    const logAreaSearch=(stage:string,detail:Record<string,unknown>={})=>console.info("[BalletmateSearchTrace]",{requestId:requestLabel,stage,elapsedMs:Date.now()-searchStartedAt,at:Date.now(),...detail});
    logAreaSearch("viewport-search-start",{queryLength:committedSearch.trim().length,directoryReady:directoryLoadedRef.current});
    // Viewport search supersedes text/class searches already running.
    searchSubmitRequestId.current++;
    setSearchSubmitting(false);
    setClassSearchLoading(false);
    const requestId=++areaSearchRequestId.current;
    const target=region;
    const queryAtStart=committedSearch.trim();
    const normalizedTerm=queryAtStart.toLocaleLowerCase("ko-KR").replace(/[\s·ㆍ()_/-]/g,"");
    // Run optional class-title matching while the local directory is being loaded.
    let classSearchFailed=false;
    const classIdsPromise:Promise<string[]>=queryAtStart.length>=2
      ?searchStudioIdsByClassName(queryAtStart).catch(()=>{classSearchFailed=true;return [];})
      :Promise.resolve([]);

    areaSearchLoadingRef.current=true;
    setAreaSearchSubmitting(true);
    try{
      let localPool:Studio[];
      if(directoryLoadedRef.current){
        const poolStartedAt=Date.now();
        localPool=[...new Map([...directoryStudios,...studios,...globalSearchStudios].map(studio=>[studio.id,studio])).values()];
        logAreaSearch("viewport-local-pool-ready",{rows:localPool.length,elapsedMs:Date.now()-poolStartedAt,source:"memory"});
      }else{
        // Fetch the full academy directory without sending the current map viewport
        // (which may have originated from GPS) to Supabase. Search the viewport locally.
        setBackendState("loading");
        try{
          const directoryStartedAt=Date.now();
          localPool=await loadAcademyDirectory();
          logAreaSearch("viewport-directory-ready",{rows:localPool.length,elapsedMs:Date.now()-directoryStartedAt});
          if(requestId!==areaSearchRequestId.current){logAreaSearch("viewport-search-stale");return;}
          if(!directoryLoadedRef.current)throw new Error("학원 전체 목록을 불러오지 못했습니다.");
        }catch(error){
          if(requestId===areaSearchRequestId.current){
            setBackendState("error");
            setBackendErrorMessage(getStudioLoadErrorMessage(error));
            Alert.alert("지도 검색 실패",getStudioLoadErrorMessage(error));
          }
          return;
        }
      }
      setClassSearchIds([]);
      const classStartedAt=Date.now();
      const viewportClassIds=await classIdsPromise;
      logAreaSearch("viewport-class-title-ready",{studios:viewportClassIds.length,elapsedMs:Date.now()-classStartedAt});
      if(requestId!==areaSearchRequestId.current){logAreaSearch("viewport-search-stale");return;}
      setClassSearchIds(viewportClassIds);
      const viewportClassSet=new Set(viewportClassIds);
      const filterStartedAt=Date.now();
      const matches=localPool.filter(studio=>{
        const withinViewport=Number.isFinite(studio.lat)&&Number.isFinite(studio.lng)
          &&Math.abs(studio.lat-target.latitude)<=target.latitudeDelta/2
          &&Math.abs(studio.lng-target.longitude)<=target.longitudeDelta/2;
        if(!withinViewport)return false;
        if(!normalizedTerm)return true;
        return studioMatchesSearchText(queryAtStart,studio)||viewportClassSet.has(studio.id);
      }).filter(studio=>!isExcludedStudioSearchResult(studio.name));
      logAreaSearch("viewport-filter-complete",{sourceRows:localPool.length,resultRows:matches.length,elapsedMs:Date.now()-filterStartedAt});
      setHasMapSearchRequested(true);
      setSearchedRegion(target);
      setCommittedSearch(queryAtStart);
      setAreaLocked(true);
      setMapMoved(false);
      setSelected(null);
      setClassSearchLoading(false);
      setGlobalSearchStudios(matches);
      setBackendState(matches.length?"connected":"empty");
      // Show the results right away: close a detail shown in the map sheet and raise the list to the middle.
      if(detailStudio)clearSelectedStudio();
      if(matches.length)requestAnimationFrame(()=>listSheetRef.current?.raise());
      logAreaSearch("viewport-search-complete",{resultRows:matches.length,totalElapsedMs:Date.now()-searchStartedAt});
      if(!matches.length&&classSearchFailed){
        Alert.alert("검색하지 못했어요","네트워크 연결을 확인한 뒤 다시 시도해 주세요.");
      }else if(!matches.length){
        Alert.alert("검색 결과 없음","현재 지도 범위에서 검색어와 일치하는 등록 학원을 찾지 못했습니다. 지도를 이동하거나 검색어를 바꿔 주세요.");
      }
    }catch(error){
      logAreaSearch("viewport-search-error",{message:String(error)});
    }finally{
      if(requestId===areaSearchRequestId.current){
        areaSearchLoadingRef.current=false;
        setAreaSearchSubmitting(false);
        setSearchSubmitting(false);
      }
    }
  };
  useEffect(()=>{
    if(view!=="map"||!pendingMapTarget)return;
    traceSearch("map-target-effect-start",{hasMapRef:!!map.current});
    let cancelled=false;
    let attempts=0;
    let timer:ReturnType<typeof setTimeout>;
    const moveMap=()=>{
      if(cancelled)return;
      if(map.current){traceSearch("map-camera-animation-start",{attempts,durationMs:450});map.current.animateToRegion(pendingMapTarget,450);setPendingMapTarget(null);return;}
      attempts+=1;
      traceSearch("map-ref-not-ready",{attempts});
      if(attempts<6)timer=setTimeout(moveMap,100);
      else setPendingMapTarget(null);
    };
    // The map ref is already committed when this effect runs; avoid an extra 220ms wait.
    moveMap();
    return()=>{cancelled=true;clearTimeout(timer);traceSearch("map-target-effect-cleanup",{attempts});};
  },[view,pendingMapTarget]);
  const activeFilters=(adult?1:0)+(kids?1:0)+(coupon?1:0)+(eventOnly?1:0)+(level?1:0)+(dayFilters.length?1:0)+(timeFilter?1:0)+(durationFilter!==null?1:0)+(classTypeFilter?1:0)+(maxDistance!==null?1:0);
  const removeCompareStudio=useCallback((studioId:string)=>{
    // Lock briefly so a second row cannot inherit the same tap while the list reflows.
    if(compareRemovalLockRef.current||!compareIdsRef.current.includes(studioId))return;
    compareRemovalLockRef.current=true;
    setTimeout(()=>{compareRemovalLockRef.current=false;},350);
    const nextIds=compareIdsRef.current.filter(id=>id!==studioId);
    compareIdsRef.current=nextIds;
    setCompareIds(nextIds);
    setCompareCache(list=>list.filter(studio=>studio.id!==studioId));
    setCompareClassData(current=>{const next={...current};delete next[studioId];return next;});
    setComparePriceData(current=>{const next={...current};delete next[studioId];return next;});
    setCompareScheduleData(current=>{const next={...current};delete next[studioId];return next;});
    setCompareCouponStates(current=>{const next={...current};delete next[studioId];return next;});
    router.setParams({compareCount:String(nextIds.length)});
  },[router]);
  const closeCompareToast=useCallback(()=>setCompareToast(null),[]);
  // 비교 화면은 이 화면 위에 열린다. 지도 시트에 없는 상세 창은 비교 화면을 가리므로 닫는다.
  const openComparePage=useCallback(()=>{
    setCompareToast(null);
    if(!detailInSheetRef.current){detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);}
    setCompareResultOpen(true);
  },[]);
  const toggleCompare=useCallback((studio:Studio)=>{
    const currentIds=compareIdsRef.current;
    if(currentIds.includes(studio.id)){
      void trackEvent("comparison_remove");
      setCompareToast(null);
      const nextIds=currentIds.filter(id=>id!==studio.id);
      compareIdsRef.current=nextIds;
      setCompareIds(nextIds);
      setCompareCache(list=>list.filter(item=>item.id!==studio.id));
      setCompareClassData(current=>{const next={...current};delete next[studio.id];return next;});
      setComparePriceData(current=>{const next={...current};delete next[studio.id];return next;});
      setCompareScheduleData(current=>{const next={...current};delete next[studio.id];return next;});
      setCompareCouponStates(current=>{const next={...current};delete next[studio.id];return next;});
      router.setParams({compareCount:String(nextIds.length)});
      return;
    }
    if(currentIds.length>=3){
      Alert.alert("비교 제한","학원은 최대 3곳까지 비교할 수 있어요. 먼저 비교 목록에서 한 곳을 제외해 주세요.",compareResultOpen?undefined:[{text:"닫기",style:"cancel"},{text:"비교 페이지로 가기",onPress:openComparePage}]);
      return;
    }
    void trackEvent("comparison_add");
    const nextIds=[...currentIds,studio.id];
    compareIdsRef.current=nextIds;
    setCompareIds(nextIds);
    setCompareCache(list=>[studio,...list.filter(item=>item.id!==studio.id)]);
    router.setParams({compareCount:String(nextIds.length)});
    if(!compareResultOpen)setCompareToast({name:studio.name,count:nextIds.length});
  },[router,compareResultOpen,openComparePage]);
  const toggleFavorite=useCallback((studio:Studio)=>{
    const removing=favoriteIds.includes(studio.id);
    void trackEvent(removing?"favorite_remove":"favorite_add");
    const nextIds=removing?favoriteIds.filter(i=>i!==studio.id):[...favoriteIds,studio.id];
    const nextStudios=removing?favoriteStudios.filter(x=>x.id!==studio.id):[studio,...favoriteStudios.filter(x=>x.id!==studio.id)];
    setFavoriteIds(nextIds);
    setFavoriteStudios(nextStudios);
    // 로그인한 동안 저장한 학원은 동기화 전이라도 계정 것이므로 비로그인 목록에 넣지 않는다.
    const guest=guestFavoritesRef.current;
    if(removing)guestFavoritesRef.current={ids:guest.ids.filter(id=>id!==studio.id),studios:guest.studios.filter(item=>item.id!==studio.id)};
    else if(!favoriteOwner.current&&!favoriteSession.current)guestFavoritesRef.current={ids:nextIds,studios:nextStudios};
    const client=supabase;
    if(client) client.auth.getSession().then(({data})=>{
      const uid=data.session?.user.id;if(!uid)return;
      if(removing) client.from("user_favorites").delete().eq("user_id",uid).eq("studio_id",studio.id).then(({error})=>{if(error)console.warn("Favorite delete sync failed",error);});
      else client.from("user_favorites").upsert({user_id:uid,studio_id:studio.id,studio_snapshot:studio,updated_at:new Date().toISOString()},{onConflict:"user_id,studio_id"}).then(({error})=>{if(error)console.warn("Favorite save sync failed",error);});
    });
  },[favoriteIds,favoriteStudios]);
  const resetFilters=()=>{setAdult(false);setKids(false);setCoupon(false);setEventOnly(false);setLevel(null);setDayFilters([]);setTimeFilter(null);setDurationFilter(null);setClassTypeFilter(null);setMaxDistance(null);};
  const filterSectionCount=(key:FilterSectionKey)=>{
    switch(key){
      case "age":return (adult?1:0)+(kids?1:0);
      case "level":return level?1:0;
      case "classType":return classTypeFilter?1:0;
      case "day":return dayFilters.length;
      case "time":return timeFilter?1:0;
      case "duration":return durationFilter!==null?1:0;
      case "distance":return maxDistance!==null?1:0;
      case "promo":return (coupon?1:0)+(eventOnly?1:0);
    }
  };
  const resetFilterSection=(key:FilterSectionKey)=>{
    switch(key){
      case "age":setAdult(false);setKids(false);break;
      case "level":setLevel(null);break;
      case "classType":setClassTypeFilter(null);break;
      case "day":setDayFilters([]);break;
      case "time":setTimeFilter(null);break;
      case "duration":setDurationFilter(null);break;
      case "distance":setMaxDistance(null);break;
      case "promo":setCoupon(false);setEventOnly(false);break;
    }
  };
  const renderFilterChoices=(key:FilterSectionKey)=>{
    switch(key){
      case "age":return <View style={styles.filterChoices}><Chip label="성인" active={adult} onPress={()=>setAdult(!adult)}/><Chip label="키즈" active={kids} onPress={()=>setKids(!kids)}/></View>;
      case "level":return <View style={styles.filterChoices}>{["입문","초급","중급","고급"].map(v=><Chip key={v} label={v} active={level===v} onPress={()=>setLevel(level===v?null:v)}/>)}</View>;
      case "classType":return <><View style={styles.filterChoices}>{classTypeOptions.length?classTypeOptions.map(v=><Chip key={v} label={v} active={classTypeFilter===v} onPress={()=>setClassTypeFilter(classTypeFilter===v?null:v)}/>):<Text style={styles.filterHint}>등록된 수업 유형 정보가 없습니다.</Text>}</View>{classFilterLoading&&<Text style={styles.filterHint}>선택한 수업 조건을 확인하고 있습니다…</Text>}</>;
      case "day":return <View style={styles.filterChoices}>{WEEKDAY_OPTIONS.map(({label})=><Chip key={label} label={label} active={dayFilters.includes(label)} onPress={()=>setDayFilters(current=>current.includes(label)?current.filter(day=>day!==label):[...current,label])}/>)}</View>;
      case "time":return <View style={styles.filterChoices}>{["오전","오후"].map(v=><Chip key={v} label={v} active={timeFilter===v} onPress={()=>setTimeFilter(timeFilter===v?null:v)}/>)}</View>;
      case "duration":return <View style={styles.filterChoices}>{[40,50,60,70,80,90].map(v=><Chip key={v} label={v+"분"} active={durationFilter===v} onPress={()=>setDurationFilter(durationFilter===v?null:v)}/>)}</View>;
      case "distance":return <><View style={styles.filterChoices}>{[1,3,5,10].map(v=><Chip key={v} label={v+"km"} active={maxDistance===v} onPress={()=>setMaxDistance(maxDistance===v?null:v)}/>)}</View><Text style={styles.filterHint}>현재 지도 중심을 기준으로 계산합니다.</Text></>;
      case "promo":return <View style={styles.filterChoices}><Chip label="1회 쿠폰" active={coupon} onPress={()=>setCoupon(!coupon)}/><Chip label="이벤트" active={eventOnly} onPress={()=>setEventOnly(!eventOnly)}/></View>;
    }
  };
  useEffect(()=>{const x=filterTabX.current[filterCurrent];if(filterOpen&&x!==undefined)filterTabsRef.current?.scrollTo({x:Math.max(0,x-16),animated:true});},[filterCurrent,filterOpen]);
  const filterTabLockUntil=useRef(0);
  const handleFilterScroll=(y:number,atEnd:boolean)=>{
    if(Date.now()<filterTabLockUntil.current)return;
    if(atEnd&&visibleFilterSections.length){const last=visibleFilterSections[visibleFilterSections.length-1].key;if(last!==filterCurrent)setFilterCurrent(last);return;}
    let current:FilterSectionKey=visibleFilterSections[0]?.key||"age";
    for(const section of visibleFilterSections){const top=filterSectionY.current[section.key];if(top!==undefined&&top-24<=y)current=section.key;}
    if(current!==filterCurrent)setFilterCurrent(current);
  };
  const visibleFilterSections=FILTER_SECTIONS.filter(section=>section.key!=="classType"||classTypeOptions.length>0||!!classTypeFilter);
  const resetListFilters=()=>{areaSearchRequestId.current++;if(areaSearchLoadingRef.current){areaSearchLoadingRef.current=false;setAreaSearchSubmitting(false);setBackendState(current=>current==="loading"?"empty":current);}searchSubmitRequestId.current++;setSearchSubmitting(false);resetFilters();setRegionProvince("전체");setRegionCity("전체");setSelectedListRegion("전체");setSearch("");setGlobalSearchStudios([]);setSearchMatches([]);setAreaLocked(false);Keyboard.dismiss();};
  const openDirections=async(studio:Studio,provider:"google"|"kakao"|"naver")=>{
    const lat=Number(studio.lat),lng=Number(studio.lng);
    const hasCoordinates=Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180;
    const destination=String(studio.address||studio.name||"").trim();
    const encodedName=encodeURIComponent(String(studio.name||destination||"발레 학원").trim());

    // External map apps resolve the device's current position themselves; Balletmate sends only the destination.
    const googleUrl="https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(hasCoordinates?lat+","+lng:destination)+"&travelmode=driving";
    const kakaoWebUrl=hasCoordinates
      ?"https://map.kakao.com/link/to/"+encodedName+","+lat+","+lng
      :"https://map.kakao.com/link/search/"+encodeURIComponent(destination);
    const hasNaverCoordinates=hasCoordinates&&lat>=31.43&&lat<=44.35&&lng>=122.37&&lng<=132;
    const naverAppUrl=hasNaverCoordinates
      ?"nmap://route/car?dlat="+lat+"&dlng="+lng+"&dname="+encodedName+"&appname=com.dlehdrb554.balletmate"
      :"nmap://search?query="+encodeURIComponent(destination)+"&appname=com.dlehdrb554.balletmate";
    const naverStoreUrl=Platform.OS==="ios"
      ?"https://apps.apple.com/app/id311867728"
      :"https://play.google.com/store/apps/details?id=com.nhn.android.nmap";
    try{
      if(provider==="google"){
        await Linking.openURL(googleUrl);
        return;
      }
      if(provider==="kakao"){
        await Linking.openURL(kakaoWebUrl);
        return;
      }
      try{
        await Linking.openURL(naverAppUrl);
      }catch{
        await Linking.openURL(naverStoreUrl);
      }
    }catch{
      Alert.alert("길찾기 연결","지도 앱 또는 웹 지도를 열 수 없습니다. 잠시 후 다시 시도해 주세요.");
    }
  };
  const selectMapProvider=async(provider:"google"|"kakao"|"naver")=>{
    setMapProvider(provider);
    await AsyncStorage.setItem("balletmate.mapProvider.v1",provider).catch(()=>{});
    setMapSettingsOpen(false);
    const pending=pendingDirectionsStudio;
    setPendingDirectionsStudio(null);
    if(pending)openDirections(pending,provider);
  };
  const requestDirections=(studio:Studio)=>{
    if(mapProvider){openDirections(studio,mapProvider);return;}
    setPendingDirectionsStudio(studio);
    setMapSettingsOpen(true);
  };

  const retryDetailRequest=async<T,>(task:()=>Promise<T>,attempts=2):Promise<T>=>{
    let lastError:any=null;
    for(let attempt=0;attempt<attempts;attempt++){
      try{return await task();}
      catch(error:any){lastError=error;if(attempt+1<attempts)await new Promise(resolve=>setTimeout(resolve,650*(attempt+1)));}
    }
    throw lastError;
  };
  const retryCanonicalDetail=async(studioId:string,requestId:number)=>{
    if(!supabaseConfigured)return;
    setDetailCanonicalLoading(true);
    setDetailCanonicalError(null);
    try{
      const row=await fetchStudioById(studioId);
      if(requestId!==detailRequestId.current)return;
      if(row)setDetailStudio(mapStudioRecord(row));
      else setDetailCanonicalError("학원 정보를 찾지 못했습니다. 다시 시도해 주세요.");
    }catch(error:any){
      if(requestId===detailRequestId.current){
        setDetailCanonicalError(getUserErrorMessage(error,"학원 정보를 불러오지 못했습니다."));
        console.warn("Canonical studio detail retry failed:",error);
      }
    }finally{
      if(requestId===detailRequestId.current)setDetailCanonicalLoading(false);
    }
  };
  const loadDetailContent=(studioId:string,requestId:number)=>{
    const isCurrent=()=>requestId===detailRequestId.current;
    const markFailed=(part:"수업"|"가격표"|"시간표",error:unknown)=>{
      console.warn("Studio detail content unavailable:",part,error);
      if(isCurrent())setDetailFailedParts(current=>[...current.filter(item=>item!==part),part]);
    };
    setDetailFailedParts([]);
    setClassesLoading(true);
    retryDetailRequest(()=>fetchClassesForStudio(studioId)).then(rows=>{if(isCurrent())setStudioClasses(rows);})
      .catch(error=>markFailed("수업",error))
      .finally(()=>{if(isCurrent())setClassesLoading(false);});
    retryDetailRequest(()=>fetchStudioPublicPrices(studioId)).then(rows=>{if(isCurrent())setStudioPublicPrices(rows);})
      .catch(error=>markFailed("가격표",error));
    retryDetailRequest(()=>fetchStudioPublicSchedules(studioId)).then(rows=>{if(isCurrent())setStudioPublicSchedules(rows);})
      .catch(error=>markFailed("시간표",error));
  };
  const openDetail=async(s:Studio,options?:{full?:boolean})=>{
    const detailStartedAt=Date.now();
    const requestId=++detailRequestId.current;
    detailTrace.current={requestId,studioId:s.id,startedAt:detailStartedAt,surface:view==="map"&&!compareResultOpen?"map-list-sheet":"detail-modal",layoutLogged:false};
    console.info("[BalletmateDetailTrace]",{stage:"detail-open-request",requestId,studioId:s.id,surface:detailTrace.current.surface,at:detailStartedAt});
    void trackEvent("academy_detail_view");
    if(supabase)supabase.rpc("record_studio_detail_view",{p_studio_id:s.id}).then(({error})=>{if(error)console.warn("Studio view metric unavailable:",error.message);});
    setDetailTab("home");
    setDetailExpanded(!!options?.full);
    setDetailOverCompare(compareResultOpen);
    setDetailStudio(s);
    setReviewsFailed(false);
    setDetailCanonicalError(null);
    setDetailCanonicalLoading(!!supabaseConfigured);
    setStudioClasses([]);
    setStudioPublicPrices([]);
    setStudioPublicSchedules([]);
    setStudioOwnerNotices([]);
    setStudioReviews([]);
    setStudioGalleryImages([]);
    setFailedGalleryImageIds([]);
    setDetailEvents([]);
    fetchCouponsForStudio(s.id).then(rows=>{if(requestId===detailRequestId.current)setDetailEvents(rows);}).catch(()=>{});
    if(supabaseConfigured){
      retryDetailRequest(()=>fetchStudioById(s.id)).then(row=>{
        if(requestId!==detailRequestId.current)return;
        if(row){setDetailStudio(mapStudioRecord(row));setDetailCanonicalError(null);}
        else setDetailCanonicalError("학원 정보를 찾지 못했습니다. 다시 시도해 주세요.");
      }).catch((error:any)=>{
        if(requestId===detailRequestId.current){
          setDetailCanonicalError(getUserErrorMessage(error,"학원 정보를 불러오지 못했습니다."));
          console.warn("Canonical studio detail lookup failed:",error);
        }
      }).finally(()=>{if(requestId===detailRequestId.current)setDetailCanonicalLoading(false);});
      loadDetailContent(s.id,requestId);
    }
  };
  openDetailAction.current=openDetail;
    const cleanScheduleDisplay=(value:string)=>String(value||"").replace(/\s*(오픈\s*예정|개강\s*예정|모집\s*예정|모집\s*중|신설\s*예정)\s*$/g,"").trim();
  // 지도 목록 시트: 학원을 고르면 같은 시트에 그 학원이 뜨고 지도가 그 위치로 이동한다.
  openDetailRef.current=(studio:Studio)=>{void openDetail(studio);};
  const selectStudioOnMap=useCallback((studio:Studio)=>{
    if(studio.isKakaoLiveSearch){
      if(studio.sourceUrl)void Linking.openURL(studio.sourceUrl).catch(()=>Alert.alert("카카오맵 연결","장소 페이지를 열 수 없습니다."));
      return;
    }
    setSelected(studio);
    centerStudioAboveSheet(studio);
    openDetailRef.current?.(studio);
  },[centerStudioAboveSheet]);
  // "‹ 목록" or pulling the sheet down: close the detail and go back to the list.
  const clearSelectedStudio=useCallback(()=>{
    detailRequestId.current++;
    setReviewComposerOpen(false);
    setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);setDetailTab("home");setDetailShowTop(false);
    setSelected(null);
  },[]);
  const openStudioDetailFromSheet=useCallback((studio:Studio)=>{openDetailRef.current?.(studio);},[]);
  const handleStudioCardPress=(studio:Studio)=>{
    const pending=studioCardTapRef.current;
    if(pending.timer&&pending.id===studio.id){
      clearTimeout(pending.timer);studioCardTapRef.current={id:"",timer:null};
      setSelected(studio);enterMap();
      const target={latitude:studio.lat,longitude:studio.lng,latitudeDelta:0.009,longitudeDelta:0.009};
      setPendingMapTarget(target);setRegion(target);setSearchedRegion(target);setAreaLocked(false);
      return;
    }
    if(pending.timer)clearTimeout(pending.timer);
    studioCardTapRef.current={id:studio.id,timer:setTimeout(()=>{
      studioCardTapRef.current={id:"",timer:null};
      // 저장 목록에서는 목록을 떠나지 않고 상세를 끝까지 올려 보여준다. 닫으면 보던 목록으로 돌아온다.
      if(view==="favorites"){void openDetail(studio,{full:true});return;}
      setSelected(studio);enterMap();void openDetail(studio);
    },260)};
  };
  const studioCard=useCallback((s:Studio,compact=false)=><Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.name} 학원 상세 보기`} onPress={()=>handleStudioCardPress(s)} style={[styles.studioCard,compact&&styles.compactCard,{backgroundColor:isDark?"#24242A":"#FFFFFF",borderColor:isDark?"#3A3A42":"#E8E6ED"},selected?.id===s.id&&{backgroundColor:isDark?"#2B2B32":"#EAEAEF",borderColor:isDark?"#4A4A53":"#D5D5DC"},searchMatches.some(item=>item.id===s.id)&&{backgroundColor:isDark?"#292930":"#EEEEF1"},compareIds.includes(s.id)&&{backgroundColor:isDark?"#292930":"#EEEEF1"}]}>
    {compact&&<View style={styles.selectedCardHandle}/>}
    <View style={styles.cardTop}><View style={[styles.studioIcon,{backgroundColor:isDark?"#18181D":"#E5E5EA"}]}><MaterialCommunityIcons name="human-female-dance" size={compact?22:28} color={isDark?"#E7E7EC":"#686875"}/></View><View style={{flex:1,minWidth:0}}><View style={{flexDirection:"row",alignItems:"center",gap:3,minWidth:0}}><Text style={[styles.studioName,{flex:1,minWidth:0,fontSize:15}]} numberOfLines={1}>{s.name}</Text><View style={{flexDirection:"row",alignItems:"center",gap:4,flexShrink:0}}><Pressable onPress={e=>{e.stopPropagation();toggleFavorite(s);}} hitSlop={4} style={{width:44,height:44,alignItems:"center",justifyContent:"center",borderRadius:10}} accessibilityRole="button" accessibilityLabel={favoriteIds.includes(s.id)?"찜 해제":"찜하기"} accessibilityState={{selected:favoriteIds.includes(s.id)}}><Ionicons name={favoriteIds.includes(s.id)?"heart":"heart-outline"} size={24} color={favoriteIds.includes(s.id)?"#E64B72":COLORS.purple}/></Pressable><Pressable onPress={e=>{e.stopPropagation();toggleCompare(s);}} hitSlop={4} style={{width:compact?34:44,height:compact?38:44,alignItems:"center",justifyContent:"center",borderRadius:10}} accessibilityRole="button" accessibilityLabel={compareIds.includes(s.id)?"비교에서 제외":"비교에 추가"} accessibilityState={{selected:compareIds.includes(s.id)}}><Ionicons name={compareIds.includes(s.id)?"checkmark-circle":"swap-horizontal-outline"} size={25} color={compareIds.includes(s.id)?"#15966A":COLORS.purple}/></Pressable>{compact&&<Pressable onPress={e=>{e.stopPropagation();setSelected(null);}} hitSlop={4} style={{width:30,height:38,alignItems:"center",justifyContent:"center",borderRadius:10}} accessibilityRole="button" accessibilityLabel="학원 카드 닫기"><Ionicons name="close" size={21} color={COLORS.muted}/></Pressable>}</View></View><View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:6,marginTop:3}}><Text style={styles.studioArea}>{s.area} · {s.rating>0?"⭐ "+s.rating.toFixed(1):"평점 미등록"}</Text><View style={[styles.couponBadge,{backgroundColor:s.coupon?(isDark?"#214536":"#E4F5EB"):(isDark?"#38383F":"#EEEEF1")}]}><Text style={[styles.couponText,{color:s.coupon?(isDark?"#8FE0B0":"#18794E"):(isDark?"#B9B9C2":"#777783")}]}>{s.coupon?"1회 쿠폰":"쿠폰 없음"}</Text></View></View></View></View>
    {s.description&&s.description!=="등록된 소개가 없습니다."&&<Text numberOfLines={2} ellipsizeMode="tail" style={{fontSize:12,lineHeight:19,color:isDark?"#B9B9C2":"#66636F",marginTop:10}}>{cleanPublicText(s.description)}</Text>}
    {s.tags.length>0&&<View style={styles.tagsRow}>{s.tags.slice(0,2).map(t=><View key={t} style={[styles.tag,{backgroundColor:isDark?"#34343B":"#E5E5EA"}]}><Text style={[styles.tagText,{color:isDark?"#D5D5DC":"#555560"}]}>{t}</Text></View>)}</View>}
    {(s.duration>0||!!s.time)&&<View style={[styles.cardBottom,{marginTop:s.tags.length?8:6}]}><Text style={styles.metaText}>{[s.duration>0?s.duration+"분":null,s.time||null].filter(Boolean).join(" · ")}</Text></View>}
  </Pressable>,[studios,favoriteIds,compareIds,toggleFavorite,toggleCompare,router,styles,selected,searchMatches ,isDark,handleStudioCardPress]);
  const renderStudioListItem=useCallback(({item}:{item:Studio})=>studioCard(item),[studioCard]);

  useEffect(()=>{const id=String(routeParams.studioId||"");if(!id||!supabaseConfigured)return;let active=true;fetchStudioById(id).then(row=>{if(active&&row){openDetail(mapStudioRecord(row));if(routeParams.studioTab==="notices")setDetailTab("notices");}}).catch(error=>console.warn("Review destination lookup failed:",error));return()=>{active=false;};},[routeParams.studioId]);
  useEffect(()=>{
    if(Platform.OS!=="android"||reviewPromptInFlight)return;
    let active=true;
    reviewPromptInFlight=true;
    const prompt=async()=>{
      const dismissedKey="balletmate.reviewPrompt.dismissed.v2";
      const legacyKey="balletmate.reviewPrompt.lastShown.v1";
      try{
        const dismissed=await AsyncStorage.getItem(dismissedKey);
        const legacyShown=await AsyncStorage.getItem(legacyKey);
        if(dismissed==="1"||legacyShown){
          if(legacyShown&&dismissed!=="1")await AsyncStorage.setItem(dismissedKey,"1");
          return;
        }
        await new Promise(resolve=>setTimeout(resolve,45000));
        if(!active)return;
        Alert.alert("Balletmate 이용 경험","발레 생활을 더 편리하게 이용하고 계신가요? Play 스토어에서 솔직한 의견을 들려주세요.",[
          {text:"나중에",style:"cancel",onPress:()=>{void AsyncStorage.setItem(dismissedKey,"1").catch(()=>{});}},
          {text:"평가하기",onPress:()=>{void AsyncStorage.setItem(dismissedKey,"1").catch(()=>{});void Linking.openURL("https://play.google.com/store/apps/details?id=com.dlehdrb554.balletmate").catch(()=>Alert.alert("스토어 연결","Play 스토어에서 Balletmate를 검색해 주세요."));}}
        ]);
      }catch{}
      finally{reviewPromptInFlight=false;}
    };
    void prompt();
    return()=>{active=false;};
  },[]);


  // 학원 상세: 지도에서는 목록 시트 안에(같은 시트), 다른 화면(찜 목록 등)에서는 기존 상세 창에 보여준다.
  // 비교 화면을 열어도 지도 시트의 상세는 그대로 아래에 남아, 비교를 닫으면 보던 학원으로 돌아온다.
  const detailInSheet=view==="map"&&!detailOverCompare;
  detailInSheetRef.current=detailInSheet;
  if(detailStudio&&detailInSheet)detailWasOpenOnMap.current=true;
  const studioPeekKey=(detailStudio?.id||"")+":"+fontScale;
  const studioPeekHeight=studioPeekMeasured?.key===studioPeekKey?studioPeekMeasured.height:studioPeekEstimate(fontScale);
  const studioLowestHeight=studioCollapsedHeight(insets.bottom,studioPeekHeight);
  const mapSheetOverlayBottom=(detailInSheet&&detailStudio?studioLowestHeight:mapListSheetCollapsedHeight)+12;
  // 시트를 내리면 학원명과 주소가 보이도록 상세를 맨 위로 올린다.
  const handleMapSheetRaised=(raised:boolean)=>{
    setMapListSheetRaised(raised);
    if(!raised&&detailStudio&&!reviewComposerOpen)detailScrollRef.current?.scrollTo({y:0,animated:false});
  };
  // Changing filters means a new search: when the filter window closes with different conditions,
  // close a detail shown in the map sheet and raise the list to the middle to show the filtered results.
  const filterSignature=JSON.stringify([adult,kids,coupon,eventOnly,level,dayFilters,timeFilter,durationFilter,classTypeFilter,maxDistance]);
  const filterSignatureAtOpen=useRef<string|null>(null);
  useEffect(()=>{
    if(filterOpen){filterSignatureAtOpen.current=filterSignature;return;}
    const before=filterSignatureAtOpen.current;
    filterSignatureAtOpen.current=null;
    if(before===null||before===filterSignature||view!=="map")return;
    if(detailStudio)clearSelectedStudio();
    requestAnimationFrame(()=>listSheetRef.current?.raise());
  },[filterOpen]);
  // Dragging or pinching the map lowers the list so the map is easy to see. A detail being read stays open.
  const handleMapUserGesture=useCallback(()=>{
    // Keep the sheet still while the map owns the active touch gesture.
    setMapMoved(true);
    setMapGesturePending(true);
  },[]);
  useEffect(()=>{
    if(detailStudio||!detailWasOpenOnMap.current)return;
    detailWasOpenOnMap.current=false;
    setSelected(null);
  },[detailStudio]);
  const dInk=isDark?"#F4F0FA":COLORS.ink;
  const dMuted=isDark?"#B9B9C2":COLORS.muted;
  const dSub=isDark?"#9C97A8":"#8F899B";
  const dCard=isDark?"#29292F":"#F7F5FA";
  const dLine=isDark?"#3B3B44":"#ECE8F2";
  const dGap=isDark?"#17151D":"#F5F3F8";
  const dChip=isDark?"#38383F":"#F3F1F6";
  const dChipText=isDark?"#D0D0D8":"#55505F";
  const detailChipStyle={paddingHorizontal:8,paddingVertical:4,borderRadius:6};
  const detailTabColors={isDark,ink:dInk,muted:dMuted,sub:dSub,card:dCard,line:dLine,gap:dGap,chip:dChip};
  // Studio detail (Figma `mian` › "학원 상세 — 디자인 제안" A–B): area · distance line, photo strip, review summary.
  const detailPlaceLabel=(()=>{
    if(!detailStudio)return "";
    let distance:string|null=null;
    if(locationGranted&&currentLocation&&Number.isFinite(detailStudio.lat)&&Number.isFinite(detailStudio.lng)&&(detailStudio.lat!==0||detailStudio.lng!==0)){
      const rad=(value:number)=>value*Math.PI/180;
      const dLat=rad(detailStudio.lat-currentLocation.latitude),dLng=rad(detailStudio.lng-currentLocation.longitude);
      const h=Math.sin(dLat/2)**2+Math.cos(rad(currentLocation.latitude))*Math.cos(rad(detailStudio.lat))*Math.sin(dLng/2)**2;
      const km=6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
      if(Number.isFinite(km))distance=km<1?Math.max(10,Math.round(km*100)*10)+"m":(km<10?km.toFixed(1):String(Math.round(km)))+"km";
    }
    return [detailStudio.area,distance].filter(Boolean).join(" · ");
  })();
  const detailValidGallery=studioGalleryImages.filter((item:any)=>!failedGalleryImageIds.includes(String(item.id))&&item.image_url);
  const detailPhotoUrls:string[]=detailValidGallery.length?detailValidGallery.slice(0,3).map((item:any)=>String(item.image_url)):(detailStudio?.representativeImageUrl&&failedRepresentativeImageUrl!==detailStudio.representativeImageUrl?[detailStudio.representativeImageUrl]:[]);
  const detailPhotoMore=Math.max(0,detailValidGallery.length-3);
  const detailReviewAverage=studioReviews.length?studioReviews.reduce((sum:number,row:any)=>sum+Number(row.rating||0),0)/studioReviews.length:0;
  const detailHandsOnOftenRate=studioReviews.length?studioReviews.filter((row:any)=>row.hands_on_frequency==="자주 해요").length/studioReviews.length:0;
  const detailVerifiedRate=studioReviews.length?studioReviews.filter((row:any)=>!!row.verified_at).length/studioReviews.length:0;
  // How full the detail is (Figma "학원 상세 — 디자인 제안" E·F·G): review-based class times, empty price/schedule, almost-empty studio.
  const detailReviewTimeStats=(()=>{
    const rows=studioReviews.filter((row:any)=>(Array.isArray(row.weekdays)&&row.weekdays.length>0)||row.time_band==="오전"||row.time_band==="오후");
    if(rows.length<3)return null; // One or two answers are not enough to say when students go.
    const days=[0,0,0,0,0,0,0];
    rows.forEach((row:any)=>{if(Array.isArray(row.weekdays))row.weekdays.forEach((day:number)=>{if(day>=0&&day<=6)days[day]++;});});
    const bands={오전:rows.filter((row:any)=>row.time_band==="오전").length,오후:rows.filter((row:any)=>row.time_band==="오후").length};
    const max=Math.max(...days);
    const topDays=max>0?[1,2,3,4,5,6,0].filter(day=>days[day]>=Math.max(1,max*0.75)):[];
    const topBand=bands.오전||bands.오후?(bands.오후>=bands.오전?"오후":"오전"):null;
    const label=[topDays.map(day=>["일","월","화","수","목","금","토"][day]).join("·"),topBand].filter(Boolean).join(" ");
    return label?{count:rows.length,days,bands,label}:null;
  })();
  const detailHasPrice=studioClasses.some(item=>Number(item.price||0)>0)||studioPublicPrices.some(item=>Number(item.amount_krw||0)>0);
  const detailHasSchedule=studioClasses.some((item:any)=>Array.isArray(item.class_sessions)&&item.class_sessions.length>0)||studioPublicSchedules.length>0;
  // 불러오지 못한 정보를 "등록되지 않았다"고 안내하지 않는다.
  const detailPriceFailed=detailFailedParts.includes("수업")||detailFailedParts.includes("가격표");
  const detailScheduleFailed=detailFailedParts.includes("수업")||detailFailedParts.includes("시간표");
  const detailFailedLabel=[...detailFailedParts,...(reviewsFailed?["리뷰"]:[])].join("·");
  const retryDetailContent=()=>{
    if(!detailStudio)return;
    if(detailFailedParts.length)loadDetailContent(detailStudio.id,detailRequestId.current);
    if(reviewsFailed)setReviewsRetry(value=>value+1);
  };
  const detailInfoEmpty=!detailFailedLabel&&!classesLoading&&!studioClasses.length&&!studioPublicPrices.length&&!studioPublicSchedules.length;
  const detailDescriptionText=detailStudio?cleanPublicText(detailStudio.description||"").trim():"";
  const detailIsSparse=!!detailStudio&&!classesLoading&&!reviewsLoading&&!studioGalleryLoading&&!detailCanonicalLoading
    &&detailInfoEmpty&&!studioReviews.length&&!detailPhotoUrls.length&&!detailEvents.length&&!studioOwnerNotices.length
    &&(!detailDescriptionText||detailDescriptionText==="등록된 소개가 없습니다.")&&!detailStudio.websiteUrl;
  const callStudio=(phone?:string)=>{if(phone)Linking.openURL("tel:"+phone).catch(()=>Alert.alert("전화 연결","전화 앱을 열 수 없습니다."));};
  const startNewStudioReview=()=>{setEditingReviewId(null);setReviewRating(5);setReviewPros("");setReviewCons("");setReviewAgeGroup(null);setReviewLevel(null);setReviewWeekdays([]);setReviewTimeBand(null);setReviewDuration(null);setReviewHandsOn(null);void openReviewComposer();};
  const openStudioOwnerRegistration=()=>{if(detailStudio)router.push({pathname:"/studio-manager",params:{studioId:detailStudio.id,studioName:detailStudio.name}});};
  const detailSourceTag=(text:string)=><View style={{alignSelf:"flex-start",paddingHorizontal:6,paddingVertical:2,borderRadius:4,backgroundColor:isDark?"#3A2D50":"#EFEAFB"}}><Text style={{fontSize:9,fontWeight:"700",color:isDark?"#D8C6FF":COLORS.purple}}>{text}</Text></View>;
  const detailOwnerRow=<Pressable onPress={openStudioOwnerRegistration} accessibilityRole="button" style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:16}}>
    <Ionicons name="storefront-outline" size={20} color={dMuted}/>
    <View style={{flex:1,minWidth:0,gap:1}}><Text style={{fontSize:13,fontWeight:"700",color:dInk}}>이 학원 관리자이신가요?</Text><Text style={{fontSize:11,color:dMuted}}>시간표 이미지만 올려도 수강생에게 바로 보여요</Text></View>
    <View style={{flexDirection:"row",alignItems:"center",gap:2}}><Text style={{fontSize:12,fontWeight:"700",color:isDark?"#D8C6FF":COLORS.purple}}>등록하기</Text><Ionicons name="chevron-forward" size={12} color={isDark?"#D8C6FF":COLORS.purple}/></View>
  </Pressable>;
  const detailSectionHead=(title:string,more?:{label:string;onPress:()=>void})=><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
    <Text style={{fontSize:17,fontWeight:"700",color:dInk}}>{title}</Text>
    {more&&<Pressable onPress={more.onPress} hitSlop={8} accessibilityRole="button" style={{flexDirection:"row",alignItems:"center",gap:1}}><Text style={{fontSize:12,fontWeight:"500",color:dSub}}>{more.label}</Text><Ionicons name="chevron-forward" size={13} color={dSub}/></Pressable>}
  </View>;
  const closeStudioDetail=()=>{detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);};
  const detailCloseButton=<Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel="학원 상세정보 닫기" onPress={closeStudioDetail} style={{width:32,height:32,alignItems:"center",justifyContent:"center",borderRadius:16,backgroundColor:isDark?"#292633":"#F3F1F6"}}><Ionicons name="close" size={18} color={dMuted}/></Pressable>;
  const openStudioInfoReport=async()=>{if(!supabase){Alert.alert("제보","로그인이 필요한 기능입니다.");return;}const {data}=await supabase.auth.getSession();if(!data.session){Alert.alert("로그인 필요","학원 정보 제보는 로그인 후 이용할 수 있어요.",[{text:"취소",style:"cancel"},{text:"로그인",onPress:()=>router.push("/account")}]);return;}setReportOpen(true);};
  // Fixed bottom actions of the studio detail: 저장 · 비교 · 길찾기 · 전화 문의.
  const renderDetailFooter=(bottomPad:number)=>{
    if(!detailStudio)return null;
    if(reviewComposerOpen)return <ReviewComposerFooter isDark={isDark} editing={!!editingReviewId} submitting={reviewSubmitting} disabled={reviewPros.trim().length+reviewCons.trim().length<5} bottomPad={bottomPad} onSubmit={()=>{void startStudioReviewSubmission();}} onCancelEdit={cancelStudioReviewEdit}/>;
    const studio=detailStudio;
    const saved=favoriteIds.includes(studio.id);const compared=compareIds.includes(studio.id);
    const canDirections=!!(studio.address||studio.lat);
    return <View style={{flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:16,paddingTop:10,paddingBottom:Math.max(10,bottomPad),backgroundColor:isDark?"#1D1D22":"#FFFFFF",borderTopWidth:1,borderTopColor:dLine}}>
      <Pressable onPress={()=>toggleFavorite(studio)} hitSlop={4} accessibilityRole="button" accessibilityLabel={saved?"저장 해제":"저장"} accessibilityState={{selected:saved}} style={{width:44,height:48,alignItems:"center",justifyContent:"center",gap:1}}><Ionicons name={saved?"heart":"heart-outline"} size={22} color={saved?"#E64B72":dInk}/><Text style={{fontSize:10,fontWeight:"500",color:dMuted}}>저장</Text></Pressable>
      <Pressable onPress={()=>toggleCompare(studio)} hitSlop={4} accessibilityRole="button" accessibilityLabel={compared?"비교에서 제외":"비교에 추가"} accessibilityState={{selected:compared}} style={{width:44,height:48,alignItems:"center",justifyContent:"center",gap:1}}><Ionicons name={compared?"checkmark-circle":"swap-horizontal-outline"} size={22} color={compared?"#15966A":dInk}/><Text style={{fontSize:10,fontWeight:"500",color:dMuted}}>비교</Text></Pressable>
      {canDirections&&<Pressable onPress={()=>requestDirections(studio)} accessibilityRole="button" style={{flex:studio.phone?0:1,width:studio.phone?96:undefined,height:48,borderRadius:12,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:5,borderWidth:studio.phone?1:0,borderColor:isDark?"#4A4652":"#DCD6E6",backgroundColor:studio.phone?"transparent":COLORS.purple}}><Ionicons name="navigate-outline" size={17} color={studio.phone?dInk:"#FFFFFF"}/><Text style={{fontSize:14,fontWeight:"700",color:studio.phone?dInk:"#FFFFFF"}}>길찾기</Text></Pressable>}
      {!!studio.phone&&<Pressable onPress={()=>Linking.openURL("tel:"+studio.phone).catch(()=>Alert.alert("전화 연결","전화 앱을 열 수 없습니다."))} accessibilityRole="button" accessibilityLabel={"전화 문의 "+studio.phone} style={{flex:1,height:48,borderRadius:12,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:5,backgroundColor:COLORS.purple}}><Ionicons name="call-outline" size={17} color="#FFFFFF"/><Text style={{fontSize:14,fontWeight:"700",color:"#FFFFFF"}}>전화 문의</Text></Pressable>}
    </View>;
  };
  const detailFooterComponent=(props:any)=><BottomSheetFooter {...props}>{renderDetailFooter(0)}</BottomSheetFooter>;
  const detailAddressLine=!!(detailStudio?.address||detailStudio?.area)&&<Text numberOfLines={2} style={{fontSize:14,lineHeight:20,color:dMuted,marginTop:4}}>{detailStudio?.address||detailStudio?.area}</Text>;
  // 손잡이(32)를 더한 값이 시트 1단계에서 보이는 높이다.
  const measureStudioPeek=(event:{nativeEvent:{layout:{height:number}}})=>{
    const height=32+Math.ceil(event.nativeEvent.layout.height);
    setStudioPeekMeasured(current=>current?.key===studioPeekKey&&current.height===height?current:{key:studioPeekKey,height});
  };
  const detailBody=detailStudio?(
 <BottomSheetScrollView ref={detailScrollRef} removeClippedSubviews={false} onLayout={event=>{const trace=detailTrace.current;if(trace&&trace.studioId===detailStudio?.id&&!trace.layoutLogged){trace.layoutLogged=true;console.info("[BalletmateDetailTrace]",{stage:"detail-content-layout",requestId:trace.requestId,studioId:trace.studioId,surface:trace.surface,elapsedMs:Date.now()-trace.startedAt,width:event.nativeEvent.layout.width,height:event.nativeEvent.layout.height,at:Date.now()});}}} onScroll={event=>{if(!reviewComposerOpen){handleDetailScroll(event);if(detailTab==="notices"){const {layoutMeasurement,contentOffset,contentSize}=event.nativeEvent;if(contentSize.height-layoutMeasurement.height-contentOffset.y<220)void loadMoreStudioOwnerNotices();}}}} nestedScrollEnabled={Platform.OS==="android"} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{flex:1,minHeight:0}} contentContainerStyle={{paddingHorizontal:0,paddingTop:0,paddingBottom:reviewComposerOpen?Math.max(140,insets.bottom+140):Math.max(10,insets.bottom)+10+48+16}}>{reviewComposerOpen ? <>
  <StudioReviewComposer isDark={isDark} studioName={detailStudio?.name||"학원"} editing={!!editingReviewId} verified={reviewVerified} rating={reviewRating} setRating={setReviewRating} ageGroup={reviewAgeGroup} setAgeGroup={setReviewAgeGroup} level={reviewLevel} setLevel={setReviewLevel} weekdays={reviewWeekdays} toggleWeekday={day=>setReviewWeekdays(current=>current.includes(day)?current.filter(value=>value!==day):[...current,day])} timeBand={reviewTimeBand} setTimeBand={value=>setReviewTimeBand(value as any)} duration={reviewDuration} setDuration={setReviewDuration} handsOn={reviewHandsOn} setHandsOn={value=>setReviewHandsOn(value as any)} pros={reviewPros} setPros={setReviewPros} cons={reviewCons} setCons={setReviewCons} onBack={()=>setReviewComposerOpen(false)} onOpenCode={()=>setAttendanceCodeOpen(true)}/>
 </> : <>

<View>
{detailTab==="home"?<View style={{paddingHorizontal:16,paddingBottom:16}}>
  <View onLayout={measureStudioPeek} style={{paddingTop:4}}>
    <View style={{flexDirection:"row",alignItems:"flex-start",gap:8}}>
      <Text numberOfLines={2} style={{flex:1,minWidth:0,fontSize:22,lineHeight:30,fontWeight:"700",color:dInk}}>{detailStudio.name}</Text>
      {detailCloseButton}
    </View>
    {detailAddressLine}
  </View>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:4,marginTop:4}}>
    {!!detailPlaceLabel&&<Text style={{fontSize:13,color:dMuted}}>{detailPlaceLabel}</Text>}
    {!!detailPlaceLabel&&<Text style={{fontSize:13,color:dSub}}>·</Text>}
    {detailStudio.rating>0||studioReviews.length>0?<Text style={{fontSize:13,fontWeight:"700",color:dInk}}>★ {(detailStudio.rating>0?detailStudio.rating:detailReviewAverage).toFixed(1)}</Text>:<Text style={{fontSize:13,color:dSub}}>{reviewsFailed?"리뷰 확인 안 됨":"아직 리뷰 없음"}</Text>}
    {studioReviews.length>0&&<Text style={{fontSize:13,color:dMuted}}>({studioReviews.length})</Text>}
  </View>
  {(detailStudio.adult||detailStudio.kids||detailStudio.coupon||detailEvents.length>0)&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:6,marginTop:10}}>
    {detailStudio.adult&&<View style={[detailChipStyle,{backgroundColor:dChip}]}><Text style={{fontSize:11,fontWeight:"700",color:dChipText}}>성인반</Text></View>}
    {detailStudio.kids&&<View style={[detailChipStyle,{backgroundColor:dChip}]}><Text style={{fontSize:11,fontWeight:"700",color:dChipText}}>키즈반</Text></View>}
    {detailStudio.coupon&&<View style={[detailChipStyle,{backgroundColor:isDark?"#214536":"#E4F5EB"}]}><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#8FE0B0":"#18794E"}}>1회 쿠폰</Text></View>}
    {detailEvents.length>0&&<View style={[detailChipStyle,{backgroundColor:isDark?"#3A2D50":COLORS.pale}]}><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#D8C6FF":COLORS.purple}}>{detailEvents[0].discount_text?"이벤트 "+detailEvents[0].discount_text:"이벤트"}</Text></View>}
  </View>}
  {detailPhotoUrls.length>0&&<Pressable onPress={()=>setDetailTab("photos")} accessibilityRole="button" accessibilityLabel="학원 사진 보기" style={{flexDirection:"row",gap:4,height:96,marginTop:14,borderRadius:12,overflow:"hidden"}}>
    {detailPhotoUrls.map((url,index)=><View key={url} style={{flex:index===0?2:1,backgroundColor:dCard}}>
      <Image source={{uri:url}} style={{width:"100%",height:"100%"}} resizeMode="cover"/>
      {index===detailPhotoUrls.length-1&&detailPhotoMore>0&&<View style={{position:"absolute",left:0,right:0,top:0,bottom:0,backgroundColor:"rgba(20,16,32,0.45)",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:15,fontWeight:"700",color:"#FFFFFF"}}>+{detailPhotoMore}</Text></View>}
    </View>)}
  </Pressable>}
</View>:<View onLayout={detailInSheet&&!mapListSheetRaised?measureStudioPeek:undefined} style={{paddingLeft:16,paddingRight:12,paddingTop:6,paddingBottom:6}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
    <Text numberOfLines={1} style={{flex:1,minWidth:0,fontSize:17,fontWeight:"700",color:dInk}}>{detailStudio.name}</Text>
    {detailCloseButton}
  </View>
  {detailInSheet&&!mapListSheetRaised&&detailAddressLine}
</View>}
{!(detailTab==="home"&&detailIsSparse)&&<View style={{flexDirection:"row",paddingHorizontal:8,borderBottomWidth:1,borderBottomColor:dLine,marginBottom:0}}>{([{id:"home",label:"홈"},{id:"price",label:"수강료"},{id:"schedule",label:"시간표"},{id:"reviews",label:studioReviews.length?"리뷰 "+studioReviews.length:"리뷰"},{id:"photos",label:"사진"},{id:"notices",label:"소식"}] as const).map(tab=><Pressable key={tab.id} onPress={()=>{setDetailShowTop(false);detailScrollRef.current?.scrollTo({y:0,animated:false});setDetailTab(tab.id);}} accessibilityRole="tab" accessibilityState={{selected:detailTab===tab.id}} style={{flex:1,minWidth:0,alignItems:"center",paddingTop:12}}><Text numberOfLines={1} style={{fontSize:14,fontWeight:detailTab===tab.id?"700":"500",color:detailTab===tab.id?dInk:dSub}}>{tab.label}</Text><View style={{alignSelf:"stretch",height:2,marginTop:10,borderRadius:1,backgroundColor:detailTab===tab.id?dInk:"transparent"}}/></Pressable>)}</View>}
</View>
{!!detailFailedLabel&&<View style={{marginHorizontal:12,marginBottom:8,padding:10,borderRadius:10,backgroundColor:isDark?"#2A2418":"#FFF8E8",flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}><Text style={{flex:1,fontSize:12,color:isDark?"#F0D9A8":"#8B641B"}}>{detailFailedLabel} 정보를 불러오지 못했어요</Text><Pressable onPress={retryDetailContent} hitSlop={8} accessibilityRole="button" style={{paddingHorizontal:10,paddingVertical:6,borderRadius:8,backgroundColor:isDark?"#4A3D20":"#F6E7C1"}}><Text style={{fontSize:12,fontWeight:"700",color:isDark?"#F0D9A8":"#8B641B"}}>재시도</Text></Pressable></View>}{detailCanonicalLoading&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,paddingVertical:8}}><ActivityIndicator size="small" color={COLORS.purple}/><Text style={styles.photoCredit}>학원 정보 동기화 중…</Text></View>}
{!!detailCanonicalError&&<View style={{marginHorizontal:12,marginBottom:8,padding:10,borderRadius:10,backgroundColor:isDark?"#2A1C1C":"#FFF1F0",flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{flex:1,fontSize:12,color:"#A53A35"}}>일부 상세 정보 갱신 실패</Text><Pressable disabled={detailCanonicalLoading} onPress={()=>retryCanonicalDetail(detailStudio!.id,detailRequestId.current)} style={{paddingHorizontal:10,paddingVertical:6,backgroundColor:"#FCE1DE",borderRadius:8}}><Text style={{fontSize:12,fontWeight:"700",color:"#A53A35"}}>재시도</Text></Pressable></View>}
{detailStudio&&<>
 {detailTab==="home"&&detailIsSparse&&<>
   <View style={{paddingHorizontal:16,gap:16,paddingBottom:4}}>
     <View style={{flexDirection:"row",gap:8,padding:12,borderRadius:12,backgroundColor:dCard}}>
       <Ionicons name="information-circle-outline" size={16} color={dSub}/>
       <View style={{flex:1,minWidth:0,gap:2}}><Text style={{fontSize:13,fontWeight:"700",color:dInk}}>아직 등록된 정보가 많지 않아요</Text><Text style={{fontSize:12,lineHeight:18,color:dMuted}}>수업·가격·사진은 학원이나 수강생이 알려주면 채워져요.{detailStudio.phone?" 지금은 전화로 물어보는 게 가장 빨라요.":""}</Text></View>
     </View>
   </View>
   <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:16}}>
     {detailSectionHead("위치")}
     <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
       <Ionicons name="location-outline" size={16} color={dMuted}/>
       <Text style={{flex:1,minWidth:0,fontSize:13,fontWeight:"500",color:dInk}}>{detailStudio.address||detailStudio.area||"주소 정보 없음"}</Text>
       {!!detailStudio.address&&<Pressable onPress={()=>{Clipboard.setStringAsync(detailStudio.address||"").then(()=>Alert.alert("주소 복사","주소를 복사했어요.")).catch(()=>Alert.alert("주소 복사","주소를 복사하지 못했어요."));}} hitSlop={6} accessibilityRole="button" accessibilityLabel="주소 복사" style={{flexDirection:"row",alignItems:"center",gap:3,paddingHorizontal:8,paddingVertical:5,borderRadius:8,borderWidth:1,borderColor:isDark?"#4A4652":"#DCD6E6"}}><Ionicons name="copy-outline" size={12} color={dMuted}/><Text style={{fontSize:11,fontWeight:"700",color:dMuted}}>복사</Text></Pressable>}
     </View>
     {!!detailStudio.phone&&<View style={{flexDirection:"row",alignItems:"center",gap:6}}><Ionicons name="call-outline" size={16} color={dMuted}/><Text style={{fontSize:13,fontWeight:"500",color:dInk}}>{detailStudio.phone}</Text></View>}
   </View>
   <View style={{height:8,backgroundColor:dGap}}/>
   <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:12}}>
     {detailSectionHead("이 학원을 알고 계신가요?")}
     <View style={{flexDirection:"row",alignItems:"center",gap:10,padding:14,borderRadius:12,borderWidth:1,borderColor:isDark?"#4A3D6B":"#D9CFFB",backgroundColor:isDark?"#24212D":palette.bg}}>
       <Ionicons name="create-outline" size={20} color={isDark?"#D8C6FF":COLORS.purple}/>
       <View style={{flex:1,minWidth:0,gap:2}}><Text style={{fontSize:13,fontWeight:"700",color:dInk}}>다녀보셨다면 첫 리뷰를</Text><Text style={{fontSize:12,lineHeight:18,color:dMuted}}>요일·시간대·핸즈온을 남겨주시면 다른 분들께 큰 도움이 돼요</Text></View>
       <Pressable onPress={startNewStudioReview} accessibilityRole="button" style={{paddingHorizontal:10,paddingVertical:7,borderRadius:8,backgroundColor:COLORS.purple}}><Text style={{fontSize:12,fontWeight:"700",color:"#FFFFFF"}}>리뷰 쓰기</Text></Pressable>
     </View>
     <View style={{flexDirection:"row",alignItems:"center",gap:10,padding:14,borderRadius:12,borderWidth:1,borderColor:dLine}}>
       <Ionicons name="storefront-outline" size={20} color={dMuted}/>
       <View style={{flex:1,minWidth:0,gap:2}}><Text style={{fontSize:13,fontWeight:"700",color:dInk}}>이 학원 관리자이신가요?</Text><Text style={{fontSize:12,lineHeight:18,color:dMuted}}>시간표 이미지만 올려도 바로 보여요</Text></View>
       <Pressable onPress={openStudioOwnerRegistration} accessibilityRole="button" style={{paddingHorizontal:10,paddingVertical:7,borderRadius:8,backgroundColor:dChip}}><Text style={{fontSize:12,fontWeight:"700",color:dInk}}>등록하기</Text></Pressable>
     </View>
     <Pressable onPress={()=>{void openStudioInfoReport();}} hitSlop={6} accessibilityRole="button" style={{flexDirection:"row",alignItems:"center",gap:2,alignSelf:"flex-start",paddingTop:4}}><Text style={{fontSize:12,fontWeight:"700",color:dMuted}}>주소·전화번호가 다르면 알려주세요</Text><Ionicons name="chevron-forward" size={14} color={dMuted}/></Pressable>
   </View>
 </>}
 {detailTab==="home"&&!detailIsSparse&&<>
   {(()=>{const durations=Array.from(new Set([...studioClasses.map(item=>Number(item.duration_minutes||0)),...(detailStudio.classDurations||[]).map(Number),Number(detailStudio.duration||0)].filter(value=>value>0))).sort((a,b)=>a-b);const durationCounts=new Map<number,number>();studioClasses.forEach(item=>{const value=Number(item.duration_minutes||0);if(value>0)durationCounts.set(value,(durationCounts.get(value)||0)+1);});const durationRank=[...durationCounts.entries()].sort((x,y)=>y[1]-x[1]);const durationMode=durationRank.length>1&&durationRank[0][1]>=2&&durationRank[0][1]>durationRank[1][1]?durationRank[0][0]:null;const classPrices=studioClasses.map(item=>Number(item.price||0)).filter(value=>value>0);const publicPrices=studioPublicPrices.map(item=>Number(item.amount_krw||0)).filter(value=>value>0);const amounts=classPrices.length?classPrices:publicPrices;const won=(value:number)=>value%10000===0?(value/10000).toLocaleString("ko-KR")+"만":value.toLocaleString("ko-KR");const priceLabel=amounts.length?(Math.min(...amounts)===Math.max(...amounts)?won(amounts[0])+"원":won(Math.min(...amounts))+"~"+won(Math.max(...amounts))+"원"):detailPriceFailed?"확인 안 됨":"학원에 문의";const pricePeriod=amounts.length?(classPrices.length?"수업 등록 가격":(studioPublicPrices.find(item=>Number(item.amount_krw||0)>0)?.price_period||"등록된 가격표")):null;const reviewTime=!detailHasSchedule?detailReviewTimeStats:null;const cells:{icon:any;label:string;value:string;note?:string|null;muted?:boolean;tag?:string;ask?:boolean}[]=[
     reviewTime?{icon:"time-outline",label:"수강생이 다니는 때",value:reviewTime.label,note:durations.length>1?"수업 "+durations[0]+"~"+durations[durations.length-1]+"분":durations.length?"수업 "+durations[0]+"분":null,tag:"리뷰 "+reviewTime.count+"개 기준"}:{icon:"time-outline",label:"수업 시간",value:durations.length>1?durations[0]+"~"+durations[durations.length-1]+"분":durations.length?durations[0]+"분":"정보 없음",note:durations.length>1?(durationMode?durationMode+"분 수업이 가장 많아요":"수업 "+durations.length+"종"):null,muted:!durations.length},
     {icon:"wallet-outline",label:"월 수강료",value:priceLabel,note:pricePeriod,muted:!amounts.length,ask:!amounts.length},
     {icon:"person-outline",label:"대상",value:[detailStudio.adult?"성인":null,detailStudio.kids?"키즈":null].filter(Boolean).join(" · ")||"정보 없음",muted:!detailStudio.adult&&!detailStudio.kids},
     {icon:"bar-chart-outline",label:"레벨",value:detailStudio.level.join(" · ")||"정보 없음",muted:!detailStudio.level.length}];
   return <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:16}}>
     {detailSectionHead("한눈에 보기",{label:"수강료 자세히",onPress:()=>setDetailTab("price")})}
     <View style={{flexDirection:"row",flexWrap:"wrap",gap:12}}>{cells.map(cell=><View key={cell.label} style={{width:"46%",flexGrow:1,padding:16,borderRadius:12,backgroundColor:cell.ask?"transparent":dCard,borderWidth:cell.ask?1:0,borderStyle:"dashed",borderColor:isDark?"#4A4652":"#DCD6E6",gap:8}}>
       <View style={{flexDirection:"row",alignItems:"center",gap:4}}><Ionicons name={cell.icon} size={14} color={dSub}/><Text style={{fontSize:12,color:dMuted}}>{cell.label}</Text></View>
       <Text numberOfLines={2} style={{fontSize:16,fontWeight:"700",color:cell.muted?dSub:dInk}}>{cell.value}</Text>
       {!!cell.note&&<Text numberOfLines={1} style={{fontSize:12,marginTop:-4,color:dSub}}>{cell.note}</Text>}
       {!!cell.tag&&detailSourceTag(cell.tag)}
       {cell.ask&&!!detailStudio.phone&&<Pressable onPress={()=>callStudio(detailStudio.phone)} hitSlop={6} accessibilityRole="button" style={{flexDirection:"row",alignItems:"center",gap:2}}><Text style={{fontSize:12,fontWeight:"700",color:isDark?"#D8C6FF":COLORS.purple}}>전화로 물어보기</Text><Ionicons name="chevron-forward" size={12} color={isDark?"#D8C6FF":COLORS.purple}/></Pressable>}
     </View>)}</View>
     {!detailHasPrice&&!detailHasSchedule&&!detailPriceFailed&&!detailScheduleFailed&&<View style={{flexDirection:"row",alignItems:"center",gap:10,padding:16,borderRadius:12,backgroundColor:isDark?"#2A2340":COLORS.pale}}>
       <Ionicons name="chatbubble-ellipses-outline" size={18} color={isDark?"#E0D4FF":COLORS.purple}/>
       <View style={{flex:1,minWidth:0,gap:1}}><Text style={{fontSize:13,fontWeight:"700",color:dInk}}>가격·시간표는 아직 등록 전이에요</Text><Text style={{fontSize:12,lineHeight:18,color:dMuted}}>전화로 물어볼 때 "성인 입문반 시간·수강료"를 여쭤보세요</Text></View>
       {!!detailStudio.phone&&<Pressable onPress={()=>callStudio(detailStudio.phone)} accessibilityRole="button" accessibilityLabel="전화로 물어보기" style={{flexDirection:"row",alignItems:"center",gap:3,paddingHorizontal:10,paddingVertical:7,borderRadius:8,backgroundColor:COLORS.purple}}><Ionicons name="call-outline" size={13} color="#FFFFFF"/><Text style={{fontSize:12,fontWeight:"700",color:"#FFFFFF"}}>전화</Text></Pressable>}
     </View>}
     {detailEvents.map(event=>{const end=event.ends_at?new Date(event.ends_at):null;const endLabel=end&&Number.isFinite(end.getTime())?`${end.getMonth()+1}/${end.getDate()}까지`:"상시";return <View key={event.id} style={{flexDirection:"row",alignItems:"center",gap:8,padding:16,borderRadius:12,backgroundColor:isDark?"#2A2340":COLORS.pale}}>
       <Ionicons name="gift-outline" size={18} color={isDark?"#E0D4FF":COLORS.purple}/>
       <View style={{flex:1,minWidth:0,gap:1}}>
         <Text numberOfLines={2} style={{fontSize:13,fontWeight:"700",color:dInk}}>{event.title}{event.discount_text?" "+event.discount_text:""}</Text>
         <Text numberOfLines={2} style={{fontSize:12,color:dMuted}}>{endLabel}{detailStudio.coupon?" · 1회 체험 쿠폰도 있어요":""}</Text>
       </View>
     </View>;})}
   </View>;})()}
   <View style={{height:8,backgroundColor:dGap}}/>
   <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:16}}>
     {detailSectionHead(studioReviews.length?"리뷰 "+studioReviews.length:"리뷰",studioReviews.length?{label:"전체 보기",onPress:()=>setDetailTab("reviews")}:undefined)}
     {reviewsLoading&&!studioReviews.length?<ActivityIndicator color={COLORS.purple}/>:studioReviews.length?<>
       <View style={{flexDirection:"row",alignItems:"center",gap:16}}>
         <View style={{alignItems:"center"}}><Text style={{fontSize:28,fontWeight:"700",color:dInk}}>{detailReviewAverage.toFixed(1)}</Text><Text style={{fontSize:12,fontWeight:"700",color:"#F2B544"}}>{"★".repeat(Math.round(detailReviewAverage))}{"☆".repeat(5-Math.round(detailReviewAverage))}</Text></View>
         <View style={{flex:1,minWidth:0,gap:7}}>{[{label:"핸즈온 자주 해요",value:detailHandsOnOftenRate},{label:"수강 인증 리뷰",value:detailVerifiedRate}].map(bar=><View key={bar.label} style={{gap:3}}>
           <View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{fontSize:12,color:dMuted}}>{bar.label}</Text><Text style={{fontSize:12,fontWeight:"700",color:dInk}}>{Math.round(bar.value*100)}%</Text></View>
           <View style={{height:6,borderRadius:3,backgroundColor:isDark?"#38383F":"#EDEAF2",overflow:"hidden"}}><View style={{width:`${Math.round(bar.value*100)}%`,height:6,borderRadius:3,backgroundColor:COLORS.purple}}/></View>
         </View>)}</View>
       </View>
       {(()=>{const item:any=studioReviews[0];const date=item?.created_at?new Date(item.created_at):null;const meta=[item.age_group,item.level,Array.isArray(item.weekdays)&&item.weekdays.length?item.weekdays.map((d:number)=>["일","월","화","수","목","금","토"][d]).join("·"):null,item.time_band,item.hands_on_frequency?"핸즈온 "+item.hands_on_frequency:null].filter(Boolean).join(" · ");return <Pressable onPress={()=>setDetailTab("reviews")} style={{padding:16,borderRadius:12,borderWidth:1,borderColor:dLine,gap:8}}>
         <View style={{flexDirection:"row",alignItems:"center",gap:6}}><Text style={{fontSize:12,fontWeight:"700",color:"#F2B544"}}>{"★".repeat(Number(item.rating))}{"☆".repeat(5-Number(item.rating))}</Text>{!!item.verified_at&&<View style={{flexDirection:"row",alignItems:"center",gap:3}}><Ionicons name="checkmark-circle-outline" size={12} color={isDark?"#8FE0B0":"#18794E"}/><Text style={{fontSize:12,fontWeight:"700",color:isDark?"#8FE0B0":"#18794E"}}>수강 인증</Text></View>}<View style={{flex:1}}/>{!!date&&Number.isFinite(date.getTime())&&<Text style={{fontSize:12,color:dSub}}>{`${date.getMonth()+1}.${String(date.getDate()).padStart(2,"0")}`}</Text>}</View>
         <Text numberOfLines={3} style={{fontSize:14,lineHeight:21,color:dInk}}>{cleanPublicText(item.pros||item.content||item.cons)||"내용 없음"}</Text>
         {!!meta&&<Text numberOfLines={1} style={{fontSize:12,color:dSub}}>{meta}</Text>}
       </Pressable>;})()}
     </>:<Text style={{fontSize:12,color:dMuted}}>{reviewsFailed?"리뷰를 불러오지 못했어요.":"아직 리뷰가 없어요. 다녀보셨다면 첫 리뷰를 남겨 주세요."}</Text>}
   </View>
   {!!(detailStudio.address||detailStudio.area)&&<>
   <View style={{height:8,backgroundColor:dGap}}/>
   <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:16}}>
     {detailSectionHead("위치")}
     <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
       <Ionicons name="location-outline" size={16} color={dMuted}/>
       <Text style={{flex:1,minWidth:0,fontSize:13,fontWeight:"500",color:dInk}}>{detailStudio.address||detailStudio.area}</Text>
       {!!detailStudio.address&&<Pressable onPress={()=>{Clipboard.setStringAsync(detailStudio.address||"").then(()=>Alert.alert("주소 복사","주소를 복사했어요.")).catch(()=>Alert.alert("주소 복사","주소를 복사하지 못했어요."));}} hitSlop={6} accessibilityRole="button" accessibilityLabel="주소 복사" style={{flexDirection:"row",alignItems:"center",gap:3,paddingHorizontal:8,paddingVertical:5,borderRadius:8,borderWidth:1,borderColor:isDark?"#4A4652":"#DCD6E6"}}><Ionicons name="copy-outline" size={12} color={dMuted}/><Text style={{fontSize:11,fontWeight:"700",color:dMuted}}>복사</Text></Pressable>}
     </View>
   </View>
   </>}
   {studioOwnerNotices.length>0&&<>
   <View style={{height:8,backgroundColor:dGap}}/>
   <View style={{paddingHorizontal:16,paddingTop:28,paddingBottom:28,gap:16}}>
     {detailSectionHead("학원 소식",{label:"전체 보기",onPress:()=>setDetailTab("notices")})}
     {studioOwnerNotices.slice(0,2).map(item=>{const date=item?.created_at?new Date(item.created_at):null;return <Pressable key={"home-notice-"+String(item?.id??"notice")} onPress={()=>setDetailTab("notices")} style={{flexDirection:"row",alignItems:"center",gap:8,paddingBottom:10,borderBottomWidth:1,borderBottomColor:dLine}}>
       <View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={1} style={{fontSize:13,fontWeight:"700",color:dInk}}>{cleanPublicText(item?.title)||"공지"}</Text><Text numberOfLines={1} style={{fontSize:12,color:dMuted}}>{cleanPublicText(item?.body)||""}</Text></View>
       {!!date&&Number.isFinite(date.getTime())&&<Text style={{fontSize:12,color:dSub}}>{`${date.getMonth()+1}.${String(date.getDate()).padStart(2,"0")}`}</Text>}
     </Pressable>;})}
   </View>
   </>}
   <View style={{paddingHorizontal:16,paddingTop:20,paddingBottom:32,gap:8,backgroundColor:dGap}}>
     <Text style={{fontSize:12,lineHeight:18,color:dSub}}>가격과 시간표는 학원 또는 관리자에게 확인된 정보만 보여드려요. 최신 정보는 학원에 확인해 주세요.</Text>
     <Pressable onPress={()=>{void openStudioInfoReport();}} hitSlop={6} accessibilityRole="button" style={{flexDirection:"row",alignItems:"center",gap:2,alignSelf:"flex-start"}}><Text style={{fontSize:12,fontWeight:"700",color:dMuted}}>정보가 다르면 알려주세요</Text><Ionicons name="chevron-forward" size={14} color={dMuted}/></Pressable>
   </View>
 </>}
{(detailTab==="price"||detailTab==="schedule")&&classesLoading&&<ActivityIndicator color={COLORS.purple} style={{margin:32}}/>}
{(detailTab==="price"||detailTab==="schedule")&&!classesLoading&&(detailTab==="price"?(!detailHasPrice&&!studioPublicPrices.length):(!detailHasSchedule))&&<View>
 <View style={{alignItems:"center",gap:8,paddingTop:28,paddingBottom:28,paddingHorizontal:16}}>
   <View style={{width:48,height:48,borderRadius:24,alignItems:"center",justifyContent:"center",backgroundColor:dCard}}><Ionicons name={detailTab==="price"?"wallet-outline":"calendar-outline"} size={24} color={dSub}/></View>
   <Text style={{fontSize:15,fontWeight:"700",color:dInk,marginTop:4}}>{detailTab==="price"?(detailPriceFailed?"수강료를 불러오지 못했어요":"아직 수강료가 등록되지 않았어요"):(detailScheduleFailed?"시간표를 불러오지 못했어요":"아직 시간표가 등록되지 않았어요")}</Text>
   <Text style={{fontSize:13,color:dMuted,textAlign:"center"}}>{detailStudio.phone?"학원에 바로 물어보거나, 수강생 리뷰로 대략 확인해 보세요":"수강생 리뷰로 대략 확인해 보세요"}</Text>
   {!!detailStudio.phone&&<Pressable onPress={()=>callStudio(detailStudio.phone)} accessibilityRole="button" style={{alignSelf:"stretch",marginTop:12,height:48,borderRadius:12,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:5,backgroundColor:COLORS.purple}}><Ionicons name="call-outline" size={16} color="#FFFFFF"/><Text style={{fontSize:14,fontWeight:"700",color:"#FFFFFF"}}>{detailTab==="price"?"전화로 수강료 물어보기":"전화로 시간표 물어보기"}</Text></Pressable>}
 </View>
 {detailTab==="schedule"&&!!detailReviewTimeStats&&<>
 <View style={{height:8,backgroundColor:dGap}}/>
 <View style={{paddingTop:28,paddingBottom:28,paddingHorizontal:16,gap:16}}>
   {detailSectionHead("수강생들이 다니는 시간")}
   <View style={{flexDirection:"row",alignItems:"center",gap:6}}>{detailSourceTag("리뷰 "+detailReviewTimeStats.count+"개 기준")}<Text style={{fontSize:12,color:dSub}}>학원이 확인한 정보는 아니에요</Text></View>
   {(()=>{const max=Math.max(1,...detailReviewTimeStats.days);return <View style={{flexDirection:"row",alignItems:"flex-end",gap:6}}>{[1,2,3,4,5,6,0].map(day=>{const count=detailReviewTimeStats.days[day];const top=count>0&&count>=max*0.75;return <View key={day} style={{flex:1,alignItems:"center",gap:5}}>
     <Text style={{fontSize:12,fontWeight:"700",color:top?(isDark?"#D8C6FF":COLORS.purple):dSub}}>{count?String(count):" "}</Text>
     <View style={{width:28,height:Math.max(3,Math.round(64*count/max)),borderRadius:6,backgroundColor:top?COLORS.purple:(count?(isDark?"#4A3D6B":"#D9CFFB"):(isDark?"#38383F":"#EDEAF2"))}}/>
     <Text style={{fontSize:12,fontWeight:"700",color:top?dInk:dMuted}}>{["일","월","화","수","목","금","토"][day]}</Text>
   </View>;})}</View>;})()}
   <View style={{flexDirection:"row",gap:8}}>{(["오전","오후"] as const).map(band=>{const count=detailReviewTimeStats.bands[band];const top=count>0&&count>=Math.max(detailReviewTimeStats.bands.오전,detailReviewTimeStats.bands.오후);return <View key={band} style={{flex:1,flexDirection:"row",justifyContent:"space-between",paddingHorizontal:16,paddingVertical:12,borderRadius:12,backgroundColor:top?(isDark?"#2A2340":COLORS.pale):dCard}}><Text style={{fontSize:13,fontWeight:"700",color:top?(isDark?"#D8C6FF":COLORS.purple):dMuted}}>{band}</Text><Text style={{fontSize:13,fontWeight:"700",color:top?(isDark?"#D8C6FF":COLORS.purple):dMuted}}>{count}명</Text></View>;})}</View>
 </View>
 </>}
 <View style={{height:8,backgroundColor:dGap}}/>
 <View style={{paddingHorizontal:16}}>{detailOwnerRow}</View>
</View>}
{detailTab==="price"&&!classesLoading&&(detailHasPrice||studioPublicPrices.length>0)&&<PriceTab c={detailTabColors} classes={studioClasses} publicPrices={studioPublicPrices} events={detailEvents} coupon={!!detailStudio.coupon} onOpenImage={(url,group)=>openPhotoViewer(url,group,"학원이 올린 가격표")} onReport={()=>{void openStudioInfoReport();}}/>}
{detailTab==="schedule"&&!classesLoading&&detailHasSchedule&&<ScheduleTab key={detailStudio.id} c={detailTabColors} classes={studioClasses} publicSchedules={studioPublicSchedules} onOpenImage={(url,group)=>openPhotoViewer(url,group,"학원이 올린 시간표")} onReport={()=>{void openStudioInfoReport();}}/>}
{detailTab==="reviews"&&<ReviewsTab key={detailStudio.id} c={detailTabColors} reviews={studioReviews} loading={reviewsLoading} failed={reviewsFailed} myUserId={reviewUserId} onWrite={startNewStudioReview} onEdit={beginStudioReviewEdit} onDelete={deleteStudioReview} onReport={id=>setReviewReportTarget(id)} cleanText={value=>cleanPublicText(value)||""}/>}
{detailTab==="photos"&&<PhotosTab key={detailStudio.id} c={detailTabColors} images={studioGalleryImages} loading={studioGalleryLoading} failedIds={failedGalleryImageIds} onOpen={openPhotoViewer} onFail={id=>setFailedGalleryImageIds(current=>current.includes(id)?current:[...current,id])} onOwner={openStudioOwnerRegistration}/>}
{detailTab==="notices"&&<NoticesTab key={detailStudio.id} c={detailTabColors} notices={studioOwnerNotices} loading={studioOwnerNoticesLoading} hasMore={studioOwnerNoticesHasMore} events={detailEvents} description={detailDescriptionText} websiteUrl={detailStudio.websiteUrl} sourceUrl={detailStudio.sourceUrl} cleanText={value=>cleanPublicText(value)||""} onReport={()=>{void openStudioInfoReport();}}/>}</>}</>}
</BottomSheetScrollView>
  ):null;
  const compareToastView=compareToast&&!compareResultOpen?<CompareToast key={compareToast.name+compareToast.count} name={compareToast.name} count={compareToast.count} bottom={floatingNavClearance(insets.bottom)} onGo={openComparePage} onClose={closeCompareToast}/>:null;
  return <SafeAreaView edges={["top","left","right"]} style={styles.safe}><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
    {/* 저장 화면에서는 검색·필터 머리를 숨기고 저장 머리만 보여준다 (Figma 157:2766) */}
    <View style={[styles.topBar,view==="favorites"&&{display:"none"}]}>
    <View style={styles.header}>
      <Image source={UI_ICONS.wordmark} style={styles.wordmark} resizeMode="contain" accessibilityRole="header" accessibilityLabel="Balletmate"/>
      <View style={{flexDirection:"row",alignItems:"center",gap:16}}>
        <Pressable hitSlop={10} onPress={()=>router.push("/notifications")} accessibilityRole="button" accessibilityLabel={unreadNotificationCount>0?`알림함, 읽지 않은 알림 ${unreadNotificationCount}개`:"알림함"}>
          <Image source={UI_ICONS.bell} style={[{width:24,height:24},isDark&&{tintColor:"#FFFFFF"}]}/>
          {unreadNotificationCount>0&&<View style={{position:"absolute",top:-5,left:13,minWidth:16,height:16,paddingHorizontal:4,borderRadius:8,alignItems:"center",justifyContent:"center",backgroundColor:palette.brand}}><Text style={{fontSize:10,lineHeight:12,fontWeight:"700",color:"#FFFFFF"}}>{unreadNotificationCount>99?"99+":unreadNotificationCount}</Text></View>}
        </Pressable>
        <Pressable hitSlop={10} onPress={()=>router.push("/settings")} accessibilityRole="button" accessibilityLabel="설정">
          <Image source={UI_ICONS.settings} style={[{width:24,height:24},isDark&&{tintColor:"#FFFFFF"}]}/>
        </Pressable>
      </View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="학원 및 지역 검색" onPress={openSearchOverlay} style={styles.searchBox}><Image source={UI_ICONS.search} style={{width:24,height:24}}/><Text numberOfLines={1} style={[styles.searchInput,search?{color:isDark?"#FFFFFF":COLORS.ink}:null]}>{search||"학원명, 지역, 수업명을 검색해보세요"}</Text></Pressable>
    {!!search.trim()&&search.trim().length>=2&&<Text style={styles.searchHint}>{classSearchLoading?"수업명 검색 중…":"학원명·지역·태그·등록 수업명 검색"}</Text>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0,flexShrink:0}} contentContainerStyle={styles.quickFilters}><Pressable accessibilityRole="button" accessibilityLabel={activeFilters>0?`필터, ${activeFilters}개 적용됨`:"필터"} onPress={()=>openFilters(null)} style={[styles.chip,activeFilters>0&&styles.chipActive]}><Image source={activeFilters>0?UI_ICONS.filterActive:UI_ICONS.filter} style={[{width:14,height:14},{tintColor:activeFilters>0?(isDark?"#E0D4FF":palette.brand):(isDark?"#D0CBD8":"#676767")}]}/><Text style={[styles.chipText,activeFilters>0&&styles.chipTextActive]}>필터</Text>{activeFilters>0&&<View style={styles.filterCount}><Text style={styles.filterCountText}>{activeFilters}</Text></View>}</Pressable>{visibleFilterSections.map(section=>{const count=filterSectionCount(section.key);const on=count>0;return <Pressable key={section.key} accessibilityRole="button" accessibilityLabel={on?`${section.label}, ${count}개 선택됨`:section.label} onPress={()=>openFilters(section.key)} style={[styles.chip,on&&styles.chipActive]}><Text style={[styles.chipText,on&&styles.chipTextActive]}>{section.label}{on&&<Text style={styles.chipCount}> {count}</Text>}</Text><Image source={on?UI_ICONS.chevronDownActive:UI_ICONS.chevronDown} style={[{width:12,height:12},isDark&&{tintColor:on?"#E0D4FF":"#D0CBD8"}]}/></Pressable>;})}</ScrollView>
    </View>
    <View style={styles.content}>
      <View style={styles.mapWrap} onLayout={event=>{const height=Math.round(event.nativeEvent.layout.height);setMapWrapHeight(current=>current===height?current:height);}}>
        <KakaoMap ref={map} initialRegion={region} markers={mapMarkers} selectedId={selected?.id??null} searchedIds={searchedStudioIds} compareIds={compareIds} currentLocation={locationGranted?currentLocation:null} onRegionChangeComplete={handleMapRegionChange} onMarkerPress={handleMapMarkerPress} onUserGesture={handleMapUserGesture} darkMode={isDark} />
        {view==="map"&&searchSubmitting&&<View pointerEvents="none" style={{position:"absolute",top:64,alignSelf:"center",zIndex:6,elevation:6,flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:14,paddingVertical:9,borderRadius:20,backgroundColor:isDark?"#292333":"#FFFFFF",borderWidth:1,borderColor:isDark?"#51485E":"#E8E3EE"}}>
          <ActivityIndicator size="small" color={isDark?"#D8C6FF":COLORS.purple}/>
          <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>검색 중…</Text>
        </View>}

        {view==="map"&&<>
        {(!hasMapSearchRequested||mapMoved)&&<Pressable style={styles.areaSearch} disabled={areaSearchSubmitting||mapGesturePending} onPress={searchArea} accessibilityRole="button"><Image source={UI_ICONS.refresh} style={[{width:16,height:16},isDark&&{tintColor:"#E4E4E7"}]}/><Text style={styles.areaSearchText}>{areaSearchSubmitting?"검색 중…":mapGesturePending?"지도 이동 중…":"현 지도에서 검색"}</Text></Pressable>}
        {backendState==="error"&&<View style={{position:"absolute",top:12,left:16,right:16,zIndex:5,alignItems:"center",padding:12,borderRadius:12,backgroundColor:isDark?"#302323":"#FFF1F0",borderWidth:1,borderColor:isDark?"#68403D":"#F0C8C4"}}><Text style={{fontSize:12,color:isDark?"#FFDAD6":"#9B302A",textAlign:"center"}}>{backendErrorMessage}</Text><Pressable onPress={()=>void loadAcademyDirectory()} style={{marginTop:8,paddingHorizontal:16,paddingVertical:8,borderRadius:9,backgroundColor:COLORS.purple}}><Text style={{fontSize:12,fontWeight:"700",color:"#FFFFFF"}}>다시 불러오기</Text></Pressable></View>}
        <View style={[styles.locateButton,{bottom:mapSheetOverlayBottom}]}><Pressable style={{width:40,height:40,alignItems:"center",justifyContent:"center"}} hitSlop={4} accessibilityRole="button" accessibilityLabel="현재 위치로 이동" onPress={()=>{void trackEvent("gps_locate_tap");void locate();}}>{locationLoading?<ActivityIndicator size="small" color={COLORS.purple}/>:<Image source={UI_ICONS.locate} style={[{width:20,height:20},isDark&&{tintColor:"#F4F4F5"}]}/>}</Pressable></View>
        </>}
      </View>
      {view==="favorites"&&<View style={[StyleSheet.absoluteFill,{backgroundColor:isDark?"#17151D":"#FFFFFF",zIndex:2,elevation:2}]}>
        {/* 저장 (Figma "저장 · 비교 · 메뉴" ①, node 157:2766) — 지도 목록 시트와 같은 학원 행 */}
        <View style={{height:54,paddingHorizontal:16,flexDirection:"row",alignItems:"center",gap:6,borderBottomWidth:1,borderBottomColor:isDark?"#2E2B36":palette.line}}>
          <Text style={{fontSize:17,fontWeight:"700",color:isDark?"#F3EFFA":palette.ink}}>저장</Text>
          {savedRows.length>0&&<Text style={{fontSize:14,fontWeight:"500",color:palette.sub}}>{savedRows.length}</Text>}
        </View>
        {savedRows.length>0?<FlatList data={savedRows} keyExtractor={item=>item.studio.id}
          ListHeaderComponent={<View style={{flexDirection:"row",gap:6,paddingHorizontal:16,paddingTop:12,paddingBottom:4}}>{([{key:"distance",label:"가까운 순"},{key:"recent",label:"최근 저장 순"}] as const).map(opt=>{const on=savedSort===opt.key;return <Pressable key={opt.key} onPress={()=>setSavedSort(opt.key)} accessibilityRole="button" accessibilityState={{selected:on}} style={{height:34,paddingHorizontal:12,borderRadius:999,justifyContent:"center",borderWidth:1,borderColor:on?palette.brand:palette.stroke,backgroundColor:on?palette.brandPale:"transparent"}}><Text style={{fontSize:13,fontWeight:on?"700":"500",color:on?palette.brand:palette.muted}}>{opt.label}</Text></Pressable>;})}</View>}
          renderItem={({item})=><StudioRow studio={item.studio} km={item.km} saved compareOrder={compareIds.indexOf(item.studio.id)+1} hasEvent={eventStudioIds.has(item.studio.id)} colors={rowColors(isDark)} isDark={isDark} bordered onPress={handleStudioCardPress} onToggleFavorite={toggleFavorite} onToggleCompare={toggleCompare}/>}
          contentContainerStyle={{paddingBottom:floatingNavClearance(insets.bottom)+8}}/>
        :<View style={{alignItems:"center",paddingTop:120,paddingHorizontal:32,gap:16}}>
          <View style={{width:56,height:56,borderRadius:28,alignItems:"center",justifyContent:"center",backgroundColor:palette.brandPale}}><Ionicons name="heart-outline" size={24} color={palette.brand}/></View>
          <View style={{alignItems:"center",gap:6}}>
            <Text style={{fontSize:17,fontWeight:"700",color:isDark?"#F3EFFA":palette.ink}}>아직 저장한 학원이 없어요</Text>
            <Text style={{fontSize:14,color:palette.muted,textAlign:"center"}}>학원 상세에서 하트를 누르면 여기에 모여요.</Text>
          </View>
          <Pressable onPress={enterMap} accessibilityRole="button" style={{width:200,height:48,borderRadius:12,alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:palette.stroke}}><Text style={{fontSize:15,fontWeight:"700",color:isDark?"#F3EFFA":palette.ink}}>지도에서 찾기</Text></Pressable>
        </View>}
      </View>}
      {view==="list"&&<View style={[StyleSheet.absoluteFill,{backgroundColor:isDark?"#17151D":COLORS.bg,zIndex:2,elevation:2}]}><View style={styles.listSortRow}><Text style={styles.listSortLabel}>학원 목록 · {listRows.length}곳</Text><Text style={styles.listSortChipText}>거리순</Text></View>{view==="list"&&<View style={{paddingHorizontal:12,paddingBottom:9}}>
  <Text style={{fontSize:11,fontWeight:"700",color:COLORS.muted,marginBottom:6}}>지역 선택</Text>
  <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Pressable onPress={()=>{setExpandedProvince(regionProvince==="전체"?null:regionProvince);setExpandedCity(regionCity!=="전체"?regionCity:(METRO_PROVINCES.includes(regionProvince)?"__districts__":null));setRegionPickerOpen(true);}} style={{flex:1,paddingHorizontal:12,paddingVertical:11,borderRadius:10,borderWidth:1,borderColor:COLORS.purple,backgroundColor:isDark?"#24202D":COLORS.white,flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><Text numberOfLines={1} style={{flex:1,fontSize:13,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>{selectedListRegion!=="전체"?selectedListRegion:[regionProvince,regionCity].filter(x=>x!=="전체").join(" · ")||"전체 지역"}</Text><Text style={{color:isDark?"#D8C6FF":COLORS.purple,fontWeight:"700",fontSize:12}}>변경 ⌄</Text></Pressable>{(selectedListRegion!=="전체"||regionCity!=="전체"||regionProvince!=="전체")&&<Pressable onPress={()=>{setSelectedListRegion("전체");setRegionCity("전체");setRegionProvince("전체");}} style={{paddingHorizontal:10,paddingVertical:10,borderRadius:10,backgroundColor:isDark?"#292929":"#F2F0F6"}}><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#FFFFFF":COLORS.ink}}>전체</Text></Pressable>}</View>
  <View style={{flexDirection:"row",gap:7,marginTop:10}}>
    {([{key:"views",label:"많이 본 학원"},{key:"favorites",label:"즐겨찾기"}] as const).map(opt=><Pressable key={opt.key} onPress={()=>setRankMode(opt.key)} style={{flex:1,paddingVertical:9,borderRadius:10,backgroundColor:rankMode===opt.key?COLORS.purple:(isDark?"#292929":"#F2F0F6"),alignItems:"center"}}><Text style={{fontSize:11,fontWeight:"700",color:rankMode===opt.key?"#fff":(isDark?"#FFFFFF":COLORS.ink)}}>{opt.label}</Text></Pressable>)}
  </View>
  <View style={{marginTop:10,backgroundColor:isDark?"#1D1D1D":rankMode==="views"?"#F7F4FF":"#F8F7FA",borderRadius:12,padding:12}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{fontSize:13,fontWeight:"700",color:rankMode==="views"?COLORS.purple:COLORS.purple}}>{rankMode==="views"?"많이 본 학원":"즐겨찾기 많은 학원"}</Text>{rankMode==="views"&&<Text style={{fontSize:10,fontWeight:"700",color:COLORS.muted,backgroundColor:isDark?"#242424":"#fff",paddingHorizontal:8,paddingVertical:4,borderRadius:8}}>최근 7일</Text>}</View>
    {rankLoading?<Text style={styles.photoCredit}>순위를 불러오는 중…</Text>:rankItems.length>0?rankItems.slice(0,5).map((r:any)=><Pressable key={r.studio_id} onPress={async()=>{try{const item=studios.find(studio=>studio.id===r.studio_id)||await fetchStudioById(r.studio_id).then(row=>row?mapStudioRecord(row):null);if(item)setSelectedRankStudio(item);else Alert.alert("학원 정보","학원 위치 정보를 불러오지 못했습니다.");}catch{Alert.alert("학원 정보","학원 정보를 불러오지 못했습니다.");}}} style={{marginTop:7,paddingVertical:9,paddingHorizontal:9,borderRadius:10,backgroundColor:isDark?"#1D1D1D":"#fff",borderWidth:1,borderColor:isDark?"#383838":selectedRankStudio?.id===r.studio_id?COLORS.purple:"#EAE5F1",flexDirection:"row",alignItems:"center",gap:8}}>
      <Ionicons name={rankMode==="views"?"eye-outline":"heart-outline"} size={18} color={COLORS.purple}/>
      <View style={{flex:1,minWidth:0}}><Text numberOfLines={2} ellipsizeMode="tail" style={{fontSize:12,fontWeight:"700",color:COLORS.ink,lineHeight:17}}>{r.studio_name}</Text></View>
      <Text style={{fontSize:11,fontWeight:"700",color:COLORS.purple,flexShrink:0}}>{rankMode==="views"?r.view_count+"회":r.favorite_count+"명"}</Text>
      <Ionicons name="chevron-forward" size={15} color={COLORS.muted}/>
    </Pressable>):<Text style={styles.photoCredit}>{rankMode==="views"?"10회 이하 조회는 데이터가 쌓이면 표시됩니다.":"즐겨찾기가 쌓이면 표시됩니다."}</Text>}
    {selectedRankStudio&&<Pressable onPress={()=>{const item=selectedRankStudio;const next={latitude:item.lat,longitude:item.lng,latitudeDelta:0.009,longitudeDelta:0.009};setGlobalSearchStudios([]);setSelected(item);setAreaLocked(false);setMapMoved(false);setSearchedRegion(next);setRegion(next);setPendingMapTarget(next);enterMap();}} style={{marginTop:11,padding:11,borderRadius:12,backgroundColor:isDark?"#242424":"#EEE7FF",borderWidth:1,borderColor:isDark?"#484848":"#D6C5FF"}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:6,marginBottom:5}}><Ionicons name="location" size={15} color={COLORS.purple}/><Text style={{fontSize:11,fontWeight:"700",color:COLORS.purple}}>선택한 학원 · 지도에서 보기</Text></View>      <Text numberOfLines={2} style={{fontSize:13,fontWeight:"700",color:COLORS.ink,lineHeight:18}}>{selectedRankStudio.name}</Text>
      <Text numberOfLines={2} style={{fontSize:10,color:COLORS.muted,marginTop:4}}>{selectedRankStudio.address||selectedRankStudio.area||"주소 정보 없음"}</Text>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"flex-end",marginTop:7}}><Text style={{fontSize:11,fontWeight:"700",color:COLORS.purple}}>지도에서 위치 확인  ›</Text></View>
    </Pressable>}
  </View>
</View>}<FlatList data={visibleListRows} keyExtractor={i=>i.id} renderItem={renderStudioListItem} contentContainerStyle={[styles.listContent,{paddingBottom:floatingNavClearance(insets.bottom)+8}]} keyboardShouldPersistTaps="handled" initialNumToRender={25} maxToRenderPerBatch={25} windowSize={7} onEndReached={loadMoreListRows} onEndReachedThreshold={0.45} ListFooterComponent={listRows.length>visibleListRows.length?<Pressable onPress={loadMoreListRows} style={{padding:16,alignItems:"center"}}><Text style={{fontSize:12,fontWeight:"700",color:COLORS.purple}}>학원 더 불러오기 · {visibleListRows.length}/{listRows.length}</Text></Pressable>:listRows.length>0?<Text style={{padding:16,textAlign:"center",fontSize:11,color:COLORS.muted}}>모든 학원을 확인했습니다.</Text>:undefined} ListEmptyComponent={<View style={{alignItems:"center",paddingHorizontal:24,paddingVertical:30,gap:9}}><Ionicons name="search-outline" size={28} color={COLORS.muted}/><Text style={styles.empty}>{backendState==="error"?"학원 정보를 불러올 수 없습니다.":classFilterFailed?"필터를 적용하지 못했어요.":"조건에 맞는 학원이 없어요."}</Text>{view==="list"&&<>{backendState==="error"?<><Text style={{fontSize:11,color:COLORS.muted,textAlign:"center"}}>{backendErrorMessage}</Text><Pressable onPress={()=>void loadAcademyDirectory()} style={{marginTop:8,paddingHorizontal:16,paddingVertical:9,borderRadius:10,backgroundColor:COLORS.purple}}><Text style={{fontSize:12,fontWeight:"700",color:"#FFFFFF"}}>다시 불러오기</Text></Pressable></>:classFilterFailed?<><Text style={{fontSize:11,color:COLORS.muted,textAlign:"center"}}>네트워크 연결을 확인한 뒤 다시 시도해 주세요.</Text><Pressable onPress={()=>setClassFilterRetry(value=>value+1)} style={{marginTop:8,paddingHorizontal:16,paddingVertical:9,borderRadius:10,backgroundColor:COLORS.purple}}><Text style={{fontSize:12,fontWeight:"700",color:"#FFFFFF"}}>다시 시도</Text></Pressable></>:<><Text style={{fontSize:11,color:COLORS.muted,textAlign:"center"}}>지역이나 수업 필터 때문에 결과가 없을 수 있어요.</Text><Pressable onPress={resetListFilters} style={{marginTop:4,paddingHorizontal:16,paddingVertical:9,borderRadius:10,backgroundColor:COLORS.pale}}><Text style={{fontSize:12,fontWeight:"700",color:COLORS.purple}}>지역·검색·필터 초기화</Text></Pressable></>}</>}</View>}/></View>}
    </View>
    {/* 지도 영역이 아니라 화면 전체를 기준으로 두어, 끝까지 올리면 검색바와 필터도 덮는다. */}
    {view==="map"&&<View pointerEvents="box-none" style={[StyleSheet.absoluteFill,{zIndex:20,elevation:20}]}>
      <StudioListSheet
        ref={listSheetRef}
        studios={results}
        selected={detailInSheet&&detailStudio?detailStudio:null}
        studioContent={detailInSheet?detailBody:null}
        studioBackground={isDark?"#1D1D22":"#FFFFFF"}
        studioFooter={detailInSheet?renderDetailFooter(insets.bottom):null}
        onSelectStudio={selectStudioOnMap}
        onClearSelected={clearSelectedStudio}
        onOpenDetail={openStudioDetailFromSheet}
        titlePrefix={search.trim()?"검색 결과":"주변 학원"}
        statusText={results.length?null:classFilterFailed?"필터를 적용하지 못했어요":backendState==="loading"?"불러오는 중":backendState==="error"?"연결 오류":hasMapSearchRequested?null:"현 지도에서 검색해 주세요"}
        origin={locationGranted&&currentLocation?currentLocation:{latitude:region.latitude,longitude:region.longitude}}
        favoriteIds={favoriteIds}
        compareIds={compareIds}
        eventStudioIds={eventStudioIds}
        collapsedHeight={mapListSheetCollapsedHeight}
        studioCollapsedHeight={studioLowestHeight}
        studioPeekHeight={studioPeekHeight}
        mapHeight={mapWrapHeight}
        bottomInset={insets.bottom}
        isDark={isDark}
        onToggleFavorite={toggleFavorite}
        onToggleCompare={toggleCompare}
        onRaisedChange={handleMapSheetRaised}
      />
    </View>}
    
    <Modal visible={locationDisclosureOpen} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={()=>setLocationDisclosureOpen(false)}>
      <View style={[styles.modalShade,{justifyContent:"center",paddingHorizontal:18,paddingBottom:bottomInsetPadding}]}>
        <View style={{width:"100%",maxWidth:480,maxHeight:"88%",borderRadius:22,backgroundColor:isDark?"#211D29":"#FFFFFF",padding:20,borderWidth:1,borderColor:isDark?"#514568":palette.line}}>
          <View style={{flexDirection:"row",alignItems:"center",gap:10,marginBottom:8}}>
            <View style={{width:42,height:42,borderRadius:14,backgroundColor:isDark?"#3A2D50":palette.brandPale,alignItems:"center",justifyContent:"center"}}><Ionicons name="location" size={22} color="#8B68D7"/></View>
            <View style={{flex:1}}><Text style={{fontSize:18,fontWeight:"700",color:isDark?"#F5F1FA":COLORS.ink}}>위치정보 이용 안내</Text><Text style={{fontSize:11,color:isDark?"#C2B9D0":COLORS.muted,marginTop:2}}>GPS 사용 전에 처리 방식을 확인해 주세요</Text></View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:8}}>
            <View style={{padding:13,borderRadius:13,backgroundColor:isDark?"#30283D":"#F7F3FF",marginTop:8}}>
              <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#E0D1FF":COLORS.purple,marginBottom:5}}>위치정보 이용 목적</Text>
              <Text style={{fontSize:12,lineHeight:19,color:isDark?"#F0ECF6":COLORS.ink}}>현재 위치를 발레메이트 지도에 표시하고 주변 발레학원을 찾는 데 사용합니다. 동의하고 위치 권한을 허용하면 앱을 켜거나 앱으로 돌아올 때, 현재 위치 버튼을 누를 때 위치를 확인합니다. 기기 설정에서 위치 권한을 끄면 언제든지 중단할 수 있습니다.</Text>
            </View>
            <View style={{padding:13,borderRadius:13,backgroundColor:isDark?"#24212C":palette.bg,marginTop:9}}>
              <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#E0D1FF":COLORS.purple,marginBottom:5}}>단말기 내부 처리</Text>
              <Text style={{fontSize:12,lineHeight:19,color:isDark?"#F0ECF6":COLORS.ink}}>GPS 좌표와 검색 범위는 기기에 저장된 학원 좌표와 단말기 안에서 비교합니다. GPS 좌표를 발레메이트 서버로 전송하거나 회원 DB에 저장하지 않습니다. 외부 지도 앱 길찾기에는 학원 목적지만 전달하며 현재 위치는 각 지도 앱이 자체적으로 확인합니다.</Text>
            </View>
            <View style={{padding:13,borderRadius:13,backgroundColor:isDark?"#30283D":"#F7F3FF",marginTop:9}}>
              <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#E0D1FF":COLORS.purple,marginBottom:5}}>카카오 지도 관련 안내</Text>
              <Text style={{fontSize:12,lineHeight:19,color:isDark?"#F0ECF6":COLORS.ink}}>카카오 지도 SDK의 지도 타일 요청 과정에서 현재 화면에 표시되는 대략적인 지도 영역이 카카오에 전달될 수 있습니다. 외부 지도 앱 길찾기에서는 선택한 학원의 목적지 정보만 해당 지도 앱에 전달됩니다.</Text>
            </View>
            <View style={{flexDirection:"row",gap:8,marginTop:10}}>
              <View style={{flex:1,padding:11,borderRadius:12,backgroundColor:isDark?"#24212C":palette.bg}}><Ionicons name="ban-outline" size={17} color={isDark?"#D7C9F2":COLORS.purple}/><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#F0ECF6":COLORS.ink,marginTop:5}}>백그라운드 추적 없음</Text></View>
              <View style={{flex:1,padding:11,borderRadius:12,backgroundColor:isDark?"#24212C":palette.bg}}><Ionicons name="shield-checkmark-outline" size={17} color={isDark?"#D7C9F2":COLORS.purple}/><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#F0ECF6":COLORS.ink,marginTop:5}}>위치정보 별도 저장 없음</Text></View>
            </View>
            <Text style={{fontSize:11,lineHeight:17,color:isDark?"#BEB6CA":COLORS.muted,marginTop:12}}>동의하지 않아도 지역을 직접 입력해 학원을 검색할 수 있습니다. 자세한 내용은 설정 › 서비스 약관 › 위치기반서비스 이용약관에서 확인할 수 있습니다.</Text>
          </ScrollView>
          <View style={{flexDirection:"row",gap:9,marginTop:14}}>
            <Pressable onPress={()=>setLocationDisclosureOpen(false)} style={{flex:1,minHeight:48,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:isDark?"#37313F":"#F1EEF5"}}><Text style={{fontSize:13,fontWeight:"700",color:isDark?"#E6E0ED":COLORS.ink}}>취소</Text></Pressable>
            <Pressable onPress={()=>{setLocationDisclosureOpen(false);locationDisclosureAcceptedRef.current=true;void AsyncStorage.setItem("balletmate.locationDisclosureAccepted.v4","1").catch(()=>{});void locate();}} style={{flex:1.35,minHeight:48,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:COLORS.purple}}><Text style={{fontSize:13,fontWeight:"700",color:"#FFFFFF"}}>동의하고 계속</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
    <Modal visible={regionSearchOpen} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={closeRegionSearch}>
      <View style={[styles.modalShade,{justifyContent:"center",paddingHorizontal:18,paddingBottom:bottomInsetPadding}]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeRegionSearch}/>
        <View style={{width:"100%",maxWidth:480,maxHeight:"78%",borderRadius:22,backgroundColor:isDark?"#211D29":"#FFFFFF",padding:18,borderWidth:1,borderColor:isDark?"#514568":COLORS.line}}>
          <View style={styles.modalHead}>
            <View style={{flex:1}}>
              <Text style={[styles.modalTitle,{color:isDark?"#F5F1FA":COLORS.ink}]}>지역을 선택해 주세요</Text>
              <Text style={[styles.searchResultSub,{color:isDark?"#BEB6CA":COLORS.muted}]}>서울 지역을 먼저 표시했어요 · 저장된 학원 위치 기준</Text>
            </View>
            <Pressable onPress={closeRegionSearch} style={styles.drawerClose}><Ionicons name="close" size={21} color={COLORS.muted}/></Pressable>
          </View>
          <FlatList data={regionSearchCandidates} keyExtractor={item=>item.key} style={{marginTop:12}} keyboardShouldPersistTaps="handled" renderItem={({item})=><Pressable style={styles.searchResultRow} onPress={()=>selectRegionCandidate(item)}>
            <View style={{width:34,height:34,borderRadius:11,backgroundColor:isDark?"#49336B":COLORS.pale,alignItems:"center",justifyContent:"center"}}><Ionicons name="location" size={17} color={COLORS.purple}/></View>
            <View style={{flex:1,minWidth:0}}>
              <Text style={[styles.searchResultName,{color:isDark?"#F5F1FA":COLORS.ink}]}>{item.label}</Text>
              <Text style={[styles.searchResultAddress,{color:isDark?"#BEB6CA":COLORS.muted}]}>등록된 학원 {item.studios.length}곳</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted}/>
          </Pressable>}/>
        </View>
      </View>
    </Modal>
    <Modal visible={mapSettingsOpen} transparent animationType="none" onRequestClose={()=>{setMapSettingsOpen(false);setPendingDirectionsStudio(null);}}>
      <View style={[styles.modalShade,{paddingBottom:bottomInsetPadding}]}><View style={[styles.modal,{paddingBottom:Math.max(30,insets.bottom+18)}]}>
        <View style={styles.modalHead}><Text style={styles.modalTitle}>기본 길찾기 앱</Text><Pressable onPress={()=>{setMapSettingsOpen(false);setPendingDirectionsStudio(null);}}><Text style={styles.dismissText}>×</Text></Pressable></View>
        <Text style={styles.filterHint}>선택한 지도 앱을 기본으로 저장합니다. 다음부터는 길찾기를 누르면 바로 이 앱으로 열립니다.</Text>
        <Pressable style={[styles.mapProviderOption,mapProvider==="google"&&styles.mapProviderSelected]} onPress={()=>selectMapProvider("google")}><Ionicons name="map-outline" size={22} color={COLORS.purple}/><View style={{flex:1}}><Text style={styles.mapProviderTitle}>Google 지도</Text><Text style={styles.mapProviderSub}>구글 지도에서 길찾기</Text></View><Text style={styles.mapProviderCheck}>{mapProvider==="google"?"기본":"선택"}</Text></Pressable>
        <Pressable style={[styles.mapProviderOption,mapProvider==="kakao"&&styles.mapProviderSelected]} onPress={()=>selectMapProvider("kakao")}><Ionicons name="navigate-outline" size={22} color={COLORS.purple}/><View style={{flex:1}}><Text style={styles.mapProviderTitle}>카카오맵</Text><Text style={styles.mapProviderSub}>카카오맵 앱 우선, 미설치 시 웹 길찾기</Text></View><Text style={styles.mapProviderCheck}>{mapProvider==="kakao"?"기본":"선택"}</Text></Pressable>
        <Pressable style={[styles.mapProviderOption,mapProvider==="naver"&&styles.mapProviderSelected]} onPress={()=>selectMapProvider("naver")}><Ionicons name="location-outline" size={22} color={COLORS.purple}/><View style={{flex:1}}><Text style={styles.mapProviderTitle}>네이버 지도</Text><Text style={styles.mapProviderSub}>네이버 지도 앱으로 길찾기, 미설치 시 설치 안내</Text></View><Text style={styles.mapProviderCheck}>{mapProvider==="naver"?"기본":"선택"}</Text></Pressable>
      </View></View>
    </Modal>
    {/* 비교: 하단 탭 막대가 다른 탭처럼 보이도록 별도 창(Modal)이 아니라 이 화면 위에 띄운다. */}
    {compareResultOpen&&<View accessibilityViewIsModal style={[StyleSheet.absoluteFill,{top:-insets.top,zIndex:30,elevation:30,paddingTop:insets.top,backgroundColor:isDark?"#17151D":palette.bg}]}>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:18,paddingVertical:12,borderBottomWidth:1,borderBottomColor:isDark?"#393342":COLORS.line}}>
          <View style={{flex:1,minWidth:0}}>
            <Text style={{fontSize:20,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>학원 비교 결과</Text>
            <Text style={{fontSize:11,color:isDark?"#B9B1C5":COLORS.muted,marginTop:3}}>선택한 학원의 정보를 비교합니다{compareIds.length}/3</Text>
          </View>
          <Pressable onPress={()=>setCompareResultOpen(false)} hitSlop={10} style={{width:42,height:42,alignItems:"center",justifyContent:"center"}}>
            <Ionicons name="close" size={25} color={isDark?"#D8D2E0":COLORS.ink}/>
          </Pressable>
        </View>
        {!!compareMaterialError&&<View style={{marginHorizontal:16,marginTop:10,padding:10,borderRadius:9,backgroundColor:isDark?"#2A1C1C":"#FFF1F0"}}><Text style={{fontSize:11,color:"#A53A35"}}>{compareMaterialError}</Text></View>}
        <ScrollView style={{flex:1,minHeight:0}} contentContainerStyle={{paddingHorizontal:12,paddingTop:14,paddingBottom:floatingNavClearance(insets.bottom)+8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
          {compareIds.length===0?<View style={{paddingVertical:34,alignItems:"center",gap:8}}>
            <Ionicons name="alert-circle-outline" size={30} color={COLORS.muted}/>
            <Text style={{fontSize:13,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>비교할 학원이 없습니다.</Text>
            <Text style={{fontSize:11,color:isDark?"#B9B1C5":COLORS.muted}}>지도에서 비교할 학원을 선택해 주세요.</Text>
          </View>:<>
            {compareIds.length===1&&<View style={{padding:13,marginBottom:10,borderRadius:12,backgroundColor:isDark?"#292333":palette.brandPale}}>
              <Text style={{fontSize:12,fontWeight:"700",color:COLORS.purple}}>현재 선택된 학원 1곳</Text>
              <Text style={{fontSize:11,lineHeight:17,color:isDark?"#D8D2E0":COLORS.muted,marginTop:3}}>이 학원은 아래 휴지통 버튼으로 삭제할 수 있고, 학원 추가하기로 다른 학원을 선택할 수 있어요.</Text>
            </View>}
            {compareClassLoading&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,paddingVertical:6}}>
              <ActivityIndicator size="small" color={COLORS.purple}/>
              <Text style={{fontSize:11,color:isDark?"#B9B1C5":COLORS.muted}}>비교 정보를 불러오는 중…</Text>
            </View>}
            <View style={{width:"100%",gap:10}}>
              {compareIds.map(id=>{
                const studio=studios.find(x=>x.id===id)||favoriteStudios.find(x=>x.id===id)||compareCache.find(x=>x.id===id);
                const prices=comparePriceData[id]||[],classes=compareClassData[id]||[];
                const amounts=prices.map(price=>Number(price.amount_krw||0)).filter(value=>value>0);
                const maxDuration=Math.max(studio?.duration||0,...(studio?.classDurations||[]),...classes.map(cls=>Number(cls.duration_minutes)||0));
                const priceValue=amounts.length?amounts.map(amount=>amount.toLocaleString("ko-KR")+"원").join(" · "):"미등록";
                const couponValue=compareCouponStates[id]==="available"?"진행 중":compareCouponStates[id]==="none"?"없음":"확인 필요";
                const durationValue=maxDuration>0?maxDuration+"분":"미등록";
                const rows=[
                  {key:"price",label:"가격",icon:"cash-outline" as const,value:priceValue},
                  {key:"coupon",label:"1회 쿠폰",icon:"ticket-outline" as const,value:studio?(studio.coupon?"제공":"미제공"):"확인 필요"},
                  {key:"event",label:"이벤트",icon:"gift-outline" as const,value:couponValue},
                  {key:"duration",label:"수업시간",icon:"time-outline" as const,value:durationValue}
                ];
                return <View key={id} style={{borderRadius:14,backgroundColor:isDark?"#24212B":"#FFFFFF",borderWidth:1,borderColor:isDark?"#40394B":COLORS.line,overflow:"hidden"}}>
                  <View style={{flexDirection:"row",alignItems:"flex-start",gap:10,paddingHorizontal:14,paddingVertical:11,borderBottomWidth:1,borderBottomColor:isDark?"#40394B":COLORS.line}}>
                    <View style={{flex:1,minWidth:0}}>
                      <Text style={{fontSize:14,lineHeight:20,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>{studio?.name||"학원 정보 불러오는 중"}</Text>
                      {!!studio?.area&&<Text style={{fontSize:11,lineHeight:16,color:isDark?"#B9B1C5":COLORS.muted,marginTop:2}}>{studio.area}</Text>}
                    </View>
                    <Pressable hitSlop={10} onPress={()=>removeCompareStudio(id)} accessibilityRole="button" accessibilityLabel="이 학원을 비교에서 삭제" style={{width:38,height:38,alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:isDark?"#38313F":"#F2EFF6"}}>
                      <Ionicons name="trash-outline" size={17} color={isDark?"#D5C8E7":COLORS.muted}/>
                    </Pressable>
                  </View>
                  <View style={{paddingHorizontal:14,paddingVertical:4}}>
                    {rows.map((row,index)=><View key={row.key} style={{minHeight:40,flexDirection:"row",alignItems:"center",gap:9,borderBottomWidth:index===rows.length-1?0:1,borderBottomColor:isDark?"#38323F":"#F0EDF3"}}>
                      <View style={{width:26,height:26,borderRadius:8,alignItems:"center",justifyContent:"center",backgroundColor:isDark?"#393044":"#F1ECF8"}}>
                        <Ionicons name={row.icon} size={15} color={isDark?"#D8C6FF":COLORS.purple}/>
                      </View>
                      <Text style={{width:62,fontSize:11,fontWeight:"700",color:isDark?"#C9C1D3":COLORS.muted}}>{row.label}</Text>
                      <Text style={{flex:1,minWidth:0,fontSize:12,lineHeight:18,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>{row.value}</Text>
                    </View>)}
                  </View>
                </View>;
              })}
            </View>
          </>}
          {/* 아래에 고정하지 않고 목록 끝에 둔다. 탭 막대와 겹치지 않고 내용이 화면 맨 아래까지 이어진다. */}
          <View style={{marginTop:14}}>
          {compareIds.length<3?<Pressable accessibilityRole="button" onPress={()=>{setCompareResultOpen(false);enterMap();}} style={{minHeight:52,borderRadius:13,alignItems:"center",justifyContent:"center",backgroundColor:COLORS.purple}}>
            <Text style={{fontSize:14,fontWeight:"700",color:"#FFFFFF"}}>{compareIds.length>0?"학원 추가하기 ("+compareIds.length+"/3)":"학원 선택하기"}</Text>
          </Pressable>:<View accessibilityRole="text" style={{minHeight:42,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:isDark?"#302B38":"#EFECF3"}}>
            <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#C9C1D3":COLORS.muted}}>최대 3곳을 선택했어요 · 추가하려면 먼저 삭제해 주세요</Text>
          </View>}
          </View>
        </ScrollView>
    </View>}
    {!(detailStudio&&!detailInSheet)&&compareToastView}
    <Modal visible={regionPickerOpen} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={handleRegionPickerBack}>
      <View style={[styles.modalShade,{paddingTop:insets.top}]}>
        <View style={[styles.modal,modalSheetStyle]}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>지역 선택</Text>
            <Pressable onPress={handleRegionPickerBack} hitSlop={10} style={{minWidth:64,alignItems:"flex-end"}}>
              <Text style={[styles.dismissText,{fontSize:14,fontWeight:"700",color:COLORS.purple}]}>{expandedCity||expandedProvince?"‹ 뒤로":"닫기"}</Text>
            </Pressable>
          </View>
          <Text style={styles.photoCredit}>지역을 누르면 해당 범위가 적용됩니다. 구·군을 선택하면 더 좁혀집니다.</Text>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" overScrollMode="always" showsVerticalScrollIndicator style={{flex:1,minHeight:0,marginTop:10}} contentContainerStyle={{paddingBottom:16}} scrollEventThrottle={16}>
            <Pressable onPress={()=>{setRegionProvince("전체");setRegionCity("전체");setSelectedListRegion("전체");setExpandedProvince(null);setExpandedCity(null);setRegionPickerOpen(false);}} style={{paddingVertical:12,paddingHorizontal:12,borderRadius:9,backgroundColor:regionProvince==="전체"&&regionCity==="전체"&&selectedListRegion==="전체"?(isDark?"#292333":palette.brandPale):(isDark?"#242424":"#F8F7FA"),marginBottom:8}}>
              <Text style={{fontSize:13,fontWeight:"700",color:COLORS.purple}}>전국 전체</Text>
            </Pressable>
            {regionGroups.map(group=><View key={group.province} style={{marginBottom:10,borderWidth:1,borderColor:COLORS.line,borderRadius:10,overflow:"hidden"}}>
              <Pressable onPress={()=>{
                const isOpen=expandedProvince===group.province;
                setRegionProvince(group.province);setRegionCity("전체");setSelectedListRegion("전체");
                setExpandedProvince(isOpen?null:group.province);
                setExpandedCity(isOpen?null:(group.cities.some(item=>!item.city)?"__districts__":null));
              }} style={{paddingVertical:12,paddingHorizontal:12,backgroundColor:isDark?"#292333":COLORS.pale,flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}>
                <Text style={{fontSize:13,fontWeight:"700",color:isDark?"#E0D2FF":COLORS.purple}}>{group.province} 전체</Text>
                <Text style={{color:isDark?"#E0D2FF":COLORS.purple}}>{expandedProvince===group.province?"−":"＋"}</Text>
              </Pressable>
              {expandedProvince===group.province&&group.cities.map(cityGroup=><View key={group.province+"-"+(cityGroup.city||"region")} style={{borderTopWidth:1,borderTopColor:COLORS.line}}>
                {!!cityGroup.city&&<Pressable onPress={()=>{setRegionProvince(group.province);setRegionCity(cityGroup.city);setSelectedListRegion("전체");setExpandedCity(current=>current===cityGroup.city?null:cityGroup.city);}} style={{paddingVertical:11,paddingHorizontal:16,backgroundColor:isDark?"#202020":COLORS.bg,flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}>
                  <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#F3EFFA":COLORS.ink}}>{cityGroup.city} 전체</Text>
                  <Text style={{color:COLORS.purple}}>{expandedCity===cityGroup.city?"−":"＋"}</Text>
                </Pressable>}
                {expandedCity===(cityGroup.city||"__districts__")&&<View style={{paddingHorizontal:10,paddingVertical:8,backgroundColor:isDark?"#1D1D1D":COLORS.bg}}>
                  {cityGroup.areas.map(area=><Pressable key={area} onPress={()=>{setRegionProvince(group.province);setRegionCity(cityGroup.city||"전체");setSelectedListRegion(area);setRegionPickerOpen(false);}} style={{width:"100%",paddingVertical:11,paddingHorizontal:12,marginBottom:6,borderRadius:9,backgroundColor:selectedListRegion===area?(isDark?"#3A2C55":COLORS.pale):(isDark?"#292929":COLORS.white),borderWidth:1,borderColor:selectedListRegion===area?COLORS.purple:COLORS.line}}>
                    <Text style={{fontSize:12,fontWeight:selectedListRegion===area?"900":"700",color:selectedListRegion===area?(isDark?"#D8C6FF":COLORS.purple):(isDark?"#F3EFFA":COLORS.ink)}}>{districtOptionLabel(area,cityGroup.city||"전체")}</Text>
                  </Pressable>)}
                </View>}
              </View>)}
            </View>)}
          </ScrollView>
          <Pressable style={[styles.applyButton,{flex:0,minHeight:52,width:"100%",marginTop:8,paddingVertical:12}]} onPress={handleRegionPickerBack}>
            <Text style={styles.applyText}>{expandedCity||expandedProvince?"뒤로가기":"닫기"}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
<Modal visible={!!detailStudio&&!detailInSheet} animationType="none" transparent statusBarTranslucent onRequestClose={()=>{if(reviewComposerOpen){setReviewComposerOpen(false);return;}detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);}}>
<GestureHandlerRootView style={{flex:1}}><View style={{flex:1}}>
<View style={styles.modalShade}>
<Pressable style={StyleSheet.absoluteFill} onPress={()=>{detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);setDetailTab("home");setDetailShowTop(false);}} accessibilityRole="button" accessibilityLabel="학원 상세정보 닫기"/>
<BottomSheet
  key={detailStudio ? detailStudio.id+"-"+detailRequestId.current : "detail-sheet-closed"}
  ref={detailSheetRef}
  style={{width:"100%",alignSelf:"center"}}
  index={detailExpanded?1:0}
  snapPoints={["65%","100%"]}
  enableDynamicSizing={false}
  enablePanDownToClose
  // Keep BottomSheet scrollable gestures enabled so every detail tab can scroll to its full content.
  enableContentPanningGesture
  enableHandlePanningGesture
  overDragResistanceFactor={2.5}
  // First detail stage reserves the floating navigation area below the sheet.
  bottomInset={detailExpanded?insets.bottom:floatingNavClearance(insets.bottom)}
  topInset={Math.max(8,insets.top)}
  footerComponent={detailFooterComponent}
  onAnimate={(fromIndex,toIndex,fromPosition,toPosition)=>{const trace=detailTrace.current;if(trace)console.info("[BalletmateDetailTrace]",{stage:"detail-modal-animate",requestId:trace.requestId,studioId:trace.studioId,fromIndex,toIndex,fromPosition,toPosition,elapsedMs:Date.now()-trace.startedAt,at:Date.now()});}}
  backgroundStyle={{backgroundColor:isDark?"#1D1D22":"#FFFFFF",borderTopLeftRadius:24,borderTopRightRadius:24}}
  handleIndicatorStyle={{width:64,height:7,backgroundColor:isDark?"#77717F":"#A8A3B0"}}
  onChange={index=>{const trace=detailTrace.current;if(trace)console.info("[BalletmateDetailTrace]",{stage:"detail-modal-index-change",requestId:trace.requestId,studioId:trace.studioId,index,elapsedMs:Date.now()-trace.startedAt,at:Date.now()});if(index<0){if(reviewComposerOpen){setReviewComposerOpen(false);setDetailExpanded(false);detailSheetRef.current?.snapToIndex(0);return;}detailRequestId.current++;setDetailStudio(null);setClassesLoading(false);setDetailExpanded(false);return;}setDetailExpanded(index===1);}}
  keyboardBehavior="interactive"
  android_keyboardInputMode="adjustResize"
>
{detailBody}
{detailShowTop&&!reviewComposerOpen&&<Pressable onPress={()=>detailScrollRef.current?.scrollTo({y:0,animated:true})} accessibilityRole="button" accessibilityLabel="학원 상세정보 맨 위로 이동" style={{position:"absolute",right:18,bottom:Math.max(22,insets.bottom+12)+72,width:46,height:46,borderRadius:23,backgroundColor:isDark?"#3A2D50":"#FFFFFF",borderWidth:1,borderColor:isDark?"#66518B":"#DED7EB",alignItems:"center",justifyContent:"center",elevation:5,shadowColor:"#000000",shadowOpacity:0.16,shadowRadius:8,shadowOffset:{width:0,height:3},zIndex:30}}><Ionicons name="arrow-up" size={21} color={isDark?"#E0D5F7":COLORS.purple}/></Pressable>}
</BottomSheet></View>{compareToastView}</View></GestureHandlerRootView></Modal>

    <AttendanceCodeSheet visible={attendanceCodeOpen} isDark={isDark} onClose={()=>setAttendanceCodeOpen(false)} onVerified={claim=>{if(claim.studioId===detailStudio?.id){setReviewVerified(true);const verifiedAt=claim.verifiedAt||new Date().toISOString();setStudioReviews(current=>current.map((row:any)=>row.user_id&&row.user_id===reviewUserId?{...row,verified_at:verifiedAt}:row));}}}/>
    <StudioInfoReportSheet visible={reportOpen&&!!detailStudio} studioId={detailStudio?.id} studioName={detailStudio?.name} isDark={isDark} onClose={()=>setReportOpen(false)}/>
    <ReviewReportSheet reviewId={reviewReportTarget} isDark={isDark} onClose={()=>setReviewReportTarget(null)} onNeedLogin={()=>setTimeout(()=>Alert.alert("로그인 필요","로그인 후 신고할 수 있습니다."),400)}/>
    <Modal visible={filterOpen} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={()=>setFilterOpen(false)}>
      <View style={[styles.modalShade,{paddingTop:insets.top}]}>
        <View style={[styles.modal,modalSheetStyle]}>
          <View style={styles.modalHead}>
            <Text style={styles.modalTitle}>검색 필터</Text>
            <Pressable onPress={()=>setFilterOpen(false)} hitSlop={10} style={{width:40,height:40,alignItems:"center",justifyContent:"center"}}>
              <Text style={styles.dismissText}>×</Text>
            </Pressable>
          </View>
          <ScrollView ref={filterTabsRef} horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0,flexShrink:0,marginHorizontal:-16,borderBottomWidth:1,borderBottomColor:isDark?"#393342":"#F0F0F0"}} contentContainerStyle={{paddingHorizontal:16,gap:18}}>{visibleFilterSections.map(section=>{const current=filterCurrent===section.key;const count=filterSectionCount(section.key);return <Pressable key={section.key} onLayout={event=>{filterTabX.current[section.key]=event.nativeEvent.layout.x;}} onPress={()=>scrollFilterTo(section.key)} accessibilityRole="tab" accessibilityState={{selected:current}} style={{height:42,justifyContent:"center",borderBottomWidth:2,borderBottomColor:current?COLORS.purple:"transparent"}}><Text style={{fontSize:14,fontWeight:current?"800":"600",color:current?(isDark?"#E0D4FF":COLORS.purple):(isDark?"#AAA3B5":"#8F899B")}}>{section.label}{count>0&&<Text style={{color:isDark?"#B9A6FF":palette.brandSoft}}> {count}</Text>}</Text></Pressable>;})}</ScrollView>
          <ScrollView ref={filterScrollRef} onScroll={event=>{const {contentOffset,layoutMeasurement,contentSize}=event.nativeEvent;handleFilterScroll(contentOffset.y,contentOffset.y+layoutMeasurement.height>=contentSize.height-4);}} scrollEventThrottle={32} style={{flex:1,minHeight:0}} contentContainerStyle={{paddingBottom:16}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator>
            {visibleFilterSections.map(section=><View key={section.key} onLayout={event=>{const y=event.nativeEvent.layout.y;filterSectionY.current[section.key]=y;if(filterFocus===section.key){setFilterFocus(null);filterTabLockUntil.current=Date.now()+600;requestAnimationFrame(()=>filterScrollRef.current?.scrollTo({y:Math.max(0,y-8),animated:false}));}}}><Text style={styles.sectionTitle}>{section.label}</Text>{renderFilterChoices(section.key)}</View>)}
            {view==="map"&&mapMoved&&<Text style={styles.filterHint}>이동한 지역의 학원까지 확인하려면 지도로 돌아가 ‘현 지도에서 검색’을 눌러주세요.</Text>}
          </ScrollView>
          {classFilterFailed&&<View style={{flexDirection:"row",alignItems:"center",gap:8,marginTop:10}}>
            <Text style={{flex:1,fontSize:12,color:isDark?"#FFDAD6":"#9B302A"}}>수업 정보를 불러오지 못해 필터를 적용하지 못했어요.</Text>
            <Pressable onPress={()=>setClassFilterRetry(value=>value+1)} hitSlop={8} accessibilityRole="button"><Text style={{fontSize:12,fontWeight:"700",color:isDark?"#D8C6FF":COLORS.purple}}>다시 시도</Text></Pressable>
          </View>}
          <View style={[styles.modalActions,{marginTop:10,paddingBottom:4}]}>
            <Pressable style={styles.resetButton} onPress={resetFilters}><Text style={styles.resetText}>초기화</Text></Pressable>
            <Pressable style={styles.applyButton} onPress={()=>setFilterOpen(false)} accessibilityRole="button" accessibilityLabel={`${results.length}개 학원 보기`}><Text style={styles.applyText}>{results.length}개 학원 보기</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
    <Modal visible={searchFocused} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onShow={()=>searchInputRef.current?.focus()} onRequestClose={closeSearchOverlay}>
      <View style={styles.searchSheetShade}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeSearchOverlay}/>
        <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={styles.searchSheetKeyboard}>
          <View style={[styles.searchSheet,{backgroundColor:isDark?"#17151D":"#FFFFFF",paddingTop:insets.top+10,paddingBottom:Math.max(16,insets.bottom+12)}]}>
            <View style={styles.searchSheetHandle}/>
            <SearchOverlayField initialValue={search} searchIndex={searchableStudioIndex}
              isDark={isDark} inputRef={searchInputRef} styles={styles}
              onValueChange={handleSearchInputChange}
              onSubmit={query=>{Keyboard.dismiss();void submitSearch(query);}}
              onCancel={closeSearchOverlay}/>
            {!searchHasText?<>
              <View style={styles.recentSearchHeader}>
                <Text style={[styles.recentSearchTitle,{color:isDark?"#F3EFFA":COLORS.ink}]}>최근 검색어</Text>
                {recentSearches.length>0&&<Pressable onPress={clearAllRecent}><Text style={{fontSize:12,fontWeight:"700",color:isDark?palette.brandOnDark:COLORS.purple}}>전체 삭제</Text></Pressable>}
              </View>
              <FlatList data={recentSearches} keyExtractor={item=>item} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:18,paddingBottom:12}} ItemSeparatorComponent={()=><View style={{height:1,backgroundColor:isDark?"#393342":COLORS.line}}/>} renderItem={({item})=><View style={styles.recentSearchRow}>
                <Pressable onPress={()=>{
                  // Recent searches use the exact same full search pipeline as typed queries.
                  // Do not short-circuit to a cached/first matching academy.
                  void submitSearch(item);
                }} style={styles.recentSearchItem}><Ionicons name="time-outline" size={17} color={isDark?"#B9B1C5":COLORS.muted}/><Text numberOfLines={1} style={[styles.recentSearchText,{color:isDark?"#F3EFFA":COLORS.ink}]}>{item}</Text></Pressable>
                <Pressable onPress={()=>void deleteRecentSearch(item)} hitSlop={10} style={styles.recentSearchDelete}><Ionicons name="close" size={17} color={isDark?"#B9B1C5":COLORS.muted}/></Pressable>
              </View>} ListEmptyComponent={<View style={{alignItems:"center",paddingTop:28}}><Ionicons name="time-outline" size={28} color={COLORS.muted}/><Text style={{fontSize:13,color:isDark?"#B9B1C5":COLORS.muted,marginTop:10}}>최근 검색어가 없습니다.</Text></View>}/>
            </>:<>
              <Pressable onPress={()=>{const query=searchInputValueRef.current.trim();closeSearchOverlay();router.push({pathname:"/studio-report",params:{academyName:query}});}} style={{alignSelf:"center",paddingVertical:9,paddingHorizontal:12}}><Text style={{fontSize:11,fontWeight:"700",color:isDark?palette.brandOnDark:COLORS.purple}}>찾는 학원이 없나요? 신규 학원 제보</Text></Pressable>
              <Pressable disabled={searchSubmitting||!searchHasText} style={[styles.searchSheetSubmit,{backgroundColor:isDark?"#49336B":COLORS.purple,opacity:searchSubmitting||!searchHasText?0.75:1}]} onPress={()=>{void submitSearch(searchInputValueRef.current.trim());}}>
                {searchSubmitting?<ActivityIndicator size="small" color="#FFFFFF"/>:<Ionicons name="search" size={17} color="#FFFFFF"/>}<Text style={styles.searchSheetSubmitText}>{searchSubmitting?"검색 중입니다…":"등록 학원 검색"}</Text>
              </Pressable>
            </>}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
    <Modal visible={!!photoViewerUrl} transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={closePhotoViewer} onShow={()=>{setTimeout(()=>setPhotoViewerHint(false),3000);}}>
      <GestureHandlerRootView style={{flex:1,backgroundColor:"#000000"}}>
        <View style={{flex:1}}>
          <View style={{paddingTop:insets.top+8,height:insets.top+64,flexDirection:"row",alignItems:"center",paddingHorizontal:8}}>
            <Pressable onPress={closePhotoViewer} hitSlop={8} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}} accessibilityRole="button" accessibilityLabel="사진 크게 보기 닫기"><Ionicons name="close" size={26} color="#FFFFFF"/></Pressable>
            <View style={{flex:1,alignItems:"center",gap:2}} pointerEvents="none">
              <Text style={{fontSize:15,fontWeight:"700",color:"#FFFFFF"}}>{photoViewerIndex+1} / {Math.max(1,photoViewerImages.length)}</Text>
              {(photoViewerLabel||studioGalleryImages.some((item:any)=>item.is_representative&&String(item.image_url)===photoViewerUrl))&&<Text style={{fontSize:12,color:"rgba(255,255,255,0.72)"}}>{photoViewerLabel||"대표 사진"}</Text>}
            </View>
            <View style={{width:44}}/>
          </View>
          <View style={{flex:1,justifyContent:"center",alignItems:"center"}}>
            {photoViewerUrl&&<GestureDetector gesture={photoViewerGesture}><ReanimatedAnimated.View style={{width:"100%",height:"100%",alignItems:"center",justifyContent:"center",overflow:"hidden"}}><ReanimatedAnimated.Image source={{uri:photoViewerUrl}} resizeMode="contain" style={[{width:"100%",height:"100%"},photoViewerAnimatedStyle]}/></ReanimatedAnimated.View></GestureDetector>}
            {photoViewerImages.length>1&&photoViewerIndex>0&&<Pressable onPress={()=>changePhotoViewer(-1)} hitSlop={8} style={{position:"absolute",left:8,width:40,height:40,borderRadius:20,backgroundColor:"rgba(0,0,0,0.4)",alignItems:"center",justifyContent:"center"}} accessibilityRole="button" accessibilityLabel="이전 사진"><Ionicons name="chevron-back" size={22} color="#FFFFFF"/></Pressable>}
            {photoViewerImages.length>1&&photoViewerIndex<photoViewerImages.length-1&&<Pressable onPress={()=>changePhotoViewer(1)} hitSlop={8} style={{position:"absolute",right:8,width:40,height:40,borderRadius:20,backgroundColor:"rgba(0,0,0,0.4)",alignItems:"center",justifyContent:"center"}} accessibilityRole="button" accessibilityLabel="다음 사진"><Ionicons name="chevron-forward" size={22} color="#FFFFFF"/></Pressable>}
          </View>
          <View style={{paddingTop:16,paddingBottom:Math.max(24,insets.bottom+16),gap:16,alignItems:"center",minHeight:photoViewerImages.length>1&&!photoViewerLabel?120:72}}>
            {photoViewerHint&&<View style={{paddingHorizontal:12,height:28,borderRadius:14,backgroundColor:"rgba(255,255,255,0.16)",justifyContent:"center"}}><Text style={{fontSize:12,color:"#FFFFFF"}}>{photoViewerImages.length>1?"좌우로 넘기고 두 손가락으로 확대해요":"두 손가락으로 확대해서 보세요"}</Text></View>}
            {photoViewerImages.length>1&&!photoViewerLabel&&<ScrollView ref={photoViewerStripRef} horizontal showsHorizontalScrollIndicator={false} style={{alignSelf:"stretch",flexGrow:0}} contentContainerStyle={{paddingHorizontal:16,gap:6}} onContentSizeChange={()=>photoViewerStripRef.current?.scrollTo({x:Math.max(0,photoViewerIndex*54-120),animated:false})}>
              {photoViewerImages.map((url,index)=><Pressable key={url+index} onPress={()=>showPhotoViewerIndex(index)} accessibilityRole="imagebutton" accessibilityLabel={`${index+1}번째 사진 보기`} accessibilityState={{selected:index===photoViewerIndex}} style={{width:48,height:48,borderRadius:6,overflow:"hidden",borderWidth:2,borderColor:index===photoViewerIndex?"#FFFFFF":"transparent",opacity:index===photoViewerIndex?1:0.5}}><Image source={{uri:url}} style={{width:"100%",height:"100%"}} resizeMode="cover"/></Pressable>)}
            </ScrollView>}
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  </KeyboardAvoidingView></SafeAreaView>;
}
const createStyles = (dark:boolean) => StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:"#FFFFFF"},topBar:{backgroundColor:"#FFFFFF",borderBottomWidth:1,borderBottomColor:"#F0F0F0",zIndex:3},wordmark:{width:95,height:14},menuDot:{position:"absolute",top:3,left:16.5,width:5.5,height:5.5,borderRadius:2.75,backgroundColor:palette.brand},header:{paddingHorizontal:16,paddingTop:12,height:36,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},headerActions:{flexDirection:"row",alignItems:"center",gap:8},menuButton:{width:24,height:24,alignItems:"center",justifyContent:"center"},menuButtonText:{fontSize:19,color:COLORS.ink,fontWeight:"700"},brand:{fontSize:20,fontWeight:"700",letterSpacing:-0.7,color:COLORS.ink},brandDot:{color:COLORS.purple,fontSize:19},subtitle:{fontSize:11,color:COLORS.muted,marginTop:3},profileButton:{height:34,width:34,borderRadius:11,backgroundColor:"#fff",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:COLORS.line},
 searchSheetShade:{flex:1,backgroundColor:dark?"#17151D":"#FFFFFF"},searchSheetKeyboard:{flex:1,width:"100%"},searchSheet:{flex:1,width:"100%",minHeight:0,borderTopLeftRadius:0,borderTopRightRadius:0,paddingTop:10,elevation:18},searchSheetHandle:{width:42,height:5,borderRadius:3,backgroundColor:dark?"#5A5364":"#D8D2E0",alignSelf:"center",marginBottom:12},searchSheetHeader:{flexDirection:"row",alignItems:"center",paddingHorizontal:16,gap:10},searchSheetCancel:{height:46,justifyContent:"center",paddingHorizontal:2},searchOverlayInputBox:{height:54,flex:1,flexDirection:"row",alignItems:"center",gap:6,borderWidth:1,borderRadius:999,paddingLeft:14,paddingRight:16},selectedCardHandle:{width:42,height:5,borderRadius:3,backgroundColor:dark?"#5A5364":"#D8D2E0",alignSelf:"center",marginBottom:9},detailSheetHandle:{width:42,height:5,borderRadius:3,backgroundColor:dark?"#5A5364":"#D8D2E0",alignSelf:"center",marginBottom:10},searchOverlayInput:{flex:1,minWidth:0,height:52,fontSize:15,fontWeight:"500",letterSpacing:-0.15,paddingVertical:0,includeFontPadding:false,textAlignVertical:"center"},liveSearchHeading:{height:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:19},liveSearchRow:{minHeight:66,flexDirection:"row",alignItems:"center",gap:11,paddingVertical:10},liveSearchIcon:{width:36,height:36,borderRadius:11,backgroundColor:dark?"#352A48":palette.brandPale,alignItems:"center",justifyContent:"center"},searchSheetSubmit:{height:48,marginHorizontal:16,marginTop:8,borderRadius:13,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},searchSheetSubmitText:{fontSize:14,fontWeight:"700",color:"#FFFFFF"},recentSearchHeader:{height:52,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:20},recentSearchTitle:{fontSize:15,fontWeight:"700"},recentSearchRow:{minHeight:52,flexDirection:"row",alignItems:"center"},recentSearchItem:{flex:1,minHeight:52,flexDirection:"row",alignItems:"center",gap:11},recentSearchText:{fontSize:14,flex:1},recentSearchDelete:{width:38,height:46,alignItems:"center",justifyContent:"center"}, searchRow:{paddingHorizontal:10,paddingTop:0,flexDirection:"row",gap:6},searchSubmitButton:{width:48,height:48,borderRadius:12,backgroundColor:COLORS.purple,alignItems:"center",justifyContent:"center"},searchHint:{fontSize:10,color:COLORS.muted,paddingHorizontal:20,paddingTop:4},searchBox:{marginHorizontal:16,marginTop:24,height:54,flexDirection:"row",alignItems:"center",gap:6,backgroundColor:"#FFFFFF",borderRadius:999,borderWidth:1,borderColor:"#E1DFEA",paddingLeft:14,paddingRight:16},searchInput:{flex:1,fontSize:15,lineHeight:21,fontWeight:"500",letterSpacing:-0.15,color:"#706E7B",paddingVertical:2},clear:{fontSize:21,color:COLORS.muted},filterButton:{width:48,height:48,backgroundColor:"#fff",borderRadius:12,alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:COLORS.line},filterCount:{position:"absolute",top:-2,right:-2,backgroundColor:COLORS.purple,minWidth:14,height:14,paddingHorizontal:3,borderRadius:7,alignItems:"center",justifyContent:"center"},filterCountText:{fontSize:8,color:"#FFFFFF",fontWeight:"400",letterSpacing:-0.08,includeFontPadding:false},
 quickFilters:{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingTop:12,paddingBottom:12,gap:6},chip:{height:34,borderRadius:999,borderWidth:1,borderColor:"#F0F0F0",backgroundColor:"#FBFCFE",paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4},chipActive:{borderColor:dark?"#B99AFF":COLORS.purple,backgroundColor:dark?"#49336B":palette.brandPale},chipText:{fontSize:13,fontWeight:"500",letterSpacing:-0.13,color:dark?"#D0CBD8":"#676767"},chipTextActive:{color:dark?"#E0D4FF":palette.brand},chipCount:{color:dark?"#B9A6FF":palette.brandSoft},
 content:{flex:1},mapWrap:{flex:1,overflow:"hidden"},map:{flex:1},pin:{backgroundColor:"#fff",paddingHorizontal:10,paddingVertical:7,borderRadius:18,borderColor:"#DCD6F8",borderWidth:1.5,elevation:3,shadowColor:"#000",shadowOpacity:0.1,shadowRadius:4},pinSelected:{backgroundColor:COLORS.purple,borderColor:COLORS.purple},pinText:{fontSize:11,fontWeight:"700",color:COLORS.purple},pinTextSelected:{color:"#fff"},areaSearch:{position:"absolute",top:16,alignSelf:"center",flexDirection:"row",alignItems:"center",gap:4,backgroundColor:"#FFFFFF",paddingHorizontal:16,paddingVertical:12,borderRadius:999,elevation:3,shadowColor:"#000000",shadowOpacity:0.1,shadowRadius:3,shadowOffset:{width:0,height:2}},areaSearchText:{color:"#4D4E4E",fontSize:13,fontWeight:"600",letterSpacing:-0.26,lineHeight:18},locateButton:{position:"absolute",right:16,width:40,height:40,borderRadius:20,backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center",elevation:3,shadowColor:"#000000",shadowOpacity:0.08,shadowRadius:2,shadowOffset:{width:0,height:4}},mapCount:{position:"absolute",left:12,bottom:12,backgroundColor:"#fff",paddingHorizontal:15,paddingVertical:13,borderRadius:13,elevation:2},mapCountText:{fontSize:12,color:COLORS.ink,fontWeight:"700"},selectedCard:{position:"absolute",left:12,right:12,backgroundColor:"transparent",borderRadius:18,padding:0,minHeight:0,elevation:0,shadowOpacity:0},studioCard:{backgroundColor:dark?"#24242A":"#FFFFFF",borderRadius:18,padding:16,marginBottom:12,minHeight:142,borderWidth:1,borderColor:dark?"#38383F":"#E8E6ED",elevation:2,shadowColor:"#000",shadowOpacity:dark?0:0.045,shadowRadius:6,shadowOffset:{width:0,height:2}},compactCard:{marginBottom:0,minHeight:142,padding:16,borderWidth:1,elevation:0,shadowOpacity:0},cardTop:{flexDirection:"row",alignItems:"center",gap:14},studioIcon:{width:88,height:88,borderRadius:15,backgroundColor:COLORS.pink,alignItems:"center",justifyContent:"center",overflow:"hidden"},studioThumb:{width:88,height:88},studioName:{fontSize:17,fontWeight:"700",color:dark?"#F2F2F5":COLORS.ink},studioArea:{fontSize:13,color:dark?"#B9B9C2":COLORS.muted,marginTop:5},couponBadge:{backgroundColor:"#FFF1D9",borderRadius:8,paddingHorizontal:7,paddingVertical:4},couponText:{fontSize:10,color:"#B87922",fontWeight:"700"},tagsRow:{flexDirection:"row",gap:6,marginTop:9},tag:{backgroundColor:dark?"#34343B":"#E5E5EA",borderRadius:8,paddingHorizontal:10,paddingVertical:6},tagText:{fontSize:11,color:dark?"#D5D5DC":"#555560",fontWeight:"600"},cardBottom:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:7},priceText:{fontSize:14,fontWeight:"700",color:COLORS.ink},priceUnit:{fontSize:11,fontWeight:"400",color:COLORS.muted},metaText:{fontSize:12,color:dark?"#B9B9C2":COLORS.muted,fontWeight:"600"},cardActions:{flexDirection:"row",gap:7,marginTop:9},actionChip:{backgroundColor:"#F7F5FA",borderRadius:10,minHeight:40,paddingHorizontal:14,paddingVertical:9},actionText:{fontSize:10,color:COLORS.purple,fontWeight:"700"},compareFloating:{position:"absolute",bottom:72,alignSelf:"center",backgroundColor:COLORS.purple,paddingHorizontal:18,paddingVertical:12,borderRadius:24,zIndex:20,elevation:10},compareFloatingText:{fontSize:12,fontWeight:"700",color:"#fff"},dragHeader:{paddingBottom:6},dragGestureZone:{height:48,alignItems:"center",justifyContent:"center"},dragHandle:{width:48,height:6,borderRadius:3,backgroundColor:"#D8D4E1",alignSelf:"center"},dragHint:{fontSize:10,color:COLORS.muted,marginTop:5,textAlign:"center"},expandText:{fontSize:12,color:COLORS.purple,fontWeight:"700"},studioPhoto:{width:250,height:158,borderRadius:13,backgroundColor:"#F3F0F5"},photoEmpty:{backgroundColor:"#F8F6FB",padding:14,borderRadius:12},photoSourceLink:{fontSize:12,color:COLORS.purple,fontWeight:"700"},photoCredit:{fontSize:10,color:COLORS.muted,marginTop:5},classBlock:{backgroundColor:"#F8F6FB",borderRadius:12,padding:12,marginBottom:8},classTitle:{fontSize:13,fontWeight:"700",color:COLORS.ink},classMeta:{fontSize:11,color:COLORS.muted,marginTop:4},sessionText:{fontSize:11,color:palette.muted,marginTop:5},compareRow:{borderBottomWidth:1,borderBottomColor:COLORS.line,paddingVertical:13},compareColumn:{width:230,backgroundColor:COLORS.white,borderWidth:1,borderColor:COLORS.line,borderRadius:13,padding:10},compareColumnHead:{minHeight:86,borderBottomWidth:1,borderBottomColor:COLORS.line,paddingBottom:8},compareName:{fontSize:14,fontWeight:"700",color:COLORS.ink},compareInfo:{fontSize:11,color:COLORS.muted,marginTop:4},compareSectionTitle:{fontSize:12,fontWeight:"700",color:COLORS.purple,marginTop:13,marginBottom:7},compareMaterial:{marginBottom:8,backgroundColor:"#F8F6FB",borderRadius:9,padding:6},compareMaterialImage:{width:"100%",height:180,backgroundColor:"#fff",borderRadius:6},compareEmpty:{fontSize:11,color:COLORS.muted,backgroundColor:"#F8F6FB",padding:12,borderRadius:8},compareClass:{padding:8,backgroundColor:"#F8F6FB",borderRadius:8,marginBottom:6},compareClassTitle:{fontSize:12,fontWeight:"700",color:COLORS.ink},comparePrice:{fontSize:14,fontWeight:"700",color:COLORS.purple,marginTop:6},removeCompare:{fontSize:11,color:"#B66B77",marginTop:6},detailDescription:{fontSize:13,color:palette.muted,lineHeight:20},infoRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:9,borderBottomWidth:1,borderBottomColor:COLORS.line},infoLabel:{fontSize:12,color:COLORS.muted},infoValue:{fontSize:12,color:COLORS.ink,fontWeight:"700"},detailDisclaimer:{fontSize:10,color:"#A29EAC",marginTop:14},reportInput:{minHeight:110,borderWidth:1,borderColor:COLORS.line,borderRadius:13,padding:12,fontSize:13,color:COLORS.ink,marginBottom:15},detailBtn:{backgroundColor:dark?"#352A48":COLORS.pale,alignItems:"center",padding:10,borderRadius:12,marginTop:7},detailBtnText:{fontSize:12,fontWeight:"700",color:dark?"#E0D4FF":COLORS.purple},dismiss:{position:"absolute",top:-9,right:8,width:36,height:36,zIndex:10,elevation:10,borderRadius:18,backgroundColor:"#F0ECF7",alignItems:"center",justifyContent:"center"},dismissText:{fontSize:20,color:COLORS.muted},listSortRow:{flexDirection:"row",alignItems:"center",gap:7,paddingHorizontal:12,paddingVertical:8,backgroundColor:COLORS.bg},listSortLabel:{flex:1,fontSize:12,color:COLORS.muted,fontWeight:"700"},listSortChip:{paddingHorizontal:10,paddingVertical:6,borderRadius:14,borderWidth:1,borderColor:COLORS.line,backgroundColor:"#fff"},listSortChipActive:{borderColor:COLORS.purple,backgroundColor:COLORS.pale},listSortChipText:{fontSize:11,color:COLORS.muted,fontWeight:"700"},listSortChipTextActive:{color:COLORS.purple},listContent:{padding:12,paddingBottom:20},empty:{textAlign:"center",padding:30,color:COLORS.muted},
 bottomNav:{height:61,backgroundColor:"#fff",borderTopWidth:1,borderTopColor:COLORS.line,flexDirection:"row",justifyContent:"space-around",alignItems:"center",paddingBottom:3},navItem:{alignItems:"center",justifyContent:"center",gap:2,flex:1},navIcon:{fontSize:20,color:"#9D98AA"},navLabel:{fontSize:10,color:"#9D98AA"},navActive:{color:COLORS.purple,fontWeight:"700"},
 drawerShade:{flex:1,flexDirection:"row",backgroundColor:"rgba(20,16,32,0.55)"},drawerPanel:{width:"84%",maxWidth:340,height:"100%",backgroundColor:"#fff",paddingTop:24,paddingHorizontal:16,paddingBottom:16,elevation:12},drawerHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingBottom:24,borderBottomWidth:1,borderBottomColor:COLORS.line},drawerBrand:{fontSize:22,fontWeight:"700",color:COLORS.ink},drawerSubtitle:{fontSize:11,color:COLORS.muted,marginTop:4},drawerClose:{width:34,height:34,borderRadius:12,backgroundColor:COLORS.bg,alignItems:"center",justifyContent:"center"},drawerCloseText:{fontSize:24,color:COLORS.muted,marginTop:-3},drawerSection:{fontSize:11,color:COLORS.muted,fontWeight:"700",marginTop:24,marginBottom:8,letterSpacing:0.5},drawerItem:{minHeight:52,flexDirection:"row",alignItems:"center",gap:13,borderRadius:13,paddingHorizontal:12},drawerIcon:{width:24,alignItems:"center",justifyContent:"center"},drawerItemText:{flex:1,fontSize:14,fontWeight:"700",color:COLORS.ink},drawerCurrent:{fontSize:10,color:COLORS.purple,fontWeight:"700"},drawerCount:{fontSize:11,color:COLORS.muted,fontWeight:"700"},drawerDivider:{height:1,backgroundColor:COLORS.line,marginTop:14},drawerFooter:{marginTop:"auto",paddingTop:18,borderTopWidth:1,borderTopColor:COLORS.line},drawerFooterText:{fontSize:10,color:COLORS.muted},modalShade:{flex:1,backgroundColor:"rgba(20,16,32,0.55)",justifyContent:"flex-end"},modal:{backgroundColor:"#fff",borderTopLeftRadius:24,borderTopRightRadius:24,padding:22,paddingBottom:30},modalHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},mapProviderOption:{flexDirection:"row",alignItems:"center",gap:12,padding:14,borderWidth:1,borderColor:COLORS.line,borderRadius:14,marginTop:10},mapProviderSelected:{borderColor:COLORS.purple,backgroundColor:COLORS.pale},mapProviderTitle:{fontSize:14,fontWeight:"700",color:COLORS.ink},mapProviderSub:{fontSize:10,color:COLORS.muted,marginTop:3},mapProviderCheck:{fontSize:11,fontWeight:"700",color:COLORS.purple},modalTitle:{fontSize:20,fontWeight:"700",color:COLORS.ink},searchResultSub:{fontSize:11,color:COLORS.muted,marginTop:4},searchResultRow:{alignSelf:"stretch",minHeight:72,flexDirection:"row",alignItems:"center",gap:10,paddingHorizontal:12,paddingVertical:12,marginBottom:6,borderWidth:1,borderColor:COLORS.line,borderRadius:16,backgroundColor:COLORS.white},searchResultNumber:{width:32,height:32,borderRadius:10,backgroundColor:COLORS.pale,alignItems:"center",justifyContent:"center"},searchResultNumberText:{fontSize:12,fontWeight:"700",color:COLORS.purple},searchResultName:{fontSize:15,fontWeight:"700",color:COLORS.ink},searchResultAddress:{fontSize:12,color:COLORS.muted,marginTop:5,lineHeight:18},sectionTitle:{fontSize:14,fontWeight:"700",color:COLORS.ink,marginTop:23,marginBottom:10},filterChoices:{flexDirection:"row",flexWrap:"wrap",gap:8},filterHint:{fontSize:11,color:COLORS.muted,marginTop:20,lineHeight:17},modalActions:{flexDirection:"row",gap:10,marginTop:25},resetButton:{flex:1,alignItems:"center",justifyContent:"center",padding:14,borderRadius:14,borderWidth:1,borderColor:COLORS.line},resetText:{fontWeight:"700",color:COLORS.ink},applyButton:{flex:2,alignItems:"center",justifyContent:"center",padding:14,borderRadius:14,backgroundColor:COLORS.purple},applyText:{fontWeight:"700",color:"#fff"}
},dark));