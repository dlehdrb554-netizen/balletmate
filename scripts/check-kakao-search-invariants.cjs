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

const { mergeKakaoSearchResults, normalizeStudioSearchText, rankStudioSearchResults, studioMatchesSearchText, toSearchLowerCase } = isolatedModule.exports;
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

// The fast path must stay equivalent to the locale call it replaces, for every BMP character.
for (let code = 0; code <= 0xffff; code++) {
  const text = "A" + String.fromCharCode(code) + "가Z";
  assert.equal(toSearchLowerCase(text), text.toLocaleLowerCase("ko-KR"), "Lowercase mismatch at U+" + code.toString(16));
}
assert.equal(normalizeStudioSearchText("YURI 발레·스튜디오 (강서_점)"), "yuri발레스튜디오강서점");
assert.equal(normalizeStudioSearchText(null), "");
console.log("Search normalization invariants passed: locale-free lowercase matches ko-KR for all BMP characters.");

const exploreSource = fs.readFileSync(path.join(__dirname, "..", "app", "explore.tsx"), "utf8");
const mapSource = fs.readFileSync(path.join(__dirname, "..", "components", "KakaoMap.tsx"), "utf8");

assert.ok(exploreSource.includes("setSearchFocused(true);"), "Search must open as an in-place Explore modal, not a separate route.");
const openSearchStart = exploreSource.indexOf("const openSearchOverlay=()=>");
const openSearchEnd = exploreSource.indexOf("const closeSearchOverlay",openSearchStart);
const openSearchBlock = exploreSource.slice(openSearchStart,openSearchEnd);
assert.ok(openSearchBlock.includes("setSearchFocused(true)") && exploreSource.includes('onShow={()=>searchInputRef.current?.focus()}'), "Opening search must focus only after the native modal is presented.");
assert.equal(openSearchBlock.includes("requestAnimationFrame(()=>searchInputRef.current?.focus())"),false,"Search focus must not race native modal presentation.");
assert.ok(exploreSource.includes("<SearchOverlayField initialValue={search}"), "Search input must be isolated from the large Explore render tree.");
assert.equal(exploreSource.includes("onChangeText={setSearch}"), false, "Typing must not update the root Explore search state on every keystroke.");
const autocompleteStart=exploreSource.indexOf("const SearchOverlayField=React.memo");
const autocompleteEnd=exploreSource.indexOf("const mapStudioRecord",autocompleteStart);
const autocompleteBlock=exploreSource.slice(autocompleteStart,autocompleteEnd);
assert.ok(autocompleteBlock.includes("findSearchIndexMatches(query,searchIndex,10,false)"), "Autocomplete must use the bounded single-pass local index matcher.");
assert.ok(exploreSource.includes("while(position>0&&top[position-1].score<score)position--"), "Search ranking must retain only the top candidates instead of sorting every match.");
assert.ok(exploreSource.includes("findSearchIndexMatches(query,searchIndex,10,true)"), "Submitted local search must reuse the optimized index matcher.");
assert.ok(exploreSource.includes("useEffect(()=>{void loadRecentSearches();},[loadRecentSearches])"), "Recent searches must be prefetched before the search overlay is opened.");
assert.equal(openSearchBlock.includes("loadRecentSearches()"),false,"Opening the search overlay must not wait on AsyncStorage.");
assert.ok(autocompleteBlock.includes("findSearchIndexMatches(query,searchIndex,10,false)"), "Local autocomplete must be capped at ten rows.");
assert.ok(autocompleteBlock.includes('keyboardShouldPersistTaps="always"'), "Autocomplete rows must remain selectable while the keyboard is open.");
assert.equal(exploreSource.includes('pathname:"/search"'), false, "Explore search must not navigate through a second route.");
assert.equal(exploreSource.includes("consumeQueuedSearchRequest"), false, "Explore search must not use an inter-screen handoff queue.");
assert.equal(exploreSource.slice(exploreSource.indexOf("const submitSearch=async"),exploreSource.indexOf("const submitSearchRef")).includes("loadAcademyDirectory()"), false, "Text search must not trigger or await the full viewport directory fetch.");
assert.equal(exploreSource.includes("balletmate:search-overlay-closed"), false, "In-place modal close must not depend on a cross-route event.");
assert.ok(exploreSource.includes("areaSearchRequestId.current++"), "A text search must invalidate any in-flight viewport search.");
assert.ok(exploreSource.includes("searchSubmitRequestId.current++"), "A viewport search must invalidate any in-flight text search.");
assert.ok(exploreSource.includes(".slice(0,120)"), "WebView marker payload must be bounded while preserving the full list result set.");
assert.equal(/liveSearchMatches|debouncedLiveSearch|liveRemoteStudios|liveClassSearchIds|liveClassSearchRequestId/.test(exploreSource), false);

