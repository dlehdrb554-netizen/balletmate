import { AdMobBanner } from "../components/AdMobBanner";
import { floatingNavTop } from "../lib/layout";
import React, {useCallback, useEffect, useRef, useState, useMemo} from "react";
import * as Clipboard from "expo-clipboard";
import { getUserErrorMessage } from "../lib/error-utils";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {Image as ExpoImage} from "expo-image";
import {themeStyles } from "../lib/theme";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Alert, BackHandler, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, type ScrollViewInstance, StyleSheet, Text, TextInput, View, Keyboard, Linking, useColorScheme, useWindowDimensions, DeviceEventEmitter} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "../lib/supabase";
import { requestPhotoLibraryAccess } from "../lib/photo-permission";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {runOnJS,useAnimatedStyle,useSharedValue,withSpring} from "react-native-reanimated";
import { palette } from "../lib/tokens";
import { countBalletShops } from "../lib/shops";

type Category="전체"|"학원 추천"|"발레복 추천"|"자유";
type Post={id:string;author_id:string;author_name:string;category:Exclude<Category,"전체">;title:string;content:string;image_urls:string[];created_at:string};
type Comment={id:string;post_id:string;author_id:string;author_name:string;content:string;image_urls?:string[];created_at:string};
type ComposerBlock={id:string;type:"text"|"image";value?:string;photoIndex?:number};
type RenderBlock={type:"text"|"image";value?:string;photoIndex?:number};
type EditPostPhoto={uri:string;existingUrl?:string;asset?:ImagePicker.ImagePickerAsset;originalIndex?:number;caption?:string};
const C={bg:palette.bg,ink:palette.ink,muted:palette.muted,purple:palette.brand,pale:palette.brandPale,line:palette.line,red:"#D04444",green:"#18875B"};
const AVATAR_CACHE_KEY="balletmate.community.avatars.v1";
const VIEWER_HINT_SEEN_KEY="balletmate.community.viewerHintSeen.v1";
const avatarMemoryCache:Record<string,string|null>={};
let avatarCacheLoad:Promise<void>|null=null;
const resolveCommunityAvatars=async(ids:string[],client:NonNullable<typeof supabase>,onUpdate:(value:Record<string,string|null>)=>void)=>{
 const unique=[...new Set(ids.filter(Boolean))];if(!unique.length)return;
 if(!avatarCacheLoad)avatarCacheLoad=AsyncStorage.getItem(AVATAR_CACHE_KEY).then(raw=>{if(raw){const saved=JSON.parse(raw);if(saved&&typeof saved==="object")Object.assign(avatarMemoryCache,saved);}}).catch(()=>{});
 await avatarCacheLoad;
 const cached:Record<string,string|null>={};for(const id of unique)if(Object.prototype.hasOwnProperty.call(avatarMemoryCache,id))cached[id]=avatarMemoryCache[id];
 if(Object.keys(cached).length)onUpdate(cached);
 const missing=unique.filter(id=>!Object.prototype.hasOwnProperty.call(avatarMemoryCache,id));if(!missing.length)return;
 const {data,error}=await client.rpc("get_public_member_profiles",{p_user_ids:missing});if(error)throw error;
 const fetched:Record<string,string|null>={};for(const row of (data||[]) as {user_id:string;avatar_url:string|null}[])fetched[row.user_id]=row.avatar_url||null;
 for(const id of missing)if(!Object.prototype.hasOwnProperty.call(fetched,id))fetched[id]=null;
 Object.assign(avatarMemoryCache,fetched);onUpdate(fetched);void AsyncStorage.setItem(AVATAR_CACHE_KEY,JSON.stringify(avatarMemoryCache)).catch(()=>{});
};
const categories:Category[]=["전체","학원 추천","발레복 추천","자유"];
const timeLabel=(value:string)=>{const date=new Date(value);return Number.isNaN(date.getTime())?"":date.toLocaleString("ko-KR",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});};
const postDateLabel=(value:string)=>{const date=new Date(value);if(Number.isNaN(date.getTime()))return "";const now=new Date();if(date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate())return "오늘 "+date.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false});if(date.getFullYear()===now.getFullYear())return date.toLocaleDateString("ko-KR",{month:"numeric",day:"numeric"});return date.toLocaleDateString("ko-KR",{year:"numeric",month:"2-digit",day:"2-digit"});};
const CAPTION_MARKER="\n\n[BALLET_MATE_PHOTO_CAPTIONS]";
const IMAGE_TOKEN_PREFIX="\uFFFCBM_IMAGE_";
const IMAGE_TOKEN_SUFFIX="\uFFFC";
const serializePostContent=(blocks:ComposerBlock[],captions:string[])=>{
 const body=blocks.map(block=>block.type==="image"?IMAGE_TOKEN_PREFIX+block.photoIndex+IMAGE_TOKEN_SUFFIX:(block.value||"")).join("");
 const entries=captions.map((value,index)=>value.trim()?String(index+1)+"|"+value.trim():"").filter(Boolean);
 return entries.length?body+CAPTION_MARKER+"\n"+entries.join("\n"):body;
};
const parsePostContent=(value:string)=>{
 const marker=value.indexOf(CAPTION_MARKER);
 const body=marker<0?value:value.slice(0,marker);
 const captions=marker<0?[]:value.slice(marker+CAPTION_MARKER.length).split("\n").filter(Boolean).reduce((result,line)=>{const split=line.indexOf("|");if(split>0){const index=Number(line.slice(0,split))-1;if(Number.isInteger(index)&&index>=0)result[index]=line.slice(split+1);}return result;},[] as string[]);
 const blocks:RenderBlock[]=[];
 const token=/\uFFFCBM_IMAGE_(\d+)\uFFFC/g;
 let last=0,match:RegExpExecArray|null;
 while((match=token.exec(body))!==null){if(match.index>last)blocks.push({type:"text",value:body.slice(last,match.index)});blocks.push({type:"image",photoIndex:Number(match[1])});last=token.lastIndex;}
 if(last<body.length||!blocks.length)blocks.push({type:"text",value:body.slice(last)});
 return {body:body.replace(token,""),captions,blocks,hasInlineImages:blocks.some(block=>block.type==="image")};
};
const renderLinkedText=(value:string,style:any)=>{
 const chunks=String(value||"").split(/((?:https?:\/\/|www\.)[^\s<>"']+)/gi);
 return <Text style={style}>{chunks.map((chunk,index)=>{
  if(!/^(?:https?:\/\/|www\.)/i.test(chunk))return chunk;
  let link=chunk,trailing="";
  while(link&&/[),.!?;:，。！？）】]$/.test(link)){trailing=link.slice(-1)+trailing;link=link.slice(0,-1);}
  if(!link)return chunk;
  const url=link.toLocaleLowerCase("en").startsWith("www.")?"https://"+link:link;
  return <React.Fragment key={"link-"+index}><Text accessibilityRole="link" onPress={()=>{void Linking.openURL(url).catch(()=>Alert.alert("링크 열기","링크를 열 수 없습니다."));}} style={{color:C.purple,textDecorationLine:"underline"}}>{link}</Text>{trailing}</React.Fragment>;
 })}</Text>;
};
const getComposerText=(blocks:ComposerBlock[])=>blocks.filter(block=>block.type==="text").map(block=>block.value||"").join("");
const getPostImageIndices=(post:Post)=>{const parsed=parsePostContent(post.content);const indices=parsed.hasInlineImages?parsed.blocks.filter(block=>block.type==="image"&&block.photoIndex!==undefined).map(block=>block.photoIndex as number):((post.image_urls||[]).map((_,index)=>index));return indices.filter(index=>index>=0&&index<(post.image_urls||[]).length);};
const cooldownMessage="도배 방지를 위해 작성 후 30초가 지나야 다음 글이나 댓글을 작성할 수 있습니다.";
const COMMUNITY_TERMS_VERSION="2026-11-27-community-policy-1";
const containsSensitiveInfo=(value:string)=>/(?:\b\d{2,3}[- .]?\d{3,4}[- .]?\d{4}\b)|(?:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i.test(value);
const containsPromotion=(value:string)=>/(https?:\/\/|www\.|무료\s*체험|공동구매|구매\s*문의|홍보|협찬|할인\s*코드)/i.test(value);
const containsAbuse=(value:string)=>/(?:^|[\s.,!?])(?:시발|씨발|병신|개새끼|좆같아|꺼져|죽어)(?=$|[\s.,!?])/i.test(value);

function ZoomablePhoto({uri,onDismiss,onSwipeLeft,onSwipeRight}:{uri:string;onDismiss:()=>void;onSwipeLeft:()=>void;onSwipeRight:()=>void}){
 const scale=useSharedValue(1),savedScale=useSharedValue(1),translateX=useSharedValue(0),translateY=useSharedValue(0),startX=useSharedValue(0),startY=useSharedValue(0);
 const pinch=Gesture.Pinch().onUpdate(event=>{scale.value=Math.max(1,Math.min(3,savedScale.value*event.scale));}).onEnd(()=>{savedScale.value=scale.value;if(scale.value<=1.02){scale.value=withSpring(1,{damping:28,stiffness:240,overshootClamping:true});savedScale.value=1;translateX.value=withSpring(0,{damping:28,stiffness:240,overshootClamping:true});translateY.value=withSpring(0,{damping:28,stiffness:240,overshootClamping:true});}});
 const pan=Gesture.Pan().onStart(()=>{startX.value=translateX.value;startY.value=translateY.value;}).onUpdate(event=>{if(scale.value>1){translateX.value=startX.value+event.translationX;translateY.value=startY.value+event.translationY;}}).onEnd(event=>{if(scale.value>1)return;if(event.translationY>110)runOnJS(onDismiss)();else if(event.translationX<-75)runOnJS(onSwipeLeft)();else if(event.translationX>75)runOnJS(onSwipeRight)();});
 const doubleTap=Gesture.Tap().numberOfTaps(2).onEnd(()=>{if(scale.value>1){scale.value=withSpring(1,{damping:28,stiffness:240,overshootClamping:true});savedScale.value=1;translateX.value=withSpring(0,{damping:28,stiffness:240,overshootClamping:true});translateY.value=withSpring(0,{damping:28,stiffness:240,overshootClamping:true});}else{scale.value=withSpring(2,{damping:28,stiffness:240,overshootClamping:true});savedScale.value=2;}});
 const style=useAnimatedStyle(()=>({transform:[{translateX:translateX.value},{translateY:translateY.value},{scale:scale.value}]}));
 return <GestureDetector gesture={Gesture.Simultaneous(pinch,pan,doubleTap)}><Animated.View style={{width:"100%",height:"100%",alignItems:"center",justifyContent:"center"}}><Animated.Image source={{uri}} resizeMode="contain" style={[{width:"100%",height:"100%"},style]}/></Animated.View></GestureDetector>;
}

export default function Community(){
 const isDark=useColorScheme()==="dark";
 const [bannerHeight,setBannerHeight]=useState(0);
 const handleBannerHeightChange=useCallback((height:number)=>setBannerHeight(current=>current===height?current:height),[]);
  const insets=useSafeAreaInsets();
 // 글 목록 위에 떠 있는 탭 막대: 광고, 글쓰기 버튼, 마지막 글을 막대 위로 둔다.
 const navSpace=floatingNavTop(insets.bottom)+8;
 const {width:windowWidth}=useWindowDimensions();
 const s=useMemo(()=>createS(isDark),[isDark]);
 const router=useRouter();
 const params=useLocalSearchParams<{postId?:string;returnTo?:string}>();
 const [bookmarkedIds,setBookmarkedIds]=useState<string[]>([]);
 const [posts,setPosts]=useState<Post[]>([]);
 const [authorAvatars,setAuthorAvatars]=useState<Record<string,string|null>>({});
 const [postMetrics,setPostMetrics]=useState<Record<string,{likes:number;comments:number;liked:boolean}>>({});
 const likeRequests=useRef(new Set<string>());
 const bookmarkRequests=useRef(new Set<string>());
 const [sortMode,setSortMode]=useState<"latest"|"likes"|"comments">("latest");
 const [sortMenuOpen,setSortMenuOpen]=useState(false);
 const [category,setCategory]=useState<Category>("전체");
 // 발레복샵 목록 입구: 등록된 샵이 있을 때만 보인다
 const [shopCount,setShopCount]=useState(0);
 useEffect(()=>{let active=true;countBalletShops().then(count=>{if(active)setShopCount(count);}).catch(()=>{});return()=>{active=false;};},[]);
 const [selected,setSelected]=useState<Post|null>(null);
 const [comments,setComments]=useState<Comment[]>([]);
 const [visibleCommentCount,setVisibleCommentCount]=useState(5);
 const [commentText,setCommentText]=useState("");
 const [commentPhoto,setCommentPhoto]=useState<ImagePicker.ImagePickerAsset|null>(null);
 const [commentPhotoUploading,setCommentPhotoUploading]=useState(false);
 const [editingPost,setEditingPost]=useState<Post|null>(null);
 const [editPostTitle,setEditPostTitle]=useState("");
 const [editPostBody,setEditPostBody]=useState("");
 const [editPostCategory,setEditPostCategory]=useState<Exclude<Category,"전체">>("자유");
 const [editPostPhotos,setEditPostPhotos]=useState<EditPostPhoto[]>([]);
 const [editingCommentId,setEditingCommentId]=useState<string|null>(null);
 const [editCommentText,setEditCommentText]=useState("");
 const [editCommentPhoto,setEditCommentPhoto]=useState<ImagePicker.ImagePickerAsset|null>(null);
 const [editCommentPhotoUri,setEditCommentPhotoUri]=useState<string|null>(null);
 const commentDetailScrollRef=useRef<ScrollViewInstance|null>(null);
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState(false);
 const [refreshing,setRefreshing]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const [composer,setComposer]=useState(false);
 const [newCategory,setNewCategory]=useState<Exclude<Category,"전체">>("학원 추천");
 const [title,setTitle]=useState("");
 const [body,setBody]=useState("");
 const [editorBlocks,setEditorBlocks]=useState<ComposerBlock[]>([{id:"text-0",type:"text",value:""}]);
 const [focusEditorBlockId,setFocusEditorBlockId]=useState<string|null>(null);
 const activeEditorBlockId=useRef("text-0");
 const editorSelection=useRef({blockId:"text-0",start:0,end:0});
 const [selectedPhotos,setSelectedPhotos]=useState<ImagePicker.ImagePickerAsset[]>([]);
 const [photoCaptions,setPhotoCaptions]=useState<string[]>([]);
 const [keyboardVisible,setKeyboardVisible]=useState(false);
 const [limitedPhotoAccess,setLimitedPhotoAccess]=useState(false);
 const [uploadProgress,setUploadProgress]=useState({completed:0,total:0});
 const [photoUploadStatus,setPhotoUploadStatus]=useState<Record<string,{state:"uploading"|"failed"|"done";percent:number;message?:string}>>({});
 const [uploadedPhotoFiles,setUploadedPhotoFiles]=useState<Record<string,{url:string;path:string}>>({});
 const [composerPhotoPreview,setComposerPhotoPreview]=useState<number|null>(null);
 const [viewerIndex,setViewerIndex]=useState<number|null>(null);
 const [viewerHintVisible,setViewerHintVisible]=useState(false);
 const viewerHintShown=useRef(false);
 const [editingPhoto,setEditingPhoto]=useState(false);
 const [userId,setUserId]=useState<string|null>(null);

  const [isAdmin,setIsAdmin]=useState(false);
 const [authorName,setAuthorName]=useState("발레메이트 회원");
 const [blockedUserIds,setBlockedUserIds]=useState<string[]>([]);
 const [termsConsentOpen,setTermsConsentOpen]=useState(false);
 const [termsAccepting,setTermsAccepting]=useState(false);
 const [termsReturnTo,setTermsReturnTo]=useState<"entry"|"post"|"comment">("entry");
 const [finalConfirmed,setFinalConfirmed]=useState(false);
 const termsEntryChecked=useRef(false);
 const commentRequestId=useRef(0);
 const selectedPostIdRef=useRef<string|null>(null);
  useEffect(()=>{const subscription=DeviceEventEmitter.addListener("balletmate:profile-avatar-changed",(url:string|null)=>{if(!userId||!url)return;avatarMemoryCache[userId]=url;setAuthorAvatars(current=>({...current,[userId]:url}));void AsyncStorage.setItem(AVATAR_CACHE_KEY,JSON.stringify(avatarMemoryCache)).catch(()=>{});});return()=>subscription.remove();},[userId]);

 useEffect(()=>{
  if(viewerIndex===null||viewerHintShown.current)return;
  viewerHintShown.current=true;
  let active=true;
  AsyncStorage.getItem(VIEWER_HINT_SEEN_KEY).then(seen=>{
   if(!active||seen==="1")return;
   setViewerHintVisible(true);
   void AsyncStorage.setItem(VIEWER_HINT_SEEN_KEY,"1").catch(()=>{});
  }).catch(()=>{
   if(active)setViewerHintVisible(true);
  });
  return()=>{active=false;};
 },[viewerIndex!==null]);
 useEffect(()=>{
  if(!viewerHintVisible)return;
  const timer=setTimeout(()=>setViewerHintVisible(false),3500);
  return()=>clearTimeout(timer);
 },[viewerHintVisible]);

 const postRequestId=useRef(0);
 const loadPosts=useCallback(async()=>{
  const requestId=++postRequestId.current;
  if(requestId===postRequestId.current)setLoadError(false);
  if(!supabase){if(requestId===postRequestId.current)setLoading(false);return;}
  try{
   let query=supabase.from("community_posts").select("id,author_id,author_name,category,title,content,image_urls,created_at").order("created_at",{ascending:false}).limit(50);
   if(category!=="전체")query=query.eq("category",category);
   const {data,error}=await query;
   if(error)throw error;
   if(requestId!==postRequestId.current)return;
   const rows=(data||[]) as Post[];
   setPosts(rows);
   void resolveCommunityAvatars(rows.map(post=>post.author_id),supabase,value=>setAuthorAvatars(current=>({...current,...value}))).catch(error=>console.warn("Community author avatars unavailable:",error));
   // Render the feed as soon as posts arrive; engagement metrics load in the background.
   setLoading(false);
   if(!rows.length)return;
   const ids=rows.map(post=>post.id);
   void (async()=>{
    // One server-side aggregate query prevents transferring every like/comment row to the phone.
    const metricsResult=await supabase.rpc("get_community_post_metrics",{p_post_ids:ids});
    if(requestId!==postRequestId.current)return;
    if(!metricsResult.error&&metricsResult.data){
     const next:Record<string,{likes:number;comments:number;liked:boolean}>={};
     for(const id of ids)next[id]={likes:0,comments:0,liked:false};
     for(const row of metricsResult.data as any[]){
      if(next[row.post_id])next[row.post_id]={likes:Number(row.likes_count)||0,comments:Number(row.comments_count)||0,liked:!!row.liked_by_me};
     }
     setPostMetrics(value=>({...value,...next}));
     return;
    }

    // Keep compatibility until the accompanying SQL function has been installed.
    console.warn("Community metrics RPC unavailable; using legacy fallback:",metricsResult.error);
    const [likesResult,commentsResult]=await Promise.all([
     supabase.from("community_post_likes").select("post_id").in("post_id",ids),
     supabase.from("community_comments").select("post_id").in("post_id",ids)
    ]);
    if(requestId!==postRequestId.current)return;
    if(likesResult.error||commentsResult.error)throw likesResult.error||commentsResult.error;
    const next:Record<string,{likes:number;comments:number;liked:boolean}>={};
    for(const id of ids)next[id]={likes:0,comments:0,liked:false};
    for(const row of likesResult.data||[])if(next[row.post_id])next[row.post_id].likes++;
    for(const row of commentsResult.data||[])if(next[row.post_id])next[row.post_id].comments++;
    setPostMetrics(value=>({...value,...next}));
   })().catch(error=>console.warn("Community post metrics unavailable:",error));
  }catch(error:any){
   if(requestId===postRequestId.current){setLoadError(true);Alert.alert("커뮤니티 불러오기 실패",getUserErrorMessage(error,"잠시 후 다시 시도해 주세요."));}
  }finally{
   if(requestId===postRequestId.current){setLoading(false);setRefreshing(false);}
  }
 },[category,userId]);

  const visiblePosts=useMemo(
   ()=>posts.filter(item=>!blockedUserIds.includes(item.author_id)).sort((a,b)=>sortMode==="latest"?new Date(b.created_at).getTime()-new Date(a.created_at).getTime():sortMode==="likes"?(postMetrics[b.id]?.likes||0)-(postMetrics[a.id]?.likes||0):(postMetrics[b.id]?.comments||0)-(postMetrics[a.id]?.comments||0)),
   [posts,blockedUserIds,sortMode,postMetrics]
  );
  useEffect(()=>{loadPosts();},[loadPosts]);
 useEffect(()=>{const show=Keyboard.addListener("keyboardDidShow",()=>{setKeyboardVisible(true);if(selectedPostIdRef.current)requestAnimationFrame(()=>commentDetailScrollRef.current?.scrollToEnd({animated:true}));});const hide=Keyboard.addListener("keyboardDidHide",()=>setKeyboardVisible(false));return()=>{show.remove();hide.remove();};},[]); useEffect(()=>{
  if(!userId||!supabase||termsEntryChecked.current)return;
  termsEntryChecked.current=true;
  let active=true;
  supabase.from("community_terms_acceptances").select("terms_version").eq("user_id",userId).eq("terms_version",COMMUNITY_TERMS_VERSION).maybeSingle().then(({data,error})=>{
   if(!active)return;
   if(error){Alert.alert("이용규칙 확인 실패",getUserErrorMessage(error));return;}
   if(!data){setTermsReturnTo("entry");setTermsConsentOpen(true);}
  });
  return()=>{active=false;};
 },[userId]);
 useEffect(()=>{
  if(!selected)return;
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(params.returnTo==="mypage"){router.back();return true;}
   commentRequestId.current++;
   selectedPostIdRef.current=null;
   setSelected(null);
   setComments([]);
   setCommentText("");
   return true;
  });
  return()=>subscription.remove();
 },[selected,params.returnTo,router]);
 useEffect(()=>{
  if(!supabase||!userId){setBlockedUserIds([]);return;}
  let active=true;
  supabase.from("community_user_blocks").select("blocked_user_id").eq("blocker_id",userId).then(({data,error})=>{
   if(!active)return;
   if(error){Alert.alert("차단 목록 조회 실패",getUserErrorMessage(error));return;}
   setBlockedUserIds((data||[]).map(row=>row.blocked_user_id));
  });
  return()=>{active=false;};
 },[userId]);
 useEffect(()=>{
  if(!supabase)return;
  const client=supabase;
  const resolveAuthorName=(user:any)=>{
   const metadata=user?.user_metadata||{};
   const candidate=[metadata.nickname,metadata.display_name,metadata.full_name,metadata.name,metadata.user_name,user?.email?.split("@")[0]].find(value=>typeof value==="string"&&value.trim());
   return String(candidate||"발레메이트 회원").trim().slice(0,40);
  };
  const loadAuthorName=async(user:any)=>{
   if(!user)return "발레메이트 회원";
   try{const {data}=await client.from("user_profiles").select("display_name,username").eq("user_id",user.id).maybeSingle();const displayName=String(data?.display_name||"").trim();if(displayName)return displayName.slice(0,40);const profileName=data?.username;if(profileName&&!String(profileName).startsWith("social_"))return String(profileName).trim().slice(0,40);}catch{}
   const fallback=resolveAuthorName(user);return fallback.startsWith("social_")?"발레메이트 회원":fallback;
  };
  const syncSession=async(user:any)=>{setUserId(user?.id||null);setAuthorName(await loadAuthorName(user));if(user){const {data,error}=await client.rpc("is_balletmate_admin");setIsAdmin(!error&&data===true);}else setIsAdmin(false);};
  client.auth.getSession().then(({data})=>syncSession(data.session?.user));
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{void syncSession(session?.user);});
  return()=>subscription.unsubscribe();
 },[]);

 const loadComments=async(postId:string,requestId=++commentRequestId.current)=>{
  if(!supabase)return;
  let query=supabase.from("community_comments").select("id,post_id,author_id,author_name,content,image_urls,created_at").eq("post_id",postId).order("created_at",{ascending:false}).limit(100);

  const {data,error}=await query;
  if(requestId!==commentRequestId.current||selectedPostIdRef.current!==postId)return;
  if(error){Alert.alert("댓글 불러오기 실패",getUserErrorMessage(error));return;}
  const rows=(data||[]) as Comment[];
   setComments(rows);
   void resolveCommunityAvatars([posts.find(post=>post.id===postId)?.author_id||"",...rows.map(comment=>comment.author_id)],supabase,value=>setAuthorAvatars(current=>({...current,...value}))).catch(error=>console.warn("Community comment avatars unavailable:",error));
 };
 const copyPostBody=async(post:Post)=>{
  const parsed=parsePostContent(post.content);
  const text=parsed.blocks.map(block=>block.type==="image"?"\n\n":(block.value||"")).join("").replace(/\n{3,}/g,"\n\n").trim();
  if(!text){Alert.alert("복사할 내용 없음","본문 텍스트가 없습니다.");return;}
  try{await Clipboard.setStringAsync(text);}
  catch(error:any){Alert.alert("복사 실패",getUserErrorMessage(error,"본문을 복사하지 못했습니다."));}
 };

 const saveViewerPhoto=async()=>{
  if(viewerIndex===null||!selected)return;
  const photoIndex=getPostImageIndices(selected)[viewerIndex];
  const remoteUri=selected.image_urls[photoIndex];
  if(!remoteUri)return;
  let localUri:string|null=null;
  try{
   const permission=await MediaLibrary.requestPermissionsAsync(true);
   if(!permission.granted){Alert.alert("사진 저장 권한","사진을 저장하려면 사진 보관함 추가 권한이 필요합니다.");return;}
   const extension=remoteUri.split("?")[0].match(/\\.([a-zA-Z0-9]{3,4})$/)?.[1]||"jpg";
   const target=(FileSystem.cacheDirectory||"")+"balletmate-community-"+Date.now()+"."+extension;
   const download=await FileSystem.downloadAsync(remoteUri,target);
   localUri=download.uri;
   await MediaLibrary.createAssetAsync(localUri);
   Alert.alert("저장 완료","사진을 갤러리에 저장했습니다.");
  }catch(error:any){Alert.alert("사진 저장 실패",getUserErrorMessage(error,"사진을 저장하지 못했습니다."));}
  finally{if(localUri)void FileSystem.deleteAsync(localUri,{idempotent:true}).catch(()=>{});}
 };

 const refreshPostMetrics=useCallback(async(postId:string)=>{
  if(!supabase)return;
  const {data,error}=await supabase.rpc("get_community_post_metrics",{p_post_ids:[postId]});
  if(error)throw error;
  const row=(data as any[]|null)?.[0];
  if(row)setPostMetrics(value=>({...value,[postId]:{likes:Number(row.likes_count)||0,comments:Number(row.comments_count)||0,liked:!!row.liked_by_me}}));
 },[]);
 // 알림이나 마이페이지에서 연 글은 목록에 없을 수 있어 좋아요와 댓글 수를 따로 불러온다.
 const selectedOutsideFeed=selected&&!posts.some(post=>post.id===selected.id)?selected.id:null;
 useEffect(()=>{
  if(selectedOutsideFeed)void refreshPostMetrics(selectedOutsideFeed).catch(error=>console.warn("Community post metrics unavailable:",error));
 },[selectedOutsideFeed,userId,refreshPostMetrics]);
 const openPost=async(post:Post)=>{
  const requestId=++commentRequestId.current;
  selectedPostIdRef.current=post.id;
  setSelected(post);
  if(supabase)void resolveCommunityAvatars([post.author_id],supabase,value=>setAuthorAvatars(current=>({...current,...value}))).catch(error=>console.warn("Community post avatar unavailable:",error));
  setComments([]);
  setVisibleCommentCount(5);
  await loadComments(post.id,requestId);
 };
 const toggleLike=async(post:Post)=>{
  if(!userId||!supabase){requireLogin();return;}
  if(likeRequests.current.has(post.id))return;
  likeRequests.current.add(post.id);
  const current=postMetrics[post.id]||{likes:0,comments:0,liked:false};
  setPostMetrics(value=>({...value,[post.id]:{...current,liked:!current.liked,likes:Math.max(0,current.likes+(current.liked?-1:1))}}));
  try{
   const result=current.liked?await supabase.rpc("unlike_community_post",{p_post_id:post.id}):await supabase.from("community_post_likes").insert({post_id:post.id,user_id:userId});
   // 화면이 최신이 아니어서 이미 누른 좋아요를 다시 누른 경우에는 실제 상태로 맞춘다.
   if(!current.liked&&result.error?.code==="23505")await refreshPostMetrics(post.id);
   else if(result.error)throw result.error;
  }catch(error:any){
   setPostMetrics(value=>({...value,[post.id]:current}));
   Alert.alert("좋아요 처리 실패",getUserErrorMessage(error,"좋아요를 변경하지 못했습니다."));
  }finally{likeRequests.current.delete(post.id);}
 };
 const pickEditCommentPhoto=async()=>{
  const permission=await requestPhotoLibraryAccess();
  if(!permission.granted){Alert.alert("사진 접근 권한","댓글 사진을 수정하려면 사진 접근 권한이 필요합니다.");return;}
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:0.85});
  if(!result.canceled&&result.assets?.[0]){setEditCommentPhoto(result.assets[0]);setEditCommentPhotoUri(result.assets[0].uri);}
 };
 const pickCommentPhoto=async()=>{
  const permission=await requestPhotoLibraryAccess();
  if(!permission.granted){Alert.alert("사진 접근 권한","댓글 사진을 첨부하려면 사진 접근 권한이 필요합니다.");return;}
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:0.85});
  if(!result.canceled&&result.assets?.[0])setCommentPhoto(result.assets[0]);
 };
 const toggleBookmark=async(post:Post)=>{
  if(!userId||!supabase){requireLogin();return;}
  if(bookmarkRequests.current.has(post.id))return;
  bookmarkRequests.current.add(post.id);
  const exists=bookmarkedIds.includes(post.id);
  try{
   if(exists){
    const {error}=await supabase.from("community_post_bookmarks").delete().eq("user_id",userId).eq("post_id",post.id);
    if(error)throw error;
    setBookmarkedIds(v=>v.filter(id=>id!==post.id));
   }else{
    const {error}=await supabase.from("community_post_bookmarks").insert({user_id:userId,post_id:post.id});
    if(error)throw error;
    setBookmarkedIds(v=>v.includes(post.id)?v:[...v,post.id]);
   }
  }catch(error:any){Alert.alert(exists?"북마크 해제 실패":"북마크 저장 실패",getUserErrorMessage(error,"북마크를 변경하지 못했습니다."));}
  finally{bookmarkRequests.current.delete(post.id);}
 };
 useEffect(()=>{
  let active=true;
  const client=supabase;
  if(!client||!userId){setBookmarkedIds([]);return()=>{active=false;};}
  const loadBookmarks=async()=>{
   try{
    const {data,error}=await client.from("community_post_bookmarks").select("post_id").eq("user_id",userId);
    if(error)throw error;
    if(active)setBookmarkedIds((data||[]).map(x=>x.post_id));
   }catch(error){if(active)console.warn("Community bookmarks unavailable:",error);}
  };
  void loadBookmarks();
  return()=>{active=false;};
 },[userId]);
 useEffect(()=>{if(!params.postId||!supabase)return;let active=true;supabase.from("community_posts").select("id,author_id,author_name,category,title,content,image_urls,created_at").eq("id",params.postId).maybeSingle().then(({data,error})=>{if(active&&data&&!error)void openPost(data as Post);});return()=>{active=false;};},[params.postId]);
 const requireLogin=()=>{Alert.alert("로그인이 필요합니다","게시글과 댓글 작성은 가입한 회원만 이용할 수 있습니다.",[{text:"취소",style:"cancel"},{text:"로그인",onPress:()=>router.push("/account")}]);};
 const requireMemberProfile=async()=>{if(!supabase||!userId)return false;const {data,error}=await supabase.from("user_profiles").select("display_name").eq("user_id",userId).maybeSingle();if(error){Alert.alert("회원 정보 확인 실패",getUserErrorMessage(error));return false;}if(!String(data?.display_name||"").trim()){Alert.alert("회원정보 등록 필요","게시글과 댓글을 작성하려면 회원정보 등록을 완료해 주세요.",[{text:"취소",style:"cancel"},{text:"등록하기",onPress:()=>router.push("/onboarding")}]);return false;}return true;};
 const explainError=(error:any)=>{
  const message=String(error?.message||"");
  const constraint=String(error?.constraint||"");
  if(message.includes("30초")||message.includes("P0001"))Alert.alert("잠시만 기다려 주세요",cooldownMessage);
  else if(message.includes("42501")||message.toLowerCase().includes("row-level security"))Alert.alert("로그인이 필요합니다","회원 로그인 후 작성할 수 있습니다.");
  else if(error?.code==="23514"&&/community_posts_(content|contents)_check/i.test(constraint+" "+message))Alert.alert("게시글 내용 확인","제목과 내용은 각각 최소 2자 이상 입력해야 합니다. 공백만 입력한 경우 글자로 인정되지 않습니다.");
  else Alert.alert("작성 실패",message||"잠시 후 다시 시도해 주세요.");
 };

 const pickPhotos=async(source:"library"|"camera"="library")=>{
  if(selectedPhotos.length>=4){Alert.alert("사진 첨부","게시글 사진은 최대 4장까지 첨부할 수 있습니다.");return;}
  try{
   if(source==="camera"){
    const permission=await ImagePicker.requestCameraPermissionsAsync();
    if(!permission.granted){Alert.alert("카메라 권한 필요","사진을 촬영하려면 카메라 접근을 허용해 주세요.",[{text:"취소",style:"cancel"},{text:"설정 열기",onPress:()=>Linking.openSettings()}]);return;}
   }else{
    const permission=await requestPhotoLibraryAccess();
    if(!permission.granted){Alert.alert("사진 접근 권한 필요","게시글에 첨부할 사진을 선택하려면 사진 보관함 접근을 허용해 주세요.",[{text:"취소",style:"cancel"},{text:"설정 열기",onPress:()=>Linking.openSettings()}]);return;}
    setLimitedPhotoAccess(permission.limited);
   }
   const result=source==="camera"?await ImagePicker.launchCameraAsync({mediaTypes:["images"],quality:0.85}):await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:true,selectionLimit:4-selectedPhotos.length,quality:0.85});
   if(result.canceled||!result.assets.length)return;
  const assets=result.assets.slice(0,4-selectedPhotos.length);
  const startIndex=selectedPhotos.length;
  setSelectedPhotos(current=>[...current,...assets].slice(0,4));
  setPhotoCaptions(current=>[...current,...assets.map(()=>"")].slice(0,4));
  const next=[...editorBlocks];
  let insertAt=next.findIndex(block=>block.id===activeEditorBlockId.current&&block.type==="text");
  if(insertAt<0)insertAt=next.length-1;
  const active=next[insertAt];
  const original=active?.value||"";
  const selection=editorSelection.current.blockId===active?.id?editorSelection.current:{blockId:active?.id||"",start:original.length,end:original.length};
  const splitAt=Math.max(0,Math.min(original.length,selection.start));
  if(active)next[insertAt]={...active,value:original.slice(0,splitAt)};
  const trailing=original.slice(Math.max(splitAt,selection.end));
  const additions:ComposerBlock[]=[];
  assets.forEach((_,offset)=>additions.push({id:"image-"+(startIndex+offset)+"-"+Date.now()+"-"+offset,type:"image",photoIndex:startIndex+offset}));
  const trailingBlock:ComposerBlock={id:"text-"+Date.now()+"-after-"+Math.random().toString(36).slice(2,6),type:"text",value:trailing};
  additions.push(trailingBlock);
  next.splice(insertAt+1,0,...additions);
  setEditorBlocks(next);
  activeEditorBlockId.current=trailingBlock.id;
  editorSelection.current={blockId:trailingBlock.id,start:0,end:0};
  setFocusEditorBlockId(trailingBlock.id);
  }catch(error:any){Alert.alert("사진 첨부 실패",getUserErrorMessage(error,"사진을 불러오지 못했습니다. 다시 시도해 주세요."));}
 };
 const updateEditorText=(id:string,value:string)=>{
  const next=editorBlocks.map(block=>block.id===id?{...block,value}:block);
  setEditorBlocks(next);setBody(getComposerText(next));setFinalConfirmed(false);
 };
 const removeComposerPhoto=(index:number)=>{
  const next=editorBlocks.filter(block=>block.type!=="image"||block.photoIndex!==index).map(block=>block.type==="image"&&block.photoIndex!==undefined&&block.photoIndex>index?{...block,photoIndex:block.photoIndex-1}:block);
  setEditorBlocks(next);setBody(getComposerText(next));
  const removed=selectedPhotos[index];const removedKey=removed?.assetId||removed?.uri;
  if(removedKey){const uploaded=uploadedPhotoFiles[removedKey];if(uploaded&&supabase)void supabase.storage.from("community-photos").remove([uploaded.path]);setUploadedPhotoFiles(current=>{const value={...current};delete value[removedKey];return value;});setPhotoUploadStatus(current=>{const value={...current};delete value[removedKey];return value;});}
  setSelectedPhotos(current=>current.filter((_,i)=>i!==index));
  setPhotoCaptions(current=>current.filter((_,i)=>i!==index));
  setFinalConfirmed(false);
 };
 const moveComposerPhoto=(from:number,to:number)=>{
  if(to<0||to>=selectedPhotos.length||from===to)return;
  const move=<T,>(items:T[])=>{const next=[...items];const [item]=next.splice(from,1);next.splice(to,0,item);return next;};
  setSelectedPhotos(current=>move(current));setPhotoCaptions(current=>move(current));
  setEditorBlocks(current=>current.map(block=>{if(block.type!=="image"||block.photoIndex===undefined)return block;let photoIndex=block.photoIndex;if(photoIndex===from)photoIndex=to;else if(from<to&&photoIndex>from&&photoIndex<=to)photoIndex--;else if(from>to&&photoIndex>=to&&photoIndex<from)photoIndex++;return {...block,photoIndex};}));
  setFinalConfirmed(false);
 };
 const uploadOnePhoto=async(index:number)=>{
  if(!supabase||!userId)throw new Error("로그인이 필요합니다.");
  const asset=selectedPhotos[index];if(!asset)throw new Error("사진을 찾을 수 없습니다.");
  const key=asset.assetId||asset.uri;const cached=uploadedPhotoFiles[key];if(cached)return cached;
  setPhotoUploadStatus(current=>({...current,[key]:{state:"uploading",percent:0}}));
  try{
   const optimized=await ImageManipulator.manipulateAsync(asset.uri,[{resize:{width:1440}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});
   const response=await fetch(optimized.uri);if(!response.ok)throw new Error("사진 파일을 읽지 못했습니다.");
   const blob=await response.blob();
   const {data:sessionData,error:sessionError}=await supabase.auth.getSession();if(sessionError||!sessionData.session)throw new Error("로그인 세션을 확인할 수 없습니다.");
   const baseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();const anonKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();if(!baseUrl||!anonKey)throw new Error("업로드 설정을 확인할 수 없습니다.");
   const path=`${userId}/${Date.now()}-${index}-${Math.random().toString(36).slice(2,8)}.jpg`;
   const encodedPath=path.split("/").map(encodeURIComponent).join("/");
   await new Promise<void>((resolve,reject)=>{
    const xhr=new XMLHttpRequest();xhr.open("POST",`${baseUrl}/storage/v1/object/community-photos/${encodedPath}`);
    xhr.setRequestHeader("apikey",anonKey);xhr.setRequestHeader("Authorization",`Bearer ${sessionData.session!.access_token}`);xhr.setRequestHeader("Content-Type","image/jpeg");xhr.setRequestHeader("x-upsert","false");
    xhr.upload.onprogress=event=>{if(event.lengthComputable)setPhotoUploadStatus(current=>({...current,[key]:{state:"uploading",percent:Math.round(event.loaded/event.total*100)}}));};
    xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300)resolve();else reject(new Error(xhr.responseText||`업로드 실패 (${xhr.status})`));};
    xhr.onerror=()=>reject(new Error("네트워크 연결을 확인해 주세요."));xhr.ontimeout=()=>reject(new Error("업로드 시간이 초과됐습니다."));xhr.timeout=120000;xhr.send(blob);   });
   const uploaded={url:supabase.storage.from("community-photos").getPublicUrl(path).data.publicUrl,path};
   setUploadedPhotoFiles(current=>({...current,[key]:uploaded}));setPhotoUploadStatus(current=>({...current,[key]:{state:"done",percent:100}}));return uploaded;
  }catch(error:any){setPhotoUploadStatus(current=>({...current,[key]:{state:"failed",percent:0,message:getUserErrorMessage(error,"업로드에 실패했습니다.")}}));throw error;}
 };
 const retryPhotoUpload=async(index:number)=>{try{await uploadOnePhoto(index);}catch(error:any){Alert.alert("사진 업로드 실패",getUserErrorMessage(error,"해당 사진을 다시 시도해 주세요."));}};
 const editComposerPhoto=async(index:number,mode:"rotate"|"crop"|"mosaic")=>{
  const asset=selectedPhotos[index];if(!asset||editingPhoto)return;setEditingPhoto(true);
  try{
   const edited=mode==="mosaic"?await (async()=>{const pixelated=await ImageManipulator.manipulateAsync(asset.uri,[{resize:{width:36}}],{compress:1,format:ImageManipulator.SaveFormat.JPEG});return ImageManipulator.manipulateAsync(pixelated.uri,[{resize:{width:asset.width,height:asset.height}}],{compress:0.9,format:ImageManipulator.SaveFormat.JPEG});})():await ImageManipulator.manipulateAsync(asset.uri,mode==="rotate"?[{rotate:90}]:[{crop:{originX:Math.max(0,Math.floor((asset.width-Math.min(asset.width,asset.height))/2)),originY:Math.max(0,Math.floor((asset.height-Math.min(asset.width,asset.height))/2)),width:Math.min(asset.width,asset.height),height:Math.min(asset.width,asset.height)}}],{compress:0.9,format:ImageManipulator.SaveFormat.JPEG});
   const updated={...asset,uri:edited.uri,width:edited.width,height:edited.height};const oldKey=asset.assetId||asset.uri;
   const oldUpload=uploadedPhotoFiles[oldKey];if(oldUpload&&supabase)void supabase.storage.from("community-photos").remove([oldUpload.path]);
   setSelectedPhotos(current=>current.map((photo,i)=>i===index?updated:photo));
   setUploadedPhotoFiles(current=>{const next={...current};delete next[oldKey];return next;});
   setPhotoUploadStatus(current=>{const next={...current};delete next[oldKey];return next;});
  }catch(error:any){Alert.alert("사진 편집 실패",getUserErrorMessage(error,"사진을 편집하지 못했습니다."));}
  finally{setEditingPhoto(false);}
 };
 const uploadCommunityPhotos=async()=>{
  const urls:string[]=[],paths:string[]=[];setUploadProgress({completed:0,total:selectedPhotos.length});
  for(let index=0;index<selectedPhotos.length;index++){const uploaded=await uploadOnePhoto(index);urls.push(uploaded.url);paths.push(uploaded.path);setUploadProgress({completed:index+1,total:selectedPhotos.length});}
  return {urls,paths};
 };
 const submitPost=async()=>{
  if(!userId){requireLogin();return;}
  if(!supabase||!(await requireMemberProfile()))return;
  const plainBody=getComposerText(editorBlocks);const serializedContent=serializePostContent(editorBlocks,photoCaptions);if(title.trim().length<2||plainBody.trim().length<2){Alert.alert("내용 확인","제목과 내용은 각각 2자 이상 입력해 주세요.");return;}if(title.trim().length>80||plainBody.length+photoCaptions.join("").length>5000){Alert.alert("내용 확인","제목은 최대 80자, 사진 설명을 포함한 내용은 최대 5,000자까지 입력할 수 있습니다.");return;}if(!finalConfirmed){Alert.alert("게시 전 확인","개인정보와 저작권·초상권, 커뮤니티 운영정책을 확인해 주세요.");return;}
  setSubmitting(true);
  let uploadedPaths:string[]=[];
  try{
   const uploaded=await uploadCommunityPhotos();uploadedPaths=uploaded.paths;
   const {error}=await supabase.from("community_posts").insert({author_id:userId,author_name:authorName,category:newCategory,title:title.trim(),content:serializedContent,image_urls:uploaded.urls});
   if(error)throw error;
   setComposer(false);setTitle("");setBody("");setEditorBlocks([{id:"text-0",type:"text",value:""}]);activeEditorBlockId.current="text-0";setFocusEditorBlockId(null);setSelectedPhotos([]);setPhotoCaptions([]);setUploadedPhotoFiles({});setPhotoUploadStatus({});setLoading(true);
   if(category!=="전체")setCategory("전체");else await loadPosts();
   Alert.alert("등록 완료","게시글이 등록되었습니다.");
  }catch(error:any){
   if(uploadedPaths.length){await supabase.storage.from("community-photos").remove(uploadedPaths).catch(()=>{});setUploadedPhotoFiles({});setPhotoUploadStatus({});}
   explainError(error);
  }finally{setSubmitting(false);setUploadProgress({completed:0,total:0});}
 };
 const submitComment=async()=>{
  if(!userId){requireLogin();return;}
  const client=supabase;
  if(!client||!selected||!(await requireMemberProfile()))return;
  const accepted=await client.from("community_terms_acceptances").select("terms_version").eq("user_id",userId).eq("terms_version",COMMUNITY_TERMS_VERSION).maybeSingle();
  if(accepted.error){Alert.alert("이용규칙 확인 실패",getUserErrorMessage(accepted.error));return;}
  if(!accepted.data){setTermsReturnTo("comment");setTermsConsentOpen(true);return;}
  if(!commentText.trim()&&!commentPhoto){Alert.alert("댓글 내용","댓글 내용이나 사진을 첨부해 주세요.");return;}
  setSubmitting(true);
  let uploadedCommentPath:string|null=null;
  try{
   let imageUrls:string[]=[];
   if(commentPhoto){
    setCommentPhotoUploading(true);
    const optimized=await ImageManipulator.manipulateAsync(commentPhoto.uri,[{resize:{width:1200}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});
    const blob=await (await fetch(optimized.uri)).blob();
    const {data:sessionData,error:sessionError}=await client.auth.getSession();
    if(sessionError||!sessionData.session)throw new Error("로그인 세션을 확인할 수 없습니다.");
    const baseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL?.trim(),anonKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if(!baseUrl||!anonKey)throw new Error("사진 업로드 설정을 확인할 수 없습니다.");
    uploadedCommentPath=userId+"/"+Date.now()+"-comment-"+Math.random().toString(36).slice(2,8)+".jpg";
    const encodedPath=uploadedCommentPath.split("/").map(encodeURIComponent).join("/");
    await new Promise<void>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("POST",baseUrl+"/storage/v1/object/community-photos/"+encodedPath);xhr.setRequestHeader("apikey",anonKey);xhr.setRequestHeader("Authorization","Bearer "+sessionData.session!.access_token);xhr.setRequestHeader("Content-Type","image/jpeg");xhr.setRequestHeader("x-upsert","false");xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error(xhr.responseText||"업로드 실패 ("+xhr.status+")"));xhr.onerror=()=>reject(new Error("네트워크 연결을 확인해 주세요."));xhr.timeout=120000;xhr.ontimeout=()=>reject(new Error("업로드 시간이 초과됐습니다."));xhr.send(blob);});
    imageUrls=[client.storage.from("community-photos").getPublicUrl(uploadedCommentPath).data.publicUrl];
   }
   const {error}=await client.from("community_comments").insert({post_id:selected.id,author_id:userId,author_name:authorName,content:commentText.trim()||"사진",image_urls:imageUrls});
   if(error)throw error;
   setCommentText("");setCommentPhoto(null);setPostMetrics(value=>{const current=value[selected.id]||{likes:0,comments:0,liked:false};return {...value,[selected.id]:{...current,comments:current.comments+1}};});await loadComments(selected.id);
   Alert.alert("등록 완료","댓글이 등록되었습니다.");
  }catch(error:any){if(uploadedCommentPath)await client.storage.from("community-photos").remove([uploadedCommentPath]).catch(()=>{});explainError(error);}
  finally{setSubmitting(false);setCommentPhotoUploading(false);}
 };

 const closeComposer=()=>{
  const paths=Object.values(uploadedPhotoFiles).map(item=>item.path);if(paths.length&&supabase)void supabase.storage.from("community-photos").remove(paths);
  setUploadedPhotoFiles({});setPhotoUploadStatus({});setComposerPhotoPreview(null);setComposer(false);
 };
 const openComposer=async()=>{
  if(!userId){requireLogin();return;}
  const client=supabase;
  if(!client||!(await requireMemberProfile()))return;
  const {data,error}=await client.from("community_terms_acceptances").select("terms_version").eq("user_id",userId).eq("terms_version",COMMUNITY_TERMS_VERSION).maybeSingle();
  if(error){Alert.alert("이용규칙 확인 실패",getUserErrorMessage(error));return;}
  if(data){setFinalConfirmed(false);setComposer(true);return;}
  setTermsReturnTo("post");setTermsConsentOpen(true);
 };
 const acceptCommunityTerms=async()=>{
  const client=supabase;
  if(!client||!userId||termsAccepting)return;
  setTermsAccepting(true);
  try{
   const {error}=await client.from("community_terms_acceptances").insert({user_id:userId,terms_version:COMMUNITY_TERMS_VERSION});
   if(error&&error.code!=="23505")throw error;
   setTermsConsentOpen(false);
   if(termsReturnTo==="post"){setFinalConfirmed(false);setComposer(true);}
   else if(termsReturnTo==="comment")await submitComment();
  }catch(error:any){Alert.alert("동의 처리 실패",getUserErrorMessage(error,"이용규칙 동의를 저장하지 못했습니다."));}
  finally{setTermsAccepting(false);}
 };
 const [actionTarget,setActionTarget]=useState<{kind:"post";item:Post}|{kind:"comment";item:Comment}|null>(null);
 const [reportTarget,setReportTarget]=useState<{contentType:"post"|"comment";contentId:string;targetUserId:string}|null>(null);
 const [reportReason,setReportReason]=useState<string|null>(null);
 const [reportSubmitting,setReportSubmitting]=useState(false);
 useEffect(()=>{DeviceEventEmitter.emit("balletmate:community-post-open",!!selected);},[selected]);
 useEffect(()=>()=>{DeviceEventEmitter.emit("balletmate:community-post-open",false);},[]);
 // iOS ignores a new Modal or Alert while another Modal is still closing, so actions picked in a sheet run after it has fully closed.
 const afterSheetClose=useRef<(()=>void)|null>(null);
 const runAfterSheetClose=(fn:()=>void)=>{if(Platform.OS==="ios")afterSheetClose.current=fn;else setTimeout(fn,0);};
 const flushAfterSheetClose=()=>{const fn=afterSheetClose.current;afterSheetClose.current=null;fn?.();};
 const reportContent=(contentType:"post"|"comment",contentId:string,targetUserId:string)=>{
  const client=supabase;
  if(!userId||!client){requireLogin();return;}
  if(targetUserId===userId){Alert.alert("신고 불가","본인이 작성한 콘텐츠는 신고할 수 없습니다.");return;}
  setReportTarget({contentType,contentId,targetUserId});setReportReason(null);
 };
 const submitReport=async()=>{
  const client=supabase;const target=reportTarget;
  if(!client||!userId||!target||!reportReason)return;
  setReportSubmitting(true);
  const {error}=await client.from("community_reports").insert({reporter_id:userId,target_user_id:target.targetUserId,content_type:target.contentType,content_id:target.contentId,reason:reportReason,details:""});
  setReportSubmitting(false);
  if(error){Alert.alert("신고 실패",error.code==="23505"?"이미 신고한 내용이에요.":getUserErrorMessage(error));return;}
  runAfterSheetClose(()=>Alert.alert("신고가 접수됐어요","운영자가 확인한 뒤 처리할게요."));
  setReportTarget(null);
 };
 const blockUser=(targetUserId:string,targetName:string)=>{
  const client=supabase;
  if(!userId||!client){requireLogin();return;}
  if(targetUserId===userId)return;
  Alert.alert("사용자 차단",targetName+" 회원의 게시글과 댓글을 내 화면에서 숨길까요?",[
   {text:"취소",style:"cancel"},
   {text:"차단",style:"destructive",onPress:async()=>{
    const {error}=await client.from("community_user_blocks").insert({blocker_id:userId,blocked_user_id:targetUserId});
    if(error&&error.code!=="23505"){Alert.alert("차단 실패",getUserErrorMessage(error));return;}
    setBlockedUserIds(current=>current.includes(targetUserId)?current:[...current,targetUserId]);
    if(selected?.author_id===targetUserId){commentRequestId.current++;selectedPostIdRef.current=null;setSelected(null);setComments([]);}
    else if(selected){setComments(current=>current.filter(comment=>comment.author_id!==targetUserId));}
    Alert.alert("차단 완료","해당 회원의 콘텐츠를 숨겼습니다.");
   }}
  ]);
 };

 const startEditPost=(post:Post)=>{
  if(post.author_id!==userId&&!isAdmin)return;
  const parsed=parsePostContent(post.content);
  setEditingPost(post);setEditPostTitle(post.title);setEditPostBody(parsed.body);setEditPostCategory(post.category);
  setEditPostPhotos((post.image_urls||[]).map((url,index)=>({uri:url,existingUrl:url,originalIndex:index,caption:parsed.captions[index]||""})));
 };
 const pickEditPostPhotos=async(replaceIndex?:number)=>{
  try{
   const permission=await requestPhotoLibraryAccess();
   if(!permission.granted){Alert.alert("사진 접근 권한","게시글 사진을 수정하려면 사진 접근 권한이 필요합니다.",[{text:"취소",style:"cancel"},{text:"설정 열기",onPress:()=>Linking.openSettings()}]);return;}
   const remaining=replaceIndex===undefined?4-editPostPhotos.length:1;
   if(remaining<=0){Alert.alert("사진 첨부","게시글 사진은 최대 4장까지 등록할 수 있습니다.");return;}
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:replaceIndex===undefined,selectionLimit:remaining,quality:0.85});
   if(result.canceled||!result.assets?.length)return;
   if(replaceIndex!==undefined){const asset=result.assets[0];setEditPostPhotos(current=>current.map((photo,index)=>index===replaceIndex?{uri:asset.uri,asset,caption:photo.caption,originalIndex:photo.originalIndex}:photo));}
   else setEditPostPhotos(current=>[...current,...result.assets.slice(0,remaining).map(asset=>({uri:asset.uri,asset}))].slice(0,4));
  }catch(error:any){Alert.alert("사진 선택 실패",getUserErrorMessage(error,"사진을 불러오지 못했습니다."));}
 };
 const uploadEditedPostPhoto=async(asset:ImagePicker.ImagePickerAsset,index:number)=>{
  const optimized=await ImageManipulator.manipulateAsync(asset.uri,[{resize:{width:1440}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});
  const blob=await (await fetch(optimized.uri)).blob();
  const {data:sessionData,error:sessionError}=await supabase!.auth.getSession();
  if(sessionError||!sessionData.session)throw new Error("로그인 세션을 확인할 수 없습니다.");
  const baseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL?.trim(),anonKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if(!baseUrl||!anonKey)throw new Error("사진 업로드 설정을 확인할 수 없습니다.");
  const path=userId+"/"+Date.now()+"-post-edit-"+index+"-"+Math.random().toString(36).slice(2,8)+".jpg";
  const encodedPath=path.split("/").map(encodeURIComponent).join("/");
  await new Promise<void>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("POST",baseUrl+"/storage/v1/object/community-photos/"+encodedPath);xhr.setRequestHeader("apikey",anonKey);xhr.setRequestHeader("Authorization","Bearer "+sessionData.session!.access_token);xhr.setRequestHeader("Content-Type","image/jpeg");xhr.setRequestHeader("x-upsert","false");xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error(xhr.responseText||"업로드 실패 ("+xhr.status+")"));xhr.onerror=()=>reject(new Error("네트워크 연결을 확인해 주세요."));xhr.timeout=120000;xhr.ontimeout=()=>reject(new Error("업로드 시간이 초과됐습니다."));xhr.send(blob);});
  return {url:supabase!.storage.from("community-photos").getPublicUrl(path).data.publicUrl,path};
 };
 const savePostEdit=async()=>{
  const client=supabase,post=editingPost;if(!client||!post||(post.author_id!==userId&&!isAdmin))return;
  if(editPostTitle.trim().length<2||editPostBody.trim().length<2){Alert.alert("내용 확인","제목과 내용은 각각 2자 이상 입력해 주세요.");return;}
  if(editPostTitle.trim().length>80||editPostBody.length>5000){Alert.alert("내용 확인","제목은 최대 80자, 내용은 최대 5,000자까지 입력할 수 있습니다.");return;}
  if(editPostPhotos.length>4){Alert.alert("사진 첨부","게시글 사진은 최대 4장까지 등록할 수 있습니다.");return;}
  setSubmitting(true);
  const uploadedPaths:string[]=[];
  try{
   const imageUrls:string[]=[];
   const captionEntries:string[]=[];
   for(let index=0;index<editPostPhotos.length;index++){
    const photo=editPostPhotos[index];
    if(photo.asset){const uploaded=await uploadEditedPostPhoto(photo.asset,index);imageUrls.push(uploaded.url);uploadedPaths.push(uploaded.path);}
    else if(photo.existingUrl)imageUrls.push(photo.existingUrl);
    if(photo.caption?.trim())captionEntries.push(String(index+1)+"|"+photo.caption.trim());
   }
   const inlineImages=imageUrls.map((_,index)=>IMAGE_TOKEN_PREFIX+index+IMAGE_TOKEN_SUFFIX).join("\n\n");
   const captionSuffix=captionEntries.length?CAPTION_MARKER+"\n"+captionEntries.join("\n"):"";
   const nextContent=[editPostBody.trim(),inlineImages].filter(Boolean).join("\n\n")+(captionSuffix?"\n\n"+captionSuffix:"");
   const {data,error}=await client.from("community_posts").update({title:editPostTitle.trim(),content:nextContent,category:editPostCategory,image_urls:imageUrls}).eq("id",post.id).select("id,author_id,author_name,category,title,content,image_urls,created_at").single();
   if(error)throw error;
   const retained=new Set(editPostPhotos.map(photo=>photo.existingUrl).filter(Boolean));
   const removedPaths=(post.image_urls||[]).filter(url=>!retained.has(url)).map(url=>{const marker="/community-photos/";const index=url.indexOf(marker);return index>=0?decodeURIComponent(url.slice(index+marker.length)):"";}).filter(Boolean);
   if(removedPaths.length)await client.storage.from("community-photos").remove(removedPaths);
   const updated=data as Post;setSelected(updated);setPosts(rows=>rows.map(row=>row.id===updated.id?updated:row));setEditingPost(null);setEditPostPhotos([]);Alert.alert("수정 완료","게시글과 사진이 수정되었습니다.");
  }catch(error:any){if(uploadedPaths.length)await client.storage.from("community-photos").remove(uploadedPaths).catch(()=>{});Alert.alert("수정 실패",getUserErrorMessage(error,"게시글을 수정하지 못했습니다."));}
  finally{setSubmitting(false);}
 };
 const startEditComment=(comment:Comment)=>{if(comment.author_id!==userId&&!isAdmin)return;setEditingCommentId(comment.id);setEditCommentText(comment.content==="사진"?"":comment.content);setEditCommentPhoto(null);setEditCommentPhotoUri(comment.image_urls?.[0]||null);};
 const saveCommentEdit=async()=>{
  const client=supabase,id=editingCommentId,postId=selectedPostIdRef.current;if(!client||!id||!postId)return;
  if(!editCommentText.trim()&&!editCommentPhotoUri){Alert.alert("내용 확인","댓글 내용이나 사진을 남겨 주세요.");return;}
  setSubmitting(true);
  let uploadedPath:string|null=null;
  try{
   const current=comments.find(item=>item.id===id);
   let imageUrls=editCommentPhotoUri?(current?.image_urls||[]):[];
   if(editCommentPhoto){
    const optimized=await ImageManipulator.manipulateAsync(editCommentPhoto.uri,[{resize:{width:1200}}],{compress:0.82,format:ImageManipulator.SaveFormat.JPEG});
    const blob=await (await fetch(optimized.uri)).blob();
    const {data:sessionData,error:sessionError}=await client.auth.getSession();
    if(sessionError||!sessionData.session)throw new Error("로그인 세션을 확인할 수 없습니다.");
    const baseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL?.trim(),anonKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if(!baseUrl||!anonKey)throw new Error("사진 업로드 설정을 확인할 수 없습니다.");
    uploadedPath=userId+"/"+Date.now()+"-comment-edit-"+Math.random().toString(36).slice(2,8)+".jpg";
    const encodedPath=uploadedPath.split("/").map(encodeURIComponent).join("/");
    await new Promise<void>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("POST",baseUrl+"/storage/v1/object/community-photos/"+encodedPath);xhr.setRequestHeader("apikey",anonKey);xhr.setRequestHeader("Authorization","Bearer "+sessionData.session!.access_token);xhr.setRequestHeader("Content-Type","image/jpeg");xhr.setRequestHeader("x-upsert","false");xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error(xhr.responseText||"업로드 실패 ("+xhr.status+")"));xhr.onerror=()=>reject(new Error("네트워크 연결을 확인해 주세요."));xhr.timeout=120000;xhr.ontimeout=()=>reject(new Error("업로드 시간이 초과됐습니다."));xhr.send(blob);});
    imageUrls=[client.storage.from("community-photos").getPublicUrl(uploadedPath).data.publicUrl];
   }
   const {error}=await client.from("community_comments").update({content:editCommentText.trim()||"사진",image_urls:imageUrls}).eq("id",id).eq("post_id",postId);
   if(error)throw error;
   if(current?.image_urls?.length&&(!imageUrls.length||editCommentPhoto)){const oldPaths=current.image_urls.map(url=>{const marker="/community-photos/";const index=url.indexOf(marker);return index>=0?decodeURIComponent(url.slice(index+marker.length)):"";}).filter(Boolean);if(oldPaths.length)await client.storage.from("community-photos").remove(oldPaths);}
   setEditingCommentId(null);setEditCommentText("");setEditCommentPhoto(null);setEditCommentPhotoUri(null);await loadComments(postId);Alert.alert("수정 완료","댓글이 수정되었습니다.");
  }catch(error:any){if(uploadedPath)await client.storage.from("community-photos").remove([uploadedPath]).catch(()=>{});Alert.alert("수정 실패",getUserErrorMessage(error,"댓글을 수정하지 못했습니다."));}finally{setSubmitting(false);}
 };
 const removePost=async(post:Post)=>{
  const client=supabase;
  if(!client||(post.author_id!==userId&&!isAdmin))return;
  Alert.alert("게시글 삭제","이 게시글을 삭제할까요?",[{text:"취소",style:"cancel"},{text:"삭제",style:"destructive",onPress:async()=>{
   const {error}=await client.from("community_posts").delete().eq("id",post.id);
   if(error){Alert.alert("삭제 실패",getUserErrorMessage(error));return;}
   const paths=(post.image_urls||[]).map(url=>{const marker="/community-photos/";const index=url.indexOf(marker);return index>=0?decodeURIComponent(url.slice(index+marker.length)):"";}).filter(Boolean);
   if(paths.length)await client.storage.from("community-photos").remove(paths);
   commentRequestId.current++;selectedPostIdRef.current=null;setSelected(null);setComments([]);loadPosts();
  }}]);
 };
 const removeComment=async(comment:Comment)=>{
  const client=supabase;  if(!client||(comment.author_id!==userId&&!isAdmin))return;
  const postId=selectedPostIdRef.current;
  if(!postId||comment.post_id!==postId)return;
  Alert.alert("댓글 삭제","이 댓글을 삭제할까요?",[{text:"취소",style:"cancel"},{text:"삭제",style:"destructive",onPress:async()=>{
   try{
    const {error}=await client.from("community_comments").delete().eq("id",comment.id);
    if(error)throw error;
    if(selectedPostIdRef.current===postId)await loadComments(postId);
   }catch(error:any){Alert.alert("댓글 처리 실패",getUserErrorMessage(error,"댓글을 삭제하거나 새로고침하지 못했습니다."));}
  }}]);
 };

 const visibleComments=comments.filter(comment=>!blockedUserIds.includes(comment.author_id));

 // 목록에서는 아래 탭 막대가 시스템 하단 여백을 차지한다. 글을 열면 탭 막대가 숨으므로 이 화면이 비운다.
 return <SafeAreaView style={s.safe} edges={selected?["top","left","right","bottom"]:["top","left","right"]}>
  <View style={[s.header,!selected&&{borderBottomWidth:0}]}>
   {selected&&<Pressable onPress={()=>{if(params.returnTo==="mypage"){router.back();return;}commentRequestId.current++;selectedPostIdRef.current=null;setSelected(null);setComments([]);}} hitSlop={6} style={s.headerIcon} accessibilityRole="button" accessibilityLabel="뒤로"><Ionicons name="chevron-back" size={24} color={isDark?"#FFFFFF":palette.ink}/></Pressable>}
   <Text style={[s.heading,!selected&&{paddingLeft:12}]} numberOfLines={1}>{selected?selected.category:"커뮤니티"}</Text>
   {selected&&<Pressable onPress={()=>setActionTarget({kind:"post",item:selected})} hitSlop={6} style={s.headerIcon} accessibilityRole="button" accessibilityLabel="더보기"><Ionicons name="ellipsis-vertical" size={20} color={isDark?"#FFFFFF":palette.ink}/></Pressable>}
  </View>
  {selected?
   <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":"height"} keyboardVerticalOffset={Platform.OS==="ios"?insets.top:0}><ScrollView ref={commentDetailScrollRef} onContentSizeChange={()=>{if(commentPhoto||keyboardVisible)requestAnimationFrame(()=>commentDetailScrollRef.current?.scrollToEnd({animated:true}));}} contentContainerStyle={s.detailContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
    <Pressable style={s.postDetail} onLongPress={()=>void copyPostBody(selected)} delayLongPress={400}>
     <Text style={s.postTitle}>{selected.title}</Text>
     <View style={s.authorRow}>{authorAvatars[selected.author_id]?<ExpoImage source={{uri:authorAvatars[selected.author_id]!}} cachePolicy="memory-disk" contentFit="cover" style={s.authorAvatar}/>:<View style={s.authorAvatarFallback}><Ionicons name="person" size={16} color={C.purple}/></View>}<View style={{flex:1,minWidth:0}}><Text style={s.authorName} numberOfLines={1}>{selected.author_name||"발레메이트 회원"}</Text><Text style={s.meta}>{timeLabel(selected.created_at)}</Text></View></View>
     {parsePostContent(selected.content).hasInlineImages?<View style={s.inlinePostBody}>{parsePostContent(selected.content).blocks.map((block,index)=>block.type==="image"&&block.photoIndex!==undefined&&selected.image_urls[block.photoIndex]?<View key={"photo-"+index} style={s.detailPhotoItem}><Pressable onPress={()=>setViewerIndex(getPostImageIndices(selected).indexOf(block.photoIndex!))} accessibilityRole="button" accessibilityLabel={"사진 "+(block.photoIndex+1)+" 크게 보기"}><Image source={{uri:selected.image_urls[block.photoIndex]}} style={s.detailPhoto} resizeMode="cover"/></Pressable>{Boolean(parsePostContent(selected.content).captions[block.photoIndex])&&<Text style={s.photoCaption}>{parsePostContent(selected.content).captions[block.photoIndex]}</Text>}</View>:<React.Fragment key={"text-"+index}>{renderLinkedText(block.value||"",s.inlinePostText)}</React.Fragment>)}</View>:<>{renderLinkedText(parsePostContent(selected.content).body,s.postBody)}{!!selected.image_urls?.length&&<View style={s.detailPhotoList}>{selected.image_urls.map((url,index)=><View key={url} style={s.detailPhotoItem}><Pressable onPress={()=>setViewerIndex(index)} accessibilityRole="button" accessibilityLabel={"사진 "+(index+1)+" 크게 보기"}><Image source={{uri:url}} style={s.detailPhoto} resizeMode="cover"/></Pressable>{Boolean(parsePostContent(selected.content).captions[index])&&<Text style={s.photoCaption}>{parsePostContent(selected.content).captions[index]}</Text>}</View>)}</View>}</>}
     <View style={s.reactionRow}>
      <Pressable onPress={()=>void toggleLike(selected)} hitSlop={6} style={s.reaction} accessibilityRole="button" accessibilityState={{selected:!!postMetrics[selected.id]?.liked}} accessibilityLabel={`좋아요 ${postMetrics[selected.id]?.likes||0}개`}><Ionicons name={postMetrics[selected.id]?.liked?"heart":"heart-outline"} size={21} color={postMetrics[selected.id]?.liked?palette.brand:palette.muted}/><Text style={[s.reactionText,postMetrics[selected.id]?.liked&&{color:palette.brand}]}>좋아요 {postMetrics[selected.id]?.likes||0}</Text></Pressable>
      <View style={s.reaction}><Ionicons name="chatbubble-outline" size={19} color={palette.muted}/><Text style={s.reactionText}>댓글 {visibleComments.length}</Text></View>
      <Pressable onPress={()=>void toggleBookmark(selected)} hitSlop={6} style={s.reaction} accessibilityRole="button" accessibilityState={{selected:bookmarkedIds.includes(selected.id)}} accessibilityLabel={bookmarkedIds.includes(selected.id)?"북마크 해제":"북마크 저장"}><Ionicons name={bookmarkedIds.includes(selected.id)?"bookmark":"bookmark-outline"} size={20} color={bookmarkedIds.includes(selected.id)?palette.brand:palette.muted}/><Text style={[s.reactionText,bookmarkedIds.includes(selected.id)&&{color:palette.brand}]}>북마크</Text></Pressable>
     </View>
    </Pressable>
    <View style={s.band}/>
    <View style={s.commentSectionHead}><Text style={s.section}>댓글 {visibleComments.length}</Text></View>
    {visibleComments.slice(0,visibleCommentCount).map(comment=><View key={comment.id} style={s.commentRow}>
     <View style={s.commentAvatar}>{authorAvatars[comment.author_id]?<ExpoImage source={{uri:authorAvatars[comment.author_id]!}} cachePolicy="memory-disk" contentFit="cover" style={s.commentAvatarImage}/>:<Text style={s.commentAvatarText}>{(comment.author_name||"발").trim().slice(0,1)}</Text>}</View>
     <View style={s.commentMain}>
      <View style={s.commentMetaRow}><Text style={s.commentAuthor}>{comment.author_name||"발레메이트 회원"}</Text><Pressable onPress={()=>setActionTarget({kind:"comment",item:comment})} hitSlop={8} accessibilityRole="button" accessibilityLabel="댓글 더보기"><Ionicons name="ellipsis-vertical" size={16} color={palette.sub}/></Pressable></View>
      {editingCommentId===comment.id?<View style={{marginTop:8,gap:8}}>{!!editCommentPhotoUri&&<View style={{flexDirection:"row",alignItems:"center",gap:10}}><Image source={{uri:editCommentPhotoUri}} style={{width:64,height:64,borderRadius:8}}/><Pressable onPress={()=>{setEditCommentPhoto(null);setEditCommentPhotoUri(null);}}><Text style={s.commentActionText}>사진 삭제</Text></Pressable></View>}<View style={{flexDirection:"row",alignItems:"center",gap:8}}><Pressable onPress={pickEditCommentPhoto} style={s.commentAttachButton}><Ionicons name="image-outline" size={20} color={C.purple}/></Pressable><Text style={{fontSize:11,color:C.muted}}>사진 변경 또는 삭제</Text></View><TextInput value={editCommentText} onChangeText={setEditCommentText} onFocus={()=>requestAnimationFrame(()=>commentDetailScrollRef.current?.scrollToEnd({animated:true}))} multiline maxLength={1000} style={[s.commentInput,{minHeight:72}]} placeholder="댓글 내용을 수정하세요"/><View style={{flexDirection:"row",justifyContent:"flex-end",gap:12}}><Pressable onPress={()=>{setEditingCommentId(null);setEditCommentText("");setEditCommentPhoto(null);setEditCommentPhotoUri(null);}}><Text style={s.commentActionText}>취소</Text></Pressable><Pressable disabled={submitting} onPress={saveCommentEdit}><Text style={[s.commentActionText,{color:C.purple,fontWeight:"700"}]}>저장</Text></Pressable></View></View>:!!comment.content&&<Text style={s.commentBody}>{comment.content}</Text>}
      {!!comment.image_urls?.length&&<ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginTop:9}}>{comment.image_urls.map((url,index)=><Image key={url+index} source={{uri:url}} style={{width:164,height:132,borderRadius:9,marginRight:8}} resizeMode="cover"/>)}</ScrollView>}
      <Text style={s.commentTime}>{timeLabel(comment.created_at)}</Text>
     </View>
    </View>)}
    {!visibleComments.length&&<Text style={s.empty}>첫 댓글을 남겨보세요.</Text>}
    {visibleCommentCount<visibleComments.length&&<Pressable onPress={()=>setVisibleCommentCount(count=>Math.min(count+5,visibleComments.length))} style={{alignItems:"center",paddingVertical:14,marginBottom:4}}><Text style={s.openLabel}>댓글 {Math.min(5,visibleComments.length-visibleCommentCount)}개 더 보기 · 남은 {visibleComments.length-visibleCommentCount}개</Text></Pressable>}
    <Text style={s.cooldownNote}>게시글과 댓글은 도배 방지를 위해 작성 간격이 30초로 제한됩니다.</Text>
   </ScrollView>
    <View style={[s.commentComposerCard,{paddingBottom:Math.max(12,insets.bottom+8)}]}>
    {commentPhoto&&<View style={s.commentPhotoPreview}><Image source={{uri:commentPhoto.uri}} style={{width:58,height:58,borderRadius:8}}/><Pressable onPress={()=>setCommentPhoto(null)} accessibilityRole="button" accessibilityLabel="첨부 사진 삭제"><Ionicons name="close-circle" size={21} color={C.muted}/></Pressable></View>}
    <View style={s.commentComposer}>
     <Pressable onPress={pickCommentPhoto} style={s.commentAttachButton} accessibilityRole="button" accessibilityLabel="댓글 사진 첨부"><Ionicons name="camera-outline" size={24} color={palette.muted}/></Pressable>
     <TextInput style={s.commentInput} value={commentText} onChangeText={setCommentText} onFocus={()=>requestAnimationFrame(()=>commentDetailScrollRef.current?.scrollToEnd({animated:true}))} placeholder={userId?"댓글을 남겨 주세요":"로그인 후 댓글을 남길 수 있어요"} placeholderTextColor={palette.sub} multiline maxLength={1000}/>
     <Pressable style={s.sendBtn} disabled={submitting||commentPhotoUploading} onPress={submitComment} hitSlop={6} accessibilityRole="button"><Text style={[s.sendText,(commentText.trim()||commentPhoto)&&!submitting?{color:palette.brand}:null]}>등록</Text></Pressable>
    </View>
   </View>
   </KeyboardAvoidingView>
   :
   <>
    <View style={s.tabs}>{categories.map(item=>{const on=item===category;return <Pressable key={item} onPress={()=>setCategory(item)} accessibilityRole="tab" accessibilityState={{selected:on}} style={s.tab}><Text style={[s.tabText,on&&s.tabTextOn]}>{item}</Text><View style={[s.tabLine,on&&{backgroundColor:isDark?"#FFFFFF":palette.ink}]}/></Pressable>;})}</View>
    {shopCount>0&&(category==="전체"||category==="발레복 추천")&&<Pressable onPress={()=>router.push("/ballet-shops")} style={s.shopEntry} accessibilityRole="button" accessibilityLabel={"발레복샵 "+shopCount+"곳 모아보기"}>
     <View style={s.shopEntryIcon}><Ionicons name="bag-handle-outline" size={22} color={isDark?palette.brandOnDark:palette.brand}/></View>
     <View style={{flex:1}}>
      <Text style={s.shopEntryTitle}>발레복샵 모아보기</Text>
      <Text style={s.shopEntrySub}>온라인샵부터 오프라인 매장까지 한눈에</Text>
     </View>
     <Ionicons name="chevron-forward" size={16} color={isDark?"#FFFFFF":palette.ink}/>
    </Pressable>}
    <View style={s.categorySortRow}>
     <Text style={s.countText}>{loading?"":"글 "+visiblePosts.length}</Text>
     <View style={s.sortWrap}>
      <Pressable accessibilityRole="button" accessibilityLabel={`정렬 기준: ${sortMode==="latest"?"최신순":sortMode==="likes"?"좋아요순":"댓글순"}`} accessibilityState={{expanded:sortMenuOpen}} onPress={()=>setSortMenuOpen(value=>!value)} style={s.sortTrigger}>
       <Text style={s.sortTriggerText}>{sortMode==="latest"?"최신순":sortMode==="likes"?"좋아요순":"댓글순"}</Text>
       <Ionicons name="chevron-down" size={14} color={palette.muted}/>
      </Pressable>
      {sortMenuOpen&&<><Pressable style={s.sortDismiss} onPress={()=>setSortMenuOpen(false)}/><View style={[s.sortMenu,isDark&&{backgroundColor:"#24212D",borderColor:"#403B4C"}]}>
       {([{key:"latest",label:"최신순"},{key:"likes",label:"좋아요순"},{key:"comments",label:"댓글순"}] as const).map(option=><Pressable key={option.key} onPress={()=>{setSortMode(option.key);setSortMenuOpen(false);}} style={s.sortOption}>
        <Ionicons name={sortMode===option.key?"checkmark":"ellipse-outline"} size={15} color={sortMode===option.key?C.purple:C.muted}/>
        <Text style={[s.sortOptionText,isDark&&{color:"#F5F3FA"},sortMode===option.key&&{color:C.purple,fontWeight:"700"}]}>{option.label}</Text>
       </Pressable>)}
      </View></>}
     </View>
    </View>
    {loading?<ActivityIndicator color={C.purple} style={{marginTop:40}}/>:
     <FlatList data={visiblePosts} keyExtractor={item=>item.id} contentContainerStyle={[s.list,{paddingBottom:navSpace+bannerHeight+12+40+20}]} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5} updateCellsBatchingPeriod={50} removeClippedSubviews={Platform.OS==="android"} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>{setRefreshing(true);loadPosts();}} tintColor={C.purple}/>} renderItem={({item})=><Pressable style={s.postRow} onPress={()=>openPost(item)} accessibilityRole="button">
      <View style={{flex:1,minWidth:0,gap:4}}>
       <Text style={s.rowCategory}>{item.category}</Text>
       <Text style={s.cardTitle} numberOfLines={1}>{item.title}</Text>
       <Text style={s.preview} numberOfLines={1}>{parsePostContent(item.content).body}</Text>
       <Text style={s.rowMeta} numberOfLines={1}>{item.author_name||"발레메이트 회원"} · {postDateLabel(item.created_at)} · 좋아요 {postMetrics[item.id]?.likes||0} · 댓글 {postMetrics[item.id]?.comments||0}</Text>
      </View>
      {!!item.image_urls?.length&&<ExpoImage source={{uri:item.image_urls[0]}} cachePolicy="memory-disk" contentFit="cover" style={s.rowThumb}/>}
     </Pressable>} ListEmptyComponent={loadError?<View><Text style={s.empty}>게시글을 불러오지 못했습니다.</Text><Pressable onPress={()=>{setLoading(true);loadPosts();}}><Text style={s.openLabel}>다시 시도</Text></Pressable></View>:<Text style={s.empty}>아직 게시글이 없습니다. 첫 추천을 남겨보세요!</Text>}/>
    }
    <Pressable onPress={openComposer} style={[s.fab,{bottom:navSpace+bannerHeight+12}]} accessibilityRole="button" accessibilityLabel="글쓰기"><Ionicons name="pencil-outline" size={16} color="#FFFFFF"/><Text style={s.fabText}>글쓰기</Text></Pressable>
    {!selected&&<AdMobBanner onHeightChange={handleBannerHeightChange} bottom={navSpace+4}/> }
   </>
  }

  <Modal visible={!!actionTarget} transparent animationType="fade" statusBarTranslucent onRequestClose={()=>setActionTarget(null)} onDismiss={flushAfterSheetClose}>
   <View style={{flex:1,justifyContent:"flex-end"}}>
    <Pressable style={StyleSheet.absoluteFill} onPress={()=>setActionTarget(null)} accessibilityRole="button" accessibilityLabel="닫기"/>
   <View style={[s.sheet,{paddingBottom:Math.max(24,insets.bottom+16)}]}>
    <View style={s.grabber}/>
    {actionTarget&&(()=>{const t=actionTarget;const mine=t.item.author_id===userId;const canManage=mine||isAdmin;const close=()=>setActionTarget(null);
     const row=(label:string,onPress:()=>void,danger=false)=><Pressable key={label} onPress={()=>{runAfterSheetClose(onPress);close();}} style={s.sheetRow} accessibilityRole="button"><Text style={[s.sheetRowText,danger&&{color:C.red}]}>{label}</Text></Pressable>;
     return <View>{t.kind==="post"?<>
      {canManage&&row("수정하기",()=>startEditPost(t.item))}
      {canManage&&row(isAdmin&&!mine?"관리자 삭제":"삭제하기",()=>void removePost(t.item),true)}
      {row("내용 복사",()=>void copyPostBody(t.item))}
      {!mine&&row("신고하기",()=>reportContent("post",t.item.id,t.item.author_id))}
      {!mine&&row("이 회원 차단하기",()=>blockUser(t.item.author_id,t.item.author_name||"해당"),true)}
     </>:<>
      {canManage&&row("수정하기",()=>startEditComment(t.item))}
      {canManage&&row(isAdmin&&!mine?"관리자 삭제":"삭제하기",()=>void removeComment(t.item),true)}
      {!mine&&row("신고하기",()=>reportContent("comment",t.item.id,t.item.author_id))}
      {!mine&&row("이 회원 차단하기",()=>blockUser(t.item.author_id,t.item.author_name||"해당"),true)}
     </>}</View>;})()}
   </View>
   </View>
  </Modal>
  <Modal visible={!!reportTarget} transparent animationType="fade" statusBarTranslucent onRequestClose={()=>setReportTarget(null)} onDismiss={flushAfterSheetClose}>
   <Pressable style={s.sheetShade} onPress={()=>setReportTarget(null)} accessibilityRole="button" accessibilityLabel="닫기"/>
   <View style={[s.sheet,{paddingBottom:Math.max(24,insets.bottom+16),gap:16}]}>
    <View style={s.grabber}/>
    <View style={{gap:4}}><Text style={s.sheetTitle}>신고하기</Text><Text style={s.sheetSub}>어떤 문제가 있나요? 하나만 골라 주세요.</Text></View>
    <View>{["스팸/광고","욕설/괴롭힘","개인정보 노출","저작권·초상권 침해","허위 정보","부적절한 콘텐츠","기타"].map(reason=>{const on=reportReason===reason;return <Pressable key={reason} onPress={()=>setReportReason(reason)} accessibilityRole="radio" accessibilityState={{checked:on}} style={s.radioRow}><View style={[s.radio,on&&s.radioOn]}>{on&&<View style={s.radioDot}/>}</View><Text style={[s.sheetRowText,on&&{fontWeight:"700"}]}>{reason.replace("/","·")}</Text></Pressable>;})}</View>
    <Pressable onPress={()=>void submitReport()} disabled={!reportReason||reportSubmitting} accessibilityRole="button" style={[s.submitBtn,{marginTop:0},(!reportReason||reportSubmitting)&&{opacity:.4}]}><Text style={s.submitText}>{reportSubmitting?"보내는 중…":"신고하기"}</Text></Pressable>
   </View>
  </Modal>
  <Modal visible={viewerIndex!==null&&!!selected?.image_urls?.length} transparent animationType="none" onRequestClose={()=>setViewerIndex(null)}>
   <GestureHandlerRootView style={{flex:1}}><View style={s.viewerRoot}>
    <View style={{paddingTop:insets.top}}><View style={s.viewerHeader}><Pressable style={s.viewerControl} onPress={()=>setViewerIndex(null)} accessibilityRole="button" accessibilityLabel="사진 보기 닫기"><Ionicons name="close" size={25} color="#FFFFFF"/></Pressable><Text style={s.viewerCounter}>{viewerIndex===null?0:viewerIndex+1} / {selected?getPostImageIndices(selected).length:0}</Text><Pressable style={s.viewerControl} onPress={()=>void saveViewerPhoto()} accessibilityRole="button" accessibilityLabel="사진 저장"><Ionicons name="download-outline" size={23} color="#FFFFFF"/></Pressable></View></View>
    {viewerIndex!==null&&selected&&getPostImageIndices(selected)[viewerIndex]!==undefined&&<ZoomablePhoto uri={selected.image_urls[getPostImageIndices(selected)[viewerIndex]]} onDismiss={()=>setViewerIndex(null)} onSwipeLeft={()=>setViewerIndex(index=>index===null?null:Math.min(getPostImageIndices(selected).length-1,index+1))} onSwipeRight={()=>setViewerIndex(index=>index===null?null:Math.max(0,index-1))}/>}
    <View style={s.viewerFooter}>
     <Pressable style={s.viewerNavButton} disabled={viewerIndex===null||viewerIndex===0} onPress={()=>setViewerIndex(index=>index===null?null:Math.max(0,index-1))}><Ionicons name="chevron-back" size={25} color={viewerIndex===0?"#777":"#FFFFFF"}/></Pressable>
     {viewerHintVisible&&<Text style={s.viewerHint}>두 손가락 확대 · 두 번 탭 · 좌우 넘김 · 아래로 닫기</Text>}
     <Pressable style={s.viewerNavButton} disabled={viewerIndex===null||viewerIndex>=(selected?getPostImageIndices(selected).length:1)-1} onPress={()=>setViewerIndex(index=>index===null?null:Math.min((selected?getPostImageIndices(selected).length:1)-1,index+1))}><Ionicons name="chevron-forward" size={25} color={viewerIndex===(selected?getPostImageIndices(selected).length:1)-1?"#777":"#FFFFFF"}/></Pressable>
    </View>
   </View></GestureHandlerRootView>
  </Modal>

  <Modal visible={termsConsentOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={()=>setTermsConsentOpen(false)}>
   <Pressable style={s.sheetShade} onPress={()=>setTermsConsentOpen(false)} accessibilityRole="button" accessibilityLabel="닫기"/>
   <View style={[s.sheet,{paddingBottom:Math.max(16,insets.bottom+8)}]}>
    <View style={s.grabber}/>
    <View style={{gap:4,marginTop:8}}><Text style={s.sheetTitle}>커뮤니티를 시작하기 전에</Text><Text style={s.sheetSub}>모두가 편하게 쓰도록 네 가지만 지켜 주세요.</Text></View>
    <View style={s.rulesCard}>{[["개인정보는 올리지 않아요","연락처·주소·얼굴이 보이는 사진은 가려 주세요."],["욕설·비방·광고는 안 돼요","학원 홍보나 판매 글도 제한돼요."],["사진과 글은 권리를 확인하고 올려요","저작권·초상권 동의를 받은 것만 올려 주세요."],["신고된 글은 숨겨질 수 있어요","운영자가 검토한 뒤 숨기거나 지워요."]].map(([head,sub],index)=><View key={index} style={s.ruleRow}><View style={s.ruleNumber}><Text style={s.ruleNumberText}>{index+1}</Text></View><View style={{flex:1,gap:2}}><Text style={s.ruleHead}>{head}</Text><Text style={s.ruleSub}>{sub}</Text></View></View>)}</View>
    <Pressable style={s.termsFullLink} onPress={()=>{setTermsConsentOpen(false);router.push("/community-policy");}} accessibilityRole="link"><Text style={s.termsFullLinkText}>커뮤니티 운영정책 전체 보기 ›</Text></Pressable>
    <Pressable style={[s.submitBtn,{marginTop:0},termsAccepting&&{opacity:.5}]} disabled={termsAccepting} onPress={acceptCommunityTerms} accessibilityRole="button"><Text style={s.submitText}>{termsAccepting?"저장 중…":termsReturnTo==="comment"?"동의하고 댓글 등록":termsReturnTo==="post"?"동의하고 글쓰기":"동의하고 시작하기"}</Text></Pressable>
    <Pressable style={s.legacyLink} onPress={()=>setTermsConsentOpen(false)} accessibilityRole="button"><Text style={s.legacyLinkText}>동의하지 않음</Text></Pressable>
   </View>
  </Modal>

  <Modal visible={!!editingPost} transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={()=>{Keyboard.dismiss();setEditingPost(null);}}>
    <KeyboardAvoidingView style={{flex:1,backgroundColor:isDark?"#17151D":palette.bg,paddingTop:insets.top+10,paddingBottom:Math.max(insets.bottom,16),paddingHorizontal:14}} behavior={Platform.OS==="ios"?"padding":"height"} keyboardVerticalOffset={0}>
     <View style={{flex:1,minHeight:0,width:"100%",backgroundColor:isDark?"#24212B":"#FFFFFF",borderRadius:20,paddingHorizontal:16,paddingTop:12,paddingBottom:8,borderWidth:1,borderColor:isDark?"#40394B":C.line}}>
      <View style={[s.composerHeader,{minHeight:52,marginBottom:4}]}>
       <Pressable onPress={()=>{Keyboard.dismiss();setEditingPost(null);}} style={[s.composerClose,{width:44,height:44,borderRadius:12,backgroundColor:isDark?"#332D3D":"#F4F1F8"}]} accessibilityRole="button" accessibilityLabel="게시글 수정 닫기"><Text style={s.close}>×</Text></Pressable>
       <Text style={[s.modalTitle,{color:isDark?"#F3EFFA":C.ink,fontSize:18}]} numberOfLines={1}>게시글 수정</Text>
       <Pressable style={[s.composerSubmit,{minWidth:68,minHeight:44,opacity:submitting?0.5:1}]} disabled={submitting} onPress={savePostEdit}><Text style={s.composerSubmitText}>{submitting?"저장 중…":"저장"}</Text></Pressable>
      </View>
      <ScrollView style={{flex:1,minHeight:0}} contentContainerStyle={{paddingTop:8,paddingBottom:28}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator>
       <Text style={[s.label,{marginTop:8,color:isDark?"#F3EFFA":C.ink}]}>게시판 선택</Text>
       <View style={s.categoryChoices}>{(["학원 추천","발레복 추천","자유"] as const).map(item=><Pressable key={item} onPress={()=>setEditPostCategory(item)} style={[s.filter,editPostCategory===item&&{backgroundColor:C.purple,borderColor:C.purple}]}><Text style={[s.filterText,editPostCategory===item&&{color:"#FFFFFF",fontWeight:"700"}]}>{item}</Text></Pressable>)}</View>
       <Text style={[s.label,{color:isDark?"#F3EFFA":C.ink}]}>제목</Text>
       <TextInput value={editPostTitle} onChangeText={setEditPostTitle} maxLength={80} placeholder="제목을 입력해 주세요" placeholderTextColor={isDark?"#A9A2B5":"#9691A0"} style={[s.titleInput,{backgroundColor:isDark?"#1D1B24":"#FFFFFF",color:isDark?"#F3EFFA":C.ink,borderColor:isDark?"#51485E":C.line}]}/>
       <Text style={[s.label,{color:isDark?"#F3EFFA":C.ink}]}>내용</Text>
       <TextInput value={editPostBody} onChangeText={setEditPostBody} multiline maxLength={5000} textAlignVertical="top" placeholder="게시글 내용을 입력해 주세요" placeholderTextColor={isDark?"#A9A2B5":"#9691A0"} style={[s.bodyInput,{minHeight:180,maxHeight:280,backgroundColor:isDark?"#1D1B24":"#FFFFFF",color:isDark?"#F3EFFA":C.ink,borderColor:isDark?"#51485E":C.line}]}/>
       <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:20,marginBottom:10}}>
        <Text style={{fontSize:13,fontWeight:"700",color:isDark?"#F3EFFA":C.ink}}>첨부 사진</Text>
        <Text style={{fontSize:11,fontWeight:"700",color:isDark?"#C9B8E8":C.muted}}>{editPostPhotos.length}/4장</Text>
       </View>
       <View style={{gap:12}}>
        {editPostPhotos.map((photo,index)=><View key={photo.existingUrl||photo.uri+"-"+index} style={{padding:10,borderWidth:1,borderColor:isDark?"#51485E":C.line,borderRadius:13,backgroundColor:isDark?"#1D1B24":palette.bg}}>
         <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:9}}>
          <Text style={{fontSize:12,fontWeight:"700",color:isDark?"#E6D9FF":C.purple}}>사진 {index+1}</Text>
          <View style={{flexDirection:"row",gap:7}}>
           <Pressable onPress={()=>pickEditPostPhotos(index)} disabled={submitting} style={{minHeight:36,paddingHorizontal:12,borderRadius:9,backgroundColor:isDark?"#352A48":C.pale,alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:11,fontWeight:"700",color:isDark?"#E6D9FF":C.purple}}>교체</Text></Pressable>
           <Pressable onPress={()=>setEditPostPhotos(current=>current.filter((_,i)=>i!==index))} disabled={submitting} style={{minHeight:36,paddingHorizontal:12,borderRadius:9,backgroundColor:isDark?"#482A30":"#FFF0F0",alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:11,fontWeight:"700",color:C.red}}>삭제</Text></Pressable>
          </View>
         </View>
         <Image source={{uri:photo.uri}} style={{width:"100%",height:170,borderRadius:9,backgroundColor:isDark?"#302B38":"#EEEAF4"}} resizeMode="cover"/>
        </View>)}
        {editPostPhotos.length<4&&<Pressable onPress={()=>pickEditPostPhotos()} disabled={submitting} style={[s.addPhotoButton,{alignSelf:"stretch",minHeight:50,marginTop:2,borderColor:isDark?"#B99AFF":C.purple,backgroundColor:isDark?"#292333":"#F8F5FF"}]}><Ionicons name="images-outline" size={18} color={isDark?"#D8C6FF":C.purple}/><Text style={[s.addPhotoText,{fontSize:12,color:isDark?"#D8C6FF":C.purple}]}>사진 추가</Text></Pressable>}
       </View>
       <Text style={[s.editorHint,{color:isDark?"#B9B1C5":C.muted,marginTop:12}]}>사진은 최대 4장까지 추가·교체·삭제할 수 있습니다. 저장하면 게시글에 반영됩니다.</Text>
      </ScrollView>
     </View>
    </KeyboardAvoidingView>
   </Modal>
  
