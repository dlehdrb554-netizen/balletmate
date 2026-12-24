const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const sourcePath = path.join(__dirname, "..", "lib", "studios.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const isolatedModule = { exports: {} };
const isolatedRequire = (id) => {
  if (id === "./supabase") return { supabase: null };
  return require(id);
};
new Function("require", "module", "exports", compiled)(
  isolatedRequire,
  isolatedModule,
  isolatedModule.exports,
);

const { mergeKakaoSearchResults, rankStudioSearchResults, studioMatchesSearchText } = isolatedModule.exports;
assert.equal(typeof mergeKakaoSearchResults, "function");

const kakao = (overrides = {}) => ({
  id: "kakao:123",
  name: "테스트 발레학원",
  address: "서울특별시 강남구 테헤란로 123",
  phone: "02-1234-5678",
  latitude: 37.5,
  longitude: 127.0,
  source_url: "https://place.map.kakao.com/123",
  ...overrides,
});

const canonical = {
  id: "studio-1",
  name: "테스트 발레학원",
  address: "서울특별시 강남구 테헤란로 123",
  phone: "02-1234-5678",
  latitude: 37.501,
  longitude: 127.001,
  class_durations: [60],
};

const matched = mergeKakaoSearchResults([kakao()], [canonical]);
assert.equal(matched.length, 1);
assert.equal(matched[0].id, canonical.id);
assert.equal(matched[0].latitude, canonical.latitude);
assert.equal(matched[0].longitude, canonical.longitude);
assert.notEqual(matched[0].is_kakao_live_search, true);
assert.equal(matched[0].source_url, undefined);

const unmatched = mergeKakaoSearchResults(
  [kakao({ id: "kakao:456", name: "새로운 발레스튜디오", latitude: 35, longitude: 129 })],
  [],
);
assert.equal(unmatched.length, 1);
assert.equal(unmatched[0].id, "kakao:456");
assert.equal(unmatched[0].is_kakao_live_search, true);
assert.equal(Number.isNaN(unmatched[0].latitude), true);
assert.equal(Number.isNaN(unmatched[0].longitude), true);

const ambiguous = mergeKakaoSearchResults(
  [kakao({ address: "서울특별시 강남구 테헤란로 123" })],
  [
    { ...canonical, id: "studio-a" },
    { ...canonical, id: "studio-b" },
  ],
);
assert.equal(ambiguous.length, 1);
assert.equal(ambiguous[0].is_kakao_live_search, true);
assert.equal(Number.isNaN(ambiguous[0].latitude), true);
assert.equal(Number.isNaN(ambiguous[0].longitude), true);

console.log("Kakao search invariants passed: canonical match, list-only fallback, ambiguous match.");

const ranked = rankStudioSearchResults("테스트발레학원", [
  { id: "partial", name: "테스트발레학원 강남점", address: "서울 강남구" },
  { id: "exact", name: "테스트 발레학원", address: "서울 강남구" },
  { id: "address", name: "다른 발레학원", address: "서울 테스트발레학원로 10" },
]);
assert.deepEqual(ranked.map(row => row.id), ["exact", "partial", "address"]);

const addressRanked = rankStudioSearchResults("서울 강남구", [
  { id: "name", name: "서울강남구발레학원", address: "서울" },
  { id: "address", name: "무용학원", address: "서울특별시 강남구 테헤란로" },
]);
assert.deepEqual(addressRanked.map(row => row.id), ["name", "address"]);

console.log("Search ranking invariants passed: exact name, name prefix, address relevance.");

assert.equal(studioMatchesSearchText("유리엘", { name: "유리엘 발레학원" }), true);
assert.equal(studioMatchesSearchText("유리엘", { name: "아리엘 발레학원" }), false);
assert.equal(studioMatchesSearchText("유리엘", { name: "유리 발레학원" }), false);
assert.equal(studioMatchesSearchText("강서구", { name: "발레학원", address: "서울특별시 강서구 공항대로" }), true);
assert.equal(studioMatchesSearchText("서울 강서구", { name: "발레학원", address: "서울특별시 강서구 공항대로" }), true);
assert.equal(studioMatchesSearchText("서울 강서구", { name: "발레학원", address: "서울특별시 마포구 공항대로" }), false);

console.log("Strict search invariants passed: exact academy name, region substring and multi-token region.");

const exploreSource = fs.readFileSync(path.join(__dirname, "..", "app", "explore.tsx"), "utf8");
const searchScreenSource = fs.readFileSync(path.join(__dirname, "..", "app", "search.tsx"), "utf8");
const mapSource = fs.readFileSync(path.join(__dirname, "..", "components", "KakaoMap.tsx"), "utf8");

const searchQueueSource = fs.readFileSync(path.join(__dirname, "..", "lib", "searchRequestQueue.ts"), "utf8");
assert.ok(searchScreenSource.includes("queueSearchRequest(normalized)"), "Search screen must queue the query synchronously before popping.");
assert.equal(searchScreenSource.includes("PENDING_SEARCH_KEY"), false, "Search handoff must not wait for persistent storage.");
assert.ok(searchScreenSource.includes("BackHandler.addEventListener"), "Android system back must explicitly close the search route.");
assert.ok(searchScreenSource.includes('DeviceEventEmitter.emit("balletmate:search-overlay-closed")'), "Explicit overlay close must clear Explore's search state.");
assert.ok(exploreSource.includes("const pending=consumeQueuedSearchRequest();"), "Explore must consume the queued query once after regaining focus.");
assert.ok(exploreSource.includes("requestAnimationFrame(()=>{void submitSearchRef.current(pending.query);})"), "Search must dispatch on the next UI frame after focus.");
assert.ok(exploreSource.includes('autoFocus:"false"'), "Returning from results must not reopen the keyboard over the search overlay.");
assert.ok(exploreSource.includes('autoFocus:"true"'), "Opening the search overlay from the map must focus the input.");
assert.ok(exploreSource.includes('initialQuery:committedSearch||search||""'), "Opening a fresh search route must explicitly clear stale initialQuery params.");
assert.equal(exploreSource.slice(exploreSource.indexOf("const submitSearch=async"),exploreSource.indexOf("const submitSearchRef")).includes("loadAcademyDirectory()"), false, "Text search must not trigger or await the full viewport directory fetch.");
assert.ok(exploreSource.includes('DeviceEventEmitter.addListener("balletmate:search-overlay-closed"'), "Explore must clear stale overlay query state when the route is removed.");
assert.ok(searchQueueSource.includes("pendingRequest = { id, query: normalized }"));
const queueCompiled = ts.transpileModule(searchQueueSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const queueModule = { exports: {} };
new Function("module", "exports", queueCompiled)(queueModule, queueModule.exports);
const firstQueuedId = queueModule.exports.queueSearchRequest("  서울   강남  ");
assert.equal(firstQueuedId, 1);
assert.deepEqual(queueModule.exports.consumeQueuedSearchRequest(), { id: 1, query: "서울 강남" });
assert.equal(queueModule.exports.consumeQueuedSearchRequest(), null, "Queued search requests must be consumed once.");
assert.equal(queueModule.exports.queueSearchRequest("   "), 0, "Empty normalized queries must not be queued.");
assert.ok(searchQueueSource.includes("pendingRequest = null"), "Queued requests must be consumed exactly once.");
assert.ok(exploreSource.includes("areaSearchRequestId.current++"), "A text search must invalidate any in-flight viewport search.");
assert.ok(exploreSource.includes("searchSubmitRequestId.current++"), "A viewport search must invalidate any in-flight text search.");
assert.ok(exploreSource.includes(".slice(0,120)"), "WebView marker payload must be bounded while preserving the full list result set.");
assert.ok(searchScreenSource.includes("balletmate.pending_search_query"));
assert.ok(exploreSource.includes("balletmate.pending_search_query"));
assert.equal(/liveSearchMatches|debouncedLiveSearch|liveRemoteStudios|liveClassSearchIds|liveClassSearchRequestId/.test(exploreSource), false);

const mapTagIndex = exploreSource.indexOf("<KakaoMap ref={map}");
const mapOnlyUiIndex = exploreSource.indexOf('{view==="map"&&<>', mapTagIndex);
assert.ok(mapTagIndex >= 0 && mapOnlyUiIndex > mapTagIndex, "KakaoMap must remain mounted outside map-only conditional UI.");
assert.equal(exploreSource.includes("searchStudiosByName(query,{limit:10,center:"), false, "Text search must not send map coordinates to Supabase.");
assert.ok(mapSource.includes("const html = useMemo(() => buildHtml(lastRegionRef.current, darkMode), []);"), "Kakao WebView document must remain stable across renders.");

const submitSearchStart = exploreSource.indexOf("const submitSearch=async");
const submitSearchEnd = exploreSource.indexOf("const submitSearchRef", submitSearchStart);
assert.ok(submitSearchStart >= 0 && submitSearchEnd > submitSearchStart, "Search submit handler must exist.");
const submitSearchBlock = exploreSource.slice(submitSearchStart, submitSearchEnd);
assert.ok(submitSearchBlock.includes("listSheetRef.current?.collapse();"), "A new search must close the previous result sheet before loading.");
assert.ok(submitSearchBlock.includes("requestAnimationFrame(()=>setTimeout(resolve,0))"), "Search work must yield one UI frame after navigation returns.");
assert.ok(submitSearchBlock.includes("requestId!==searchSubmitRequestId.current"), "Stale search requests must not overwrite a newer query.");
assert.ok(exploreSource.includes("if(searchOverlayCardBackRef.current){") && exploreSource.includes("restoreSearchOverlay();"), "Back from search results must restore the actual search route.");
assert.ok(exploreSource.includes('view==="map"&&searchSubmitting&&<View pointerEvents="none"'), "Remote search must show visible progress on the map.");

const communitySource = fs.readFileSync(path.join(__dirname, "..", "app", "community.tsx"), "utf8");
assert.ok(communitySource.includes("style={[s.fab,{bottom:bannerHeight+12}]}"), "Community write button must sit directly above the measured adaptive banner.");
assert.ok(communitySource.includes("<AdMobBanner onHeightChange={handleBannerHeightChange}/>"), "Community must measure the actual banner height.");
const adSource = fs.readFileSync(path.join(__dirname, "..", "components", "AdMobBanner.tsx"), "utf8");
assert.ok(adSource.includes("onLayout={event=>onHeightChange?.(Math.ceil(event.nativeEvent.layout.height))}"), "Adaptive banner must report its actual rendered height.");

console.log("Map/search lifecycle invariants passed: focus-queued single submission, no autocomplete, no map-coordinate query, stable map mount, stale-sheet reset, search-route back navigation, visible loading, and FAB/banner separation.");
