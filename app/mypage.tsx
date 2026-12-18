import React,{useEffect,useState,useMemo} from "react";
import { getUserErrorMessage } from "../lib/error-utils";
import {ActivityIndicator,Alert,Appearance,BackHandler,DeviceEventEmitter,Image,Modal,Platform,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View} from "react-native";
import Constants from "expo-constants";
import {Ionicons} from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {SafeAreaView} from "react-native-safe-area-context";
import {useFocusEffect,useLocalSearchParams,useRouter} from "expo-router";
import * as Linking from "expo-linking";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import {supabase} from "../lib/supabase";
import {themeStyles} from "../lib/theme";
import * as Notifications from "expo-notifications";
import { palette } from "../lib/tokens";
const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line};
const displayCommunityContent=(value:string)=>String(value||"").replace(/\uFFFCBM_IMAGE_\d+\uFFFC/g,"").replace(/\n{3,}/g,"\n\n").trim();
const decodeBase64=(input:string):Uint8Array=>{
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
 const output=new Uint8Array(Math.floor(input.length*3/4));
 let buffer=0,bits=0,index=0;
 for(const char of input){if(char==="=")break;const value=alphabet.indexOf(char);if(value<0)continue;buffer=(buffer<<6)|value;bits+=6;if(bits>=8){bits-=8;output[index++]=(buffer>>bits)&255;}}
 return output.subarray(0,index);
};
type Mode="system"|"light"|"dark";
export default function MyPage(){
 const router=useRouter();const routeParams=useLocalSearchParams<{open?:string;returnTo?:string;noticeId?:string}>();const [authChecked,setAuthChecked]=useState(false);const [isAdmin,setIsAdmin]=useState(false);const [user,setUser]=useState<any>(null),[display,setDisplay]=useState("회원"),[username,setUsername]=useState(""),[providers,setProviders]=useState<string[]>([]);const [avatarUrl,setAvatarUrl]=useState<string|null>(null),[avatarUploading,setAvatarUploading]=useState(false),[profileOpen,setProfileOpen]=useState(false),[editDisplay,setEditDisplay]=useState(""),[profileSaving,setProfileSaving]=useState(false),[nicknameCheck,setNicknameCheck]=useState<"idle"|"checking"|"available"|"taken"|"error">("idle"),[checkedNickname,setCheckedNickname]=useState(""),[nicknameCheckMessage,setNicknameCheckMessage]=useState("");
 const [menu,setMenu]=useState<"activity"|"bookmarks"|"settings"|"notifications"|"notices"|"noticeDetail"|null>(routeParams.open==="notices"?(routeParams.noticeId?"noticeDetail":"notices"):routeParams.open==="settings"||routeParams.open==="notifications"?"notifications":null),[activity,setActivity]=useState<"posts"|"comments"|"reviews">("posts"),[items,setItems]=useState<any[]>([]);const [notificationFromSettings,setNotificationFromSettings]=useState(false);
 const [mode,setMode]=useState<Mode>("system"),[modeOpen,setModeOpen]=useState(false),[locked,setLocked]=useState(false);
 const isDark=mode==="dark"||(mode==="system"&&Appearance.getColorScheme()==="dark");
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
    if(!currentUser){setIsAdmin(false);setAuthChecked(true);router.replace(loginPath);return;}

    // Show the last known profile immediately, then refresh it from Supabase.
    const cacheKey="balletmate.profile."+currentUser.id;
    const cachedRaw=await AsyncStorage.getItem(cacheKey).catch(()=>null);
    if(!alive)return;
    if(cachedRaw){
     try{
      const cached=JSON.parse(cachedRaw);
      setDisplay(cached.display_name||cached.username||"회원");
      setUsername(cached.username||"");
      setAvatarUrl(cached.avatar_url||null);
     }catch{}
    }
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
    const adminPromise=supabase.rpc("is_balletmate_admin");
    const [profile,adminResult]=await Promise.all([profilePromise,adminPromise]);
    if(!alive)return;
    const adminAccess=!adminResult.error&&adminResult.data===true;setIsAdmin(adminAccess);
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
   if(alive){setMode((v[0][1] as Mode)||"system");setLocked(v[1][1]==="1");if(v[2][1])try{const saved=JSON.parse(v[2][1]);setAlerts({...{announcements:true,favoriteNotices:true,favoritePrices:true,favoriteSchedules:true,postComments:true,bookmarkComments:true},...saved});setPushEnabled(saved.pushEnabled!==false);}catch{}}
  }).catch(()=>{});
  return()=>{alive=false;};
 },[router]);
 useEffect(()=>{
  if(routeParams.open==="notices")setMenu(routeParams.noticeId?"noticeDetail":"notices");
  else if(routeParams.open==="settings"||routeParams.open==="notifications")setMenu("notifications");
  else setMenu(current=>current==="notifications"?null:current);
 },[routeParams.open,routeParams.noticeId]);
 useEffect(()=>{if(!menu||!user||!supabase)return;let active=true;(async()=>{let data:any[]=[];let r:any;
  if(menu==="bookmarks"){r=await supabase.from("community_post_bookmarks").select("post_id,created_at,community_posts(id,title,content,category,created_at)").eq("user_id",user.id).order("created_at",{ascending:false});data=(r.data||[]).map((x:any)=>x.community_posts).filter(Boolean);}
  else if(menu==="activity"&&activity==="posts"){r=await supabase.from("community_posts").select("id,title,content,category,created_at").eq("author_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="activity"&&activity==="comments"){r=await supabase.from("community_comments").select("id,post_id,content,created_at,community_posts(title)").eq("author_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="activity"&&activity==="reviews"){r=await supabase.from("studio_reviews").select("id,studio_id,rating,content,created_at,studios(name)").eq("user_id",user.id).order("created_at",{ascending:false});data=r.data||[];}
  else if(menu==="notices"){r=await supabase.from("app_notices").select("id,title,body,created_at").eq("is_active",true).order("created_at",{ascending:false}).limit(50);data=r.data||[];}
  else if(menu==="noticeDetail"){r=await supabase.from("app_notices").select("id,title,body,created_at").eq("is_active",true).eq("id",String(routeParams.noticeId||"")).maybeSingle();data=r.data?[r.data]:[];}
  if(r?.error){Alert.alert("목록 조회 실패",getUserErrorMessage(r.error));return;}if(active)setItems(data);
 })();return()=>{active=false;};},[menu,activity,user,routeParams.noticeId]);
 const changeProfilePhoto=async()=>{if(!user||!supabase||avatarUploading)return;try{if(Platform.OS==="ios"){const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!permission.granted){Alert.alert("사진 접근 권한","프로필 사진을 선택하려면 사진 접근 권한이 필요합니다.");return;}}const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,aspect:[1,1],quality:1});if(picked.canceled||!picked.assets?.[0])return;setAvatarUploading(true);const resized=await ImageManipulator.manipulateAsync(picked.assets[0].uri,[{resize:{width:512,height:512}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});const base64=await FileSystem.readAsStringAsync(resized.uri,{encoding:FileSystem.EncodingType.Base64});const imageBytes=decodeBase64(base64);if(!imageBytes.length)throw new Error("선택한 사진 파일을 읽지 못했습니다.");const path=user.id+"/profile.jpg";const {error:uploadError}=await supabase.storage.from("user-avatars").upload(path,imageBytes,{contentType:"image/jpeg",upsert:true,cacheControl:"3600"});if(uploadError)throw uploadError;const {data:publicData}=supabase.storage.from("user-avatars").getPublicUrl(path);const nextUrl=publicData.publicUrl+"?v="+Date.now();const {error:updateError}=await supabase.from("user_profiles").update({avatar_url:nextUrl,updated_at:new Date().toISOString()}).eq("user_id",user.id);if(updateError)throw updateError;setAvatarUrl(nextUrl);DeviceEventEmitter.emit("balletmate:profile-avatar-changed",nextUrl);}catch(error:any){Alert.alert("프로필 사진 변경 실패",getUserErrorMessage(error,"사진을 저장하지 못했습니다."));}finally{setAvatarUploading(false);}};
 const registerPushToken=async()=>{if(!user||!supabase||notificationPermission!=="granted")return;try{
  const projectId=Constants.easConfig?.projectId||Constants.expoConfig?.extra?.eas?.projectId;
  if(!projectId)return;
  if(Platform.OS==="android")await Notifications.setNotificationChannelAsync("default",{name:"기본 알림",importance:Notifications.AndroidImportance.DEFAULT});
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  const {error}=await supabase.from("user_push_tokens").upsert({user_id:user.id,expo_push_token:token,platform:Platform.OS,updated_at:new Date().toISOString()},{onConflict:"user_id,expo_push_token"});
  if(error)console.warn("Push token registration failed:",error.message);
 }catch(error){console.warn("Push registration unavailable:",error);}};
 useEffect(()=>{if(user&&notificationPermission==="granted")void registerPushToken();},[user,notificationPermission]);
 const configureNotificationPermission=async()=>{try{let result=await Notifications.getPermissionsAsync();if(result.status!=="granted"&&!result.canAskAgain){await Linking.openSettings();return;}if(result.status!=="granted")result=await Notifications.requestPermissionsAsync();setNotificationPermission(result.status as any);if(result.status==="granted")await registerPushToken();else if(!result.canAskAgain)await Linking.openSettings();}catch{Alert.alert("알림 권한","기기 설정에서 알림 권한을 확인해 주세요.");}};
 useFocusEffect(React.useCallback(()=>{
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(profileOpen){setProfileOpen(false);return true;}
   if(modeOpen){setModeOpen(false);return true;}
   if(menu==="noticeDetail"){setMenu("notices");return true;}
   if(menu==="notifications"){if(notificationFromSettings){setMenu("settings");setNotificationFromSettings(false);}else if(routeParams.returnTo){router.dismissTo({pathname:"/",params:{view:"map"}});}else if(routeParams.open==="settings"){setMenu(null);router.dismissTo({pathname:"/",params:{view:"map"}});}else router.dismissTo({pathname:"/",params:{view:"map"}});return true;}
   if(menu){setMenu(null);return true;}
   router.dismissTo({pathname:"/",params:{view:"map"}});return true;
  });
  return()=>subscription.remove();
 },[profileOpen,modeOpen,menu,notificationFromSettings,routeParams.open,routeParams.returnTo,router]));
 
 
 useEffect(()=>{if(!user||!supabase)return;let active=true;supabase.from("user_notification_preferences").select("preferences").eq("user_id",user.id).maybeSingle().then(({data})=>{if(active&&data?.preferences){setAlerts(v=>({...v,postComments:true,bookmarkComments:true,...data.preferences}));setPushEnabled(data.preferences.pushEnabled!==false);}});return()=>{active=false;};},[user]);
 const persistNotificationPreferences=async(next:any)=>{await AsyncStorage.setItem("balletmate.notification.preferences",JSON.stringify(next));if(user&&supabase){const {error}=await supabase.from("user_notification_preferences").upsert({user_id:user.id,preferences:next,updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)Alert.alert("알림 설정 저장 실패",getUserErrorMessage(error));}};
 const updateAlert=async(key:keyof typeof alerts,value:boolean)=>{const next={...alerts,[key]:value};setAlerts(next);await persistNotificationPreferences({...next,pushEnabled});};
 const updatePushEnabled=async(value:boolean)=>{setPushEnabled(value);await persistNotificationPreferences({...alerts,pushEnabled:value});};
 const chooseMode=(v:Mode)=>{setMode(v);setModeOpen(false);requestAnimationFrame(()=>Appearance.setColorScheme(v==="system"?null:v));void AsyncStorage.setItem("balletmate.theme.mode",v).catch(()=>Alert.alert("테마 설정 저장 실패","화면 테마는 변경했지만 설정을 저장하지 못했습니다. 다시 시도해 주세요."));};
 const toggleLock=()=>Alert.alert(locked?"재로그인 설정 해제":"앱 실행 시 재로그인 설정",locked?"앱 실행 시 재로그인 설정을 해제할까요?":"설정하면 지금 로그아웃되며, 다음 앱 실행부터 다시 로그인해야 합니다.",[{text:"취소",style:"cancel"},{text:locked?"해제":"설정",onPress:async()=>{const enabled=!locked;setLocked(enabled);try{await AsyncStorage.setItem("balletmate.screen_lock",enabled?"1":"0");if(enabled&&supabase){const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error;Alert.alert("재로그인 설정","로그아웃되었습니다. 다시 이용하려면 로그인해 주세요.");router.replace("/account");}}catch(error:any){setLocked(false);await AsyncStorage.setItem("balletmate.screen_lock","0").catch(()=>{});Alert.alert("재로그인 설정 실패",getUserErrorMessage(error,"설정을 저장하지 못했습니다."));}}}]);
 const openPost=(id:string)=>router.push({pathname:"/community",params:{postId:id,returnTo:"mypage"}});
 const openProfileEditor=()=>{setEditDisplay(display);setNicknameCheck("idle");setCheckedNickname("");setNicknameCheckMessage("");setProfileOpen(true);};
 const checkNickname=async()=>{const next=editDisplay.trim();if(!user||!supabase||nicknameCheck==="checking")return;if(next.length<2||next.length>20){setNicknameCheck("error");setCheckedNickname("");setNicknameCheckMessage("닉네임은 2~20자로 입력해 주세요.");return;}setNicknameCheck("checking");setCheckedNickname("");setNicknameCheckMessage("");try{const {data:available,error}=await supabase.rpc("is_display_name_available",{candidate:next});if(error)throw error;if(available===true){setNicknameCheck("available");setCheckedNickname(next);setNicknameCheckMessage("사용할 수 있는 닉네임입니다.");}else{setNicknameCheck("taken");setCheckedNickname(next);setNicknameCheckMessage("이미 사용 중인 닉네임입니다.");}}catch(error:any){setNicknameCheck("error");setCheckedNickname("");setNicknameCheckMessage(error?.message||"중복확인에 실패했습니다. 다시 시도해 주세요.");}};
 const saveProfile=async()=>{const next=editDisplay.trim();if(!user||!supabase||profileSaving)return;if(next.length<2||next.length>20){Alert.alert("닉네임 확인","닉네임은 2~20자로 입력해 주세요.");return;}if(nicknameCheck!=="available"||checkedNickname!==next){Alert.alert("중복확인 필요","닉네임을 입력한 뒤 중복확인을 먼저 해주세요.");return;}setProfileSaving(true);try{const {error}=await supabase.rpc("update_member_display_name",{p_display_name:next});if(error)throw error;setDisplay(next);setProfileOpen(false);Alert.alert("프로필 저장 완료","닉네임이 변경되었습니다.");}catch(error:any){const message=String(getUserErrorMessage(error,""));const cooldown=message.includes("24시간");Alert.alert(cooldown?"닉네임 변경 제한":"저장 실패",cooldown?"닉네임은 변경 후 24시간이 지나야 다시 변경할 수 있습니다.":message.toLowerCase().includes("duplicate")||message.includes("이미 사용")?"이미 사용 중인 닉네임입니다. 다시 중복확인해 주세요.":message||"프로필을 저장하지 못했습니다.");}finally{setProfileSaving(false);}};
 const openPrivacyPolicy=async()=>{try{await Linking.openURL("https://dlehdrb554-netizen.github.io/balletmate/privacy-policy.html");}catch{Alert.alert("페이지 열기 실패","개인정보처리방침 페이지를 열 수 없습니다. 잠시 후 다시 시도해 주세요.");}};
 const title=menu==="activity"?"내가 작성한 글":menu==="bookmarks"?"북마크":menu==="settings"?"설정":menu==="notifications"?"알림 설정":menu==="noticeDetail"?"공지사항 상세":"공지사항";
 if(!authChecked||!user)return <SafeAreaView style={s.safe}><View style={{flex:1,alignItems:"center",justifyContent:"center"}}><ActivityIndicator color={C.purple}/><Text style={s.small}>로그인 확인 중…</Text></View></SafeAreaView>;
 return <SafeAreaView style={[s.safe,isDark&&{backgroundColor:"#101010"}]}><View style={[s.header,isDark&&{backgroundColor:"#101010",borderColor:"#383443"}]}><Pressable onPress={()=>{if(menu==="noticeDetail")setMenu("notices");else if(menu==="notifications"){if(notificationFromSettings){setMenu("settings");setNotificationFromSettings(false);}else if(routeParams.returnTo){router.dismissTo({pathname:"/",params:{view:"map"}});}else if(routeParams.open==="settings"){setMenu(null);router.dismissTo({pathname:"/",params:{view:"map"}});}else router.dismissTo({pathname:"/",params:{view:"map"}});}else if(menu)setMenu(null);else router.dismissTo({pathname:"/",params:{view:"map"}});}}><Ionicons name="chevron-back" size={23} color={isDark?"#FFFFFF":C.ink}/></Pressable><Text style={[s.heading,isDark&&{color:"#FFFFFF"}]}>{menu?title:"마이페이지"}</Text><View style={{width:24}}/></View>
 {!menu?<ScrollView contentContainerStyle={s.content}><Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>내 계정</Text><Pressable onPress={openProfileEditor} style={[s.account,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}><Pressable onPress={changeProfilePhoto} disabled={avatarUploading} style={{width:38,maxWidth:38,flexShrink:0,alignItems:"center",gap:2,overflow:"hidden"}}>{avatarUrl?<Image source={{uri:avatarUrl}} style={s.avatarImage}/>:<View style={s.avatar}><Ionicons name="person" size={15} color={C.purple}/></View>}<Text style={{fontSize:9,color:C.purple,fontWeight:"800"}}>{avatarUploading?"저장 중":"사진 변경"}</Text></Pressable><View style={{flex:1,flexShrink:1,minWidth:0,marginRight:2,gap:6}}><Text style={[s.display,isDark&&{color:"#FFFFFF"}]} numberOfLines={1} ellipsizeMode="tail">{display}</Text><Text style={s.small} numberOfLines={1} ellipsizeMode="middle">계정 · {username||"확인되지 않음"}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:5,maxWidth:"100%",alignSelf:"flex-start"}}>{providers.map(p=><View key={p} style={{flexShrink:1,paddingHorizontal:8,paddingVertical:4,borderRadius:20,backgroundColor:isDark?"#25382F":"#EAF6EF",borderWidth:1,borderColor:isDark?"#315B42":"#CBE8D5"}}><Text style={[s.provider,{fontSize:10,color:isDark?"#A8E0B9":"#18875B"}]} numberOfLines={1}>{p==="google"?"Google 인증":"카카오 인증"}</Text></View>)}</View></View><Ionicons name="chevron-forward" size={18} color={C.muted} style={{width:18,flexShrink:0,marginTop:18}}/></Pressable>
 {(["activity","bookmarks","settings","notices"] as const).map((v,i)=><Pressable key={v} style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>setMenu(v)}><Ionicons name={["document-text-outline","bookmark-outline","settings-outline","megaphone-outline"][i] as any} size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>{["내가 작성한 글","북마크","설정","공지사항"][i]}</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>)}
{isAdmin?<Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>router.push("/studio-manager")}><Ionicons name="business-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>학원 관리자</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>:<Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>router.push("/studio-manager")}><Ionicons name="business-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>학원 관리자 권한 신청</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable> }
 <Pressable style={s.accountLink} onPress={()=>router.push("/account")}><Text style={s.small}>계정 연결 및 로그인 관리</Text></Pressable><Modal transparent visible={profileOpen} animationType="none" onRequestClose={()=>setProfileOpen(false)}><Pressable style={s.shade} onPress={()=>setProfileOpen(false)}><Pressable onPress={()=>{}} style={[s.picker,isDark&&{backgroundColor:"#111111"}]}><Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>프로필 수정</Text><Pressable onPress={changeProfilePhoto} style={{alignItems:"center",padding:12,overflow:"hidden"}}>{avatarUrl?<Image source={{uri:avatarUrl}} style={s.avatarImage}/>:<View style={s.avatar}><Ionicons name="person" size={15} color={C.purple}/></View>}<Text style={{color:C.purple,fontSize:11,fontWeight:"800",marginTop:5}}>프로필 사진 변경</Text></Pressable><Text style={[s.settingText,isDark&&{color:"#FFFFFF"}]}>닉네임</Text><View style={{flexDirection:"row",alignItems:"center",gap:8,marginTop:8}}><TextInput value={editDisplay} onChangeText={value=>{setEditDisplay(value);setNicknameCheck("idle");setCheckedNickname("");setNicknameCheckMessage("");}} maxLength={20} placeholder="닉네임 (2~20자)" placeholderTextColor={C.muted} style={{flex:1,height:46,borderWidth:1,borderColor:isDark?"#383838":C.line,borderRadius:10,paddingHorizontal:12,color:isDark?"#FFFFFF":C.ink}}/><Pressable onPress={checkNickname} disabled={nicknameCheck==="checking"||profileSaving} style={{height:46,minWidth:94,paddingHorizontal:12,backgroundColor:nicknameCheck==="checking"?"#999999":C.purple,borderRadius:10,alignItems:"center",justifyContent:"center"}}><Text style={{color:"#FFFFFF",fontWeight:"900",fontSize:12}}>{nicknameCheck==="checking"?"확인 중…":"중복확인"}</Text></Pressable></View><Text style={{fontSize:11,marginTop:7,color:nicknameCheck==="available"?"#16834A":nicknameCheck==="taken"||nicknameCheck==="error"?"#D14A4A":isDark?"#D0D0D0":C.muted}}>{nicknameCheckMessage||"닉네임은 2~20자이며, 중복확인 후 저장할 수 있습니다."}</Text><Pressable onPress={saveProfile} disabled={profileSaving||nicknameCheck!=="available"||checkedNickname!==editDisplay.trim()} style={{height:44,backgroundColor:profileSaving||nicknameCheck!=="available"||checkedNickname!==editDisplay.trim()?"#999999":C.purple,borderRadius:10,alignItems:"center",justifyContent:"center",marginTop:14}}><Text style={{color:"#FFFFFF",fontWeight:"900"}}>{profileSaving?"저장 중…":"변경사항 저장"}</Text></Pressable></Pressable></Pressable></Modal>