<Modal visible={composer} animationType="slide" statusBarTranslucent onRequestClose={closeComposer}>
   <KeyboardAvoidingView style={{flex:1,backgroundColor:palette.surface}} behavior={Platform.OS==="ios"?"padding":"height"} keyboardVerticalOffset={0}>
    <View style={{flex:1,paddingTop:insets.top,paddingBottom:Math.max(12,insets.bottom)}}>
     <View style={s.composerHeader}><Pressable onPress={closeComposer} accessibilityRole="button" accessibilityLabel="글쓰기 닫기" style={s.composerClose}><Ionicons name="chevron-back" size={24} color={isDark?"#FFFFFF":palette.ink}/></Pressable><Text style={s.composerTitle}>글쓰기</Text><Pressable style={[s.composerSubmit,submitting&&{opacity:.5}]} disabled={submitting} onPress={submitPost} accessibilityRole="button" accessibilityLabel="게시글 등록"><Text style={s.composerSubmitText}>{submitting?"등록 중…":"등록"}</Text></Pressable></View>
     <ScrollView style={{flex:1}} contentContainerStyle={{paddingHorizontal:16,paddingBottom:24}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
     <Text style={s.composerLabel}>게시판</Text>
     <View style={s.categoryChoices}>{(["학원 추천","발레복 추천","자유"] as const).map(item=><Pressable key={item} onPress={()=>{setNewCategory(item);setFinalConfirmed(false);}} style={[s.filter,newCategory===item&&s.choiceOn]} accessibilityRole="radio" accessibilityState={{checked:newCategory===item}}><Text style={[s.filterText,newCategory===item&&s.choiceOnText]}>{item}</Text></Pressable>)}</View>
     <View style={s.inputWithClear}><TextInput style={[s.composerTitleInput,{flex:1}]} placeholderTextColor={palette.stroke} value={title} onChangeText={value=>{setTitle(value);setFinalConfirmed(false);}} placeholder={newCategory==="학원 추천"?"예: 강서구 성인 초급 발레 학원 추천":newCategory==="발레복 추천"?"예: 성인 발레복 사이즈와 착용감 추천":"예: 발레를 시작하며 궁금한 점"} maxLength={80} returnKeyType="next"/>{!!title&&<Pressable style={s.clearField} onPress={()=>{setTitle("");setFinalConfirmed(false);}} accessibilityRole="button" accessibilityLabel="제목 전체 삭제"><Ionicons name="close-circle" size={19} color={C.muted}/></Pressable>}</View>
     <Text style={s.charCount}>제목·내용 2자 이상 · 제목 {title.length}/80 · 내용 {body.length}/5,000</Text>
     <View style={s.inlineEditor}>
      {editorBlocks.map((block,index)=>block.type==="text"?<View key={block.id} style={s.editorTextBlock}><TextInput style={s.editorTextInput} autoFocus={block.id===focusEditorBlockId} value={block.value||""} onFocus={()=>{activeEditorBlockId.current=block.id;setFocusEditorBlockId(null);}} onSelectionChange={({nativeEvent})=>{editorSelection.current={blockId:block.id,start:nativeEvent.selection.start,end:nativeEvent.selection.end};}} onChangeText={value=>updateEditorText(block.id,value)} placeholder={index===0?(newCategory==="학원 추천"?"지역, 수업 수준, 수업 시간, 가격, 시설 경험을 적어주세요.":newCategory==="발레복 추천"?"제품명, 사이즈, 착용감, 가격, 구매처를 적어주세요.":"경험과 의견을 구체적으로 나눠주세요."):"사진 다음 내용을 이어서 작성하세요."} multiline textAlignVertical="top" maxLength={5000}/></View>:<View key={block.id} style={s.inlineEditorPhoto}>
       <View style={s.inlineEditorPhotoHead}><Text style={s.inlinePhotoLabel}>본문 사진 {Number(block.photoIndex)+1}</Text><Pressable style={s.inlineRemoveButton} onPress={()=>removeComposerPhoto(block.photoIndex||0)} accessibilityRole="button" accessibilityLabel="본문 사진 삭제"><Ionicons name="trash-outline" size={17} color={C.red}/><Text style={s.inlineRemoveText}>삭제</Text></Pressable></View>
       {selectedPhotos[block.photoIndex||0]&&<Image source={{uri:selectedPhotos[block.photoIndex||0].uri}} style={s.inlineEditorImage} resizeMode="cover"/>}
       <TextInput style={s.captionInput} value={photoCaptions[block.photoIndex||0]||""} onChangeText={value=>{const photoIndex=block.photoIndex||0;setPhotoCaptions(current=>current.map((caption,i)=>i===photoIndex?value:caption));setFinalConfirmed(false);}} placeholder="이 사진에 대한 설명을 입력하세요" maxLength={200}/>
      </View>)}
     </View>
     <View style={s.photoPickerRow}>{limitedPhotoAccess&&<Pressable style={s.limitedAccessBanner} onPress={()=>pickPhotos("library")}><Ionicons name="information-circle-outline" size={16} color={C.purple}/><Text style={s.limitedAccessText}>선택된 사진만 접근할 수 있어요. 더 많은 사진을 추가하려면 눌러주세요.</Text></Pressable>}<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.photoThumbStrip}><Pressable style={[s.photoAddTile,selectedPhotos.length>=4&&{opacity:.4}]} disabled={selectedPhotos.length>=4} onPress={()=>Alert.alert("사진 추가",undefined,[{text:"촬영",onPress:()=>pickPhotos("camera")},{text:"갤러리",onPress:()=>pickPhotos("library")},{text:"취소",style:"cancel"}])} accessibilityRole="button" accessibilityLabel={"사진 추가, "+selectedPhotos.length+"/4장"}><Ionicons name="camera-outline" size={24} color={palette.muted}/><Text style={s.photoAddCount}>{selectedPhotos.length}/4</Text></Pressable>{selectedPhotos.map((photo,index)=><GestureDetector key={photo.assetId||photo.uri+"-"+index} gesture={Gesture.Pan().activateAfterLongPress(250).onEnd(event=>{const steps=Math.round(event.translationX/85);if(steps!==0)runOnJS(moveComposerPhoto)(index,Math.max(0,Math.min(selectedPhotos.length-1,index+steps)));})}><View style={s.photoThumbItem}><Pressable onPress={()=>setComposerPhotoPreview(index)} accessibilityRole="button" accessibilityLabel={"사진 "+(index+1)+" 미리보기"}><Image source={{uri:photo.uri}} style={s.photoThumbImage}/></Pressable>{index===0&&<View style={s.representativeBadge}><Text style={s.representativeText}>대표</Text></View>}<Pressable style={s.thumbRemove} onPress={()=>removeComposerPhoto(index)} accessibilityRole="button" accessibilityLabel={"사진 "+(index+1)+" 삭제"}><Ionicons name="close" size={15} color="#FFFFFF"/></Pressable>{photoUploadStatus[photo.assetId||photo.uri]?.state==="uploading"&&<View style={s.photoUploadOverlay}><Text style={s.photoUploadPercent}>{photoUploadStatus[photo.assetId||photo.uri].percent}%</Text></View>}{photoUploadStatus[photo.assetId||photo.uri]?.state==="failed"&&<Pressable style={s.photoRetryOverlay} onPress={()=>retryPhotoUpload(index)} accessibilityRole="button" accessibilityLabel={"사진 "+(index+1)+" 업로드 재시도"}><Ionicons name="refresh-circle" size={27} color="#FFFFFF"/><Text style={s.photoRetryText}>재시도</Text></Pressable>}{photoUploadStatus[photo.assetId||photo.uri]?.state==="done"&&<View style={s.photoDoneMark}><Ionicons name="checkmark-circle" size={19} color="#FFFFFF"/></View>}<View style={s.editBadge} pointerEvents="none"><Text style={s.editBadgeText}>편집</Text></View><View style={s.thumbOrder}><Pressable style={s.thumbOrderButton} disabled={index===0} onPress={()=>moveComposerPhoto(index,index-1)} accessibilityLabel="사진 앞으로 이동"><Ionicons name="chevron-back" size={15} color={index===0?"#B8B3C2":C.purple}/></Pressable><Pressable style={s.thumbOrderButton} disabled={index===selectedPhotos.length-1} onPress={()=>moveComposerPhoto(index,index+1)} accessibilityLabel="사진 뒤로 이동"><Ionicons name="chevron-forward" size={15} color={index===selectedPhotos.length-1?"#B8B3C2":C.purple}/></Pressable></View></View></GestureDetector>)}</ScrollView><Text style={s.editorHint}>사진을 누르면 모자이크·자르기를 할 수 있어요. 길게 눌러 끌거나 화살표로 순서를 바꿔요.{"\n"}사진은 본문 커서 위치에 들어가요. 얼굴·연락처가 보이면 가려 주세요.</Text></View>
     {(containsSensitiveInfo(title+" "+body+" "+photoCaptions.join(" "))||containsPromotion(title+" "+body+" "+photoCaptions.join(" "))||containsAbuse(title+" "+body+" "+photoCaptions.join(" ")))&&<View style={s.inlineWarning}><Text style={s.inlineWarningTitle}>게시 전 한 번 더 확인해 주세요</Text>{containsSensitiveInfo(title+" "+body+" "+photoCaptions.join(" "))&&<Text style={s.inlineWarningText}>전화번호나 이메일처럼 보이는 정보가 있어요. 본인과 타인의 개인정보가 포함되지 않았는지 확인해 주세요.</Text>}{containsPromotion(title+" "+body+" "+photoCaptions.join(" "))&&<Text style={s.inlineWarningText}>광고·홍보성 표현이나 외부 링크가 감지됐어요. 정보 공유 목적의 글인지 운영정책을 확인해 주세요.</Text>}{containsAbuse(title+" "+body+" "+photoCaptions.join(" "))&&<Text style={s.inlineWarningText}>공격적인 표현이 포함된 것 같아요. 서로 존중하는 표현으로 다듬어 주세요.</Text>}</View>}
     <Pressable style={s.finalCheck} onPress={()=>setFinalConfirmed(value=>!value)} accessibilityRole="checkbox" accessibilityState={{checked:finalConfirmed}}><View style={[s.checkBox,finalConfirmed&&s.checkBoxActive]}>{finalConfirmed&&<Ionicons name="checkmark" size={14} color="#FFFFFF"/>}</View><Text style={s.finalCheckText}>개인정보와 저작권·초상권을 확인했고, 커뮤니티 운영정책을 지키는 글임을 확인합니다.</Text></Pressable>
     <Text style={s.cooldownNote}>등록 후 30초 동안 댓글을 포함한 새 작성이 제한됩니다.</Text>
     </ScrollView>
     {composerPhotoPreview!==null&&<View style={s.composerPhotoPreview}><Pressable style={s.previewClose} onPress={()=>setComposerPhotoPreview(null)} accessibilityRole="button" accessibilityLabel="사진 미리보기 닫기"><Ionicons name="close" size={25} color="#FFFFFF"/></Pressable>{selectedPhotos[composerPhotoPreview]&&<Image source={{uri:selectedPhotos[composerPhotoPreview].uri}} style={s.composerPreviewImage} resizeMode="contain"/>}<View style={s.previewEditActions}><Pressable style={s.previewEditButton} disabled={editingPhoto} onPress={()=>editComposerPhoto(composerPhotoPreview,"crop")}><Ionicons name="crop-outline" size={19} color="#FFFFFF"/><Text style={s.previewEditText}>정사각 자르기</Text></Pressable><Pressable style={s.previewEditButton} disabled={editingPhoto} onPress={()=>editComposerPhoto(composerPhotoPreview,"rotate")}><Ionicons name="refresh-outline" size={19} color="#FFFFFF"/><Text style={s.previewEditText}>90° 회전</Text></Pressable><Pressable style={s.previewEditButton} disabled={editingPhoto} onPress={()=>Alert.alert("전체 모자이크","사진 전체가 강하게 픽셀 처리됩니다. 일부 영역만 가리는 기능은 아직 지원하지 않습니다.",[{text:"취소",style:"cancel"},{text:"적용",onPress:()=>editComposerPhoto(composerPhotoPreview,"mosaic")}])}><Ionicons name="grid-outline" size={19} color="#FFFFFF"/><Text style={s.previewEditText}>전체 모자이크</Text></Pressable>{editingPhoto&&<ActivityIndicator color="#FFFFFF"/>}</View><View style={s.previewNav}><Pressable style={s.previewNavButton} disabled={composerPhotoPreview===0} onPress={()=>setComposerPhotoPreview(index=>index===null?null:Math.max(0,index-1))}><Ionicons name="chevron-back" size={25} color="#FFFFFF"/></Pressable><Text style={s.previewCounter}>{composerPhotoPreview+1}/{selectedPhotos.length}</Text><Pressable style={s.previewNavButton} disabled={composerPhotoPreview===selectedPhotos.length-1} onPress={()=>setComposerPhotoPreview(index=>index===null?null:Math.min(selectedPhotos.length-1,index+1))}><Ionicons name="chevron-forward" size={25} color="#FFFFFF"/></Pressable></View></View>}{keyboardVisible&&<View style={s.keyboardPhotoToolbar}><Text style={s.keyboardToolbarLabel}>사진 첨부</Text><Pressable style={s.keyboardToolbarButton} onPress={()=>pickPhotos("camera")} accessibilityRole="button" accessibilityLabel="카메라 열기"><Ionicons name="camera-outline" size={20} color={C.purple}/></Pressable><Pressable style={s.keyboardToolbarButton} onPress={()=>pickPhotos("library")} accessibilityRole="button" accessibilityLabel="갤러리 열기"><Ionicons name="image-outline" size={20} color={C.purple}/><Text style={s.keyboardToolbarCount}>{selectedPhotos.length}/4</Text></Pressable></View>}
     {submitting&&uploadProgress.total>0&&<View style={s.uploadProgress}><ActivityIndicator size="small" color={C.purple}/><Text style={s.uploadProgressText}>사진 업로드 {uploadProgress.completed}/{uploadProgress.total}</Text></View>}
    </View>
   </KeyboardAvoidingView>
  </Modal>
 </SafeAreaView>;
}

