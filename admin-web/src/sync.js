// 화면의 상태와 DB에 저장하는 문서를 서로 바꾼다. 문서는 '종류|번호' → 값이고, 바뀐 문서만 저장한다.
import { MAX, NOW, dayOf, hm, inM, iso, mi, n0, stamp, who } from './util.js';

const KIND = { '1회 쿠폰': 'single', '정기 수강권': 'monthly', '횟수권': 'pass', '기타': 'other' }, CAT = { '안내': 'info', '이벤트': 'event', '휴강': 'cancelled', '보강': 'makeup', '강사 변경': 'instructor_change' };
const BY = { '카드': 'card', '현금': 'cash', '계좌이체': 'transfer', '기타': 'other', '미결제': 'unpaid' }, AUD = { '전체': 'all', '성인': 'adult', '키즈': 'kids' };
const back = (o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a])), KIND1 = back(KIND), CAT1 = back(CAT), BY1 = back(BY), AUD1 = back(AUD);
export const uid = () => crypto.randomUUID();
export const mKey = (m) => iso(m, 1).slice(0, 7), mNum = (k) => { const [y, n] = k.split('-').map(Number); return y * 12 + n - 1; };
const num = (v) => n0(v) || null, url = (u) => /^https?:\/\//i.test(u) ? u : 'https://' + u;
export const at = (c, w) => { const o = c.ov[w] || c.rev.filter((r) => r.w <= w).pop(); return o && !o.v ? o : null; };
const swap = (fn) => (c) => { const h = (x) => x.h === undefined ? x : { ...x, h: fn(x.h) }; return { ...c, teacher: fn(c.teacher), rev: c.rev.map(h), ov: Object.fromEntries(Object.entries(c.ov).map(([k, x]) => [k, h(x)])) }; };
const grids = (s) => [[s.m, s], ...Object.entries(s.store).filter(([m]) => +m !== s.m).map(([m, g]) => [+m, g])].filter(([, g]) => g && g.cls);

// 공개 중이고 고친 것이 없으면 지금 화면이 곧 앱에 보이는 시간표다
export function track(s, live) { grids(s).forEach(([m, g]) => { if (g.pub && !g.changes.length) live[m] = { cls: g.cls, off: g.off || {} }; }); return live; }

// 한 달 시간표를 날짜별 수업으로 펼친다
export function lessonsOf(m, g, id, room) {
  const out = []; for (let w = 0; w < mi(m).weeks; w++) g.cls.forEach((c) => {
    const t = !c.gone && at(c, w); if (!t || !inM(m, w, t.d)) return; const n = dayOf(m, w, t.d).getDate(), h = who(c, t) || '';
    out.push({ slot: c.id, date: iso(m, n), title: c.title, level: c.lv || null, room: room(c.room) || null, instructor: id(h) || null, instructor_name: h || null, start: hm(t.s), end: hm(t.e), capacity: num(c.cap), off: !!t.x || !!(g.off || {})[n], makeup_for: c.mk || null });
  }); return out;
}

