import React,{useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,FlatList,Keyboard,Pressable,StyleSheet,Text,TextInput, type TextInputInstance,View,useColorScheme} from "react-native";
import {SafeAreaView,useSafeAreaInsets} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {useLocalSearchParams,useRouter} from "expo-router";
import { palette } from "../lib/tokens";
import { searchStudiosByName, type StudioRecord } from "../lib/studios";

const RECENT_KEY="recent_searches_v1";
const PENDING_KEY="balletmate.pending_search_query";
const MAX_RECENT=10;

export default function SearchScreen(){
 const router=useRouter();
 const params=useLocalSearchParams<{initialQuery?:string}>();
 const submittingRef=useRef(false);
 const [submitting,setSubmitting]=useState(false);
 const insets=useSafeAreaInsets();
 const isDark=useColorScheme()==="dark";
 const [keyword,setKeyword]=useState("");
 const [recent,setRecent]=useState<string[]>([]);
 const inputRef=useRef<TextInputInstance|null>(null);
 const [suggestions,setSuggestions]=useState<StudioRecord[]>([]);
 const [suggestionsLoading,setSuggestionsLoading]=useState(false);
 const suggestionRequestRef=useRef(0);
 const colors={bg:isDark?"#101014":palette.bg,surface:isDark?"#1D1B24":"#FFFFFF",text:isDark?"#F3EFFA":palette.ink,muted:isDark?"#AAA3B8":"#777180",line:isDark?"#393342":palette.line,purple:isDark?palette.brandOnDark:palette.brand};
 const loadRecent=useCallback(async()=>{
  try{
   const raw=await AsyncStorage.getItem(RECENT_KEY);
   const legacy=raw===null?await AsyncStorage.getItem("recent_searches"):null;
   const parsed=raw!==null?JSON.parse(raw):(legacy?JSON.parse(legacy):[]);
   if(raw===null&&Array.isArray(parsed)&&parsed.length)await AsyncStorage.setItem(RECENT_KEY,JSON.stringify(parsed.slice(0,MAX_RECENT)));
   setRecent(Array.isArray(parsed)?parsed.filter((item:any)=>typeof item==="string").slice(0,MAX_RECENT):[]);
  }catch{setRecent([]);}
 },[]);
 useEffect(()=>{void loadRecent();if(params.initialQuery)setKeyword(String(params.initialQuery));const timer=setTimeout(()=>inputRef.current?.focus(),220);return()=>clearTimeout(timer);},[loadRecent,params.initialQuery]);
 useEffect(()=>{
  const query=keyword.trim();
  const requestId=++suggestionRequestRef.current;
  if(query.length<2){
   setSuggestions([]);
   setSuggestionsLoading(false);
   return;
  }
  let active=true;
  const timer=setTimeout(()=>{
   setSuggestionsLoading(true);
   void searchStudiosByName(query,{limit:8}).then(rows=>{
    if(active&&requestId===suggestionRequestRef.current)setSuggestions(rows);
   }).catch(error=>{
    if(active&&requestId===suggestionRequestRef.current){
     setSuggestions([]);
     console.warn("Academy autocomplete failed:",error);
    }
   }).finally(()=>{
    if(active&&requestId===suggestionRequestRef.current)setSuggestionsLoading(false);
   });
  },240);
  return()=>{active=false;clearTimeout(timer);};
 },[keyword]);

 const saveSearch=async(value:string)=>{
  const normalized=value.trim().replace(/\s+/g," ").normalize("NFC");
  if(!normalized)return;
  let stored:string[]=[];
  try{const raw=await AsyncStorage.getItem(RECENT_KEY);const parsed=JSON.parse(raw||"[]");if(Array.isArray(parsed))stored=parsed.filter((item:any)=>typeof item==="string"&&item.trim());}catch{}
  const key=normalized.toLocaleLowerCase("ko-KR");
  const next=[normalized,...stored.filter(item=>item.trim().replace(/\s+/g," ").normalize("NFC").toLocaleLowerCase("ko-KR")!==key)].slice(0,MAX_RECENT);
  await AsyncStorage.setItem(RECENT_KEY,JSON.stringify(next));
  setRecent(next);
 };
 const submit=async(value=keyword)=>{
  const normalized=value.trim().replace(/\s+/g," ").normalize("NFC");
  if(!normalized||submittingRef.current)return;
  submittingRef.current=true;
  setSubmitting(true);
  suggestionRequestRef.current++;
  setSuggestionsLoading(false);
  Keyboard.dismiss();
  try{
   await Promise.all([saveSearch(normalized),AsyncStorage.setItem(PENDING_KEY,normalized)]);
   router.back();
  }catch{
   submittingRef.current=false;
   setSubmitting(false);
   Alert.alert("검색 저장 실패","검색어를 전달하지 못했습니다. 다시 시도해 주세요.");
  }
 };
 const deleteOne=async(value:string)=>{
  const next=recent.filter(item=>item!==value);
  setRecent(next);
  await AsyncStorage.setItem(RECENT_KEY,JSON.stringify(next)).catch(()=>{});
 };
 const deleteAll=async()=>{
  setRecent([]);
  await AsyncStorage.removeItem(RECENT_KEY).catch(()=>{});
  await AsyncStorage.removeItem("recent_searches").catch(()=>{});
 };
 return <SafeAreaView style={[styles.safe,{backgroundColor:palette.surface,paddingTop:Math.max(insets.top,0)}]}>
  <View style={[styles.header,{borderBottomColor:colors.line}]}>
   <Pressable onPress={()=>router.back()} disabled={submitting} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로가기"><Ionicons name="chevron-back" size={24} color={palette.ink}/></Pressable>
   <View style={[styles.searchBox,{backgroundColor:palette.surfaceMuted}]}>
    <Ionicons name="search-outline" size={20} color={palette.sub}/>
    <TextInput ref={inputRef} value={keyword} onChangeText={setKeyword} onSubmitEditing={()=>void submit()} editable={!submitting} returnKeyType="search" placeholder="학원명, 지역, 수업명 검색" placeholderTextColor={palette.sub} style={[styles.input,{color:palette.ink}]} autoCorrect={false} autoCapitalize="none"/>
    {!!keyword&&<Pressable onPress={()=>setKeyword("")} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.muted}/></Pressable>}
   </View>
   <Pressable onPress={()=>void submit()} disabled={!keyword.trim()||submitting} style={{paddingHorizontal:4,minHeight:44,justifyContent:"center"}} accessibilityRole="button"><Text style={{fontSize:15,fontWeight:"700",color:keyword.trim()&&!submitting?palette.brand:palette.sub}}>검색</Text></Pressable>
  </View>
  <View style={styles.sectionHeader}>
   <Text style={[styles.sectionTitle,{color:palette.ink}]}>최근 검색</Text>
   {recent.length>0&&<Pressable onPress={()=>Alert.alert("최근 검색어 전체 삭제","최근 검색어를 모두 삭제할까요?",[{text:"취소",style:"cancel"},{text:"전체 삭제",style:"destructive",onPress:()=>void deleteAll()}])}><Text style={{fontSize:13,fontWeight:"500",color:palette.sub}}>전체 삭제</Text></Pressable>}
  </View>
  {keyword.trim().length>=2?<>
   <View style={styles.sectionHeader}>
    <Text style={[styles.sectionTitle,{color:palette.ink}]}>학원 검색 추천</Text>
    {suggestionsLoading&&<ActivityIndicator size="small" color={palette.brand}/>}
   </View>
   <FlatList data={suggestions} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingLeft:16,paddingRight:12,paddingBottom:insets.bottom+24,flexGrow:1}} renderItem={({item})=><View style={styles.row}>
    <Pressable onPress={()=>void submit(item.name)} disabled={submitting} style={styles.suggestionItem}>
     <Ionicons name="location-outline" size={18} color={palette.brand}/>
     <View style={{flex:1,minWidth:0}}>
      <Text numberOfLines={1} style={{fontSize:14,fontWeight:"600",color:palette.ink}}>{item.name}</Text>
      <Text numberOfLines={1} style={{fontSize:12,color:palette.sub,marginTop:3}}>{item.address||item.district||"지역 정보 없음"}</Text>
     </View>
     <Ionicons name="arrow-up-left" size={16} color={palette.sub}/>
    </Pressable>
   </View>} ListEmptyComponent={<View style={styles.empty}>
    {suggestionsLoading?<Text style={{fontSize:13,color:palette.muted}}>학원을 찾고 있어요…</Text>:<><Ionicons name="search-outline" size={26} color={palette.sub}/><Text style={{fontSize:13,color:palette.muted,marginTop:10}}>일치하는 학원이 없습니다.</Text></>}
   </View>}/>
  </>:<FlatList data={recent} keyExtractor={(item,index)=>item+index} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingLeft:16,paddingRight:4,paddingBottom:insets.bottom+24,flexGrow:1}} renderItem={({item})=><View style={styles.row}>
    <Pressable onPress={()=>void submit(item)} disabled={submitting} style={styles.recentItem}><Ionicons name="time-outline" size={18} color={palette.sub}/><Text numberOfLines={1} style={{fontSize:15,color:palette.ink,flex:1}}>{item}</Text></Pressable>
    <Pressable onPress={()=>void deleteOne(item)} hitSlop={4} style={styles.delete} accessibilityRole="button" accessibilityLabel={item+" 검색어 지우기"}><Ionicons name="close" size={18} color={palette.sub}/></Pressable>
   </View>} ListEmptyComponent={<View style={styles.empty}><Ionicons name="time-outline" size={28} color={palette.sub}/><Text style={{fontSize:13,color:palette.muted,marginTop:10}}>최근 검색어가 없습니다.</Text></View>}/>}

 </SafeAreaView>;
}

const styles=StyleSheet.create({
 safe:{flex:1},
 header:{height:60,flexDirection:"row",alignItems:"center",paddingLeft:4,paddingRight:12,gap:4,borderBottomWidth:1},
 back:{width:44,height:44,alignItems:"center",justifyContent:"center"},
 searchBox:{height:44,flex:1,flexDirection:"row",alignItems:"center",gap:8,borderRadius:12,paddingHorizontal:12},
 input:{flex:1,fontSize:15,paddingVertical:0},
 sectionHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:16,paddingTop:20,paddingBottom:8},
 sectionTitle:{fontSize:15,fontWeight:"700"},
 row:{minHeight:52,flexDirection:"row",alignItems:"center"},
 recentItem:{flex:1,minHeight:52,flexDirection:"row",alignItems:"center",gap:11},
 suggestionItem:{flex:1,minHeight:58,flexDirection:"row",alignItems:"center",gap:11},
 delete:{width:44,height:44,alignItems:"center",justifyContent:"center"},
 empty:{flex:1,minHeight:220,alignItems:"center",justifyContent:"center"}
});