const createSBase = (dark:boolean) => StyleSheet.create(themeStyles({postPhotos:{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:10},detailPhotoList:{gap:14,marginTop:16},detailPhotoItem:{width:"100%"},detailPhoto:{width:"100%",height:230,borderRadius:12,backgroundColor:"#EEEAF4"},photoCaption:{fontSize:13,lineHeight:19,color:C.muted,marginTop:7},photoPickerHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},photoActionRow:{flexDirection:"row",gap:7},photoThumbStrip:{gap:9,paddingVertical:9},composerPhotoPreview:{position:"absolute",left:0,right:0,top:0,bottom:0,zIndex:30,backgroundColor:"rgba(8,7,11,0.97)",alignItems:"center",justifyContent:"center",padding:12},previewClose:{position:"absolute",top:8,right:8,zIndex:2,width:48,height:48,alignItems:"center",justifyContent:"center"},composerPreviewImage:{width:"100%",height:"82%"},previewNav:{width:"100%",height:56,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},previewNavButton:{width:48,height:48,alignItems:"center",justifyContent:"center"},previewCounter:{fontSize:13,color:"#FFFFFF",fontWeight:"700"},photoThumbItem:{width:76,height:96,position:"relative"},photoUploadOverlay:{position:"absolute",left:0,top:0,width:76,height:76,borderRadius:10,backgroundColor:"rgba(20,16,30,0.65)",alignItems:"center",justifyContent:"center"},photoUploadPercent:{fontSize:13,fontWeight:"700",color:"#FFFFFF"},photoRetryOverlay:{position:"absolute",left:0,top:0,width:76,height:76,borderRadius:10,backgroundColor:"rgba(170,35,45,0.88)",alignItems:"center",justifyContent:"center"},photoRetryText:{fontSize:10,color:"#FFFFFF",fontWeight:"700"},photoDoneMark:{position:"absolute",right:3,bottom:23,width:23,height:23,borderRadius:12,backgroundColor:C.green,alignItems:"center",justifyContent:"center"},previewEditActions:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:12,marginTop:8},previewEditButton:{minHeight:44,paddingHorizontal:12,borderRadius:10,backgroundColor:"rgba(255,255,255,0.16)",flexDirection:"row",alignItems:"center",gap:6},previewEditText:{fontSize:11,color:"#FFFFFF",fontWeight:"700"},photoThumbImage:{width:76,height:76,borderRadius:10,backgroundColor:"#EEEAF4"},representativeBadge:{position:"absolute",top:4,left:4,backgroundColor:C.purple,borderRadius:5,paddingHorizontal:5,paddingVertical:2},representativeText:{fontSize:9,fontWeight:"700",color:"#FFFFFF"},thumbRemove:{position:"absolute",top:-5,right:-5,width:28,height:28,borderRadius:14,backgroundColor:C.red,alignItems:"center",justifyContent:"center",borderWidth:2,borderColor:"#FFFFFF"},thumbOrder:{height:26,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:7},thumbOrderButton:{width:30,height:26,alignItems:"center",justifyContent:"center"},limitedAccessBanner:{marginTop:8,padding:9,borderRadius:9,backgroundColor:C.pale,flexDirection:"row",alignItems:"center",gap:7},limitedAccessText:{flex:1,fontSize:10,lineHeight:15,color:C.purple},keyboardPhotoToolbar:{minHeight:48,borderTopWidth:1,borderColor:C.line,backgroundColor:"#FFFFFF",flexDirection:"row",alignItems:"center",justifyContent:"flex-end",paddingHorizontal:12,gap:12},keyboardToolbarLabel:{fontSize:11,color:C.muted,marginRight:"auto"},keyboardToolbarButton:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center",flexDirection:"row",gap:3},keyboardToolbarCount:{fontSize:10,fontWeight:"700",color:C.purple},uploadProgress:{minHeight:40,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,borderTopWidth:1,borderColor:C.line},uploadProgressText:{fontSize:11,color:C.purple,fontWeight:"700"},photoEditorItem:{width:104,gap:6},addPhotoButton:{minHeight:44,minWidth:104,paddingHorizontal:12,borderRadius:10,borderWidth:1,borderColor:C.purple,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:3},addPhotoText:{fontSize:11,fontWeight:"700",color:C.purple},captionInput:{height:42,borderWidth:1,borderColor:C.line,borderRadius:8,paddingHorizontal:8,fontSize:11,color:C.ink},viewerRoot:{flex:1,backgroundColor:"#08070B",justifyContent:"space-between"},viewerHeader:{height:58,paddingHorizontal:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},viewerControl:{width:44,height:44,alignItems:"center",justifyContent:"center"},viewerCounter:{fontSize:13,fontWeight:"700",color:"#FFFFFF"},viewerImage:{width:"100%",height:"100%"},viewerFooter:{minHeight:64,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},viewerNavButton:{width:48,height:48,alignItems:"center",justifyContent:"center"},viewerHint:{fontSize:11,color:"#C7C2CE"},listPhoto:{width:88,height:68,borderRadius:8,backgroundColor:"#EEEAF4"},photoPickerRow:{marginTop:10},photoSlots:{gap:9},photoPickerText:{fontSize:12,fontWeight:"700",color:C.purple},photoSlotList:{flexDirection:"row",flexWrap:"wrap",gap:8},photoSlot:{width:76,height:76,position:"relative"},photoSlotEmpty:{flex:1,borderWidth:1,borderStyle:"dashed",borderColor:C.purple,borderRadius:9,backgroundColor:C.pale,alignItems:"center",justifyContent:"center"},photoSlotImage:{width:76,height:76,borderRadius:9,backgroundColor:"#EEEAF4"},photoRemove:{position:"absolute",right:-10,top:-10,width:40,height:40,borderRadius:20,backgroundColor:C.red,alignItems:"center",justifyContent:"center",zIndex:1},photoRemoveText:{fontSize:17,color:"#fff",fontWeight:"700",lineHeight:20},
 safe:{flex:1,backgroundColor:C.bg},header:{minHeight:56,paddingVertical:7,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6,borderBottomWidth:1,borderColor:C.line},
 back:{color:C.muted,fontWeight:"700",fontSize:12,width:52},writerGuide:{backgroundColor:C.pale,borderRadius:13,padding:13,marginHorizontal:14,marginTop:8},writerGuideTitle:{fontSize:12,fontWeight:"700",color:C.purple},writerGuideText:{fontSize:11,lineHeight:17,color:C.muted,marginTop:5},writerGuideLink:{fontSize:11,fontWeight:"700",color:C.purple,marginTop:7},inlineWarning:{marginTop:12,padding:12,borderRadius:11,backgroundColor:"#FFF4E5",borderWidth:1,borderColor:"#F1D4A8"},inlineWarningTitle:{fontSize:12,fontWeight:"700",color:"#8A4B08",marginBottom:5},inlineWarningText:{fontSize:11,lineHeight:17,color:"#80551E",marginTop:3},finalCheck:{flexDirection:"row",alignItems:"flex-start",gap:9,marginTop:14,padding:12,borderRadius:11,borderWidth:1,borderColor:C.line,backgroundColor:C.pale},checkBox:{width:20,height:20,borderRadius:5,borderWidth:1.5,borderColor:C.purple,alignItems:"center",justifyContent:"center",backgroundColor:"#FFFFFF"},checkBoxActive:{backgroundColor:C.purple},finalCheckText:{flex:1,fontSize:11,lineHeight:17,color:C.ink},heading:{fontSize:16,fontWeight:"700",color:C.ink,flexShrink:1,textAlign:"center"},writeBtn:{backgroundColor:C.purple,borderRadius:10,paddingHorizontal:9,paddingVertical:8},writeText:{color:"#fff",fontSize:11,fontWeight:"700"},menuBtn:{borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:9,paddingVertical:7,marginLeft:5},menuText:{color:C.ink,fontSize:17,fontWeight:"700"},
 intro:{color:C.muted,fontSize:12,paddingHorizontal:18,paddingTop:16},categorySortRow:{height:52,minHeight:52,flexDirection:"row",alignItems:"center",paddingHorizontal:8,paddingBottom:5,gap:3,zIndex:20},categorySortScroll:{flex:1,minWidth:0,flexGrow:1,flexShrink:1},sortWrap:{position:"relative",zIndex:30,flexShrink:0},sortTrigger:{minHeight:38,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:3,paddingHorizontal:8,borderRadius:9,borderWidth:1,borderColor:C.line,backgroundColor:"#FFFFFF"},sortTriggerText:{fontSize:11,color:C.muted,fontWeight:"700"},sortDismiss:{position:"absolute",top:-500,bottom:-1200,left:-500,right:-500,zIndex:1},sortMenu:{position:"absolute",top:40,right:0,width:124,paddingVertical:5,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:C.line,borderRadius:11,elevation:8,shadowColor:"#000000",shadowOpacity:0.14,shadowRadius:12,shadowOffset:{width:0,height:4},zIndex:2},sortOption:{minHeight:38,flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:11},sortOptionText:{fontSize:12,color:C.ink,fontWeight:"700"},filterScroll:{flexGrow:0,flexShrink:0},filters:{paddingHorizontal:8,paddingVertical:9,gap:5,alignItems:"center"},filter:{paddingHorizontal:10,paddingVertical:7,minHeight:34,flexShrink:0,alignItems:"center",justifyContent:"center",borderRadius:18,borderWidth:1,borderColor:C.line,backgroundColor:"#fff"},filterActive:{backgroundColor:C.pale,borderColor:C.purple},filterText:{fontSize:12,color:C.muted,fontWeight:"700"},filterTextActive:{color:C.purple},
 list:{padding:12,paddingBottom:24},authorIdentity:{flexDirection:"row",alignItems:"center",gap:7},authorAvatar:{width:24,height:24,borderRadius:12,backgroundColor:C.pale},authorAvatarFallback:{width:24,height:24,borderRadius:12,backgroundColor:C.pale,alignItems:"center",justifyContent:"center"},feedAuthorAvatar:{width:24,height:24,borderRadius:12,backgroundColor:C.pale},feedAuthorAvatarFallback:{width:24,height:24,borderRadius:12,backgroundColor:C.pale,alignItems:"center",justifyContent:"center"},postCard:{backgroundColor:"#fff",padding:13,borderRadius:16,borderWidth:1,borderColor:C.line,marginBottom:10},postTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},categoryBadge:{backgroundColor:C.pale,borderRadius:8,paddingHorizontal:9,paddingVertical:5,alignSelf:"flex-start"},categoryText:{fontSize:10,color:C.purple,fontWeight:"700"},meta:{fontSize:10,color:C.muted},cardTitle:{fontSize:16,fontWeight:"700",color:C.ink,marginTop:11},preview:{fontSize:12,color:palette.muted,lineHeight:18,marginTop:6},cardFoot:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:13},cardMetric:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4,minHeight:24},author:{fontSize:11,color:C.muted,fontWeight:"700"},openLabel:{fontSize:11,color:C.purple,fontWeight:"700"},empty:{textAlign:"center",color:C.muted,padding:28,fontSize:13},
 detailContent:{padding:14,paddingBottom:24},postDetail:{backgroundColor:"#fff",borderRadius:17,borderWidth:1,borderColor:C.line,padding:16},postTitle:{fontSize:20,fontWeight:"700",color:C.ink,marginTop:12},postBody:{fontSize:14,color:"#4E4A5C",lineHeight:23,marginTop:20},deleteText:{fontSize:11,color:C.red,fontWeight:"700",marginTop:14},moderationActions:{flexDirection:"row",alignItems:"center",gap:16,marginTop:14},section:{fontSize:15,fontWeight:"700",color:C.ink,marginTop:22,marginBottom:10},commentSectionHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:18,marginBottom:6},commentSortLabel:{fontSize:10,color:C.muted,fontWeight:"700"},commentRow:{flexDirection:"row",alignItems:"flex-start",gap:10,paddingVertical:13,borderBottomWidth:1,borderBottomColor:C.line},commentAvatar:{width:24,height:24,borderRadius:12,backgroundColor:C.pale,alignItems:"center",justifyContent:"center",overflow:"hidden"},commentAvatarImage:{width:24,height:24,borderRadius:12},commentAvatarText:{fontSize:13,color:C.purple,fontWeight:"700"},commentMain:{flex:1,minWidth:0},commentMetaRow:{flexDirection:"row",alignItems:"center",gap:8},commentAuthor:{fontSize:12,color:C.ink,fontWeight:"700"},commentTime:{fontSize:10,color:C.muted},commentBody:{fontSize:13,color:"#555164",lineHeight:21,marginTop:7},commentActionRow:{flexDirection:"row",justifyContent:"flex-end",gap:16,marginTop:9},commentActionText:{fontSize:10,color:C.muted,fontWeight:"700"},commentComposerCard:{marginTop:14,padding:10,borderRadius:13,borderWidth:1,borderColor:C.line,backgroundColor:dark?"#24212D":"#F8F7FA"},commentPhotoPreview:{flexDirection:"row",alignItems:"center",gap:8,marginBottom:9},commentAttachButton:{width:38,height:42,alignItems:"center",justifyContent:"center"},
 commentComposer:{flexDirection:"row",alignItems:"flex-end",gap:6},commentInput:{flex:1,minHeight:44,maxHeight:110,backgroundColor:dark?"#1D1B24":"#FFFFFF",borderRadius:10,borderWidth:1,borderColor:C.line,padding:11,fontSize:13,color:C.ink},sendBtn:{backgroundColor:C.purple,paddingHorizontal:15,paddingVertical:13,borderRadius:11},sendText:{color:"#fff",fontWeight:"700",fontSize:12},cooldownNote:{fontSize:10,color:C.muted,lineHeight:16,marginTop:10},rulesContent:{paddingBottom:6},rulesIntro:{fontSize:13,color:"#4E4A5C",lineHeight:21,marginBottom:14},ruleRow:{flexDirection:"row",alignItems:"flex-start",gap:10,marginBottom:13},ruleNumber:{width:22,height:22,borderRadius:11,backgroundColor:C.pale,color:C.purple,fontSize:11,fontWeight:"700",textAlign:"center",textAlignVertical:"center",overflow:"hidden",paddingTop:3},ruleText:{flex:1,minWidth:0,fontSize:13,color:"#4E4A5C",lineHeight:21,flexShrink:1},termsFullLink:{paddingVertical:12,alignItems:"center"},legacyLink:{alignItems:"center",paddingVertical:8},legacyLinkText:{fontSize:12,fontWeight:"700",color:C.purple},
 shade:{flex:1,backgroundColor:"rgba(20,16,32,0.55)",justifyContent:"flex-end"},modal:{backgroundColor:"#fff",borderTopLeftRadius:22,borderTopRightRadius:22,padding:16,paddingBottom:20,maxHeight:"92%"},modalHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},composerHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",minHeight:44,gap:10},composerClose:{width:36,height:36,alignItems:"center",justifyContent:"center"},composerSubmit:{minWidth:64,minHeight:44,paddingHorizontal:16,borderRadius:10,backgroundColor:C.purple,alignItems:"center",justifyContent:"center"},composerSubmitText:{fontSize:13,fontWeight:"700",color:"#FFFFFF"},modalTitle:{fontSize:18,fontWeight:"700",color:C.ink,flex:1,textAlign:"center"},close:{fontSize:25,color:C.muted},inputWithClear:{position:"relative",flexDirection:"row",alignItems:"center"},bodyInputWrap:{position:"relative",minHeight:140,maxHeight:220},inlineEditor:{gap:10},editorTextBlock:{minHeight:110,borderWidth:1,borderColor:C.line,borderRadius:11,backgroundColor:"#FFFFFF",padding:11},editorTextInput:{minHeight:88,fontSize:13,lineHeight:21,color:C.ink,padding:0},inlineEditorPhoto:{borderWidth:1,borderColor:C.line,borderRadius:12,padding:10,gap:9,backgroundColor:"#FFFFFF"},inlineEditorPhotoHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},inlinePhotoLabel:{fontSize:11,fontWeight:"700",color:C.purple},inlineRemoveButton:{minWidth:64,minHeight:44,paddingHorizontal:10,borderRadius:8,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4},inlineRemoveText:{fontSize:11,fontWeight:"700",color:C.red},inlineEditorImage:{width:"100%",height:170,borderRadius:9,backgroundColor:"#EEEAF4"},editorHint:{fontSize:11,lineHeight:16,color:C.muted,marginTop:7},inlinePostBody:{gap:12},inlinePostText:{fontSize:14,color:"#4E4A5C",lineHeight:23,marginTop:0},clearField:{position:"absolute",right:10,padding:6,backgroundColor:"#FFFFFF"},clearBodyField:{position:"absolute",right:8,top:8,padding:5,backgroundColor:"#FFFFFF"},label:{fontSize:12,color:C.ink,fontWeight:"700",marginTop:17,marginBottom:8},categoryChoices:{flexDirection:"row",flexWrap:"wrap",gap:7},titleInput:{height:47,borderWidth:1,borderColor:C.line,borderRadius:11,paddingHorizontal:12,fontSize:13,color:C.ink},bodyInput:{minHeight:140,maxHeight:220,borderWidth:1,borderColor:C.line,borderRadius:11,padding:12,fontSize:13,color:C.ink},submitBtn:{backgroundColor:C.purple,borderRadius:12,padding:15,alignItems:"center",marginTop:15},submitText:{color:"#fff",fontWeight:"700"}
},dark));

