import React,{useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,DeviceEventEmitter,FlatList,Pressable,StyleSheet,Text,View,useColorScheme} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import {useFocusEffect,useRouter} from "expo-router";
import {supabase} from "../lib/supabase";
import { palette } from "../lib/tokens";
import ScreenHeader from "../components/ScreenHeader";

type NotificationItem={id:string;title:string;body:string;kind:string;data:Record<string,any>;read_at:string|null;created_at:string;dismissed_at?:string|null};
export default function NotificationsScreen(){
  const router=useRouter();
  const dark=useColorScheme()==="dark";
  const [items,setItems]=useState<NotificationItem[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [loadError,setLoadError]=useState("");
  const [undoItem,setUndoItem]=useState<NotificationItem|null>(null);
  const undoTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const colors={bg:dark?"#101010":palette.bg,card:dark?"#19171F":"#FFFFFF",text:dark?"#FFFFFF":palette.ink,muted:dark?"#B8B2C3":"#777184",line:dark?"#383342":palette.line};
  useEffect(()=>()=>{if(undoTimer.current)clearTimeout(undoTimer.current);},[]);
  const load=useCallback(async()=>{
    if(!supabase){setLoading(false);setLoadError("서버 연결을 확인할 수 없습니다.");return;}
    setLoading(true);setLoadError("");
    try{
      const {data,error}=await supabase.from("user_notifications").select("id,title,body,kind,data,read_at,created_at,dismissed_at").is("dismissed_at",null).order("created_at",{ascending:false}).limit(100);
      if(error)throw error;
      setItems((data||[]) as NotificationItem[]);
    }catch(error:any){
      setLoadError(String(error?.message||"").includes("user_notifications")?"알림함 데이터베이스 설정이 필요합니다. 관리자에게 문의해 주세요.":"알림을 불러오지 못했습니다.");
    }finally{setLoading(false);}
  },[]);
  useFocusEffect(useCallback(()=>{void load();},[load]));
  const removeItem=async(item:NotificationItem)=>{
    if(!supabase||busy)return;
    setBusy(true);
    try{
      const {error}=await supabase.from("user_notifications").update({dismissed_at:new Date().toISOString()}).eq("id",item.id);
      if(error)throw error;
    }catch{
      Alert.alert("알림 삭제 실패","알림을 삭제하지 못했습니다.");
      return;
    }finally{setBusy(false);}
    setItems(current=>current.filter(x=>x.id!==item.id));
    if(undoTimer.current)clearTimeout(undoTimer.current);
    setUndoItem(item);
    undoTimer.current=setTimeout(()=>setUndoItem(null),5000);
    DeviceEventEmitter.emit("balletmate:user-notifications-changed");
  };
  const undoRemove=async()=>{
    const item=undoItem;
    if(!item||!supabase)return;
    if(undoTimer.current)clearTimeout(undoTimer.current);
    setUndoItem(null);
    try{
      const {error}=await supabase.from("user_notifications").update({dismissed_at:null}).eq("id",item.id);
      if(error)throw error;
    }catch{
      Alert.alert("복구 실패","알림을 복구하지 못했습니다.");
      return;
    }
    setItems(current=>[item,...current].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()));
    DeviceEventEmitter.emit("balletmate:user-notifications-changed");
  };
  const clearAll=()=>{
    if(!supabase||busy||items.length===0)return;
    Alert.alert("알림 모두 지우기","읽은 알림과 읽지 않은 알림을 모두 삭제할까요?",[
      {text:"취소",style:"cancel"},
      {text:"모두 지우기",style:"destructive",onPress:async()=>{
        setBusy(true);
        try{
          const {error}=await supabase!.from("user_notifications").update({dismissed_at:new Date().toISOString()}).is("dismissed_at",null);
          if(error)throw error;
        }catch{
          Alert.alert("삭제 실패","알림을 모두 삭제하지 못했습니다.");
          return;
        }finally{setBusy(false);}
        setItems([]);setUndoItem(null);
        if(undoTimer.current)clearTimeout(undoTimer.current);
        DeviceEventEmitter.emit("balletmate:user-notifications-changed");
      }}
    ]);
  };
  const openItem=async(item:NotificationItem)=>{
    if(!supabase)return;
    if(!item.read_at){try{const {error}=await supabase.from("user_notifications").update({read_at:new Date().toISOString()}).eq("id",item.id).is("read_at",null);if(error)throw error;setItems(current=>current.map(x=>x.id===item.id?{...x,read_at:new Date().toISOString()}:x));DeviceEventEmitter.emit("balletmate:user-notifications-changed");}catch{Alert.alert("알림 처리 실패","읽음 상태를 변경하지 못했습니다.");return;}}
    const data=item.data||{};
    if(data.studioId)router.push({pathname:"/",params:{studioId:String(data.studioId),studioTab:"notices"}});
    else if(data.postId)router.push({pathname:"/community",params:{postId:String(data.postId)}});
    else if(data.noticeId)router.push({pathname:"/mypage",params:{open:"notices",noticeId:String(data.noticeId)}});
  };
  const formatDate=(value:string)=>{const date=new Date(value);return Number.isNaN(date.getTime())?"":date.toLocaleString("ko-KR",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});};
  // 알림함 (Figma "알림함 · 최근 검색 · 기타 화면" ①~③, node 180:3168). 종류는 누르면 가는 곳(data)으로만 나눠 보여 준다.
  const kindOf=(item:NotificationItem):{icon:keyof typeof Ionicons.glyphMap;label:string}=>{const d=item.data||{};if(d.studioId)return {icon:"megaphone-outline",label:"학원 소식"};if(d.postId)return {icon:"chatbox-outline",label:"커뮤니티"};if(d.noticeId)return {icon:"information-circle-outline",label:"공지"};return {icon:"notifications-outline",label:"알림"};};
  const timeLabel=(value:string)=>{const date=new Date(value);const t=date.getTime();if(Number.isNaN(t))return "";const diff=Date.now()-t;if(diff<60000)return "방금";if(diff<3600000)return Math.floor(diff/60000)+"분 전";if(diff<86400000)return Math.floor(diff/3600000)+"시간 전";if(diff<172800000)return "어제";return formatDate(value);};
  return <SafeAreaView edges={["top","bottom"]} style={[s.safe,{backgroundColor:palette.surface}]}>
    <ScreenHeader title="알림" onBack={()=>router.back()} right={<Pressable onPress={clearAll} disabled={busy||items.length===0} hitSlop={8} accessibilityRole="button"><Text style={[s.readAll,{color:items.length?palette.brand:palette.sub}]}>모두 지우기</Text></Pressable>}/>
    {loading?<View style={s.center}><ActivityIndicator color={palette.brand}/></View>
    :loadError?<View style={s.center}><View style={s.emptyIcon}><Ionicons name="alert-circle-outline" size={28} color={palette.sub}/></View><Text style={s.emptyTitle}>알림을 불러오지 못했어요</Text><Text style={s.emptyText}>{loadError}</Text><Pressable onPress={()=>void load()} hitSlop={8} accessibilityRole="button"><Text style={s.retry}>다시 시도</Text></Pressable></View>
    :<FlatList data={items} keyExtractor={x=>x.id} contentContainerStyle={items.length?{paddingBottom:28}:{flexGrow:1}} ListFooterComponent={items.length?<Text style={s.swipeHint}>밀어서 지울 수 있어요</Text>:undefined} ListEmptyComponent={<View style={s.center}><View style={s.emptyIcon}><Ionicons name="notifications-off-outline" size={28} color={palette.sub}/></View><Text style={s.emptyTitle}>새로운 알림이 없어요</Text><Text style={s.emptyText}>학원 소식, 커뮤니티 댓글, 서비스 안내가 여기에 모여요.</Text></View>} renderItem={({item})=>{const kind=kindOf(item);const unread=!item.read_at;return <Swipeable renderRightActions={()=> <Pressable onPress={()=>void removeItem(item)} style={s.swipeDelete} accessibilityRole="button" accessibilityLabel="알림 삭제"><Text style={s.swipeText}>삭제</Text></Pressable>} overshootRight={false}>
      <Pressable onPress={()=>void openItem(item)} style={[s.item,{backgroundColor:unread?palette.surfaceMuted:palette.surface}]} accessibilityRole="button" accessibilityLabel={`${kind.label}, ${item.title}${unread?", 읽지 않음":""}`}>
        <View style={s.kindIcon}><Ionicons name={kind.icon} size={20} color={palette.brand}/></View>
        <View style={{flex:1,minWidth:0,gap:4}}>
          <View style={s.metaRow}><Text style={s.kindText}>{kind.label}</Text><Text style={s.date}>· {timeLabel(item.created_at)}</Text></View>
          <Text style={[s.itemTitle,!unread&&{fontWeight:"500"}]} numberOfLines={2}>{item.title}</Text>
          {!!item.body&&<Text style={s.body} numberOfLines={3}>{item.body}</Text>}
        </View>
        {unread&&<View style={s.dot}/>}
      </Pressable>
    </Swipeable>;}}/>}
    {undoItem&&<View style={s.snackbar}><Text style={s.snackText}>알림을 지웠어요</Text><Pressable onPress={()=>void undoRemove()} hitSlop={8} accessibilityRole="button"><Text style={s.undoText}>되돌리기</Text></Pressable></View>}
  </SafeAreaView>;
}
const s=StyleSheet.create({
 safe:{flex:1},
 readAll:{fontSize:14,fontWeight:"700"},
 center:{flex:1,alignItems:"center",justifyContent:"center",gap:8,padding:24,paddingBottom:120},
 emptyIcon:{width:56,height:56,borderRadius:28,backgroundColor:palette.surfaceMuted,alignItems:"center",justifyContent:"center",marginBottom:4},
 emptyTitle:{fontSize:17,fontWeight:"700",color:palette.ink,textAlign:"center"},
 emptyText:{fontSize:13,lineHeight:20,color:palette.muted,textAlign:"center"},
 retry:{color:palette.brand,fontSize:14,fontWeight:"700",marginTop:4},
 item:{flexDirection:"row",alignItems:"flex-start",gap:12,paddingHorizontal:16,paddingVertical:16,borderBottomWidth:1,borderBottomColor:palette.line},
 kindIcon:{width:36,height:36,borderRadius:18,backgroundColor:palette.brandPale,alignItems:"center",justifyContent:"center"},
 metaRow:{flexDirection:"row",alignItems:"center",gap:4},
 kindText:{fontSize:12,fontWeight:"700",color:palette.brand},
 date:{fontSize:12,color:palette.sub},
 itemTitle:{fontSize:15,lineHeight:21,fontWeight:"700",color:palette.ink},
 body:{fontSize:13,lineHeight:19,color:palette.muted},
 dot:{width:8,height:8,borderRadius:4,backgroundColor:palette.brand,marginTop:6},
 swipeHint:{fontSize:12,color:palette.sub,textAlign:"center",paddingTop:16},
 swipeDelete:{width:84,backgroundColor:"#C2413A",alignItems:"center",justifyContent:"center"},swipeText:{fontSize:14,fontWeight:"700",color:"#FFFFFF"},
 snackbar:{position:"absolute",left:16,right:16,bottom:24,height:48,borderRadius:12,backgroundColor:palette.ink,paddingHorizontal:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},snackText:{fontSize:14,fontWeight:"500",color:"#FFFFFF"},undoText:{fontSize:14,fontWeight:"700",color:"#C9B8FF"}
});
