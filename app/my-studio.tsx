import React,{useCallback,useMemo,useState} from "react";
import {ActivityIndicator,Alert,KeyboardAvoidingView,Platform,Pressable,RefreshControl,ScrollView,StyleSheet,Text,TextInput,View,useColorScheme} from "react-native";
import {SafeAreaView,useSafeAreaInsets} from "react-native-safe-area-context";
import {useFocusEffect,useRouter} from "expo-router";
import ScreenHeader from "../components/ScreenHeader";
import {getUserErrorMessage} from "../lib/error-utils";
import {supabase} from "../lib/supabase";
import {themeStyles} from "../lib/theme";
import {palette,radius,size} from "../lib/tokens";

// 내 학원: 학원이 준 코드로 연결하고, 매주 듣는 수업의 결석을 알리고, 생긴 보강으로 다른 수업을 신청한다.
type Pass={id:string;name:string;from:string;to:string|null;makeup:number;left:number;total:number|null;remain:number|null};
type Lesson={slot:string;date:string;title:string;teacher:string|null;room:string|null;start:string;end:string;off:boolean;makeup:boolean;added:boolean;absent:boolean;open:boolean};
type Student={id:string;name:string;studio:string;cut:number;passes:Pass[];lessons:Lesson[]};
type Open={slot:string;date:string;title:string;level:string|null;teacher:string|null;room:string|null;start:string;end:string;seats:number|null};

const DAY=["일","월","화","수","목","금","토"];
const dayText=(v:string)=>{const [y,m,d]=v.split("-").map(Number);return `${m}월 ${d}일 (${DAY[new Date(y,m-1,d).getDay()]})`;};
const shortDate=(v:string)=>v.split("-").map(Number).join(".");
const join=(...v:(string|null|undefined)[])=>v.filter(Boolean).join(" · ");
// 데이터베이스가 직접 적어 보낸 안내 문구(P0001)는 그대로 보여 준다
const messageOf=(error:any)=>error?.code==="P0001"&&error.message?String(error.message):getUserErrorMessage(error);

