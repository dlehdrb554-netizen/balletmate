const fs = require("node:fs");
const path = require("node:path");

const input = process.argv[2] || "/tmp/balletmate-licenses.json";
const output = process.argv[3] || "docs/open-source-licenses.html";
const records = JSON.parse(fs.readFileSync(input, "utf8"));

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[ch]));

const packages = Object.entries(records).map(([key, item]) => {
  const name = key.slice(0, key.lastIndexOf("@"));
  const version = key.slice(key.lastIndexOf("@") + 1);
  const license = Array.isArray(item.licenses) ? item.licenses.join(" OR ") : String(item.licenses || "확인 필요");
  let licenseText = "";
  if (item.licenseFile) {
    try { licenseText = fs.readFileSync(item.licenseFile, "utf8"); } catch {}
  }
  const copyright = (licenseText.match(/(?:copyright|©)[^\\r\\n]*/i) || [])[0] || item.publisher || "패키지의 LICENSE 원문 참조";
  return { key, name, version, license, copyright, repository: item.repository || item.url || "", licenseText };
}).sort((a, b) => a.name.localeCompare(b.name));

const sections = packages.map((p) => `
<article class="package" id="pkg-${encodeURIComponent(p.key)}">
  <h3>${escapeHtml(p.name)} <small>v${escapeHtml(p.version)}</small></h3>
  <dl><dt>라이선스</dt><dd>${escapeHtml(p.license)}</dd>
  <dt>저작권자 / 고지</dt><dd>${escapeHtml(p.copyright)}</dd>
  <dt>프로젝트 정보</dt><dd>${p.repository ? `<a rel="noopener noreferrer" target="_blank" href="${escapeHtml(p.repository)}">${escapeHtml(p.repository)}</a>` : "패키지 메타데이터에 저장소 정보가 없습니다."}</dd>
  <dt>수정 여부</dt><dd>발레메이트는 해당 패키지의 소스 코드를 직접 수정하지 않고 의존성으로 사용합니다.</dd></dl>
  <details><summary>라이선스 전문 보기</summary><pre>${escapeHtml(p.licenseText || "배포 패키지에서 라이선스 전문 파일을 자동 확인하지 못했습니다. 프로젝트 정보 또는 배포 패키지의 LICENSE 파일을 확인해 주세요.")}</pre></details>
</article>`).join("\\n");

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="발레메이트 앱의 직접 및 전이 런타임 의존성 오픈소스 라이선스 고지">
<title>발레메이트 오픈소스 라이선스</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f6fa;color:#292536;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans KR","Malgun Gothic",sans-serif;line-height:1.65;word-break:break-word}
main{max-width:920px;margin:auto;padding:22px 14px 50px}header,.package,.notice{background:#fff;border:1px solid #e9e5f0;border-radius:14px;padding:18px;margin-bottom:12px}
header{border-top:5px solid #7661d8}h1{font-size:23px;margin:4px 0 10px}h2{font-size:17px}h3{font-size:15px;margin:0 0 10px}small,.meta{font-size:12px;color:#716b7d;font-weight:500}
.package dl{display:grid;grid-template-columns:115px 1fr;gap:6px 10px;font-size:12px;margin:0 0 12px}.package dt{font-weight:800;color:#51466f}.package dd{margin:0;overflow-wrap:anywhere}
a{color:#5d43bd}details{border-top:1px solid #eee;padding-top:10px}summary{font-size:12px;font-weight:800;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f6fa;padding:12px;border-radius:8px;font-size:11px;max-height:480px;overflow:auto}
.notice{font-size:12px;color:#625e70}footer{text-align:center;font-size:11px;color:#777184;padding:15px}
@media(max-width:520px){.package dl{grid-template-columns:1fr;gap:2px}.package dd{margin-bottom:7px}}
</style></head><body><main>
<header><h1>오픈소스 라이선스</h1>
<p>발레메이트 앱 실행에 포함되는 직접 및 전이 런타임 패키지의 오픈소스 고지입니다.</p>
<p class="meta">자동 수집 결과 · 생성일 ${new Date().toISOString().slice(0,10)} · 총 ${packages.length}개 패키지</p></header>
<section class="notice"><strong>고지 및 수정 안내</strong><br>
아래 목록은 배포용 런타임 의존성을 기준으로 자동 생성했습니다. 각 패키지의 버전, 라이선스 메타데이터, 저작권 표기 및 라이선스 파일 원문을 표시합니다. 발레메이트 앱 코드는 각 패키지를 의존성으로 사용하며 패키지 소스 자체를 수정하지 않습니다. 라이선스 전문 파일이 포함되지 않은 항목은 프로젝트의 배포 원문을 추가 확인해야 합니다.</section>
${sections}
<footer>© 2026 Balletmate · 오픈소스 라이선스 고지</footer></main></body></html>`;

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html, "utf8");
console.log(`Generated ${packages.length} package notices: ${output}`);
