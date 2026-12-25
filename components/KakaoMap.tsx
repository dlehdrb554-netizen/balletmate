import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import WebView, { WebViewMessageEvent } from "react-native-webview";
import Constants from "expo-constants";
import { palette } from "../lib/tokens";

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};
export type KakaoMapMarker = {
  id: string;
  name: string;
  area: string;
  latitude: number;
  longitude: number;
  /** 저장(찜)한 학원: 하트 점 핀 */
  saved?: boolean;
  /** 1회 쿠폰 또는 진행 중인 이벤트가 있는 학원: 노란 점 배지 */
  promotion?: boolean;
};
export type KakaoMapHandle = {
  animateToRegion: (region: MapRegion, duration?: number) => void;
  /** Moves the map centre without changing the zoom level. */
  panTo: (latitude: number, longitude: number) => void;
};
type Props = {
  initialRegion: MapRegion;
  markers: KakaoMapMarker[];
  selectedId?: string | null;
  searchedIds?: string[];
  compareIds?: string[];
  currentLocation?: { latitude: number; longitude: number } | null;
  onRegionChangeComplete?: (region: MapRegion, source: "programmatic" | "user") => void;
  onMarkerPress?: (id: string) => void;
  /** The person started dragging or pinch-zooming the map. */
  onUserGesture?: () => void;
  darkMode?: boolean;
};

const JS_KEY = String(Constants.expoConfig?.extra?.kakaoJavascriptKey ?? "");