export default function MyStudioScreen(){
 const router=useRouter();const insets=useSafeAreaInsets();const dark=useColorScheme()==="dark";const s=useMemo(()=>themeStyles(styles,dark),[dark]);
 const [list,setList]=useState<Student[]|null>(null),[failed,setFailed]=useState(""),[busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false);
 const [adding,setAdding]=useState(false),[code,setCode]=useState("");
 const [bookFor,setBookFor]=useState<Student|null>(null),[open,setOpen]=useState<Open[]|null>(null);

 const load=useCallback(async()=>{
  if(!supabase){setFailed("서버 연결을 확인할 수 없어요.");return;}
  const {data,error}=await supabase.rpc("app_my_classes");
  if(error){setFailed(messageOf(error));return;}
  setFailed("");setList((data||[]) as Student[]);
 },[]);
 useFocusEffect(useCallback(()=>{void load();},[load]));

 const call=async(name:string,args:Record<string,unknown>)=>{
  if(!supabase||busy)return false;
  setBusy(true);
  try{const {error}=await supabase.rpc(name,args);if(error)throw error;return true;}
  catch(error:any){Alert.alert("처리하지 못했어요",messageOf(error));return false;}
  finally{await load();setBusy(false);}
 };
 const connect=async()=>{
  if(!supabase||busy||code.length!==6)return;
  setBusy(true);
  try{
   const {data,error}=await supabase.rpc("app_join_studio",{p_code:code});
   if(error)throw error;
   if(data?.error){Alert.alert("연결하지 못했어요",data.error);return;}
   setCode("");setAdding(false);await load();
  }catch(error:any){Alert.alert("연결하지 못했어요",messageOf(error));}
  finally{setBusy(false);}
 };
 const openBooking=async(x:Student)=>{
  if(!supabase)return;
  setBookFor(x);setOpen(null);
  const {data,error}=await supabase.rpc("app_makeup_lessons",{p_student:x.id});
  if(error){setBookFor(null);Alert.alert("수업을 불러오지 못했어요",messageOf(error));return;}
  setOpen((data||[]) as Open[]);
 };
 const args=(x:Student,l:{slot:string;date:string})=>({p_student:x.id,p_slot:l.slot,p_date:l.date});
 const passOn=(x:Student,date:string)=>x.passes.find(k=>k.makeup>0&&k.from<=date&&(!k.to||k.to>=date));
 const absent=(x:Student,l:Lesson)=>Alert.alert("결석할까요?",`${dayText(l.date)} ${l.start} ${l.title}${passOn(x,l.date)?"\n보강 가능 횟수 안에서 보강이 생겨요.":""}`,[
  {text:"닫기",style:"cancel"},{text:"결석하기",onPress:()=>void call("app_cancel_lesson",args(x,l))}]);
 const cancelMakeup=(x:Student,l:Lesson)=>Alert.alert("보강 신청을 취소할까요?",`${dayText(l.date)} ${l.start} ${l.title}\n보강 횟수는 돌아와요.`,[
  {text:"닫기",style:"cancel"},{text:"취소하기",onPress:()=>void call("app_cancel_lesson",args(x,l))}]);
 const book=(x:Student,l:Open)=>Alert.alert("보강으로 신청할까요?",`${dayText(l.date)} ${l.start} ${l.title}\n보강 1회를 사용해요.`,[
  {text:"닫기",style:"cancel"},{text:"신청하기",onPress:async()=>{if(await call("app_book_makeup",args(x,l)))setBookFor(null);else void openBooking(x);}}]);

 const back=()=>{if(bookFor){setBookFor(null);return;}if(adding){setAdding(false);setCode("");return;}if(router.canGoBack())router.back();else router.replace("/mypage");};
 const button=(label:string,onPress:()=>void,name:string,main=false)=><Pressable onPress={onPress} disabled={busy} hitSlop={4} accessibilityRole="button" accessibilityLabel={name} style={[s.small,main&&s.smallMain,busy&&{opacity:0.5}]}><Text style={[s.smallText,main&&s.smallMainText]}>{label}</Text></Pressable>;
 const chip=(label:string,on=false)=><View style={[s.chip,on&&s.chipOn]}><Text style={[s.chipText,on&&s.chipOnText]}>{label}</Text></View>;
 const byDate=<T extends {date:string}>(rows:T[])=>rows.reduce<{date:string;rows:T[]}[]>((out,x)=>{const last=out[out.length-1];if(last&&last.date===x.date)last.rows.push(x);else out.push({date:x.date,rows:[x]});return out;},[]);

 const codeForm=<View style={s.form}>
  <Text style={s.title}>학원에서 받은 코드를 넣어 주세요</Text>
  <Text style={s.desc}>연결하면 내 수업과 수강권을 보고, 결석과 보강 신청을 직접 할 수 있어요.</Text>
  <TextInput style={s.input} value={code} onChangeText={v=>setCode(v.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6))} placeholder="코드 6자리" placeholderTextColor={palette.sub} autoCapitalize="characters" autoCorrect={false} maxLength={6} accessibilityLabel="연결 코드" onSubmitEditing={()=>void connect()}/>
  <Pressable onPress={()=>void connect()} disabled={busy||code.length!==6} accessibilityRole="button" style={[s.primary,(busy||code.length!==6)&&{opacity:0.4}]}><Text style={s.primaryText}>연결하기</Text></Pressable>
 </View>;

 const lessonRow=(x:Student,l:Lesson)=><View key={l.date+l.slot} style={s.lesson}>
  <Text style={s.time}>{l.start}</Text>
  <View style={{flex:1,minWidth:0,gap:2}}>
   <View style={s.nameRow}><Text style={[s.lessonTitle,(l.absent||l.off)&&{color:palette.sub}]} numberOfLines={1}>{l.title}</Text>{l.off?chip("휴강"):l.absent?chip("결석"):l.makeup?chip("보강",true):null}</View>
   <Text style={s.desc} numberOfLines={1}>{join(l.teacher,l.room,`${l.start}~${l.end}`)}</Text>
  </View>
  {l.off?null:l.absent?button("되돌리기",()=>void call("app_undo_absence",args(x,l)),`${l.title} 결석 되돌리기`)
   :!l.open||l.added&&!l.makeup?null
   :l.makeup?button("취소하기",()=>cancelMakeup(x,l),`${l.title} 보강 취소하기`):button("결석하기",()=>absent(x,l),`${l.title} 결석하기`)}
 </View>;

 const student=(x:Student)=>{const left=x.passes.reduce((n,k)=>n+k.left,0);return <View key={x.id} style={s.block}>
  <Text style={s.title}>{x.studio}</Text>
  {(list||[]).length>1&&<Text style={s.desc}>{x.name}</Text>}
  {x.passes.map(k=><View key={k.id} style={s.card}>
   <Text style={s.lessonTitle}>{k.name}</Text>
   <Text style={s.desc}>{shortDate(k.from)} ~ {k.to?shortDate(k.to):"기한 없음"}{k.remain!==null?` · ${Math.max(0,k.remain)}회 남음`:""}</Text>
   {k.makeup>0&&<Text style={[s.desc,k.left>0&&s.strong]}>{k.left>0?`보강 ${k.left}회 남음`:`결석하면 보강 ${k.makeup}회까지 가능`}</Text>}
  </View>)}
  {!x.passes.length&&<Text style={s.desc}>이용 중인 수강권이 없어요.</Text>}
  {left>0&&<Pressable onPress={()=>void openBooking(x)} accessibilityRole="button" style={s.primary}><Text style={s.primaryText}>보강 신청하기</Text></Pressable>}
  <Text style={s.section}>다가오는 수업</Text>
  {byDate(x.lessons).map(d=><View key={d.date}><Text style={s.date}>{dayText(d.date)}</Text>{d.rows.map(l=>lessonRow(x,l))}</View>)}
  {!x.lessons.length&&<Text style={s.desc}>다가오는 수업이 없어요.</Text>}
 </View>;};

 const booking=bookFor&&(open===null?<View style={s.center}><ActivityIndicator color={palette.brand}/></View>:<View style={s.block}>
  {byDate(open).map(d=><View key={d.date}><Text style={s.date}>{dayText(d.date)}</Text>{d.rows.map(l=>{const full=l.seats!==null&&l.seats<=0;return <View key={l.slot} style={s.lesson}>
   <Text style={s.time}>{l.start}</Text>
   <View style={{flex:1,minWidth:0,gap:2}}><Text style={[s.lessonTitle,full&&{color:palette.sub}]} numberOfLines={1}>{l.title}</Text><Text style={s.desc} numberOfLines={1}>{join(l.level,l.teacher,l.seats===null?null:full?"자리 없음":`${l.seats}자리 남음`)}</Text></View>
   {!full&&button("신청하기",()=>book(bookFor,l),`${dayText(d.date)} ${l.title} 신청하기`,true)}
  </View>;})}</View>)}
  {!open.length&&<Text style={s.desc}>지금 신청할 수 있는 수업이 없어요.</Text>}
 </View>);

 return <SafeAreaView style={s.safe} edges={["top","left","right"]}>
  <ScreenHeader title={bookFor?"보강 신청":"내 학원"} onBack={back}/>
  {failed&&!list?<View style={s.center}><Text style={s.desc}>{failed}</Text>{button("다시 시도",()=>void load(),"다시 시도")}</View>
  :!list?<View style={s.center}><ActivityIndicator color={palette.brand}/></View>
  :<KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:insets.bottom+32}} refreshControl={bookFor||adding?undefined:<RefreshControl refreshing={refreshing} onRefresh={async()=>{setRefreshing(true);await load();setRefreshing(false);}}/>}>
   {bookFor?booking:adding||!list.length?codeForm:<>{list.map(student)}<Pressable onPress={()=>setAdding(true)} accessibilityRole="button" style={s.more}><Text style={s.moreText}>다른 학원 연결하기</Text></Pressable></>}
  </ScrollView></KeyboardAvoidingView>}
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:palette.surface},
 center:{flex:1,minHeight:200,alignItems:"center",justifyContent:"center",gap:12,padding:24},
 form:{padding:16,paddingTop:28,gap:12},
 block:{paddingHorizontal:16,paddingTop:20,paddingBottom:12,gap:12},
 title:{fontSize:19,fontWeight:"700",color:palette.ink},
 section:{fontSize:17,fontWeight:"700",color:palette.ink,marginTop:12},
 desc:{fontSize:13,lineHeight:19,color:palette.muted},
 strong:{color:palette.brand,fontWeight:"700"},
 input:{height:size.control,borderWidth:1,borderColor:palette.stroke,borderRadius:radius.md,paddingHorizontal:16,fontSize:17,fontWeight:"700",letterSpacing:2,color:palette.ink},
 primary:{height:size.control,borderRadius:radius.md,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center"},
 primaryText:{fontSize:15,fontWeight:"700",color:"#FFFFFF"},
 card:{padding:16,gap:4,borderRadius:radius.md,backgroundColor:palette.surfaceMuted},
 date:{fontSize:13,fontWeight:"700",color:palette.sub,paddingTop:8},
 lesson:{minHeight:64,flexDirection:"row",alignItems:"center",gap:12,paddingVertical:10,borderBottomWidth:1,borderBottomColor:palette.line},
 time:{width:46,fontSize:15,fontWeight:"700",color:palette.ink},
 nameRow:{flexDirection:"row",alignItems:"center",gap:6},
 lessonTitle:{flexShrink:1,fontSize:15,lineHeight:21,fontWeight:"700",color:palette.ink},
 chip:{paddingHorizontal:8,paddingVertical:2,borderRadius:radius.sm,backgroundColor:palette.surfaceMuted},chipText:{fontSize:12,fontWeight:"700",color:palette.muted},
 chipOn:{backgroundColor:palette.brandPale},chipOnText:{color:palette.brand},
 small:{minHeight:36,paddingHorizontal:12,borderRadius:radius.sm,borderWidth:1,borderColor:palette.stroke,alignItems:"center",justifyContent:"center"},smallText:{fontSize:13,fontWeight:"700",color:palette.ink},
 smallMain:{backgroundColor:palette.brand,borderColor:palette.brand},smallMainText:{color:"#FFFFFF"},
 more:{minHeight:48,alignItems:"center",justifyContent:"center"},moreText:{fontSize:14,fontWeight:"700",color:palette.muted},
});