const mapTagIndex = exploreSource.indexOf("<KakaoMap ref={map}");
const mapOnlyUiIndex = exploreSource.indexOf('{view==="map"&&<>', mapTagIndex);
assert.ok(mapTagIndex >= 0 && mapOnlyUiIndex > mapTagIndex, "KakaoMap must remain mounted outside map-only conditional UI.");
assert.equal(exploreSource.includes("searchStudiosByName(query,{limit:10,center:"), false, "Text search must not send map coordinates to Supabase.");
assert.ok(mapSource.includes("const html = useMemo(() => buildHtml(lastRegionRef.current, darkMode), []);"), "Kakao WebView document must remain stable across renders.");

const closeSearchStart = exploreSource.indexOf("const closeSearchOverlay=useCallback");
const closeSearchEnd = exploreSource.indexOf("const restoreSearchOverlay",closeSearchStart);
const closeSearchBlock = exploreSource.slice(closeSearchStart,closeSearchEnd);
assert.ok(closeSearchBlock.includes('setSearch("");') && closeSearchBlock.includes('setCommittedSearch("");'), "Closing the search modal must clear both input and committed query.");
assert.ok(closeSearchBlock.indexOf('setSearch("");') < closeSearchBlock.indexOf("requestAnimationFrame("), "The visible query must clear in the same commit that hides the modal.");
assert.equal(closeSearchBlock.includes("setTimeout("), false, "Closing search must not wait on a fixed delay.");
assert.ok(exploreSource.includes('const directoryResults=useMemo(()=>view!=="list"?[]:'), "Full-directory filtering must not run while the map is showing.");
assert.equal(source.slice(source.indexOf("export function studioMatchesSearchText"), source.indexOf("const kakaoStudioSearchInFlight")).includes("toLocaleLowerCase"), false, "Per-row search matching must not use the slow locale lowercase call.");
assert.ok(closeSearchBlock.includes("setSearchMatches([])") && closeSearchBlock.includes("setGlobalSearchStudios([])"), "Closing the search modal must clear stale results.");
const restoreSearchStart = exploreSource.indexOf("const restoreSearchOverlay=()=>");
const restoreSearchEnd = exploreSource.indexOf("const closeRegionSearch",restoreSearchStart);
const restoreSearchBlock = exploreSource.slice(restoreSearchStart,restoreSearchEnd);
assert.ok(restoreSearchBlock.includes("setSearchFocused(true)") && !restoreSearchBlock.includes("focus()"), "Back from results must restore query without reopening keyboard.");
const submitSearchStart = exploreSource.indexOf("const submitSearch=async");
const submitSearchEnd = exploreSource.indexOf("const submitSearchRef", submitSearchStart);
assert.ok(submitSearchStart >= 0 && submitSearchEnd > submitSearchStart, "Search submit handler must exist.");
const submitSearchBlock = exploreSource.slice(submitSearchStart, submitSearchEnd);
assert.ok(submitSearchBlock.includes("listSheetRef.current?.collapse();"), "A new search must close the previous result sheet before loading.");
const applyResultsStart=submitSearchBlock.indexOf("const applyMapSearchResults=");
const applyResultsEnd=submitSearchBlock.indexOf("if(!localMatches.length)",applyResultsStart);
const applyResultsBlock=submitSearchBlock.slice(applyResultsStart,applyResultsEnd);
assert.ok(applyResultsBlock.indexOf("enterMap();")>=0 && applyResultsBlock.indexOf("enterMap();")<applyResultsBlock.indexOf("requestAnimationFrame("), "Map route transition must begin before expanding the results sheet.");
assert.ok(applyResultsBlock.includes("const current=requestId===searchSubmitRequestId.current;") && applyResultsBlock.includes("if(current)listSheetRef.current?.expand();"), "Deferred sheet expansion must be guarded against stale searches.");
assert.ok(applyResultsBlock.includes('if(view==="map")openSingleResult();'), "A single result must open its detail without extra frames when the map is already showing.");
assert.equal(submitSearchBlock.includes("requestAnimationFrame(()=>setTimeout(resolve,0))"), false, "Search work must not add an artificial frame delay after dismissing the modal keyboard.");
assert.ok(submitSearchBlock.includes("requestId!==searchSubmitRequestId.current"), "Stale search requests must not overwrite a newer query.");
assert.ok(submitSearchBlock.includes("let mapTransitionCommitted=false"), "A search request may commit the map transition only once.");
assert.ok(submitSearchBlock.includes('setSearchFocused(false);\n    searchOverlayOpenRef.current=false;'), "Submitting a query must close the overlay immediately before asynchronous work.");
assert.ok(exploreSource.includes('search-loading-visible'), "Loading indicator visibility must be timestamped.");
assert.ok(exploreSource.includes('traceSearch("keyboard-hidden"'), "Keyboard dismissal completion must be timestamped.");
assert.ok(submitSearchBlock.includes("if(mapTransitionCommitted)"), "Late result batches must enrich results without repeating map navigation.");
assert.ok(submitSearchBlock.includes("results-arrived-while-overlay-open"), "Late results must not dismiss or navigate away from a reopened search overlay.");
assert.ok(exploreSource.includes('if(view==="map"){traceSearch("map-route-noop-already-map")'), "Entering the map while already on the map must not rewrite route params.");
assert.ok(exploreSource.includes('[BalletmateSearchTrace]'), "Search lifecycle must emit structured diagnostic logs.");
assert.ok(exploreSource.includes('traceSearch("map-camera-animation-start"'), "Map camera animation must be timestamped.");
assert.ok(submitSearchBlock.includes("void classPromise.then(async ids=>"), "Class-title results must be eligible to publish independently while the academy-name database request is pending.");
const earlyClassStart=submitSearchBlock.indexOf("Class-title matches can publish immediately");
const databaseAwaitForEarlyClass=submitSearchBlock.indexOf("const dbRows=await dbPromise;");
assert.ok(earlyClassStart>=0&&earlyClassStart<databaseAwaitForEarlyClass, "Early own-data class-title publishing must be wired before awaiting the academy database response.");
assert.ok(submitSearchBlock.includes("searchStudiosByName(query"), "Academy search must use Balletmate's own database.");
assert.ok(submitSearchBlock.includes("searchStudioIdsByClassName(query"), "Class search must use Balletmate's own class data.");
assert.equal(submitSearchBlock.includes("searchStudiosByKakao("), false, "Academy search must not invoke Kakao Local API.");
assert.equal(submitSearchBlock.includes("mergeKakaoSearchResults("), false, "Search results must not be merged with external Kakao places.");
assert.equal(exploreSource.includes("searchStudiosByKakao("), false, "Explore must not call the Kakao search function.");
assert.equal(exploreSource.includes("AdMobBanner"),false,"Explore search overlay must not render advertising.");
assert.ok(exploreSource.includes("paddingBottom:Math.max(16,insets.bottom+12)"),"Search overlay must use normal bottom spacing without an ad reservation.");