/** 2026-12-18 커뮤니티 새 디자인 (Figma "커뮤니티 (Claude, 12/18)", node 171:3132) — 위 기본 스타일을 덮어쓴다 */
const createSRedesign = (dark:boolean) => StyleSheet.create(themeStyles({
 safe:{flex:1,backgroundColor:palette.surface},
 header:{height:54,paddingLeft:4,paddingRight:4,flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:palette.line},
 headerIcon:{width:44,height:44,alignItems:"center",justifyContent:"center"},
 heading:{flex:1,fontSize:17,fontWeight:"700",color:palette.ink},
 tabs:{flexDirection:"row",paddingHorizontal:8,borderBottomWidth:1,borderBottomColor:palette.line},
 tab:{flex:1,alignItems:"center",paddingTop:12},
 tabText:{fontSize:14,fontWeight:"500",color:palette.sub},
 tabTextOn:{fontWeight:"700",color:palette.ink},
 tabLine:{alignSelf:"stretch",height:2,marginTop:10,borderRadius:1,backgroundColor:"transparent"},
 shopEntry:{flexDirection:"row",alignItems:"center",gap:12,minHeight:76,marginHorizontal:16,marginTop:12,paddingHorizontal:16,paddingVertical:14,borderRadius:12,borderWidth:1,borderColor:palette.line,backgroundColor:palette.surface},
 shopEntryIcon:{width:44,height:44,borderRadius:22,alignItems:"center",justifyContent:"center",backgroundColor:palette.brandPale},
 shopEntryTitle:{fontSize:15,fontWeight:"700",lineHeight:20,color:palette.ink},
 shopEntrySub:{marginTop:3,fontSize:12,lineHeight:16,color:palette.muted},
 categorySortRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:16,paddingTop:12,paddingBottom:4,zIndex:20},
 countText:{fontSize:13,fontWeight:"500",color:palette.sub},
 sortTrigger:{minHeight:32,flexDirection:"row",alignItems:"center",gap:4,paddingHorizontal:4},
 sortTriggerText:{fontSize:13,fontWeight:"700",color:palette.muted},
 list:{paddingHorizontal:16,paddingBottom:180},
 postRow:{flexDirection:"row",alignItems:"flex-start",gap:12,paddingVertical:16,borderBottomWidth:1,borderBottomColor:palette.line},
 rowCategory:{fontSize:12,fontWeight:"700",color:palette.brand},
 cardTitle:{fontSize:15,fontWeight:"700",color:palette.ink},
 preview:{fontSize:13,lineHeight:20,color:palette.muted},
 rowMeta:{fontSize:12,color:palette.sub},
 rowThumb:{width:64,height:64,borderRadius:8,backgroundColor:palette.brandPale},
 fab:{position:"absolute",right:16,height:40,paddingLeft:13,paddingRight:15,borderRadius:20,flexDirection:"row",alignItems:"center",gap:5,backgroundColor:palette.brand,shadowColor:palette.brand,shadowOpacity:0.24,shadowRadius:9,shadowOffset:{width:0,height:3},elevation:5},
 fabText:{fontSize:14,fontWeight:"700",color:"#FFFFFF"},
 detailContent:{paddingBottom:24},
 postDetail:{paddingHorizontal:16,paddingTop:20,paddingBottom:20,gap:16},
 postTitle:{fontSize:19,fontWeight:"700",color:palette.ink,lineHeight:26},
 authorRow:{flexDirection:"row",alignItems:"center",gap:10},
 authorAvatar:{width:32,height:32,borderRadius:16,backgroundColor:palette.brandPale},
 authorAvatarFallback:{width:32,height:32,borderRadius:16,backgroundColor:palette.brandPale,alignItems:"center",justifyContent:"center"},
 authorName:{fontSize:13,fontWeight:"700",color:palette.ink},
 meta:{fontSize:12,color:palette.sub},
 postBody:{fontSize:15,lineHeight:24,color:palette.ink},
 reactionRow:{flexDirection:"row",alignItems:"center",gap:16},
 reaction:{flexDirection:"row",alignItems:"center",gap:4,minHeight:36},
 reactionText:{fontSize:13,fontWeight:"700",color:palette.muted},
 band:{height:8,backgroundColor:"#F5F3F8"},
 commentSectionHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:16,marginTop:20,marginBottom:4},
 section:{fontSize:15,fontWeight:"700",color:palette.ink},
 commentMetaRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
 commentAuthor:{fontSize:13,fontWeight:"700",color:palette.ink},
 commentTime:{fontSize:12,color:palette.sub,marginTop:2},
 commentComposerCard:{paddingHorizontal:12,paddingTop:10,paddingBottom:12,borderTopWidth:1,borderTopColor:palette.line,backgroundColor:palette.surface,gap:8},
 commentComposer:{flexDirection:"row",alignItems:"center",gap:8},
 commentAttachButton:{width:36,height:44,alignItems:"center",justifyContent:"center"},
 commentInput:{flex:1,minHeight:44,maxHeight:110,borderRadius:22,backgroundColor:palette.surfaceMuted,paddingHorizontal:16,paddingTop:12,paddingBottom:12,fontSize:14,color:palette.ink},
 sendBtn:{height:44,paddingHorizontal:6,alignItems:"center",justifyContent:"center"},
 sendText:{fontSize:15,fontWeight:"700",color:palette.sub},
 cooldownNote:{fontSize:12,color:palette.sub,lineHeight:18,marginTop:12,paddingHorizontal:16},
 composerClose:{width:44,height:44,alignItems:"center",justifyContent:"center"},
 composerSubmit:{minHeight:44,paddingHorizontal:8,alignItems:"center",justifyContent:"center",backgroundColor:"transparent"},
 composerSubmitText:{fontSize:15,fontWeight:"700",color:palette.brand},
 sheetShade:{flex:1,backgroundColor:"rgba(37,34,56,0.45)"},
 sheet:{backgroundColor:palette.surface,borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:16,paddingTop:12},
 grabber:{alignSelf:"center",width:36,height:4,borderRadius:2,backgroundColor:palette.stroke,marginBottom:8},
 sheetTitle:{fontSize:19,fontWeight:"700",color:palette.ink},
 sheetSub:{fontSize:13,color:palette.muted},
 sheetRow:{minHeight:52,justifyContent:"center"},
 sheetRowText:{fontSize:15,color:palette.ink},
 radioRow:{minHeight:46,flexDirection:"row",alignItems:"center",gap:12},
 radio:{width:20,height:20,borderRadius:10,borderWidth:1.5,borderColor:palette.stroke,alignItems:"center",justifyContent:"center"},
 radioOn:{borderWidth:0,backgroundColor:palette.brand},
 radioDot:{width:8,height:8,borderRadius:4,backgroundColor:"#FFFFFF"},
 commentRow:{flexDirection:"row",alignItems:"flex-start",gap:12,paddingVertical:12,paddingHorizontal:16},
 commentAvatar:{width:28,height:28,borderRadius:14,backgroundColor:"#F5F3F8",alignItems:"center",justifyContent:"center",overflow:"hidden"},
 commentBody:{fontSize:14,color:palette.ink,lineHeight:21,marginTop:4},
 rulesCard:{marginTop:20,padding:16,gap:16,borderRadius:16,backgroundColor:palette.surfaceMuted},
 ruleRow:{flexDirection:"row",alignItems:"flex-start",gap:10},
 ruleNumber:{width:20,height:20,borderRadius:10,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center"},
 ruleNumberText:{fontSize:12,fontWeight:"700",color:"#FFFFFF"},
 ruleHead:{fontSize:15,fontWeight:"700",color:palette.ink},
 ruleSub:{fontSize:13,color:palette.muted},
 termsFullLink:{paddingVertical:14},
 termsFullLinkText:{fontSize:13,fontWeight:"700",color:palette.muted},
 legacyLink:{alignItems:"center",paddingVertical:14},
 legacyLinkText:{fontSize:14,color:palette.sub},
 composerHeader:{height:54,flexDirection:"row",alignItems:"center",paddingLeft:4,paddingRight:8,borderBottomWidth:1,borderColor:palette.line},
 composerTitle:{flex:1,fontSize:17,fontWeight:"700",color:palette.ink},
 composerLabel:{fontSize:13,fontWeight:"700",color:palette.muted,marginTop:16,marginBottom:8},
 categoryChoices:{flexDirection:"row",flexWrap:"wrap",gap:6,marginBottom:8},
 filter:{height:34,paddingHorizontal:13,alignItems:"center",justifyContent:"center",borderRadius:17,borderWidth:1,borderColor:palette.stroke,backgroundColor:palette.surface},
 filterText:{fontSize:14,fontWeight:"500",color:palette.ink},
 choiceOn:{backgroundColor:palette.brandPale,borderColor:palette.brand},
 choiceOnText:{color:palette.brand,fontWeight:"700"},
 inputWithClear:{position:"relative",flexDirection:"row",alignItems:"center",marginHorizontal:-16,paddingHorizontal:16,borderBottomWidth:1,borderColor:palette.line},
 composerTitleInput:{height:50,fontSize:19,fontWeight:"700",color:palette.ink,padding:0},
 clearField:{position:"absolute",right:10,padding:6,backgroundColor:palette.surface},
 inlineEditor:{gap:12,paddingTop:16},
 editorTextBlock:{minHeight:200},
 editorTextInput:{minHeight:200,fontSize:15,lineHeight:24,color:palette.ink,padding:0,textAlignVertical:"top"},
 photoPickerRow:{marginTop:16},
 photoThumbStrip:{gap:8,paddingVertical:0,alignItems:"flex-start"},
 photoAddTile:{width:72,height:72,borderRadius:8,borderWidth:1,borderColor:palette.stroke,alignItems:"center",justifyContent:"center",gap:2},
 photoAddCount:{fontSize:12,color:palette.muted},
 photoThumbItem:{width:72},
 charCount:{fontSize:12,color:palette.sub,marginTop:8},
 representativeBadge:{position:"absolute",top:4,left:4,backgroundColor:palette.brand,borderRadius:4,paddingHorizontal:5,height:18,justifyContent:"center"},
 representativeText:{fontSize:12,fontWeight:"700",color:"#FFFFFF"},
 thumbOrder:{height:28,flexDirection:"row",justifyContent:"center",alignItems:"center"},
 thumbOrderButton:{width:32,height:28,alignItems:"center",justifyContent:"center"},
 photoThumbImage:{width:72,height:72,borderRadius:8,backgroundColor:palette.brandPale},
 thumbRemove:{position:"absolute",top:4,right:4,width:20,height:20,borderRadius:10,backgroundColor:"rgba(37,34,56,0.7)",alignItems:"center",justifyContent:"center"},
 editBadge:{position:"absolute",left:4,top:49,paddingHorizontal:6,height:19,borderRadius:4,backgroundColor:"rgba(37,34,56,0.7)",justifyContent:"center"},
 editBadgeText:{fontSize:12,fontWeight:"700",color:"#FFFFFF"},
 editorHint:{fontSize:12,lineHeight:18,color:palette.sub,marginTop:8},
 submitBtn:{height:48,borderRadius:12,backgroundColor:palette.brand,alignItems:"center",justifyContent:"center",marginTop:15},
 submitText:{fontSize:15,color:"#FFFFFF",fontWeight:"700"},
},dark));
const createS = (dark:boolean) => ({...createSBase(dark),...createSRedesign(dark)});
