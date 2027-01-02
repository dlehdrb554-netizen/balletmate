import React,{useEffect,useState,useMemo} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {ActivityIndicator,Alert,BackHandler,DeviceEventEmitter,Image,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View,useColorScheme} from "react-native";
import Constants from "expo-constants";
import {Ionicons} from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {SafeAreaView,useSafeAreaInsets} from "react-native-safe-area-context";
import {floatingNavClearance} from "../lib/layout";
import {useFocusEffect,useLocalSearchParams,useRouter} from "expo-router";
import * as Linking from "expo-linking";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import {supabase} from "../lib/supabase";
import {registerPushToken,removePushTokenBeforeLogout} from "../lib/push-token";
import {themeStyles} from "../lib/theme";
import * as Notifications from "expo-notifications";
import { palette } from "../lib/tokens";
import { readStudioManagerHint, saveStudioManagerHint } from "../lib/studio-manager-hint";
import ScreenHeader from "../components/ScreenHeader";
const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line};
const displayCommunityContent=(value:string)=>String(value||"").replace(/\uFFFCBM_IMAGE_\d+\uFFFC/g,"").replace(/\n{3,}/g,"\n\n").trim();
const decodeBase64=(input:string):Uint8Array=>{
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
 const output=new Uint8Array(Math.floor(input.length*3/4));
 let buffer=0,bits=0,index=0;
 for(const char of input){if(char==="=")break;const value=alphabet.indexOf(char);if(value<0)continue;buffer=(buffer<<6)|value;bits+=6;if(bits>=8){bits-=8;output[index++]=(buffer>>bits)&255;}}
 return output.subarray(0,index);
};
export default function MyPage(){
 const router=useRouter();const routeParams=useLocalSearchParams<{open?:string;returnTo?:string;noticeId?:string;from?:string}>();const [authChecked,setAuthChecked]=useState(false);const [studioManager,setStudioManager]=useState<boolean|null>(null);const [isOperator,setIsOperator]=useState(false);const [ownerApplying,setOwnerApplying]=useState(false);const [ownedStudio,setOwnedStudio]=useState<{id:string;name:string}|null>(null);const [user,setUser]=useState<any>(null),[display,setDisplay]=useState("회원"),[username,setUsername]=useState(""),[providers,setProviders]=useState<string[]>([]);const [avatarUrl,setAvatarUrl]=useState<string|null>(null),[avatarUploading,setAvatarUploading]=useState(false),[profileOpen,setProfileOpen]=useState(false),[editDisplay,setEditDisplay]=useState(""),[profileSaving,setProfileSaving]=useState(false),[nicknameCheck,setNicknameCheck]=useState<"idle"|"checking"|"available"|"taken"|"error">("idle"),[checkedNickname,setCheckedNickname]=useState(""),[nicknameCheckMessage,setNicknameCheckMessage]=useState("");
 const [menu,setMenu]=useState<"activity"|"bookmarks"|"account"|"notifications"|"notices"|"noticeDetail"|null>(routeParams.open==="notices"?(routeParams.noticeId?"noticeDetail":"notices"):routeParams.open==="settings"||routeParams.open==="notifications"?"notifications":routeParams.open==="account"?"account":null),[activity,setActivity]=useState<"posts"|"comments"|"reviews">("posts"),[items,setItems]=useState<any[]>([]);const [notificationFromSettings,setNotificationFromSettings]=useState(false);
 const [locked,setLocked]=useState(false);
 const isDark=useColorScheme()==="dark";
 const insets=useSafeAreaInsets();
 // 탭 막대가 내용 위에 떠 있으므로 마지막 줄이 막대 위까지 올라오게 한다.
 // 수강생 연결 기능이 데이터베이스에 준비되기 전에는 "내 학원" 메뉴를 보이지 않는다
 const [myStudio,setMyStudio]=useState(false);const userId=user?.id;
 useEffect(()=>{if(!userId||!supabase)return;let active=true;void supabase.rpc("app_my_classes").then(({error})=>{if(active)setMyStudio(!error);});return()=>{active=false;};},[userId]);
 const scrollPad={paddingBottom:floatingNavClearance(insets.bottom)+8};
 const [counts,setCounts]=useState<{posts:number|null;comments:number|null;reviews:number|null}>({posts:null,comments:null,reviews:null});
 const s=useMemo(()=>createS(isDark),[isDark]);
 const [alerts,setAlerts]=useState({announcements:true,favoriteNotices:true,favoritePrices:true,favoriteSchedules:true,postComments:true,bookmarkComments:true});
 const [pushEnabled,setPushEnabled]=useState(true);
 const [notificationPermission,setNotificationPermission]=useState<"granted"|"denied"|"undetermined">("undetermined");
 useEffect(()=>{Notifications.getPermissionsAsync().then(p=>setNotificationPermission(p.status as any)).catch(()=>setNotificationPermission("undetermined"));},[]);
 useEffect(()=>{
  let alive=true;
  const loginPath=routeParams.open==="settings"?"/account?returnTo=mypage-settings":"/account?returnTo=mypage";
  (async()=>{
   try{
    if(!supabase){if(alive){setAuthChecked(true);router.replace(loginPath);}return;}
    const {data,error:sessionError}=await supabase.auth.getSession();
    if(sessionError)throw sessionError;
    if(!alive)return;
    const currentUser=data.session?.user||null;
    if(!currentUser){setAuthChecked(true);router.replace(loginPath);return;}

    // Show the last known profile immediately, then refresh it from Supabase.
    const cacheKey="balletmate.profile."+currentUser.id;
    const [cachedRaw,cachedManager]=await Promise.all([AsyncStorage.getItem(cacheKey).catch(()=>null),readStudioManagerHint(currentUser.id)]);
    if(!alive)return;
    if(cachedRaw){
     try{
      const cached=JSON.parse(cachedRaw);
      setDisplay(cached.display_name||cached.username||"회원");
      setUsername(cached.username||"");
      setAvatarUrl(cached.avatar_url||null);
     }catch{}
    }
    setStudioManager(cachedManager);
    setUser(currentUser);
    setProviders(Array.from(new Set((currentUser.identities||[]).map((x:any)=>String(x.provider||"").toLowerCase()).filter((provider:string)=>provider==="kakao"||provider==="google"))));
    setAuthChecked(true);

    const profilePromise=(async()=>{
     let result=await supabase.from("user_profiles").select("display_name,username,avatar_url").eq("user_id",currentUser.id).maybeSingle();
     if(result.error&&result.error.code==="42703"){
      result=await supabase.from("user_profiles").select("display_name,username").eq("user_id",currentUser.id).maybeSingle() as typeof result;
     }
     return result;
    })();
    const client=supabase;
    const adminPromise=(async()=>await client.rpc("is_balletmate_admin"))();
    // 프로필 조회를 기다리지 않고 학원 관리자 여부를 먼저 반영한다. 조회에 실패하면 지난 표시를 그대로 둔다.
    void (async()=>{
     try{
      const [adminCheck,owner,application]=await Promise.all([adminPromise,client.from("studio_owners").select("studio_id").eq("user_id",currentUser.id).limit(2),client.from("studio_owner_applications").select("status").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(1)]);
      if(!alive)return;
      const operator=!adminCheck.error&&adminCheck.data===true;
      setIsOperator(operator);
      const latest=application.error?null:application.data?.[0]?.status;
      setOwnerApplying(latest==="pending"||latest==="needs_info"||latest==="rejected");
      // 학원이 하나뿐인 원장은 누르면 바로 그 학원 관리 탭으로 간다.
      if(!operator&&!owner.error&&owner.data?.length===1){
       const {data:studio}=await client.from("studios").select("id,name").eq("id",owner.data[0].studio_id).maybeSingle();
       if(alive&&studio)setOwnedStudio(studio);
      }
      const manager=(!adminCheck.error&&adminCheck.data===true)||(!owner.error&&!!owner.data?.length);
      if(!manager&&(adminCheck.error||owner.error))return;
      setStudioManager(manager);
      await saveStudioManagerHint(currentUser.id,manager);
     }catch(error){console.warn("Studio manager check failed:",error);}
    })();
    const [profile,adminResult]=await Promise.all([profilePromise,adminPromise]);
    if(!alive)return;
    const adminAccess=!adminResult.error&&adminResult.data===true;
    if(profile.error&&!adminAccess){Alert.alert("회원 정보 확인 실패",getUserErrorMessage(profile.error)||"회원 정보를 불러오지 못했습니다.");return;}
    if(!profile.data?.display_name&&!adminAccess){router.replace("/onboarding");return;}
    const nextProfile={
     display_name:profile.data?.display_name||profile.data?.username||(adminAccess?"관리자":"회원"),
     username:profile.data?.username||"",
     avatar_url:(profile.data as any)?.avatar_url||null
    };
    setDisplay(nextProfile.display_name);
    setUsername(nextProfile.username);
    setAvatarUrl(nextProfile.avatar_url);
    void AsyncStorage.setItem(cacheKey,JSON.stringify(nextProfile)).catch(()=>{});
   }catch(error:any){
    if(!alive)return;
    setAuthChecked(true);
    Alert.alert("계정 확인 실패",getUserErrorMessage(error,"로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요."));
    router.replace(loginPath);
   }
  })();
  AsyncStorage.multiGet(["balletmate.theme.mode","balletmate.screen_lock","balletmate.notification.preferences"]).then(v=>{
   if(alive){setLocked(v[1][1]==="1");if(v[2][1])try{const saved=JSON.parse(v[2][1]);setAlerts({...{announcements:true,favoriteNotices:true,favoritePrices:true,favoriteSchedules:true,postComments:true,bookmarkComments:true},...saved});setPushEnabled(saved.pushEnabled!==false);}catch{}}
  }).catch(()=>{});
  return()=>{alive=false;};
 },[router]);
 useEffect(()=>{
  if(routeParams.open==="notices")setMenu(routeParams.noticeId?"noticeDetail":"notices");
  else if(routeParams.open==="settings"||routeParams.open==="notifications")setMenu("notifications");
  else if(routeParams.open==="account")setMenu("account");
  else setMenu(current=>current==="notifications"?null:current);
 },[routeParams.open,routeParams.noticeId]);
 useEffect(()=>{if(!menu||!user||!supabase)return;let active=true;(async()=>{try{let data:any[]=[];let r:any;
  if(menu==="bookmarks"){r=await supabase.from("community_post_bookmarks").select("post_id,created_at,community_posts(id,title,content,category,created_at)").eq("user_id",user.id).order("created_at",{ascending:false});data=(r.data||[]).map((x:any)=>x.community_posts).filter(Boolean);}
  else if(menu==="activity"&&activity==="posts"){r=await supabase.from("community_posts").select("id,title,content,category,created_at").eq("author_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="activity"&&activity==="comments"){r=await supabase.from("community_comments").select("id,post_id,content,created_at,community_posts(title)").eq("author_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="activity"&&activity==="reviews"){r=await supabase.from("studio_reviews").select("id,studio_id,rating,content,created_at,studios(name)").eq("user_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="notices"){r=await supabase.from("app_notices").select("id,title,body,created_at").eq("is_active",true).order("created_at",{ascending:false}).limit(50);data=r.data||[];}
  else if(menu==="noticeDetail"){r=await supabase.from("app_notices").select("id,title,body,created_at").eq("is_active",true).eq("id",String(routeParams.noticeId||"")).maybeSingle();data=r.data?[r.data]:[];}
  if(r?.error){Alert.alert("목록 조회 실패",getUserErrorMessage(r.error));return;}if(active)setItems(data);
 }catch(error:any){if(active)Alert.alert("목록 조회 실패",getUserErrorMessage(error,"목록을 불러오지 못했습니다."));}})();return()=>{active=false;};},[menu,activity,user,routeParams.noticeId]);
 useEffect(()=>{if(!user||!supabase)return;let active=true;const client=supabase;Promise.all([
  client.from("community_posts").select("id",{count:"exact",head:true}).eq("author_id",user.id),
  client.from("community_comments").select("id",{count:"exact",head:true}).eq("author_id",user.id),
  client.from("studio_reviews").select("id",{count:"exact",head:true}).eq("user_id",user.id),
 ]).then(([a,b,c])=>{if(active)setCounts({posts:a.error?null:(a.count??0),comments:b.error?null:(b.count??0),reviews:c.error?null:(c.count??0)});}).catch(()=>{});return()=>{active=false;};},[user]);
 const changeProfilePhoto=async()=>{if(!user||!supabase||avatarUploading)return;try{if(Platform.OS==="ios"){const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!permission.granted){Alert.alert("사진 접근 권한","프로필 사진을 선택하려면 사진 접근 권한이 필요합니다.");return;}}const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,aspect:[1,1],quality:1});if(picked.canceled||!picked.assets?.[0])return;setAvatarUploading(true);const resized=await ImageManipulator.manipulateAsync(picked.assets[0].uri,[{resize:{width:512,height:512}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});const base64=await FileSystem.readAsStringAsync(resized.uri,{encoding:FileSystem.EncodingType.Base64});const imageBytes=decodeBase64(base64);if(!imageBytes.length)throw new Error("선택한 사진 파일을 읽지 못했습니다.");const path=user.id+"/profile.jpg";const {error:uploadError}=await supabase.storage.from("user-avatars").upload(path,imageBytes,{contentType:"image/jpeg",upsert:true,cacheControl:"3600"});if(uploadError)throw uploadError;const {data:publicData}=supabase.storage.from("user-avatars").getPublicUrl(path);const nextUrl=publicData.publicUrl+"?v="+Date.now();const {error:updateError}=await supabase.from("user_profiles").update({avatar_url:nextUrl,updated_at:new Date().toISOString()}).eq("user_id",user.id);if(updateError)throw updateError;setAvatarUrl(nextUrl);DeviceEventEmitter.emit("balletmate:profile-avatar-changed",nextUrl);}catch(error:any){Alert.alert("프로필 사진 변경 실패",getUserErrorMessage(error,"사진을 저장하지 못했습니다."));}finally{setAvatarUploading(false);}};
 useEffect(()=>{if(user&&notificationPermission==="granted")void registerPushToken(user.id);},[user,notificationPermission]);
 const configureNotificationPermission=async()=>{try{let result=await Notifications.getPermissionsAsync();if(result.status!=="granted"&&!result.canAskAgain){await Linking.openSettings();return;}if(result.status!=="granted")result=await Notifications.requestPermissionsAsync();setNotificationPermission(result.status as any);if(result.status==="granted"){if(user)await registerPushToken(user.id);}else if(!result.canAskAgain)await Linking.openSettings();}catch{Alert.alert("알림 권한","기기 설정에서 알림 권한을 확인해 주세요.");}};
 useFocusEffect(React.useCallback(()=>{
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(profileOpen){setProfileOpen(false);return true;}
   if(routeParams.from==="settings"&&(menu==="notifications"||menu==="account")){if(router.canGoBack())router.back();else router.replace("/settings");return true;}
   if(menu==="noticeDetail"){setMenu("notices");return true;}
   if(menu==="notifications"){if(notificationFromSettings){setMenu(null);setNotificationFromSettings(false);}else if(routeParams.returnTo){router.dismissTo({pathname:"/",params:{view:"map"}});}else if(routeParams.open==="settings"){setMenu(null);router.dismissTo({pathname:"/",params:{view:"map"}});}else router.dismissTo({pathname:"/",params:{view:"map"}});return true;}
   if(menu){setMenu(null);return true;}
   router.dismissTo({pathname:"/",params:{view:"map"}});return true;
  });
  return()=>subscription.remove();
 },[profileOpen,menu,notificationFromSettings,routeParams.open,routeParams.returnTo,routeParams.from,router]));
 
 
 useEffect(()=>{if(!user||!supabase)return;let active=true;(async()=>{try{const {data,error}=await supabase.from("user_notification_preferences").select("preferences").eq("user_id",user.id).maybeSingle();if(error)throw error;if(active&&data?.preferences){setAlerts(v=>({...v,postComments:true,bookmarkComments:true,...data.preferences}));setPushEnabled(data.preferences.pushEnabled!==false);}}catch(error:any){if(active)console.warn("Notification preferences load failed:",error);}})();return()=>{active=false;};},[user]);
 const persistNotificationPreferences=async(next:any)=>{try{await AsyncStorage.setItem("balletmate.notification.preferences",JSON.stringify(next));if(user&&supabase){const {error}=await supabase.from("user_notification_preferences").upsert({user_id:user.id,preferences:next,updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)throw error;}}catch(error:any){Alert.alert("알림 설정 저장 실패",getUserErrorMessage(error,"알림 설정을 저장하지 못했습니다."));}};
 const updateAlert=async(key:keyof typeof alerts,value:boolean)=>{const next={...alerts,[key]:value};setAlerts(next);await persistNotificationPreferences({...next,pushEnabled});};
 const updatePushEnabled=async(value:boolean)=>{setPushEnabled(value);await persistNotificationPreferences({...alerts,pushEnabled:value});};
 const toggleLock=()=>Alert.alert(locked?"재로그인 설정 해제":"앱 실행 시 재로그인 설정",locked?"앱 실행 시 재로그인 설정을 해제할까요?":"설정하면 지금 로그아웃되며, 다음 앱 실행부터 다시 로그인해야 합니다.",[{text:"취소",style:"cancel"},{text:locked?"해제":"설정",onPress:async()=>{const enabled=!locked;setLocked(enabled);try{await AsyncStorage.setItem("balletmate.screen_lock",enabled?"1":"0");if(enabled&&supabase){const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error;Alert.alert("재로그인 설정","로그아웃되었습니다. 다시 이용하려면 로그인해 주세요.");router.replace("/account");}}catch(error:any){setLocked(false);await AsyncStorage.setItem("balletmate.screen_lock","0").catch(()=>{});Alert.alert("재로그인 설정 실패",getUserErrorMessage(error,"설정을 저장하지 못했습니다."));}}}]);
 const openPost=(id:string)=>router.push({pathname:"/community",params:{postId:id,returnTo:"mypage"}});
 const openProfileEditor=()=>{setEditDisplay(display);setNicknameCheck("idle");setCheckedNickname("");setNicknameCheckMessage("");setProfileOpen(true);};
 const checkNickname=async()=>{const next=editDisplay.trim();if(!user||!supabase||nicknameCheck==="checking")return;if(next.length<2||next.length>20){setNicknameCheck("error");setCheckedNickname("");setNicknameCheckMessage("닉네임은 2~20자로 입력해 주세요.");return;}setNicknameCheck("checking");setCheckedNickname("");setNicknameCheckMessage("");try{const {data:available,error}=await supabase.rpc("is_display_name_available",{candidate:next});if(error)throw error;if(available===true){setNicknameCheck("available");setCheckedNickname(next);setNicknameCheckMessage("사용할 수 있는 닉네임입니다.");}else{setNicknameCheck("taken");setCheckedNickname(next);setNicknameCheckMessage("이미 사용 중인 닉네임입니다.");}}catch(error:any){setNicknameCheck("error");setCheckedNickname("");setNicknameCheckMessage(error?.message||"중복확인에 실패했습니다. 다시 시도해 주세요.");}};
 const saveProfile=async()=>{const next=editDisplay.trim();if(!user||!supabase||profileSaving)return;if(next.length<2||next.length>20){Alert.alert("닉네임 확인","닉네임은 2~20자로 입력해 주세요.");return;}if(nicknameCheck!=="available"||checkedNickname!==next){Alert.alert("중복확인 필요","닉네임을 입력한 뒤 중복확인을 먼저 해주세요.");return;}setProfileSaving(true);try{const {error}=await supabase.rpc("update_member_display_name",{p_display_name:next});if(error)throw error;setDisplay(next);setProfileOpen(false);Alert.alert("프로필 저장 완료","닉네임이 변경되었습니다.");}catch(error:any){const message=String(getUserErrorMessage(error,""));const cooldown=message.includes("24시간");Alert.alert(cooldown?"닉네임 변경 제한":"저장 실패",cooldown?"닉네임은 변경 후 24시간이 지나야 다시 변경할 수 있습니다.":message.toLowerCase().includes("duplicate")||message.includes("이미 사용")?"이미 사용 중인 닉네임입니다. 다시 중복확인해 주세요.":message||"프로필을 저장하지 못했습니다.");}finally{setProfileSaving(false);}};
 const openPrivacyPolicy=async()=>{try{await Linking.openURL("https://dlehdrb554-netizen.github.io/balletmate/privacy.html");}catch{Alert.alert("페이지 열기 실패","개인정보처리방침 페이지를 열 수 없습니다. 잠시 후 다시 시도해 주세요.");}};
 const title=menu==="activity"?"내 활동":menu==="bookmarks"?"북마크한 글":menu==="account"?"계정 · 보안":menu==="notifications"?"알림 설정":menu==="noticeDetail"?"공지사항":"공지사항";
 // social_ 로 시작하는 값은 서버가 자동으로 넣은 내부 아이디라 보여주지 않는다.
 const loginId=username.startsWith("social_")?"":username;
 const loginMethod=providers.includes("kakao")?"카카오":providers.includes("google")?"구글":loginId?"아이디":"이메일";
 const leave=()=>router.dismissTo({pathname:"/",params:{view:"map"}});
 const goBack=()=>{if(routeParams.from==="settings"&&(menu==="notifications"||menu==="account")){if(router.canGoBack())router.back();else router.replace("/settings");return;}if(menu==="noticeDetail")setMenu("notices");else if(menu==="notifications"){if(notificationFromSettings){setMenu(null);setNotificationFromSettings(false);}else{if(routeParams.open==="settings")setMenu(null);leave();}}else if(menu)setMenu(null);else leave();};
 const fmtDate=(v?:string)=>{const d=v?new Date(v):null;return d&&Number.isFinite(d.getTime())?`${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}`:"";};
 const row=(label:string,onPress?:()=>void,opt:{value?:string;desc?:string;danger?:boolean;chevron?:boolean;right?:React.ReactNode}={})=><Pressable key={label} onPress={onPress} disabled={!onPress} accessibilityRole={onPress?"button":undefined} style={[s.row,opt.desc&&{minHeight:68}]}>
  <View style={{flex:1,minWidth:0,gap:2}}><Text style={[s.rowText,opt.danger&&{color:"#C2413A"}]}>{label}</Text>{!!opt.desc&&<Text style={s.rowDesc}>{opt.desc}</Text>}</View>
  {!!opt.value&&<Text style={s.rowValue}>{opt.value}</Text>}
  {opt.right}
  {opt.chevron!==false&&!opt.right&&!!onPress&&<Ionicons name="chevron-forward" size={16} color={palette.sub}/>}
 </Pressable>;
 const group=(label:string|null,children:React.ReactNode)=><View style={s.group}>{!!label&&<Text style={s.groupLabel}>{label}</Text>}{children}</View>;
 const band=<View style={s.band}/>;
 const toggle=(value:boolean,onChange:(v:boolean)=>void,label:string)=><Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{false:palette.stroke,true:palette.brand}} thumbColor="#FFFFFF" ios_backgroundColor={palette.stroke} {...({activeThumbColor:"#FFFFFF"} as any)}/>;
 const listItem=(key:string,onPress:()=>void,head:React.ReactNode,body:string,date?:string)=><Pressable key={key} onPress={onPress} style={s.item}>
  <View style={{flexDirection:"row",alignItems:"center",gap:6}}><View style={{flex:1,minWidth:0}}>{head}</View>{!!date&&<Text style={s.itemDate}>{date}</Text>}</View>
  {!!body&&<Text style={s.itemBody} numberOfLines={2}>{body}</Text>}
 </Pressable>;
 if(!authChecked||!user)return <SafeAreaView style={s.safe} edges={["top","left","right"]}><View style={{flex:1,alignItems:"center",justifyContent:"center",gap:8}}><ActivityIndicator color={C.purple}/><Text style={s.rowDesc}>로그인 확인 중…</Text></View></SafeAreaView>;
 // 아래쪽은 비우지 않는다. 내용이 떠 있는 탭 막대 뒤로 이어진다.
 return <SafeAreaView style={s.safe} edges={["top","left","right"]}><ScreenHeader title={menu?title:"마이페이지"} onBack={goBack}/>
  {!menu?<ScrollView contentContainerStyle={scrollPad}>
  <View style={s.profile}>
   <View style={{flexDirection:"row",alignItems:"center",gap:14}}>
    <Pressable onPress={changeProfilePhoto} disabled={avatarUploading} accessibilityRole="button" accessibilityLabel="프로필 사진 바꾸기">
     {avatarUrl?<Image source={{uri:avatarUrl}} style={s.avatar}/>:<View style={[s.avatar,{alignItems:"center",justifyContent:"center"}]}><Ionicons name="person" size={24} color={C.purple}/></View>}
     {avatarUploading&&<View style={[s.avatar,{position:"absolute",alignItems:"center",justifyContent:"center",backgroundColor:"rgba(255,255,255,0.7)"}]}><ActivityIndicator color={C.purple}/></View>}
    </Pressable>
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={s.name} numberOfLines={1}>{display}</Text><Text style={s.rowDesc} numberOfLines={1}>{loginMethod}로 로그인{loginId&&!providers.length?" · "+loginId:""}</Text></View>
    <Pressable onPress={openProfileEditor} accessibilityRole="button" style={s.smallButton}><Text style={s.smallButtonText}>프로필 수정</Text></Pressable>
   </View>
   <View style={s.stats}>{(["posts","comments","reviews"] as const).map((v,i)=><Pressable key={v} onPress={()=>{setActivity(v);setMenu("activity");}} accessibilityRole="button" style={[s.stat,i<2&&s.statDivider]}><Text style={s.statNum}>{counts[v]===null?"-":String(counts[v])}</Text><Text style={s.statLabel}>{["작성 글","댓글","리뷰"][i]}</Text></Pressable>)}</View>
  </View>
  {band}
  {myStudio&&<>{group("학원",row("내 학원",()=>router.push("/my-studio"),{desc:"내 수업을 보고 결석과 보강을 신청해요"}))}{band}</>}
  {group("내 활동",row("북마크한 글",()=>setMenu("bookmarks")))}
  {/* 일반 회원에게는 학원 관리자 메뉴를 아예 보이지 않는다. 승인 원장·운영자·신청 중인 계정만 보인다. */}
  {(studioManager===true||ownerApplying)&&<>
   {band}
   {group("학원",studioManager
    ?row("학원 관리자",()=>router.push(ownedStudio?{pathname:"/studio-manager",params:{studioId:ownedStudio.id,studioName:ownedStudio.name}}:"/studio-manager"),{desc:"학원 정보와 수업을 관리해요"})
    :row("학원 관리자 신청 현황",()=>router.push("/owner-apply"),{desc:"심사 상태를 확인해요"}))}
  </>}
  {isOperator&&<>
   {band}
   {group("운영",row("관리자 페이지",()=>router.push("/admin"),{desc:"원장 심사와 서비스 관리"}))}
  </>}
  {band}
  {group("설정",<>{row("알림 설정",()=>{setNotificationFromSettings(true);setMenu("notifications");})}{row("계정 · 보안",()=>setMenu("account"))}</>)}
  {band}
  {group("안내",<>{row("공지사항",()=>setMenu("notices"))}{row("도움말",()=>router.push("/help"))}{row("약관 및 정책",()=>router.push("/service-terms"))}{row("버전",undefined,{value:Constants.expoConfig?.version||"확인되지 않음"})}</>)}
 </ScrollView>
 :menu==="notifications"?<ScrollView contentContainerStyle={scrollPad}>
  {notificationPermission!=="granted"&&<View style={s.banner}>
   <View style={{flex:1,minWidth:0,gap:2}}><Text style={s.bannerTitle}>{notificationPermission==="denied"?"휴대폰 알림이 꺼져 있어요":"휴대폰 알림을 허용해 주세요"}</Text><Text style={s.rowDesc}>켜야 아래 알림을 받을 수 있어요</Text></View>
   <Pressable onPress={configureNotificationPermission} accessibilityRole="button" style={[s.smallButton,{backgroundColor:"#FFFFFF"}]}><Text style={s.smallButtonText}>{notificationPermission==="denied"?"설정 열기":"허용하기"}</Text></Pressable>
  </View>}
  {group(null,row("푸시 알림 받기",undefined,{desc:"끄면 아래 알림을 모두 받지 않아요",right:toggle(pushEnabled,v=>{void updatePushEnabled(v);},"푸시 알림 받기")}))}
  {pushEnabled&&<>
   {band}
   {group("커뮤니티 · 공지",([{k:"announcements",t:"발레메이트 공지사항"},{k:"postComments",t:"내 글에 달린 댓글"},{k:"bookmarkComments",t:"북마크한 글의 새 댓글"}] as const).map(x=>row(x.t,undefined,{right:toggle(alerts[x.k],v=>{void updateAlert(x.k,v);},x.t)})))}
   {band}
   {group("찜한 학원 소식",([{k:"favoriteNotices",t:"학원 공지·소식"},{k:"favoritePrices",t:"수강료가 바뀌었을 때"},{k:"favoriteSchedules",t:"시간표가 바뀌었을 때"}] as const).map(x=>row(x.t,undefined,{right:toggle(alerts[x.k],v=>{void updateAlert(x.k,v);},x.t)})))}
  </>}
 </ScrollView>
 :menu==="account"?<ScrollView contentContainerStyle={scrollPad}>
  {group("로그인",<>{row("로그인 방식 · 계정 연결",()=>router.push("/account"),{value:loginMethod})}{row(providers.length&&!loginId?"비밀번호 설정":"비밀번호 변경",()=>router.push("/password"))}</>)}
  {band}
  {group("보안",row("앱을 열 때마다 다시 로그인",undefined,{desc:"켜면 지금 로그아웃되고, 다음부터 앱을 열 때마다 로그인해야 해요",right:toggle(locked,()=>toggleLock(),"앱을 열 때마다 다시 로그인")}))}
  {band}
  {group(null,<>{row("로그아웃",()=>Alert.alert("로그아웃","이 폰에서 로그아웃할까요?",[{text:"취소",style:"cancel"},{text:"로그아웃",style:"destructive",onPress:async()=>{if(supabase){await removePushTokenBeforeLogout();const {error}=await supabase.auth.signOut({scope:"local"});if(error)Alert.alert("로그아웃 실패",getUserErrorMessage(error));else router.replace("/account");}}}]),{chevron:false})}{row("회원 탈퇴",()=>router.push("/account"),{danger:true})}</>)}
 </ScrollView>
 :menu==="notices"?<ScrollView contentContainerStyle={scrollPad}><View style={s.list}>{!items.length?<View style={s.empty}><Text style={s.emptyText}>등록된 공지사항이 없어요.</Text></View>:items.map((x,i)=>listItem(String(x.id||i),()=>Alert.alert(x.title,x.body),<Text style={s.itemTitle} numberOfLines={1}>{x.title}</Text>,x.body,fmtDate(x.created_at)))}</View></ScrollView>
 :menu==="noticeDetail"?<ScrollView contentContainerStyle={scrollPad}><View style={s.list}>{items[0]?<View style={{paddingVertical:24,gap:12}}><Text style={[s.itemTitle,{fontSize:19}]}>{items[0].title}</Text><Text style={s.itemDate}>{fmtDate(items[0].created_at)}</Text><Text style={[s.itemBody,{fontSize:15,lineHeight:24}]}>{items[0].body}</Text></View>:<View style={s.empty}><Text style={s.emptyText}>해당 공지사항을 찾을 수 없어요.</Text></View>}</View></ScrollView>
 :<View style={{flex:1}}>
  {menu==="activity"&&<View style={s.tabs}>{(["posts","comments","reviews"] as const).map((v,i)=>{const on=activity===v;return <Pressable key={v} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>setActivity(v)} style={s.tab}><Text style={[s.tabText,on&&s.tabTextOn]}>{["작성 글","댓글","리뷰"][i]}{counts[v]!==null?" "+counts[v]:""}</Text><View style={[s.tabLine,on&&{backgroundColor:palette.ink}]}/></Pressable>;})}</View>}
  <ScrollView contentContainerStyle={scrollPad}><View style={s.list}>
   {!items.length?<View style={s.empty}><Text style={s.emptyText}>{menu==="bookmarks"?"북마크한 글이 없어요.":activity==="posts"?"작성한 글이 없어요.":activity==="comments"?"작성한 댓글이 없어요.":"작성한 리뷰가 없어요."}</Text></View>
   :items.map((x,i)=>menu==="activity"&&activity==="reviews"
    ?listItem(String(x.id||i),()=>router.push({pathname:"/",params:{studioId:x.studio_id}}),<View style={{gap:4}}><Text style={s.itemTitle} numberOfLines={1}>{x.studios?.name||"학원 리뷰"}</Text><Text style={{fontSize:12,color:"#F2B544"}}>{"★".repeat(Math.max(0,Math.min(5,Number(x.rating)||0)))}{"☆".repeat(5-Math.max(0,Math.min(5,Number(x.rating)||0)))}</Text></View>,displayCommunityContent(x.content),fmtDate(x.created_at))
    :listItem(String(x.id||i),()=>{if(menu==="bookmarks"||activity==="posts")openPost(x.id);else openPost(x.post_id);},<Text style={s.itemTitle} numberOfLines={1}>{activity==="comments"&&menu==="activity"?(x.community_posts?.title||"댓글 단 글"):x.title}</Text>,displayCommunityContent(x.content),fmtDate(x.created_at)))}
   {menu==="activity"&&activity==="reviews"&&items.length>0&&<Text style={[s.rowDesc,{paddingTop:16}]}>리뷰를 누르면 그 학원 리뷰 탭으로 가서 고치거나 지울 수 있어요.</Text>}
  </View></ScrollView>
 </View>}
 <Modal transparent visible={profileOpen} animationType="fade" statusBarTranslucent onRequestClose={()=>setProfileOpen(false)}>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
   <Pressable style={{flex:1,backgroundColor:"rgba(37,34,56,0.45)"}} onPress={()=>setProfileOpen(false)} accessibilityRole="button" accessibilityLabel="닫기"/>
   <View style={[s.sheet,{paddingBottom:Math.max(24,insets.bottom+16)}]}>
    <View style={s.grabber}/>
    <Text style={s.sheetTitle}>프로필 수정</Text>
    <Pressable onPress={changeProfilePhoto} disabled={avatarUploading} accessibilityRole="button" style={{alignItems:"center",gap:8}}>
     {avatarUrl?<Image source={{uri:avatarUrl}} style={s.avatarLarge}/>:<View style={[s.avatarLarge,{alignItems:"center",justifyContent:"center"}]}><Ionicons name="person" size={32} color={C.purple}/></View>}
     <Text style={{fontSize:13,fontWeight:"700",color:C.purple}}>{avatarUploading?"저장 중…":"사진 바꾸기"}</Text>
    </Pressable>
    <View style={{gap:8}}>
     <Text style={s.fieldLabel}>닉네임</Text>
     <View style={{flexDirection:"row",gap:8}}>
      <TextInput value={editDisplay} onChangeText={value=>{setEditDisplay(value);setNicknameCheck("idle");setCheckedNickname("");setNicknameCheckMessage("");}} maxLength={20} placeholder="닉네임 (2~20자)" placeholderTextColor={palette.sub} style={[s.input,editDisplay.trim()?{borderColor:palette.brand}:null]}/>
      <Pressable onPress={checkNickname} disabled={nicknameCheck==="checking"||profileSaving} accessibilityRole="button" style={s.checkButton}><Text style={s.smallButtonText}>{nicknameCheck==="checking"?"확인 중…":"중복확인"}</Text></Pressable>
     </View>
     <Text style={{fontSize:12,color:nicknameCheck==="available"?"#18794E":nicknameCheck==="taken"||nicknameCheck==="error"?"#C2413A":palette.sub}}>{nicknameCheck==="available"?"✓ ":""}{nicknameCheckMessage||"2~20자 · 중복확인 후 저장할 수 있어요"}</Text>
    </View>
    {(()=>{const disabled=profileSaving||nicknameCheck!=="available"||checkedNickname!==editDisplay.trim();return <Pressable onPress={saveProfile} disabled={disabled} accessibilityRole="button" style={[s.primary,disabled&&{opacity:0.4}]}><Text style={s.primaryText}>{profileSaving?"저장 중…":"저장"}</Text></Pressable>;})()}
   </View>
  </KeyboardAvoidingView>
 </Modal>
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.surface},
 profile:{paddingHorizontal:16,paddingTop:24,paddingBottom:24,gap:20},
 avatar:{width:56,height:56,borderRadius:28,backgroundColor:palette.brandPale},
 avatarLarge:{width:80,height:80,borderRadius:40,backgroundColor:palette.brandPale},
 name:{fontSize:19,fontWeight:"700",color:palette.ink},
 smallButton:{height:34,paddingHorizontal:12,borderRadius:8,borderWidth:1,borderColor:palette.stroke,justifyContent:"center"},
 smallButtonText:{fontSize:13,fontWeight:"700",color:palette.ink},
 stats:{flexDirection:"row",borderRadius:12,backgroundColor:palette.surfaceMuted,paddingVertical:16},
 stat:{flex:1,alignItems:"center",gap:2},
 statDivider:{borderRightWidth:1,borderRightColor:palette.stroke},
 statNum:{fontSize:19,fontWeight:"700",color:palette.ink},
 statLabel:{fontSize:12,color:palette.muted},
 band:{height:8,backgroundColor:"#F5F3F8"},
 group:{paddingHorizontal:16,paddingTop:8,paddingBottom:8},
 groupLabel:{fontSize:13,fontWeight:"700",color:palette.sub,paddingTop:12,paddingBottom:4},
 row:{minHeight:52,flexDirection:"row",alignItems:"center",gap:8},
 rowText:{fontSize:15,color:palette.ink},
 rowDesc:{fontSize:12,lineHeight:18,color:palette.sub},
 rowValue:{fontSize:13,color:palette.sub},
 banner:{flexDirection:"row",alignItems:"center",gap:12,paddingLeft:16,paddingRight:12,paddingVertical:14,backgroundColor:"#FDECEA"},
 bannerTitle:{fontSize:14,fontWeight:"700",color:palette.ink},
 tabs:{flexDirection:"row",paddingHorizontal:8,borderBottomWidth:1,borderBottomColor:palette.line},
 tab:{flex:1,alignItems:"center",paddingTop:12},
 tabText:{fontSize:14,fontWeight:"500",color:palette.sub},
 tabTextOn:{fontWeight:"700",color:palette.ink},
 tabLine:{alignSelf:"stretch",height:2,marginTop:10,borderRadius:1,backgroundColor:"transparent"},
 list:{paddingHorizontal:16},
 item:{paddingVertical:16,gap:6,borderBottomWidth:1,borderBottomColor:palette.line},
 itemTitle:{fontSize:15,fontWeight:"700",color:palette.ink},
 itemBody:{fontSize:14,lineHeight:21,color:palette.muted},
 itemDate:{fontSize:12,color:palette.sub},
 empty:{alignItems:"center",paddingVertical:48},
 emptyText:{fontSize:14,color:palette.sub},
 sheet:{backgroundColor:palette.surface,borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:16,paddingTop:12,gap:16},
 grabber:{alignSelf:"center",width:36,height:4,borderRadius:2,backgroundColor:palette.stroke},
 sheetTitle:{fontSize:19,fontWeight:"700",color:palette.ink},
 fieldLabel:{fontSize:13,fontWeight:"700",color:palette.muted},
 input:{flex:1,minWidth:0,height:48,borderRadius:12,borderWidth:1,borderColor:palette.stroke,paddingHorizontal:16,fontSize:15,color:palette.ink},
 checkButton:{height:48,paddingHorizontal:14,borderRadius:12,borderWidth:1,borderColor:palette.stroke,justifyContent:"center"},
 primary:{height:48,borderRadius:12,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center"},
 primaryText:{fontSize:15,fontWeight:"700",color:"#FFFFFF"},
},dark));