</ScrollView>
 :menu==="notifications"?<ScrollView contentContainerStyle={s.content}>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>알림 설정</Text><View style={[s.settingGroup,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}><View style={[s.settingRow,isDark&&{borderColor:"#383838"}]}><Text style={[s.settingText,isDark&&{color:"#FFFFFF",fontWeight:"800"}]}>푸시 알림</Text><Switch value={pushEnabled} onValueChange={v=>{void updatePushEnabled(v);}} trackColor={{false:"#777",true:"#315B85"}} thumbColor={pushEnabled?"#1687F8":"#BDBDC2"}/></View></View>
 {pushEnabled&&<><View style={[s.settingGroup,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}><Text style={[s.groupLabel,isDark&&{backgroundColor:"#1D1D1D",color:"#D0D0D0"}]}>기본</Text>
 {([{k:"announcements",t:"공지사항"},{k:"postComments",t:"내 게시글 댓글"},{k:"bookmarkComments",t:"북마크한 게시글 댓글"}] as const).map(x=><View key={x.k} style={s.settingRow}><Text style={[s.settingText,isDark&&{color:"#FFFFFF"}]}>{x.t}</Text><Switch value={alerts[x.k]} onValueChange={v=>{void updateAlert(x.k,v);}} trackColor={{false:"#777",true:"#315B85"}} thumbColor={alerts[x.k]?"#1687F8":"#BDBDC2"}/></View>)}</View>
 <Pressable onPress={configureNotificationPermission} style={[s.permissionButton,notificationPermission==="granted"&&s.permissionGranted]}><Text style={s.permissionButtonText}>{notificationPermission==="granted"?"기기 알림 권한 허용됨":notificationPermission==="denied"?"기기 알림 권한 거부됨 · 설정 열기":"기기 알림 권한 설정"}</Text><Ionicons name="chevron-forward" size={16} color={C.purple}/></Pressable><Text style={s.notice}>푸시 알림을 받으려면 위 설정과 기기 알림 권한이 모두 허용되어야 합니다. 권한이 거부된 경우 기기 설정에서 발레메이트 알림을 허용해 주세요.</Text>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>찜한 학원 업데이트 알림</Text><View style={[s.settingGroup,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}>
 {([{k:"favoriteNotices",t:"학원 공지사항 업데이트"},{k:"favoritePrices",t:"가격표 업데이트"},{k:"favoriteSchedules",t:"시간표 업데이트"}] as const).map(x=><View key={x.k} style={[s.settingRow,isDark&&{borderColor:"#383838"}]}><Text style={[s.settingText,isDark&&{color:"#FFFFFF"}]}>{x.t}</Text><Switch value={alerts[x.k]} onValueChange={v=>{void updateAlert(x.k,v);}} trackColor={{false:"#777",true:"#315B85"}} thumbColor={alerts[x.k]?"#1687F8":"#BDBDC2"}/></View>)}
 </View></>}
 </ScrollView>
 :menu==="settings"?<ScrollView contentContainerStyle={s.content}>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>설정</Text>
 <Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>{setNotificationFromSettings(true);setMenu("notifications");}}><Ionicons name="notifications-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>알림 설정</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>화면 설정</Text><Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>setModeOpen(true)}><Ionicons name="moon-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>다크모드</Text><Text style={s.small}>{mode==="system"?"기기 옵션에 따름":mode==="dark"?"설정":"해제"}</Text></Pressable>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>계정 및 보안</Text><Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>router.push("/password")}><Ionicons name="key-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>비밀번호 변경</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>
 <Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={toggleLock}><Ionicons name={locked?"lock-closed-outline":"lock-open-outline"} size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>앱 실행 시 재로그인</Text><Text style={s.small}>{locked?"잠금 설정됨":"해제됨"}</Text></Pressable>
 <Text style={s.notice}>이 기능을 켜면 현재 로그인 세션이 종료되고, 앱을 다시 실행할 때마다 계정으로 재로그인해야 합니다. 기기 자체 잠금 기능은 아닙니다.</Text>
 <Text style={[s.section,isDark&&{color:"#FFFFFF"}]}>이용 안내</Text><Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>router.push("/help")}><Ionicons name="help-circle-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>도움말</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>
 <Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>router.push("/service-terms")}><Ionicons name="document-text-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>서비스 약관</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>
 <View style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>버전</Text><Text style={s.small}>{Constants.expoConfig?.version||"확인되지 않음"}</Text></View>
 <Pressable style={[s.menuItem,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>Alert.alert("인증 초기화","현재 로그인 인증을 초기화하고 로그아웃합니다. 다시 이용하려면 계정으로 로그인해야 합니다.",[{text:"취소",style:"cancel"},{text:"초기화",style:"destructive",onPress:async()=>{if(supabase){const {error}=await supabase.auth.signOut({scope:"local"});if(error)Alert.alert("초기화 실패",getUserErrorMessage(error));else router.replace("/account");}}}])}><Ionicons name="refresh-circle-outline" size={21} color={C.purple}/><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>인증 초기화</Text><Ionicons name="chevron-forward" size={18} color={C.muted}/></Pressable>
 
 <Modal transparent visible={modeOpen} animationType="none" onRequestClose={()=>setModeOpen(false)}><Pressable style={s.shade} onPress={()=>setModeOpen(false)}><View style={[s.picker,isDark&&{backgroundColor:"#111111"}]}><Text style={s.section}>다크모드</Text>{([{v:"system",t:"기기 옵션에 따름"},{v:"light",t:"해제"},{v:"dark",t:"설정"}] as const).map(x=><Pressable key={x.v} style={[s.choice,isDark&&{borderColor:"#383838"}]} onPress={()=>chooseMode(x.v)}><Text style={[s.menuText,isDark&&{color:"#FFFFFF"}]}>{x.t}</Text>{mode===x.v&&<Ionicons name="checkmark" color={C.purple} size={20}/>}</Pressable>)}</View></Pressable></Modal>
 </ScrollView>
 :menu==="notices"?<ScrollView contentContainerStyle={s.content}>{!items.length?<View style={s.empty}><Ionicons name="megaphone-outline" size={30} color={C.muted}/><Text style={[s.emptyText,isDark&&{color:"#D0D0D0"}]}>등록된 공지사항이 없습니다.</Text></View>:items.map((x,i)=><Pressable key={String(x.id||i)} style={[s.item,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]} onPress={()=>Alert.alert(x.title,x.body)}><Text style={[s.itemTitle,isDark&&{color:"#FFFFFF"}]}>{x.title}</Text><Text style={[s.itemBody,isDark&&{color:"#D0D0D0"}]} numberOfLines={3}>{x.body}</Text><Text style={s.small}>{x.created_at?new Date(x.created_at).toLocaleDateString("ko-KR"):""}</Text></Pressable>)}</ScrollView>
 :menu==="noticeDetail"?<ScrollView contentContainerStyle={s.content}>{items[0]?<View style={[s.item,isDark&&{backgroundColor:"#111111",borderColor:"#383838"}]}><Text style={[s.itemTitle,isDark&&{color:"#FFFFFF"}]}>{items[0].title}</Text><Text style={[s.itemBody,{fontSize:14,lineHeight:23},isDark&&{color:"#D0D0D0"}]}>{items[0].body}</Text><Text style={[s.small,{marginTop:14}]}>{items[0].created_at?new Date(items[0].created_at).toLocaleDateString("ko-KR"):""}</Text></View>:<View style={s.empty}><Text style={s.emptyText}>해당 공지사항을 찾을 수 없습니다.</Text></View>}</ScrollView>
 :<ScrollView contentContainerStyle={s.content}>{menu==="activity"&&<View style={s.tabs}>{(["posts","comments","reviews"] as const).map((v,i)=><Pressable key={v} accessibilityRole="tab" accessibilityState={{selected:activity===v}} style={[s.tab,{borderWidth:1,borderColor:activity===v?C.purple:isDark?"#383838":C.line,backgroundColor:activity===v?(isDark?"#38284F":C.pale):(isDark?"#111111":"#FFFFFF")}]} onPress={()=>setActivity(v)}><Text style={[s.tabText,{color:activity===v?(isDark?"#D9C5FF":C.purple):(isDark?"#B8B3C2":C.muted),fontWeight:activity===v?"900":"700"}]}>{["작성 글","댓글","리뷰"][i]}</Text>{activity===v&&<View style={{width:5,height:5,borderRadius:3,backgroundColor:C.purple,marginTop:4}}/>}</Pressable>)}</View>}
 {!items.length?<Text style={s.emptyText}>표시할 내용이 없습니다.</Text>:items.map((x,i)=><Pressable key={String(x.id||i)} style={s.item} onPress={()=>{if(menu==="bookmarks"||activity==="posts")openPost(x.id);else if(activity==="comments")openPost(x.post_id);else router.push({pathname:"/",params:{studioId:x.studio_id}});}}><Text style={s.itemTitle}>{activity==="comments"?(x.community_posts?.title||"댓글 작성 글"):activity==="reviews"?(x.studios?.name||"학원 리뷰"):x.title}</Text><Text style={s.itemBody} numberOfLines={2}>{displayCommunityContent(x.content)}</Text><Text style={s.small}>{x.created_at?new Date(x.created_at).toLocaleDateString("ko-KR"):""}</Text></Pressable>)}</ScrollView>}
 </SafeAreaView>;
}
const createS=(dark:boolean)=>StyleSheet.create(themeStyles({safe:{flex:1,backgroundColor:C.bg},header:{height:54,paddingHorizontal:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomWidth:1,borderColor:C.line},heading:{fontSize:17,fontWeight:"900",color:C.ink},content:{padding:16,paddingBottom:48},section:{fontSize:14,fontWeight:"900",color:C.ink,marginTop:16,marginBottom:10},account:{backgroundColor:"#fff",borderRadius:13,borderWidth:1,borderColor:C.line,padding:10,minHeight:62,flexDirection:"row",alignItems:"center",gap:9,marginBottom:14},avatar:{width:24,height:24,borderRadius:12,backgroundColor:C.pale,alignItems:"center",justifyContent:"center",overflow:"hidden"},avatarImage:{width:24,height:24,borderRadius:12,backgroundColor:C.pale,resizeMode:"cover"},display:{fontSize:16,fontWeight:"900",color:C.ink},small:{fontSize:10,color:C.muted},provider:{fontSize:9,color:"#18875B",fontWeight:"800"},menuItem:{minHeight:58,backgroundColor:"#fff",borderBottomWidth:1,borderColor:C.line,paddingHorizontal:13,flexDirection:"row",alignItems:"center",gap:12},menuText:{flex:1,fontSize:14,fontWeight:"800",color:C.ink},accountLink:{alignItems:"center",padding:18},notice:{fontSize:12,color:C.muted,lineHeight:19,backgroundColor:C.pale,padding:12,borderRadius:12,marginTop:12},permissionButton:{minHeight:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:14,borderRadius:11,borderWidth:1,borderColor:C.line,marginTop:12,backgroundColor:"#fff"},permissionGranted:{backgroundColor:"#F1FBF5",borderColor:"#CDEBD8"},permissionButtonText:{fontSize:13,fontWeight:"700",color:C.ink},settingGroup:{backgroundColor:"#fff",borderRadius:13,borderWidth:1,borderColor:C.line,overflow:"hidden"},groupLabel:{fontSize:12,color:C.muted,padding:12,backgroundColor:"#F0EEF4"},settingRow:{minHeight:56,paddingHorizontal:14,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderTopWidth:1,borderColor:C.line},settingText:{fontSize:14,color:C.ink,fontWeight:"700"},shade:{flex:1,backgroundColor:"rgba(12,8,20,.62)",justifyContent:"center",padding:25},picker:{backgroundColor:"#fff",borderRadius:17,padding:16},choice:{height:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderBottomWidth:1,borderColor:C.line},tabs:{flexDirection:"row",gap:8,marginBottom:12},tab:{flex:1,padding:10,borderRadius:10,backgroundColor:"#fff",alignItems:"center"},tabActive:{backgroundColor:C.pale},tabText:{fontSize:12,color:C.muted,fontWeight:"800"},tabTextActive:{color:C.purple},item:{backgroundColor:"#fff",borderRadius:13,borderWidth:1,borderColor:C.line,padding:13,marginBottom:9},itemTitle:{fontSize:14,fontWeight:"900",color:C.ink},itemBody:{fontSize:12,color:palette.muted,marginTop:6,lineHeight:18},empty:{flex:1,alignItems:"center",justifyContent:"center",gap:10},emptyText:{fontSize:13,color:C.muted,textAlign:"center",padding:22}},dark));;