export function toDocs({ s, info, links, rooms, pics, live, gone, base }) {
  const D = {}, path = (u) => u && u.startsWith(base) ? u.slice(base.length) : '', ids = new Set(s.studs.map((x) => x.id)), ks = new Set(s.studs.flatMap((x) => x.ps.map((k) => k.id))), used = {};
  Object.entries(s.marks).forEach(([key, row]) => Object.entries(row).forEach(([u, z]) => {
    if (!ids.has(u) || !z.v && !z.add) return; const [day, slot] = key.split('|'), k = z.v === 'o' && ks.has(z.k) ? z.k : null; if (k) used[k] = (used[k] || 0) + 1;
    D['attendance|' + day + '|' + slot + '|' + u] = { status: z.v === 'o' ? 'present' : z.v === 'x' ? 'absent' : null, added: !!z.add, pass: k, makeup: ks.has(z.mu) && (z.add || z.v === 'x') ? z.mu : null };
  }));
  if (s.as) return D; // 강사는 출석만 저장한다
  Object.entries(s.roll).forEach(([slot, L]) => Object.entries(L).forEach(([u, r]) => { if (ids.has(u)) D['roster|' + slot + '|' + u] = { from: r.s || null, to: r.e || null }; }));
  const tid = (n) => { const t = s.teachers.find((x) => x.n === n) || gone.find((x) => x.n === n); return t && t.id; }, pack = swap((n) => !n ? '' : tid(n) || '~' + n), R = [...rooms.filter((x) => !(s.rooms.find((y) => y.id === x.id) || {}).end), ...s.rooms.filter((x) => x.end)].filter((x) => x.t.trim()).map((x) => ({ id: x.id, t: x.t.trim(), ...(x.end ? { end: true } : {}) }));
  D['info|'] = { name: info.name.trim(), addr: info.addr.trim(), tel: info.tel.trim(), aud: AUD[info.aud], intro: info.intro, cut: info.cut || 0, links: links.filter((x) => x.u.trim()).map((x) => ({ k: x.k, u: url(x.u.trim()) })), rooms: R };
  D['pics|'] = pics.map((x) => path(x.src)).filter(Boolean);
  s.teachers.forEach((t, i) => { if (t.id) D['instructor|' + t.id] = { name: t.n, bio: t.bio || '', photo: path(t.photo), color: t.k || 0, public: !!t.ok, sort: i }; });
  s.prices.forEach((x, i) => { if (!x.id) return; const off = x.dk === '금액으로 할인' || x.dk === '비율로 할인', free = x.kind === '횟수권' && !!x.free;
    D['product|' + x.id] = { kind: KIND[x.kind], name: x.n, price_krw: n0(x.price), session_count: free ? null : num(x.cnt), unlimited: free, valid_count: num(x.days), valid_unit: x.du === '개월' ? 'month' : 'day', levels: x.lvs || [], class_titles: x.cls || [], note: x.bio || '', discount_kind: off ? (x.dk === '비율로 할인' ? 'rate' : 'amount') : null, discount_value: off ? num(x.dv) : null, discount_name: off && x.dn || null, discount_until: off && x.de || null, is_public: !!x.ok, makeup_count: num(x.bk) || 0, sort: i }; });
  s.posts.forEach((e) => { if (!e.id) return; const ev = e.kind === '이벤트', x = {}; ['on', 'day', 'offs', 'subs', 'tch'].forEach((k) => { if (e[k] && (typeof e[k] === 'string' || Object.keys(e[k]).length)) x[k] = e[k]; });
    D['notice|' + e.id] = { title: e.n, body: e.bio, public: !!e.ok, category: CAT[e.kind], pinned: !!e.pin, from: ev && e.s || null, to: ev && e.e || null, extra: x }; });
  s.studs.forEach((x) => { D['student|' + x.id] = { name: x.n, phone: x.tel, memo: x.memo || '' };
    x.ps.forEach((k) => { const total = k.counted ? num(k.cnt) : null; D['pass|' + k.id] = { student: x.id, kind: KIND[k.kind] || 'other', name: k.pn, rule: k.rule || '', makeup: num(k.bk) || 0, total, adjusted: total ? total - n0(k.left) - (used[k.id] || 0) : 0, from: k.s, to: k.e || null, price: n0(k.price), by: BY[k.by], paid: k.dt || null, memo: k.memo || '' }; }); });
  const room = (i) => (R.find((x) => x.id === i) || {}).t;
  grids(s).forEach(([m, g]) => { if (m < NOW || m > MAX) return; const L = g.pub && live[m];
    D['month|' + mKey(m)] = { v: { cls: g.cls.map(pack), off: g.off || {}, changes: g.changes }, ...(L ? { pub: { cls: L.cls.map(pack), off: L.off }, lessons: lessonsOf(m, L, tid, room) } : {}) }; });
  return D;
}

export function diff(base, now, revs) {
  const ops = [], key = (k) => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };
  Object.entries(now).forEach(([x, v]) => { const j = JSON.stringify(v), o = base[x]; if (o === j) return; const [k, id] = key(x), op = { k, id, rev: revs[k + ':' + id] || 0 };
    if (k !== 'month') return ops.push({ ...op, v }); const q = o ? JSON.parse(o) : {}, same = JSON.stringify([q.pub, q.lessons]) === JSON.stringify([v.pub, v.lessons]); ops.push({ ...op, v: v.v, ...(v.pub && !same ? { pub: v.pub, lessons: v.lessons } : {}) }); });
  Object.keys(base).forEach((x) => { if (x in now) return; const [k, id] = key(x); if (k !== 'month') ops.push({ k, id, rev: revs[k + ':' + id] || 0, v: null }); });
  return ops;
}
export const freeze = (D) => Object.fromEntries(Object.entries(D).map(([k, v]) => [k, JSON.stringify(v)]));