function buildHtml(initialRegion: MapRegion, initialDarkMode: boolean) {
  // Theme changes are applied in-place; keep the current WebView and map viewport.
  const initialSurface = initialDarkMode ? "#1C1C1E" : "#F2F2F7";
  const initialTileFilter = initialDarkMode ? "brightness(0.68) saturate(0.82)" : "none";
  const center = JSON.stringify({ lat: initialRegion.latitude, lng: initialRegion.longitude });
  const level = Math.max(1, Math.min(14, Math.round(7 + Math.log2(initialRegion.latitudeDelta / 0.06))));
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="color-scheme" content="${initialDarkMode ? "dark" : "light"}">
<style>*{box-sizing:border-box}:root{--map-tile-filter:${initialTileFilter}}html,body,#map{width:100%;height:100%;margin:0;padding:0;overflow:hidden;background-color:${initialSurface}}#map img[src*="map_2d"]{filter:var(--map-tile-filter,none)} .load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#7661D8;font:14px sans-serif;background:${initialSurface};z-index:2}</style>
</head>
<body><div id="map"></div><div id="load" class="load">지도를 불러오는 중…</div>
<script>
(function(){
  var map=null, markers={}, markerMeta={}, markerListeners={}, clusterOverlays=[], currentMarker=null, currentLocationMeta=null, pending=[], currentSelected=null, currentSearched=[], currentCompared=[], darkModeEnabled=${JSON.stringify(initialDarkMode)}, regionTimer=null, mapInitialized=false;
  var cachedPinImages={};
  function post(data){ try{ window.ReactNativeWebView.postMessage(JSON.stringify(data)); }catch(e){} }
  function levelFor(delta){ return Math.max(1,Math.min(14,Math.round(7+Math.log2(Math.max(delta,0.001)/0.06)))); }

  // ---- Pin design (Figma "Pin / 최종") -------------------------------------
  // 평소엔 보라 점, 선택하면 물방울 핀. 저장=하트 점, 프로모션=노란 점 배지, 비교=흰 원+순번.
  var PIN_PURPLE='${palette.brand}', PROMO_YELLOW='#FFE100', MY_LOCATION='#FF7A45';
  var PIN_SHADOW='<defs><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#1A0D40" flood-opacity="0.25"/></filter></defs>';
  var HEART_PATH='M3.30117 4.23104C5.01492 2.85761 7.48433 2.98004 9.05379 4.51625L10.0003 5.44271L10.9448 4.51758C12.5141 2.9805 14.9841 2.85755 16.6983 4.23117C18.7195 5.85083 18.8823 8.86846 17.0471 10.6961L10.3679 17.348C10.1647 17.5504 9.83613 17.5505 9.63288 17.3481L2.95275 10.6959C1.11749 8.86838 1.28012 5.85079 3.30117 4.23104Z';
  function svgImage(body,w,h,ox,oy){
    var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+PIN_SHADOW+body+'</svg>';
    return new kakao.maps.MarkerImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),new kakao.maps.Size(w,h),{offset:new kakao.maps.Point(ox,oy)});
  }
  // Each image keeps ~10px of transparent padding for the drop shadow; offsets point at the dot centre or the pin tip.
  function pinImage(state){
    state=state||'default';
    if(cachedPinImages[state])return cachedPinImages[state];
    var img;
    if(state==='selected'){
      // 28x34 teardrop (Figma 기본 크기), tip at the bottom.
      img=svgImage('<g filter="url(#s)" transform="translate(8 6) scale(0.8235)"><path d="M17 1C8.2 1 1 8.2 1 17c0 11 16 24 16 24s16-13 16-24C33 8.2 25.8 1 17 1z" fill="'+PIN_PURPLE+'" stroke="#FFFFFF" stroke-width="2.5"/><circle cx="17" cy="17" r="5" fill="#FFFFFF"/></g>',44,50,22,40);
    }else if(state==='saved'){
      img=svgImage('<g filter="url(#s)"><circle cx="21" cy="21" r="10" fill="'+PIN_PURPLE+'" stroke="#FFFFFF" stroke-width="2"/></g><g transform="translate(15 15.5) scale(0.6)"><path d="'+HEART_PATH+'" fill="#FFFFFF"/></g>',42,42,21,21);
    }else if(state.indexOf('compare')===0){
      var order=state.slice(7)||'1';
      img=svgImage('<g filter="url(#s)"><circle cx="21" cy="21" r="10" fill="#FFFFFF" stroke="'+PIN_PURPLE+'" stroke-width="2"/></g><text x="21" y="25" text-anchor="middle" font-family="-apple-system,Roboto,sans-serif" font-size="11" font-weight="700" fill="'+PIN_PURPLE+'">'+order+'</text>',42,42,21,21);
    }else{
      var badge=state==='promotion'?'<circle cx="24" cy="12" r="3.25" fill="'+PROMO_YELLOW+'" stroke="#FFFFFF" stroke-width="1.5"/>':'';
      img=svgImage('<g filter="url(#s)"><circle cx="18" cy="18" r="7" fill="'+PIN_PURPLE+'" stroke="#FFFFFF" stroke-width="2"/></g>'+badge,36,36,18,18);
    }
    cachedPinImages[state]=img;
    return img;
  }
  function markerState(id){
    if(id===currentSelected)return 'selected';
    var compareIndex=currentCompared.indexOf(id);
    if(compareIndex>=0)return 'compare'+(compareIndex+1);
    var meta=markerMeta[id]||{};
    if(meta.saved)return 'saved';
    if(meta.promotion)return 'promotion';
    return 'default';
  }
  function zIndexFor(state){ return state==='selected'?300:state.indexOf('compare')===0?200:100; }
  function applyState(id){
    var marker=markers[id], meta=markerMeta[id];
    if(!marker||!meta)return;
    var state=markerState(id);
    if(meta.state!==state){marker.setImage(pinImage(state));meta.state=state;}
    // Keep studio pins above map tiles and ordinary map overlays after theme changes.
    if(typeof marker.setZIndex==='function')marker.setZIndex(zIndexFor(state));
  }

  // ---- Clustering ---------------------------------------------------------
  // Pins closer than CLUSTER_RADIUS px are drawn as one numbered circle. Selected and compared
  // studios are never folded into a cluster. Pins stay plain Marker.setMap(map) objects
  // (no Kakao MarkerClusterer): its batching left newly searched pins invisible until the map moved.
  var CLUSTER_RADIUS=36, CLUSTER_MAX_LEVEL_SHOWING_ALL=3;
  function clearClusters(){ clusterOverlays.forEach(function(o){o.setMap(null);}); clusterOverlays=[]; }
  function clusterElement(count,center){
    var inner=count<10?32:count<50?40:48, outer=inner+12;
    var el=document.createElement('div');
    el.style.cssText='width:'+outer+'px;height:'+outer+'px;border-radius:50%;background:rgba(122,92,248,0.22);display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent;';
    var dot=document.createElement('div');
    dot.style.cssText='width:'+inner+'px;height:'+inner+'px;border-radius:50%;background:'+PIN_PURPLE+';box-sizing:border-box;border:2px solid #FFFFFF;color:#FFFFFF;font:700 '+(inner>40?14:12)+'px -apple-system,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;';
    dot.textContent=count>99?'99+':String(count);
    el.appendChild(dot);
    el.addEventListener('click',function(){
      if(!map)return;
      map.setLevel(Math.max(1,map.getLevel()-2),{anchor:center,animate:true});
    });
    return el;
  }
  function recluster(){
    if(!map)return;
    try{ reclusterUnsafe(); }
    catch(e){
      // Never leave pins hidden: drop the clusters, show every pin and report the error to the app.
      try{ clearClusters(); }catch(_){}
      Object.keys(markers).forEach(function(id){ try{ if(markers[id].getMap()!==map)markers[id].setMap(map); }catch(_){} });
      post({type:'error',message:'cluster: '+(e&&e.message?e.message:String(e))});
    }
  }
  function reclusterUnsafe(){
    clearClusters();
    var ids=Object.keys(markers);
    var level=map.getLevel();
    var projection=typeof map.getProjection==='function'?map.getProjection():null;
    var showAll=level<=CLUSTER_MAX_LEVEL_SHOWING_ALL||!projection;
    var cells={}, points={}, free=[];
    ids.forEach(function(id){
      var state=(markerMeta[id]||{}).state||'default';
      if(showAll||state==='selected'||state.indexOf('compare')===0){
        if(markers[id].getMap()!==map)markers[id].setMap(map);
        return;
      }
      var p=projection.containerPointFromCoords(markers[id].getPosition());
      points[id]=p;
      var key=Math.floor(p.x/CLUSTER_RADIUS)+':'+Math.floor(p.y/CLUSTER_RADIUS);
      (cells[key]=cells[key]||[]).push(id);
      free.push(id);
    });
    var taken={};
    free.forEach(function(id){
      if(taken[id])return;
      var p=points[id], cx=Math.floor(p.x/CLUSTER_RADIUS), cy=Math.floor(p.y/CLUSTER_RADIUS), group=[id];
      taken[id]=true;
      for(var dx=-1;dx<=1;dx++)for(var dy=-1;dy<=1;dy++){
        (cells[(cx+dx)+':'+(cy+dy)]||[]).forEach(function(other){
          if(taken[other])return;
          var q=points[other];
          if(Math.abs(q.x-p.x)<=CLUSTER_RADIUS&&Math.abs(q.y-p.y)<=CLUSTER_RADIUS){taken[other]=true;group.push(other);}
        });
      }
      if(group.length===1){
        if(markers[id].getMap()!==map)markers[id].setMap(map);
        return;
      }
      var lat=0,lng=0;
      group.forEach(function(member){
        var pos=markers[member].getPosition();lat+=pos.getLat();lng+=pos.getLng();
        if(markers[member].getMap())markers[member].setMap(null);
      });
      var center=new kakao.maps.LatLng(lat/group.length,lng/group.length);
      var overlay=new kakao.maps.CustomOverlay({position:center,content:clusterElement(group.length,center),xAnchor:0.5,yAnchor:0.5,zIndex:150,clickable:true});
      overlay.setMap(map);
      clusterOverlays.push(overlay);
    });
  }

  function refreshMarkerImages(){
    Object.keys(markers).forEach(applyState);
    recluster();
  }
  function updateSelectedMarker(id){
    currentSelected=id||null;
    refreshMarkerImages();
  }
  function updateMarkers(list, selectedId, searchedIds, compareIds, location){
    if(!map)return;
    currentSelected=selectedId||null;
    currentSearched=searchedIds||[];
    currentCompared=compareIds||[];
    var keep={};
    (list||[]).forEach(function(item){
      keep[item.id]=true;
      var pos=new kakao.maps.LatLng(item.latitude,item.longitude);
      var previous=markerMeta[item.id]||{};
      markerMeta[item.id]={latitude:item.latitude,longitude:item.longitude,name:item.name,saved:!!item.saved,promotion:!!item.promotion,state:previous.state};
      if(!markers[item.id]){
        var marker=new kakao.maps.Marker({position:pos,title:item.name,zIndex:100});
        // Attach right away: pins must show even if clustering below fails.
        marker.setMap(map);
        markers[item.id]=marker;
        markerListeners[item.id]=function(){updateSelectedMarker(item.id);post({type:'marker',id:item.id});};
        kakao.maps.event.addListener(marker,'click',markerListeners[item.id]);
      }else{
        var marker=markers[item.id];
        if(previous.latitude!==item.latitude||previous.longitude!==item.longitude)marker.setPosition(pos);
        if(previous.name!==item.name)marker.setTitle(item.name);
      }
      applyState(item.id);
    });
    Object.keys(markers).forEach(function(id){if(!keep[id]){kakao.maps.event.removeListener(markers[id],'click',markerListeners[id]);markers[id].setMap(null);delete markers[id];delete markerMeta[id];delete markerListeners[id];}});
    // Re-attaches every visible pin (Android may detach Kakao overlays while the native screen is covered).
    recluster();

    if(location && location.latitude!=null && location.longitude!=null){
      var here=new kakao.maps.LatLng(location.latitude,location.longitude);
      if(!currentMarker){
        // 내 위치: 주황 점 + 반투명 원 (Figma "Pin / 내 위치").
        var locationSvg='<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">'+PIN_SHADOW+'<circle cx="22" cy="22" r="22" fill="'+MY_LOCATION+'" fill-opacity="0.16"/><g filter="url(#s)"><circle cx="22" cy="22" r="9.5" fill="'+MY_LOCATION+'" stroke="#FFFFFF" stroke-width="3"/></g></svg>';
        currentMarker=new kakao.maps.Marker({position:here,image:new kakao.maps.MarkerImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(locationSvg),new kakao.maps.Size(44,44),{offset:new kakao.maps.Point(22,22)}),zIndex:1000,clickable:false});
        currentMarker.setMap(map);
      }
      else {
        if(typeof currentMarker.getMap==='function'&&currentMarker.getMap()!==map)currentMarker.setMap(map);
        if(!currentLocationMeta||currentLocationMeta.latitude!==location.latitude||currentLocationMeta.longitude!==location.longitude)currentMarker.setPosition(here);
      }
      currentLocationMeta={latitude:location.latitude,longitude:location.longitude};
    }else if(currentMarker){currentMarker.setMap(null);currentMarker=null;currentLocationMeta=null;}
  }
  var programmaticMove=false;
  var programmaticMoveTimer=null;
  // Keep layout/focus restoration from cancelling a newer search/GPS camera command.
  var cameraMoveUntil=0;
  function cameraMoveActive(){return Date.now()<cameraMoveUntil;}
  function moveTo(region,duration){
    if(!map||!region)return;
    var moveDuration=Math.max(500,Math.min(1200,(duration||400)+350));
    cameraMoveUntil=Date.now()+moveDuration;
    programmaticMove=true;
    if(programmaticMoveTimer)clearTimeout(programmaticMoveTimer);
    programmaticMoveTimer=setTimeout(function(){programmaticMove=false;programmaticMoveTimer=null;},moveDuration);
    var center=new kakao.maps.LatLng(region.latitude,region.longitude);
    var targetLevel=levelFor(region.latitudeDelta);
    var currentLevel=map.getLevel();
    if(currentLevel!==targetLevel){
      map.setLevel(targetLevel,{animate:false});
      map.setCenter(center);
    }else{
      map.panTo(center);
    }
  }
  function panOnly(latitude,longitude){
    if(!map)return;
    cameraMoveUntil=Date.now()+900;
    programmaticMove=true;
    if(programmaticMoveTimer)clearTimeout(programmaticMoveTimer);
    programmaticMoveTimer=setTimeout(function(){programmaticMove=false;programmaticMoveTimer=null;},900);
    map.panTo(new kakao.maps.LatLng(latitude,longitude));
  }
  function emitRegion(){
    if(!map)return;
    if(regionTimer)clearTimeout(regionTimer);
    // Report the final viewport after both user gestures and programmatic moves.
    // Otherwise GPS/search navigation moves the Kakao map while React keeps stale bounds.
    regionTimer=setTimeout(function(){emitRegionNow();},180);
  }
  function emitRegionNow(sourceOverride){
    if(!map)return;
    var center=map.getCenter(), bounds=map.getBounds(), sw=bounds.getSouthWest(), ne=bounds.getNorthEast();
    post({type:'region',source:sourceOverride||(programmaticMove?'programmatic':'user'),region:{latitude:center.getLat(),longitude:center.getLng(),latitudeDelta:Math.max(0.002,ne.getLat()-sw.getLat()),longitudeDelta:Math.max(0.002,ne.getLng()-sw.getLng())}});
  }
  function setDarkMode(enabled){
    darkModeEnabled=!!enabled;
    var load=document.getElementById('load');
    var surface=darkModeEnabled?'#1C1C1E':'#F2F2F7';
    var tileFilter=darkModeEnabled?'brightness(0.68) saturate(0.82)':'none';
    document.documentElement.style.backgroundColor=surface;
    document.documentElement.style.colorScheme=darkModeEnabled?'dark':'light';
    document.documentElement.style.setProperty('--map-tile-filter',tileFilter);
    document.body.style.backgroundColor=surface;
    document.getElementById('map').style.backgroundColor=surface;
    // The CSS custom property above updates all current and future tiles.
    // Avoid walking every Kakao tile image on the JS thread during theme changes.
    if(load)load.style.backgroundColor=surface;
    var colorScheme=document.querySelector('meta[name="color-scheme"]');
    if(colorScheme)colorScheme.setAttribute('content',darkModeEnabled?'dark':'light');
    // Theme is a presentation-only change. Do not recreate, detach, reattach,
    // or replace markers here: Android WebView can lose Kakao overlay layers
    // when Marker.setMap(map) is called during a CSS-only theme transition.
    // Marker state is refreshed only by updateMarkers().

  }
  function apply(message){
    if(!map){pending.push(message);return;}
    try{ applyUnsafe(message); }
    catch(e){ post({type:'error',message:(message&&message.type||'?')+': '+(e&&e.message?e.message:String(e))}); }
  }
  function restoreRegion(region){
    if(!map||!region)return;
    cameraMoveUntil=Date.now()+900;
    programmaticMove=true;
    if(programmaticMoveTimer)clearTimeout(programmaticMoveTimer);
    programmaticMoveTimer=setTimeout(function(){programmaticMove=false;programmaticMoveTimer=null;},900);
    var targetLevel=levelFor(region.latitudeDelta);
    if(map.getLevel()!==targetLevel)map.setLevel(targetLevel,{animate:false});
    map.setCenter(new kakao.maps.LatLng(region.latitude,region.longitude));
    emitRegion();
  }
  function applyUnsafe(message){
    if(message.type==='markers')updateMarkers(message.markers,message.selectedId,message.searchedIds,message.compareIds,message.currentLocation);
    if(message.type==='animate')moveTo(message.region,message.duration);
    if(message.type==='pan')panOnly(message.latitude,message.longitude);
    if(message.type==='restore')restoreRegion(message.region);
    if(message.type==='setTheme')setDarkMode(!!message.isDark);
  }
  // Do not detach map markers on pagehide. Android WebView can emit pagehide
  // while the app navigates between native screens; the page may remain alive,
  // and no React prop change is guaranteed when the screen regains focus.
  // Removing overlays here caused markers to disappear until the next map update.
  window.addEventListener('message',function(event){try{apply(JSON.parse(event.data));}catch(e){}});
  document.addEventListener('message',function(event){try{apply(JSON.parse(event.data));}catch(e){}});
  function fail(reason){
    var el=document.getElementById('load');
    el.textContent='카카오 지도 SDK 로딩 실패\\n'+reason;
    el.style.whiteSpace='pre-line';
    post({type:'error',message:reason});
  }
  window.onerror=function(message,source,line){
    fail('스크립트 오류: '+String(message)+' (line '+line+')');
    return true;
  };
  function initMap(){
    try{
      var mapEl=document.getElementById('map');
      map=new kakao.maps.Map(mapEl,{center:new kakao.maps.LatLng(${center}.lat,${center}.lng),level:${level},tileAnimation:false});
      // Pins are clustered by recluster() below (no Kakao MarkerClusterer).
      // 'userGesture' tells the app the person is exploring the map (drag or pinch), not a programmatic move.
      kakao.maps.event.addListener(map,'dragstart',function(){if(programmaticMoveTimer){clearTimeout(programmaticMoveTimer);programmaticMoveTimer=null;}programmaticMove=false;post({type:'userGesture'});});
      kakao.maps.event.addListener(map,'zoom_start',function(){var byUser=!programmaticMove;if(byUser){if(programmaticMoveTimer){clearTimeout(programmaticMoveTimer);programmaticMoveTimer=null;}programmaticMove=false;post({type:'userGesture'});}});
      kakao.maps.event.addListener(map,'dragend',emitRegion);
      kakao.maps.event.addListener(map,'zoom_changed',emitRegion);
      // Cluster membership depends on pixel distance, so it only changes with the zoom level.
      kakao.maps.event.addListener(map,'zoom_changed',recluster);
      // Kakao's idle event also fires when panTo/setCenter completes without a dragend.
      kakao.maps.event.addListener(map,'idle',function(){
         // Initial SDK idle is layout initialization, not a user gesture.
         if(!mapInitialized){mapInitialized=true;emitRegionNow('programmatic');return;}
         emitRegion();
       });
      // WebView can initially report a very small height on compact devices.
      // Recalculate Kakao's viewport after the native layout settles or changes.
      var resizeMap=function(){
        if(!map)return;
        // Relayout preserves Kakao's camera center; avoid issuing a second camera command.
        kakao.maps.event.trigger(map,'resize');
        if(typeof map.relayout==='function')map.relayout();
      };
      if(typeof ResizeObserver!=='undefined'){
        var observer=new ResizeObserver(function(){resizeMap();});
        observer.observe(mapEl);
      }
      window.addEventListener('resize',resizeMap);
      document.getElementById('load').style.display='none';
      if(darkModeEnabled)setDarkMode(true);
      post({type:'ready'});
      pending.forEach(apply);pending=[];
    }catch(e){fail('지도 초기화 오류: '+(e&&e.message?e.message:String(e)));}
  }
  if(!${JSON.stringify(JS_KEY)}){
    fail('카카오 JavaScript 키가 앱 빌드에 포함되지 않았습니다. EAS Preview 환경에 EXPO_PUBLIC_KAKAO_JAVASCRIPT_KEY가 등록되어 있는지 확인해주세요.');
    return;
  }
  var sdk=document.createElement('script');
  sdk.src='https://dapi.kakao.com/v2/maps/sdk.js?appkey=${JS_KEY}&autoload=false';
  sdk.onload=function(){
    if(!window.kakao || !window.kakao.maps){fail('SDK 응답은 받았지만 kakao.maps 객체가 없습니다. JavaScript 키 종류와 카카오맵 사용 설정을 확인해주세요.');return;}
    try{kakao.maps.load(initMap);}catch(e){fail('SDK 실행 오류: '+(e&&e.message?e.message:String(e)));}
  };
  sdk.onerror=function(){fail('카카오 SDK 서버 응답을 불러오지 못했습니다. 키·SDK 도메인(https://localhost)·네트워크 또는 API 사용량 제한을 확인해야 합니다.');};
  document.head.appendChild(sdk);
})();
</script></body></html>`;
}

const KakaoMap = React.memo(forwardRef<KakaoMapHandle, Props>(function KakaoMap(
  { initialRegion, markers, selectedId, searchedIds, compareIds, currentLocation, onRegionChangeComplete, onMarkerPress, onUserGesture, darkMode = false },
  ref
) {
  const webRef = useRef<WebView<{}>>(null);
  const mapReady = useRef(false);
  const hasBeenReady = useRef(false);
  const webViewLoadStartedAt = useRef(0);
  const pendingMessages = useRef<string[]>([]);
  const lastRegionRef = useRef<MapRegion>(initialRegion);
  // Build the WebView document once; theme changes are applied through postMessage
  // so changing light/dark mode never reloads the map or resets its viewport.
  const html = useMemo(() => buildHtml(lastRegionRef.current, darkMode), []);
  const webViewSource = useMemo(() => ({ html, baseUrl: "https://localhost" }), [html]);
  const sendToMap = useCallback((message: unknown) => {
    const serializeStartedAt=Date.now();
    const serialized = JSON.stringify(message);
    const type=(message as any)?.type;
    if(type==="markers")console.info("[BalletmateSearchTrace]",{stage:"map-marker-payload-created",markerCount:(message as any)?.markers?.length??0,bytes:serialized.length,serializeElapsedMs:Date.now()-serializeStartedAt,mapReady:mapReady.current});
    if (!mapReady.current) {
      if(type==="markers"||type==="animate"||type==="pan"||type==="setTheme") pendingMessages.current=pendingMessages.current.filter(item=>JSON.parse(item).type!==type);
      pendingMessages.current.push(serialized);
      if(type==="markers")console.info("[BalletmateSearchTrace]",{stage:"map-marker-payload-queued",queueLength:pendingMessages.current.length});
      return;
    }
    const postStartedAt=Date.now();
    webRef.current?.postMessage(serialized);
    if(type==="markers")console.info("[BalletmateSearchTrace]",{stage:"map-marker-payload-posted",postCallElapsedMs:Date.now()-postStartedAt});
  }, []);
  useImperativeHandle(ref, () => ({
    animateToRegion: (region, duration = 400) => {
      lastRegionRef.current = region;
      sendToMap({ type: "animate", region, duration });
    },
    panTo: (latitude, longitude) => {
      sendToMap({ type: "pan", latitude, longitude });
    },
  }), [sendToMap]);
  useEffect(() => {
    sendToMap({ type: "setTheme", isDark: darkMode });
  }, [darkMode, sendToMap]);
  useEffect(() => {
    sendToMap({
      type: "markers",
      markers,
      selectedId: selectedId ?? null,
      searchedIds: searchedIds ?? [],
      compareIds: compareIds ?? [],
      currentLocation: currentLocation ?? null,
    });
  }, [markers, selectedId, searchedIds, compareIds, currentLocation]);
  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === "ready") {
        const isWebViewReload = hasBeenReady.current;
        mapReady.current = true;
        console.info("[BalletmateSearchTrace]",{stage:"map-webview-ready",loadElapsedMs:webViewLoadStartedAt.current?Date.now()-webViewLoadStartedAt.current:null,reload:isWebViewReload,queuedMessages:pendingMessages.current.length});
        hasBeenReady.current = true;
        const queued = pendingMessages.current;
        pendingMessages.current = [];
        const hasPendingCameraCommand = queued.some(serialized => {
          const type = JSON.parse(serialized).type;
          return type === "animate" || type === "pan";
        });
        queued.forEach(serialized => webRef.current?.postMessage(serialized));
        // If the WebView page restarted without a newer explicit camera command,
        // restore the last viewport reported by Kakao instead of its original HTML centre.
        if (isWebViewReload && !hasPendingCameraCommand) {
          webRef.current?.postMessage(JSON.stringify({type:"restore",region:lastRegionRef.current}));
        }
        // Always send the latest marker set after the page is ready; this also restores search pins.
        webRef.current?.postMessage(JSON.stringify({
          type: "markers",
          markers,
          selectedId: selectedId ?? null,
          searchedIds: searchedIds ?? [],
          compareIds: compareIds ?? [],
          currentLocation: currentLocation ?? null,
        }));
        webRef.current?.postMessage(JSON.stringify({type:"setTheme",isDark:darkMode}));
      }
      if (message.type === "region" && message.region) {
        console.info("[BalletmateSearchTrace]",{stage:"map-webview-region-message",source:message.source==="programmatic"?"programmatic":"user",latitude:message.region.latitude,longitude:message.region.longitude,at:Date.now()});
        lastRegionRef.current = message.region;
        onRegionChangeComplete?.(message.region, message.source === "programmatic" ? "programmatic" : "user");
      }
      if (message.type === "marker" && typeof message.id === "string") onMarkerPress?.(message.id);
      if (message.type === "userGesture") onUserGesture?.();
      // Errors inside the map page are otherwise invisible; surface them in the Metro / device log.
      if (message.type === "error") console.warn("[KakaoMap]", message.message);
    } catch {
      // Ignore malformed messages from the map page.
    }
  };
  return (
    <View style={styles.container}>
      <WebView<{}>
        ref={webRef}
        source={webViewSource}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        onMessage={handleMessage}
        onLoadStart={() => { webViewLoadStartedAt.current=Date.now(); mapReady.current = false; console.info("[BalletmateSearchTrace]",{stage:"map-webview-load-start",at:webViewLoadStartedAt.current}); }}
        onLoadEnd={() => {
          // The page may have loaded while the Kakao SDK is still initializing.
          // The explicit {type:"ready"} message flushes all queued commands.
        }}
        style={[styles.webview, { backgroundColor: darkMode ? "#1C1C1E" : "#F2F2F7" }]}
      />
    </View>
  );
}), (previous, next) =>
  previous.markers === next.markers &&
  previous.selectedId === next.selectedId &&
  previous.searchedIds === next.searchedIds &&
  previous.compareIds === next.compareIds &&
  previous.currentLocation === next.currentLocation &&
  previous.onRegionChangeComplete === next.onRegionChangeComplete &&
  previous.onMarkerPress === next.onMarkerPress &&
  previous.onUserGesture === next.onUserGesture &&
  previous.darkMode === next.darkMode
);
export default KakaoMap;
const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
  webview: { flex: 1 },
});