assert.ok(exploreSource.includes("if(searchOverlayCardBackRef.current){") && exploreSource.includes("restoreSearchOverlay();"), "Back from search results must restore the same in-place search modal.");
assert.ok(exploreSource.includes('view==="map"&&searchSubmitting&&<View pointerEvents="none"'), "Remote search must show visible progress on the map.");

const communitySource = fs.readFileSync(path.join(__dirname, "..", "app", "community.tsx"), "utf8");
assert.ok(communitySource.includes("style={[s.fab,{bottom:bannerHeight+12}]}"), "Community write button must sit directly above the measured adaptive banner.");
assert.ok(communitySource.includes("<AdMobBanner onHeightChange={handleBannerHeightChange}/>"), "Community must measure the actual banner height.");
const adSource = fs.readFileSync(path.join(__dirname, "..", "components", "AdMobBanner.tsx"), "utf8");
assert.ok(adSource.includes("onLayout={event=>onHeightChange?.(Math.ceil(event.nativeEvent.layout.height))}"), "Adaptive banner must report its actual rendered height.");

assert.ok(adSource.includes("if (!ADS_ENABLED || !enabled"), "Turning ads off must skip the consent form and SDK initialization.");
const kakaoMapSource = fs.readFileSync(path.join(__dirname, "..", "components", "KakaoMap.tsx"), "utf8");
for (const line of [...exploreSource.split("\n"), ...kakaoMapSource.split("\n")]) {
  for (const call of line.match(/(?:console\.\w+|traceSearch)\([^;]*\);/g) || []) {
    assert.equal(/\b(?:latitude|longitude)\b/.test(call), false, "Logs must not contain map or GPS coordinates: " + call.slice(0, 120));
  }
}

console.log("Map/search lifecycle invariants passed: isolated local autocomplete (max 10), no per-keystroke Explore state updates, single in-place modal, one-frame focus, stale-request guards, deferred sheet expansion, stable map/WebView lifecycle, visible loading, and FAB/banner separation.");