// web_load가 준 것을 화면 상태로 바꾼다
export function fromData(d, m, base) {
  const all = d.instructors, src = (p) => p ? base + p : '', name = (v) => !v ? '' : v[0] === '~' ? v.slice(1) : (all.find((x) => x.id === v) || {}).name || '', open = swap(name), revs = {}, rev = (k, L) => L.forEach((x) => { revs[k + ':' + x.id] = x.rev; });
  rev('instructor', all); rev('product', d.products); rev('notice', d.notices); rev('student', d.students); d.students.forEach((x) => rev('pass', x.passes)); d.months.forEach((x) => { revs['month:' + x.month] = x.rev; });
  const live = {}, store = {}; d.months.forEach((x) => { const k = mNum(x.month), g = (v) => ({ cls: v.cls.map(open), off: v.off || {} }); store[k] = { ...g(x.v), changes: x.v.changes || [], hist: [], pub: !!x.pub, pubAt: x.at ? stamp(new Date(x.at)) : '' }; if (x.pub) live[k] = g(x.pub); });
  const L = d.info.links.length ? d.info.links : d.info.homepage ? [{ k: '홈페이지', u: d.info.homepage }] : [{ k: '홈페이지', u: '' }, { k: '인스타그램', u: '' }], marks = {}, roll = {};
  d.attendance.forEach(([slot, day, u, v, add, k, mu]) => { (marks[day + '|' + slot] = marks[day + '|' + slot] || {})[u] = { ...(add ? { add: true } : {}), ...(v ? { v: v === 'present' ? 'o' : 'x', k: k || '' } : {}), ...(mu ? { mu } : {}) }; }); d.rosters.forEach(([slot, u, a, z]) => { (roll[slot] = roll[slot] || {})[u] = { s: a || '', e: z || '' }; });
  const state = {
    as: d.role === 'instructor' ? name(d.me) : '', role1: d.role, ...(store[m] || { cls: null, hist: [], changes: [], pub: false, pubAt: '', off: {} }), store, marks, roll,
    info: { name: d.info.name, addr: d.info.addr, tel: d.info.tel, aud: AUD1[d.info.aud], intro: d.info.intro, cut: d.info.cut || 0, links: L.map((x, i) => ({ id: 'l' + i, ...x })) }, rooms: d.info.rooms, pics: d.pics.map((p) => ({ id: p, src: src(p) })), members: d.members, reqs: d.requests,
    teachers: all.filter((x) => !x.ended).map((x) => ({ id: x.id, n: x.name, k: x.color, bio: x.bio || '', ok: !!x.public, photo: src(x.photo), acc: x.linked ? 2 : x.invited ? 1 : 0 })),
    prices: d.products.map((x) => ({ id: x.id, n: x.name, kind: KIND1[x.kind], price: String(x.price_krw), cnt: x.session_count ? String(x.session_count) : '', free: x.unlimited, bk: x.makeup_count ? String(x.makeup_count) : '', days: x.valid_count ? String(x.valid_count) : '', du: x.valid_unit === 'month' ? '개월' : '일', lvs: x.levels, cls: x.class_titles, bio: x.note, ok: x.is_public, ...(x.discount_kind ? { dk: x.discount_kind === 'rate' ? '비율로 할인' : '금액으로 할인', dv: String(x.discount_value), dn: x.discount_name || '', de: x.discount_until || '' } : {}) })),
    posts: d.notices.map((x) => ({ ...x.extra, id: x.id, n: x.title, bio: x.body, ok: x.public, kind: CAT1[x.category], pin: x.pinned, s: x.from || '', e: x.to || '', at: stamp(new Date(x.at)) })),
    studs: d.students.map((x) => ({ id: x.id, n: x.name, tel: x.phone || '', memo: x.memo || '', app: x.linked ? 2 : 0, ps: x.passes.map((k) => ({ id: k.id, kind: KIND1[k.kind], pn: k.name, rule: k.rule, bk: k.makeup ? String(k.makeup) : '', counted: !!k.total, cnt: k.total ? String(k.total) : '', left: k.total ? String(k.total - k.adjusted - k.used) : '', s: k.from, e: k.to || '', price: String(k.price || 0), by: BY1[k.by] || '', dt: k.paid || '', memo: k.memo || '' })) }))
  };
  return { state, revs, live, gone: all.filter((x) => x.ended).map((x) => ({ id: x.id, n: x.name })) };
}
