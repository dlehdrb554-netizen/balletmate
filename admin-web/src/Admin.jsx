import { Component } from 'react';
import View from './View.jsx';
import { BASE, BYS, CHIP, CUTS, DAY, DOT, EKIND, EYE, HUE, ICO, MAX, MIN, MODES, NAV, NOLV, NOT, NOW, PKIND, PX, SKIND, SPAN, T0, TINT, TODAY, badD, cutOf, dayOf, firstWeek, freeK, hm, inM, iso, mi, mm, mn, n0, passAt, plus, sig, sortOf, spot, stamp, stuAt, telOf, terms, today, until, who, won, ym } from './util.js';
import { at as atOf, diff, freeze, fromData, toDocs, track, uid } from './sync.js';

export default class Admin extends Component {
  constructor(p) {
    super(p);
    this.state = {
      view: p.view || 'time', step: p.step || 0, week: spot(NOW).week, role: p.role || 'own', unm: p.unm || '', jErr: '', code: '', hT: {}, hC: {}, hL: {}, hI: {}, hP: {}, hE: {}, hS: {}, sq: '', ac1: '', lvs: BASE.map((t) => ({ id: t, t, b: t })), rmv: null,
      side: typeof window === 'undefined' || !(window.innerWidth < 900), day: spot(NOW).day, q: '', hits: [], modal: null, f: {}, err: '', drag: null, toast: '', mode: 'month', pd: null, tm: null, st: false, own: p.studios || [], cur: p.studio || '', as: '', ...this.blankS()
    };
    this.live = {}; this.gone = []; this.revs = {}; this.saved = {};
    if (p.data) this.take(p.data, true); else if (p.sample) Object.assign(this.state, p.sample);
    this.grid = null; this.root = null; this.rootRef = (el) => { this.root = el; }; this.gridRef = (el) => { this.grid = el; };
  }
  // ---- 저장 ----
  take(data, first) { // 불러온 내용으로 바꾸고, 여기까지를 저장된 것으로 본다
    const z = fromData(data, this.state.m, this.props.be.media); this.live = z.live; this.gone = z.gone; this.revs = z.revs;
    [this.i0, this.l0, this.r0, this.p0] = [z.state.info, z.state.info.links, z.state.rooms, z.state.pics];
    const o = { ...z.state, reqTo: '', ...(z.state.as && first ? { hT: Object.fromEntries([...z.state.teachers.map((x) => x.n).filter((n) => n !== z.state.as), NOT].map((n) => [n, true])) } : {}) }, now = { ...this.state, ...o };
    this.saved = freeze(this.docs(now)); this.dirty = false; if (first) this.state = now; else this.setState({ ...o, modal: null, f: {}, err: '', drag: null, down: false });
  }
  docs(s) { const i = this.i0 || s.info; track(s, this.live); return toDocs({ s, info: i, links: this.l0 || i.links, rooms: this.r0 || s.rooms, pics: this.p0 || s.pics, live: this.live, gone: this.gone, base: this.props.be.media }); }
  async reload(note) { try { this.take(await this.props.be.rpc('web_load', { p_studio: this.state.cur })); if (note) this.toast(note, 6000); } catch (e) { if (e.code === '42501') return this.props.onLost(); this.setState({ down: true }); } }
  async flush() { // 바뀐 것만 모아 한 번에 저장한다. 저장 중에 또 바뀌면 끝난 뒤 이어서 저장한다
    if (!this.props.data) return true; if (this.busy) { await this.busy; return this.flush(); }
    clearTimeout(this.ft); const now = this.docs(this.state), ops = diff(this.saved, now, this.revs); this.dirty = ops.length > 0; if (!ops.length) return true;
    const keep = freeze(now); let ok = false; this.busy = (async () => {
      try { Object.assign(this.revs, await this.props.be.rpc('web_save', { p_studio: this.state.cur, p_ops: ops })); this.saved = keep; this.dirty = false; ok = true; if (this.state.down) this.setState({ down: false }); } catch (e) {
        if (!e.code) { this.setState({ down: true }); this.ft = setTimeout(() => this.flush(), 8000); return; } // 연결이 끊긴 것. 내용은 그대로 두고 다시 시도한다
        await this.reload(e.code === 'PT409' ? '다른 곳에서 먼저 바뀌어 새 내용을 불러왔습니다. 방금 고친 것은 저장되지 않았으니 다시 입력해 주세요.' : '저장하지 못했습니다. ' + (['P0001', '42501'].includes(e.code) ? e.message : '입력한 내용을 확인해 주세요.'));
      }
    })(); await this.busy; this.busy = null; return ok;
  }
  ids() { // 새로 만든 강사, 수강권, 공지에 번호를 붙인다
    const s = this.state, o = {}; ['teachers', 'prices', 'posts'].forEach((k) => { if (s[k].some((x) => !x.id)) o[k] = s[k].map((x) => x.id ? x : { ...x, id: uid() }); }); if (Object.keys(o).length) this.setState(o);
  }
  call(name, args) { return this.props.be.rpc(name, args).catch((e) => { this.toast(e.code ? e.message : '인터넷 연결을 확인하고 다시 시도해 주세요.', 5000); return undefined; }); }
  componentDidUpdate(p, o) { if (this.props.data) { this.ids(); if (o && ['teachers', 'prices', 'posts', 'studs', 'marks', 'roll', 'cls', 'store', 'off', 'changes', 'pub'].some((k) => o[k] !== this.state[k])) { track(this.state, this.live); this.dirty = true; clearTimeout(this.ft); this.ft = setTimeout(() => this.flush(), 500); } }
     if (o && o.modal !== this.state.modal && this.root && this.root.querySelector) { const b = this.root.querySelector('[data-pb]'); if (b) b.scrollTop = 0; } if (o && (o.view !== this.state.view || o.step !== this.state.step) && this.root) this.root.scrollIntoView({ block: 'start' }); }
  componentDidMount() {
    this.leave = (e) => { if (this.dirty || this.busy) e.preventDefault(); }; window.addEventListener('beforeunload', this.leave); this.seen = Date.now();
    this.look = () => { if (document.visibilityState !== 'visible' || !this.props.data || this.dirty || this.busy || this.state.modal || Date.now() - this.seen < 60000) return; if (new Date().toDateString() !== TODAY.toDateString()) return location.reload(); const r = this.renderVals(); if (!r.reqSame || !r.optSame || !r.rmSame) return; this.seen = Date.now(); this.reload(); }; document.addEventListener('visibilitychange', this.look); // 다시 돌아오면 다른 사람이 고친 것을 불러온다
    this.ck = setInterval(() => { const t = new Date(), k = t.getHours() * 60 + t.getMinutes(); if (k !== this.state.ck) this.setState({ ck: k }); }, 5000); } // 현재 시각 선을 1분마다 옮긴다
  componentWillUnmount() { window.removeEventListener('beforeunload', this.leave); document.removeEventListener('visibilitychange', this.look); clearTimeout(this.ft); clearTimeout(this.sy); clearInterval(this.ck); clearTimeout(this.tt); if (this.off) this.off(); }
  toast(t, ms) { clearTimeout(this.tt); this.setState({ toast: t }); this.tt = setTimeout(() => this.setState({ toast: '' }), ms || 3000); }
  say(t) { clearTimeout(this.sy); this.sy = setTimeout(async () => { if (await this.flush()) this.toast(t); }, 0); } // 실제로 저장된 뒤에만 '저장되었습니다'를 보여 준다
  dt(w, d) { const x = dayOf(this.state.m, w, d); return (x.getMonth() + 1) + '/' + x.getDate(); }
  go(m) {
    const s = this.state; if (m === s.m || !(m >= MIN && m <= MAX)) return;
    const store = { ...s.store, [s.m]: { cls: s.cls, hist: s.hist, changes: s.changes, pub: s.pub, pubAt: s.pubAt, off: s.off } };
    this.setState({ store, m, week: spot(m).week, day: spot(m).day, toast: '', more: null, drag: null, ...(store[m] || { cls: null, hist: [], changes: [], pub: false, pubAt: '', off: {} }) });
  }
  sees(c, t) { const s = this.state, own = s.as && s.view === 'att'; /* 강사는 시간표는 모두, 출석은 자기 수업만 본다 */ return (own ? who(c, t) === s.as : !s.hT[who(c, t) || NOT]) && !s.hC[c.title] && !s.hL[c.lv || NOLV]; }
  move(k) { // 보기 방식에 맞춰 앞뒤로 한 칸
    const s = this.state; if (s.mode === 'year') return this.go(Math.max(MIN, Math.min(MAX, s.m + k * 12))); if (s.mode === 'month') return this.go(s.m + k);
    let w = s.week, d = s.day; do { if (s.mode === 'week') w += k; else { d += k; if (d > 6) { d = 0; w++; } if (d < 0) { d = 6; w--; } } } while (s.mode === 'day' && w >= 0 && w < mi(s.m).weeks && !inM(s.m, w, d));
    if (w >= 0 && w < mi(s.m).weeks) return this.setState({ week: w, day: d });
    const m = s.m + k; if (m < MIN || m > MAX) return; let z = mi(m).weeks - 1, y = 6; while (y > 0 && !inM(m, z, y)) y--; if (!inM(m, z, y)) { z--; y = 6; }
    this.go(m); this.setState(k > 0 ? (s.mode === 'week' ? { week: 0 } : (({ back }) => ({ week: 0, day: back }))(mi(m))) : { week: s.mode === 'week' ? mi(m).weeks - 1 : z, day: y });
  }
  show(mode) { const s = this.state, o = { mode, drag: null }; if (mode === 'day') { if (s.mode !== 'week') Object.assign(o, spot(s.m)); else { let d = s.day; if (!inM(s.m, s.week, d)) d = [0, 1, 2, 3, 4, 5, 6].find((x) => inM(s.m, s.week, x)); if (d === undefined) Object.assign(o, spot(s.m)); else o.day = d; } } this.setState(o); }
  yearOf() { const s = this.state, y = Math.floor(s.m / 12); return Array.from({ length: 12 }, (_, i) => y * 12 + i).map((m) => ({ m, g: m === s.m ? s : s.store[m] })); }
  blankS() { return { info: { name: '', addr: '', tel: '', aud: '전체', intro: '', cut: 0, links: [] }, teachers: [], cls: null, prices: [], studs: [], roll: {}, marks: {}, ask: false, askTo: '', posts: [], rooms: [], pics: [], store: {}, hist: [], changes: [], m: NOW, week: spot(NOW).week, day: spot(NOW).day, pub: false, pubAt: '', off: {}, reqs: [], reqTo: '', members: [], mCode: '', mOut: '' }; }
  async toStudio(id) { if (await this.flush()) this.props.onOpen(id); }
  async file(cv, name) { // 저장 위치를 고르는 창을 연다. 막힌 곳에서는 저장될 그림을 보여 준다
    const shot = cv.toDataURL('image/png');
    try {
      const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: '이미지', accept: { 'image/png': ['.png'] } }] }), w = await h.createWritable();
      await w.write(await new Promise((ok) => cv.toBlob(ok, 'image/png'))); await w.close(); this.say('저장되었습니다.');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      if (/^http/.test(location.protocol)) { const l = document.createElement('a'); l.href = URL.createObjectURL(await new Promise((ok) => cv.toBlob(ok, 'image/png'))); l.download = name.normalize('NFC'); document.body.append(l); l.click(); l.remove(); return this.say('저장되었습니다.'); }
      this.setState({ shot, shotT: name, shotS: false });
    }
  }
  async share(cv, name) { // 기기의 공유 창을 연다. 공유를 지원하지 않는 곳에서는 이미지를 복사하고, 둘 다 막힌 곳에서는 그림만 보여 준다
    const shot = cv.toDataURL('image/png'), blob = new Promise((ok) => cv.toBlob(ok, 'image/png'));
    try {
      const d = { files: [new File([await blob], name, { type: 'image/png' })] };
      if (navigator.canShare && navigator.canShare(d)) return await navigator.share(d);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); this.say('이미지를 복사했습니다. 대화창에 붙여넣어 주세요.');
    } catch (e) { if (!e || e.name !== 'AbortError') this.setState({ shot, shotT: name, shotS: true }); }
  }
  sheet(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; return [cv, g, (px, b) => { g.font = (b ? 700 : 400) + ' ' + px + "px 'Pretendard Variable', Pretendard, sans-serif"; }]; }
  drawMonth(cells, title) {
    const W = 1680, cw = 228, x0 = 42, rows = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)), hs = rows.map((r) => Math.max(120, 56 + Math.max(...r.map((c) => c.in ? c.list.length : 0)) * 40)), [cv, g, ft] = this.sheet(W, 190 + hs.reduce((a, b) => a + b, 0) + 42);
    const cut = (s, w) => { if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
    ft(44, true); g.fillStyle = '#201E26'; g.fillText(title, x0, 66, W - 84); ft(24, true); g.textAlign = 'center'; DAY.forEach((d, i) => g.fillText(d, x0 + cw * i + cw / 2, 152));
    let y = 182; g.lineWidth = 2; g.strokeStyle = '#E5E4E9';
    rows.forEach((r, k) => { r.forEach((c, i) => { const x = x0 + cw * i; if (!c.in) { g.fillStyle = '#F8F7FA'; g.fillRect(x, y, cw, hs[k]); } g.strokeRect(x, y, cw, hs[k]); if (!c.in) return;
      ft(24, true); g.textAlign = 'right'; g.fillStyle = '#201E26'; g.fillText(c.t, x + cw - 12, y + 26); if (c.offText) { g.textAlign = 'left'; g.fillStyle = '#B02A35'; g.fillText(c.offText, x + 12, y + 26); }
      c.list.forEach((e, n) => { const z = y + 50 + n * 40; g.globalAlpha = e.op; g.fillStyle = e.bg; g.fillRect(x + 6, z, cw - 12, 35); g.fillStyle = e.bd; g.fillRect(x + 6, z, 6, 35); g.fillStyle = '#201E26'; ft(20); g.textAlign = 'right'; g.fillText(e.tm, x + cw - 12, z + 18); const tw = g.measureText(e.tm).width; ft(20, true); g.textAlign = 'left'; g.fillText(cut(e.t, cw - 38 - tw), x + 18, z + 18); g.globalAlpha = 1; }); }); y += hs[k]; });
    return cv;
  }
  jump(k) { const el = this.root && this.root.querySelector('[data-j="' + k + '"]'); if (!el) return; el.scrollIntoView({ block: 'center' }); el.animate && el.animate([{ boxShadow: '0 0 0 3px #7A3FE0' }, { boxShadow: '0 0 0 3px transparent' }], 1200); }
  prevM() { const s = this.state; for (let i = s.m - 1; i >= MIN; i--) if (s.store[i] && s.store[i].cls) return i; return -1; }
  months() { const s = this.state, a = []; for (let i = MAX; i >= MIN; i--) if (i !== s.m && s.store[i] && s.store[i].cls && s.store[i].cls.some((c) => !c.gone)) a.push(i); return a; }
  groups(m) {
    const s = this.state, by = {}, g = m === s.m ? s : s.store[m]; if (!g || !g.cls) return [];
    g.cls.filter((c) => !c.gone && c.rev.length).forEach((c) => { const t = c.rev[c.rev.length - 1]; if (t.v) return; const h = who(c, t), k = [c.title, t.s, t.e, h].join('|'); (by[k] = by[k] || { k, title: c.title, t, h, ids: [], ds: [] }); by[k].ids.push(c.id); by[k].ds.push(t.d); });
    return Object.values(by).map((x) => ({ ...x, d: [...new Set(x.ds)].sort().map((d) => DAY[d]).join('·') + ' ' + hm(x.t.s) + '~' + hm(x.t.e) + ' · ' + (x.h || '강사 미정') })).sort((a, b) => a.title.localeCompare(b.title) || a.t.s - b.t.s);
  }
  pull() {
    const s = this.state, f = s.f, G = this.groups(+f.from).filter((g) => f.picks.includes(g.k)); if (!G.length) return this.setState({ err: '가져올 수업을 선택해 주세요.' });
    const old = s.cls || [], stamp = Date.now(), ids = G.flatMap((g) => g.ids), src = +f.from === s.m ? old : s.store[+f.from].cls;
    const add = ids.map((id) => src.find((c) => c.id === id)).map((c, i) => ({ ...c, id: old.some((x) => x.id === c.id) ? 'n' + stamp + i : c.id, rev: [{ ...c.rev[c.rev.length - 1], w: 0 }], ov: {} }));
    this.commit([...old, ...add], ym(+f.from) + ' 수업 불러와 추가: ' + G.map((g) => g.title).join(', ')); this.say('수업 ' + G.length + '개를 가져왔습니다.');
  }
  taught(m, name) { // 한 달 동안 이 강사가 맡은 수업. 매주 하는 수업과 하루만 맡은 수업을 나눈다
    const s = this.state, g = m === s.m ? s : s.store[m], rows = []; let total = 0; if (!g || !g.cls) return { rows, total };
    for (let k = 0; k < mi(m).weeks; k++) g.cls.filter((c) => !c.gone).forEach((c) => {
      const o = this.at(c, k), b = this.base(c, k); if (!o || !inM(m, k, o.d) || who(c, o) !== name) return;
      const n = dayOf(m, k, o.d).getDate(), once = !b || b.d !== o.d || b.s !== o.s || b.e !== o.e || who(c, b) !== name, h = hm(o.s) + ' ~ ' + hm(o.e);
      if (!o.x && !(g.off || {})[n]) total++; else if (once) return;
      let y = rows.find((x) => x.t === c.title && x.h === h && x.once === once); if (!y) rows.push(y = { t: c.title, h, once, d: [], on: [], s: o.s });
      if (!y.d.includes(o.d)) y.d.push(o.d); y.on.push(mn(m) + '/' + n);
    });
    rows.forEach((y) => y.d.sort()); return { rows: rows.sort((a, b) => a.once - b.once || a.d[0] - b.d[0] || a.s - b.s), total };
  }
  laters(f) { // 누른 수업보다 뒤에 남은 같은 수업
    const s = this.state, c = s.cls.find((x) => x.id === f.id), d = (this.at(c, f.w) || this.base(c, f.w)).d, out = [];
    s.cls.filter((x) => f.grp.includes(x.id)).forEach((x) => { for (let k = f.w; k < mi(s.m).weeks; k++) { const o = this.at(x, k); if (o && inM(s.m, k, o.d) && (k > f.w || o.d > d)) out.push({ k, d: o.d }); } });
    return out.sort((a, b) => a.k - b.k || a.d - b.d);
  }
  del() { // 바로 지우지 않고 먼저 묻는다
    const f = this.state.f, c = this.state.cls.find((x) => x.id === f.id), t = this.at(c, f.w) || this.base(c, f.w);
    this.setState({ modal: 'del', err: '', f: { id: f.id, w: f.w, grp: f.grp, t: c.title, d: t.d, L: this.laters(f), back: { ...f, sig0: this.f0 } } });
  }
  delGo(all) {
    const { f, cls } = this.state, c = cls.find((x) => x.id === f.id), gone = (x, ov) => ({ ...ov, [f.w]: { ...(this.at(x, f.w) || this.base(x, f.w)), v: true } }), ask = all && this.askMove(f.w, f.d);
    this.commit(cls.map((x) => {
      if (!all) return x.id === c.id ? { ...x, ov: gone(x, x.ov) } : x;
      if (!f.grp.includes(x.id)) return x;
      const o = this.at(x, f.w), n = this.onward(x, null, f.w + 1), ov = Object.fromEntries(Object.entries(n.ov).filter(([k]) => +k <= f.w));
      return { ...x, ...n, ov: x.id === c.id || o && o.d >= f.d ? gone(x, ov) : ov };
    }), c.title + ' ' + this.dt(f.w, f.d) + ' ' + DAY[f.d] + (all ? '부터 이 달 끝까지' : '') + ' 수업 삭제');
    this.say('삭제되었습니다.'); if (ask) ask();
  }
  notice() {
    const s = this.state, c = s.cls.find((x) => x.id === s.f.id), t = this.at(c, s.f.w) || this.base(c, s.f.w), day = iso(s.m, dayOf(s.m, s.f.w, t.d).getDate()), cut = this.offs(true).some((x) => x.key === day + c.id);
    if (!s.pub) return this.setState({ err: '아직 공개하지 않은 달입니다. 시간표를 공개한 뒤에 공지를 쓸 수 있습니다.' });
    if (cut && !this.offs().some((x) => x.key === day + c.id)) return this.setState({ err: '이미 보강을 잡은 수업입니다. 보강 수업은 시간표에서 고치거나 삭제할 수 있습니다.' });
    if (!cut && day < today || !inM(s.m, s.f.w, t.d)) return this.setState({ err: '지난 수업에는 휴강이나 강사 변경 공지를 쓸 수 없습니다.' });
    this.setState({ view: 'event', modal: 'event', err: '' });
    this.pick({ i: -1, n: '', kind: cut ? '보강' : '휴강', quick: { key: day + c.id, id: c.id, day, title: c.title, h: who(c, t), s: hm(t.s), u: String(t.e - t.s), d: this.dt(s.f.w, t.d) + ' ' + DAY[t.d] + ' ' + hm(t.s) + '~' + hm(t.e) + ' · ' + (who(c, t) || '강사 미정') + ' · ' + this.rmT(c.room) + (c.cap ? ' · ' + c.cap + '명' : '') }, s: '', e: '', bio: '', pin: false, on: [], picks: [], q: '', act: {}, tch: '', mk: '', mH: '', mDay: '', mS: '', mU: '', dayE: '', day, ok: true, at: stamp(new Date()) }, cut ? { mk: day + c.id, mH: who(c, t), mS: hm(t.s), mU: String(t.e - t.s) } : { picks: [day + c.id], tch: who(c, t) });
  }
  copyTo() {
    const s = this.state, { c, t, picks } = s.f; if (!picks.length) return this.setState({ err: '복사할 날짜를 눌러 주세요.' });
    const P = picks.map((k) => k.split('|').map(Number)), store = { ...s.store }, stamp = Date.now(); let now = null;
    [...new Set(P.map((x) => x[0]))].forEach((m) => {
      const q = P.filter((x) => x[0] === m).sort((a, b) => a[1] - b[1] || a[2] - b[2]), add = q.map(([, w, d], i) => ({ ...c, id: 'v' + stamp + '-' + m + '-' + i, teacher: t.h, gone: false, rev: [], ov: { [w]: { ...t, d } } }));
      const note = c.title + ' 추가 (' + q.map(([, w, d]) => mn(m) + '/' + dayOf(m, w, d).getDate() + ' ' + DAY[d]).join(', ') + ' ' + hm(t.s) + ')';
      if (m === s.m) now = [add, note];
      else { const g = s.store[m] && s.store[m].cls ? s.store[m] : { cls: null, hist: [], changes: [], pub: false, pubAt: '', off: {} }; store[m] = { ...g, hist: [...g.hist, { cls: g.cls, off: g.off }], cls: [...(g.cls || []), ...add], changes: [...g.changes, note] }; }
    });
    if (now) this.commit([...s.cls, ...now[0]], now[1], { ...s.f.more, store }); else this.setState({ ...s.f.more, store, modal: null, err: '' });
    const ms = [...new Set(P.map((x) => x[0]))].sort((a, b) => a - b).map((m) => mn(m) + '월'); this.say(ms.join(', ') + ' 시간표 ' + P.length + '일에 복사했습니다. 공개하면 앱에 보입니다.');
  }
  copyMonth() {
    const s = this.state, i = s.modal === 'pull' ? +s.f.from : this.prevM(); if (i < 0) return;
    const cls = s.store[i].cls.filter((c) => !c.gone && c.rev.length && !c.rev[c.rev.length - 1].v).map((c) => ({ ...c, rev: [{ ...c.rev[c.rev.length - 1], w: 0 }], ov: {} }));
    this.setState({ modal: null, err: '', cls, hist: [], changes: [ym(i) + ' 시간표를 불러와 수업 ' + cls.length + '개로 시작'] }); this.say(ym(i) + ' 수업을 가져왔습니다.');
  }
  photo(e, done) {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10485760) { e.target.value = ''; return this.say('10MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.'); }
e.target.value = ''; this.send(file, 'instructors').then((u) => u && done(u));
  }
  async send(file, dir) { // 긴 쪽을 1600px로 줄여 올리고 주소를 돌려준다
    try {
      const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), cv = document.createElement('canvas'); cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k); const g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(b, 0, 0, cv.width, cv.height);
      const path = this.state.cur + '/' + dir + '/' + uid() + '.jpg', url = await this.props.be.upload(path, await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85))); return typeof url === 'string' ? url : this.props.be.media + path;
    } catch (e) { this.toast('사진을 올리지 못했습니다. 다시 시도해 주세요.'); return ''; }
  }
  putPic(id, to) { this.setState((t) => { const a = t.pics.filter((x) => x.id !== id), x = t.pics.find((y) => y.id === id); if (!x || to < 0 || to > a.length || t.pics[to] === x) return null; a.splice(to, 0, x); return { pics: a }; }); }
  dragPic(e, id) { // 끄는 동안 지나가는 자리로 바로 옮겨 보여 준다. 맨 앞이 대표 사진
    if (e.button || !this.root) return; if (this.off) this.off();
    const old = this.state.pics, x0 = e.clientX, y0 = e.clientY; let on = false;
    const move = (v) => {
      if (!on && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; if (!on) { on = true; this.setState({ pd: id }); }
      const L = [...this.root.querySelectorAll('[data-pic]')], k = L.findIndex((el) => { const b = el.getBoundingClientRect(); return v.clientX >= b.left && v.clientX <= b.right && v.clientY >= b.top && v.clientY <= b.bottom; });
      if (k >= 0) this.putPic(id, k);
    };
    const end = (keep) => { if (this.off) this.off(); this.setState(keep ? { pd: null } : { pd: null, pics: old }); }, up = () => end(true), cancel = () => end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    this.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); this.off = null; };
  }
  addPics(e) { // 여러 장을 한 번에 고를 수 있다. 읽은 뒤 고른 순서대로 넣는다
    const all = [...(e.target.files || [])], ok = all.filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type) && f.size <= 10485760), room = 10 - this.state.pics.length, use = ok.slice(0, room); e.target.value = '';
    if (!all.length) return;
    const why = ok.length < all.length ? '10MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.' : ok.length > room ? '사진은 최대 10장까지 올릴 수 있습니다.' : '';
    Promise.all(use.map((f) => this.send(f, 'gallery'))).then((L) => {
      const got = L.filter(Boolean).map((src) => ({ id: src, src })); if (got.length) this.setState((t) => ({ pics: [...t.pics, ...got].slice(0, 10) })); if (why) this.toast(why);
    });
  }
  lessons(a, b, off) { // off: 이미 휴강인 수업도 넣는다
    const s = this.state, out = []; if (!a) return out; const z = b && b > a ? b : a;
    for (let m = NOW; m <= MAX; m++) {
      if (iso(m, 31) < a || iso(m, 1) > z) continue;
      const g = m === s.m ? s : s.store[m]; if (!g || !g.cls || !g.pub) continue;
      for (let w = 0; w < mi(m).weeks; w++) g.cls.filter((c) => !c.gone).forEach((c) => {
        const t = this.at(c, w); if (!t || t.x && !off || !inM(m, w, t.d)) return;
        const n = dayOf(m, w, t.d).getDate(), day = iso(m, n); if (day < a || day > z || day < today || (g.off || {})[n]) return;
        out.push({ key: day + c.id, id: c.id, m, w, t, x: !!t.x, day, room: c.room, title: c.title, when: mn(m) + '/' + n + ' ' + DAY[t.d] + ' ' + hm(t.s) + '~' + hm(t.e), h: who(c, t) || '', who: who(c, t) || '강사 미정' });
      });
    }
    return out.sort((x, y) => x.day.localeCompare(y.day) || x.t.s - y.t.s);
  }
  subOf(f, v) { return v && v[0] === '?' && v.slice(1).trim() !== f.tch && this.state.teachers.some((t) => t.n === v.slice(1).trim()) ? v.slice(1).trim() : ''; }
  offs(all) { // 휴강으로 등록한 수업. all이 아니면 이미 보강을 잡은 것은 뺌
    const s = this.state, out = [], G = [...new Set([s.m, ...Object.keys(s.store).map(Number)])].map((m) => [m, m === s.m ? s : s.store[m]]).filter(([, g]) => g && g.cls && g.pub), done = new Set(G.flatMap(([, g]) => g.cls.filter((c) => c.mk && !c.gone && Object.values(c.ov).some((o) => !o.v)).map((c) => c.mk)));
    G.forEach(([m, g]) => { for (let w = 0; w < mi(m).weeks; w++) g.cls.filter((c) => !c.gone).forEach((c) => {
      const t = this.at(c, w); if (!t || !inM(m, w, t.d)) return; const n = dayOf(m, w, t.d).getDate(), key = iso(m, n) + c.id; if (!t.x && !(g.off || {})[n] || !all && done.has(key)) return;
      out.push({ key, c, t, day: iso(m, n), h: who(c, t) || '', title: c.title, on: mn(m) + '/' + n, when: mn(m) + '/' + n + ' ' + DAY[t.d] + ' ' + hm(t.s) });
    }); });
    return out.sort((x, y) => y.day.localeCompare(x.day) || x.t.s - y.t.s);
  }
  make(f) { // 보강 한 번: 날짜와 시간이 모두 맞을 때만 값을 돌려줌
    const src = this.offs().find((x) => x.key === f.mk), a = mm(f.mS), u = +f.mU; if (!src || !f.mDay || !(a >= 0) || !(u > 0)) return { no: !src ? '휴강한 수업을 선택해 주세요.' : '보강 날짜, 시작 시간, 수업 시간을 모두 입력해 주세요.' };
    const [y, mo, n] = f.mDay.split('-').map(Number), m = y * 12 + mo - 1, wd = new Date(y, mo - 1, n).getDay(), g = m === this.state.m ? this.state : this.state.store[m];
    if (f.mDay < today) return { no: '오늘이나 그 뒤의 날짜를 선택해 주세요.' };
    if (a < T0 || a + u > T0 + SPAN) return { no: '오전 7시부터 밤 12시 사이로 입력해 주세요.' };
    if (!g || !g.cls || !g.pub) return { no: ym(m) + ' 시간표를 먼저 공개해 주세요.' };
    const d = (wd + 6) % 7, w = Math.floor((mi(m).back + n - 1) / 7), t = { d, s: a, e: a + u, h: f.mH || '' }, hit = this.lessons(f.mDay, '').find((x) => x.t.s < t.e && t.s < x.t.e && (t.h && x.h === t.h || x.room && x.room === src.c.room));
    return { m, w, t, c: src.c, day: f.mDay, mk: src.key, on0: src.on, title: src.title, when: mo + '/' + n + ' ' + DAY[d] + ' ' + hm(a) + '~' + hm(a + u), warn: hit ? (t.h && hit.h === t.h ? t.h + ' 강사는' : this.rmT(src.c.room) + '에서') + ' 같은 시간에 ' + hit.title + ' 수업이 있습니다.' : '' };
  }
  addOnce(q) {
    const s = this.state, c = { ...q.c, id: 'v' + Date.now(), teacher: q.t.h, mk: q.mk, gone: false, rev: [], ov: { [q.w]: q.t } }, put = (g) => ({ ...g, cls: [...g.cls, c], hist: g.hist.map((h) => h.cls ? { ...h, cls: [...h.cls, c] } : h) });
    if (this.live[q.m]) this.live[q.m] = { ...this.live[q.m], cls: [...this.live[q.m].cls, c] };
    if (q.m !== s.m) return { store: { ...s.store, [q.m]: put(s.store[q.m]) } }; const { cls, hist } = put({ cls: s.cls, hist: s.hist }); return { cls, hist };
  }
  found(f) { const q = (f.q || '').trim(), a = f.day || (q ? today : ''); if (!a) return []; const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() + 30); const z = f.day ? f.dayE : iso(d.getFullYear() * 12 + d.getMonth(), d.getDate()); return this.lessons(a, z, true).filter((x) => !q || x.h.includes(q)); }
  subs(f) { return this.lessons(f.day, f.dayE).map((x) => (f.hadS || {})[x.key] === x.h && x.h ? { ...x, h: f.tch0 } : x); } // 이 공지로 바꾼 수업은 원래 강사로 본다
  linked(f) { return f.kind === '휴강' || ['보강', '강사 변경'].includes(f.kind) && (f.i < 0 || f.k0 !== f.kind || f.kind === '강사 변경' && !!f.subs); } // 저장하면 시간표도 바뀌는 공지
  editE(i) { // 공지 수정: 이 공지로 휴강하거나 강사를 바꾼 수업을 다시 찾아 선택해 둔다
    const e = this.state.posts[i], all = this.lessons(today, iso(MAX, 31), true), off = e.kind === '휴강', sub = e.kind === '강사 변경' && !!e.subs;
    const line = (x) => (e.bio || '').split('\n').some((l) => l.includes(x.title) && new RegExp('(^|[^0-9/])' + x.when.split(' ')[0] + '([^0-9]|$)').test(l));
    const had = off ? all.filter((x) => x.x && (e.offs ? e.offs.includes(x.key) : line(x))) : [], ch = sub ? all.filter((x) => !x.x && e.subs[x.key] && e.subs[x.key] === x.h) : [], on = [...had, ...ch];
    this.pick({ s: '', e: '', pin: false, on: [], q: '', mk: '', mH: '', mDay: '', mS: '', mU: '', tch: '', ...e, i, k0: e.kind, day: on.length ? on[0].day : off || !e.day || e.day.includes('~') ? (all.find((x) => !x.x) || { day: today }).day : e.day, dayE: on.length && on[on.length - 1].day > on[0].day ? on[on.length - 1].day : '',
      had: had.map((x) => x.key), picks: had.map((x) => x.key), hadS: Object.fromEntries(ch.map((x) => [x.key, x.h])), act: Object.fromEntries(ch.map((x) => [x.key, '?' + x.h])), tch0: e.tch || '', past: (e.offs || Object.keys(e.subs || {})).filter((k) => k.slice(0, 10) < today) }, {});
    this.setState({ modal: 'event' });
  }
  undo(f, P) { // 수정하면서 선택을 뺀 수업은 시간표도 원래대로 돌린다
    const keep = P.map((x) => x.key), had = f.had || [], hs = f.hadS || {}; if (!had.length && !Object.keys(hs).length) return [];
    return this.lessons(today, iso(MAX, 31), true).filter((x) => !keep.includes(x.key) && (had.includes(x.key) && x.x || hs[x.key] && hs[x.key] === x.h)).map((x) => ({ ...x, back: true, to: had.includes(x.key) ? 'o' : f.tch0 }));
  }
  plan(f) {
    if (f.kind === '휴강') return this.lessons(today, iso(MAX, 31), true).filter((x) => (f.picks || []).includes(x.key)).map((x) => ({ ...x, to: 'x' }));
    if (f.kind === '강사 변경' && f.tch) return this.subs(f).filter((x) => x.h === f.tch).map((x) => ({ ...x, to: this.subOf(f, f.act && f.act[x.key]) })).filter((x) => x.to);
    return [];
  }
  lvT(id) { const x = this.state.lvs.find((y) => y.id === id); return x ? x.t.trim() || '이름 없는 레벨' : NOLV; }
  rmT(id) { const x = this.state.rooms.find((y) => y.id === id); return x ? x.t.trim() || '이름 없는 홀' : '홀 미정'; }
  lvIds() { return [...this.state.lvs].sort((a, b) => BASE.indexOf(a.b) - BASE.indexOf(b.b)).map((x) => x.id); }
  clsT(x) { const a = [...(x.lvs || []).map((l) => this.lvT(l) + ' 전체'), ...x.cls]; return !a.length ? '모든 클래스' : a.slice(0, 2).join(', ') + (a.length > 2 ? ' 외 ' + (a.length - 2) + '개' : ''); }
  uses(k, id) { // 이번 달부터 이 레벨이나 홀을 쓰는 클래스와 수강권. 지난달 기록은 세지 않는다
    const s = this.state, c = new Set(); [[s.m, s.cls], ...Object.keys(s.store).filter((m) => +m !== s.m).map((m) => [+m, s.store[m].cls])].forEach(([m, L]) => m >= NOW && (L || []).forEach((x) => { if (!x.gone && x[k] === id) c.add(x.title); }));
    return { c: c.size, p: k === 'lv' ? s.prices.filter((x) => (x.lvs || []).includes(id)).length : 0 };
  }
  work(name) { // 오늘부터 이 강사가 맡은 수업. 지난 수업은 넣지 않는다
    const s = this.state, out = [];
    [[s.m, s.cls], ...Object.keys(s.store).filter((m) => +m !== s.m).map((m) => [+m, s.store[m].cls])].forEach(([m, L]) => { if (m < NOW || !L) return; for (let w = 0; w < mi(m).weeks; w++) L.forEach((c) => { const t = !c.gone && this.at(c, w); if (t && !t.x && inM(m, w, t.d) && iso(m, dayOf(m, w, t.d).getDate()) >= today) out.push({ m, w, c, t, h: who(c, t) }); }); });
    return { mine: out.filter((x) => x.h === name), all: out };
  }
  dropT(name, to) { // 강사 삭제: 앞으로의 수업만 다른 강사나 미정으로 바꾸고, 지난 수업에는 원래 이름을 남긴다
    const s = this.state, n = this.work(name).mine, rh = (x) => x.h === name ? { ...x, h: to } : x;
    const fix = (m, L) => +m < NOW || !L ? L : L.map((c) => {
      const keep = {}; if (+m === NOW) for (let w = 0; w < mi(m).weeks; w++) { const t = this.at(c, w); if (t && who(c, t) === name && inM(m, w, t.d) && iso(m, dayOf(m, w, t.d).getDate()) < today) keep[w] = { ...t, h: name }; }
      return { ...c, teacher: c.teacher === name ? to : c.teacher, rev: c.rev.map(rh), ov: { ...Object.fromEntries(Object.entries(c.ov).map(([k, x]) => [k, rh(x)])), ...keep } };
    });
    this.gone = [...this.gone, { id: (s.teachers.find((x) => x.n === name) || {}).id, n: name }];
    const note = name + ' 강사 수업 오늘부터 이 달 끝까지 강사 변경: ' + name + ' → ' + (to || '미정');
    this.setState({ modal: null, err: '', hT: {}, teachers: s.teachers.filter((x) => x.n !== name), cls: fix(s.m, s.cls), hist: [], store: Object.fromEntries(Object.entries(s.store).map(([m, g]) => [m, { ...g, cls: fix(m, g.cls), hist: [] }])), changes: n.some((x) => x.m === s.m) ? [...s.changes, note] : s.changes });
    this.say(name + ' 강사를 삭제했습니다.' + (n.length ? ' 시간표에서 변경을 공개해 주세요.' : ''));
  }
  swap(key, k, id, to) { // 쓰던 곳을 다른 이름으로 옮기고 삭제. 지난 수업에 이름이 남도록 end만 표시한다
    const s = this.state, fix = (L) => L && L.map((x) => x[k] === id ? { ...x, [k]: to } : x);
    if (key === 'rooms') this.r0 = (this.r0 || []).filter((x) => x.id !== id);
    this.setState({ rmv: null, [key]: s[key].map((x) => x.id === id ? { ...x, end: true } : x), cls: s.m >= NOW ? fix(s.cls) : s.cls, store: Object.fromEntries(Object.entries(s.store).map(([m, g]) => [m, +m >= NOW ? { ...g, cls: fix(g.cls) } : g])),
      prices: k === 'lv' ? s.prices.map((x) => (x.lvs || []).includes(id) ? { ...x, lvs: [...new Set(x.lvs.map((l) => l === id ? to || NOLV : l))] } : x) : s.prices });
    this.say('삭제했습니다.');
  }
  named(key, k, word) { // 학원이 정하는 이름 목록. 이름은 바꿔도 번호(id)는 그대로라 연결이 끊기지 않는다
    const all = this.state[key], live = all.filter((x) => !x.end), none = word === '홀' ? '홀 미정' : NOLV, q = this.state.rmv, up = (id, o) => this.setState({ [key]: this.state[key].map((x) => x.id === id ? { ...x, ...o } : x) });
    return live.map((x, i) => { const n = x.t.trim(), ask = !!q && q.key === key && q.id === x.id, u = ask ? this.uses(k, x.id) : null, rest = live.filter((y) => y.id !== x.id && y.t.trim());
      return { t: x.t, b: x.b || '', nl: word + ' ' + (i + 1) + ' 이름', dl: (n || '이름 없는 ' + word) + ' 삭제', bl: (n || word) + ' 앱 검색 레벨', bad: n && live.some((y, j) => j < i && y.t.trim() === n) ? '같은 이름이 있습니다.' : '', own: k === 'lv' && !!n && !BASE.includes(n), ownT: '회원이 앱에서 찾을 때의 레벨',
        ask, askT: u ? '“' + n + '”을 쓰는 ' + [u.c && '클래스 ' + u.c + '개', u.p && '수강권 ' + u.p + '개'].filter(Boolean).join(', ') + '를 무엇으로 바꿀까요?' : '', askL: '대신 쓸 ' + word, to: ask ? q.to : '', opts: [...rest.map((y) => ({ v: y.id, t: y.t })), { v: '', t: none }], setTo: (e) => this.setState({ rmv: { ...q, to: e.target.value } }), ok: () => this.swap(key, k, x.id, q.to), no: () => this.setState({ rmv: null }),
        del: () => { const w = this.uses(k, x.id); if (w.c + w.p) this.setState({ rmv: { key, id: x.id, to: rest.length ? rest[0].id : '' } }); else this.swap(key, k, x.id, ''); }, setT: (e) => { const t = e.target.value.slice(0, 20); up(x.id, { t, ...(k === 'lv' && BASE.includes(t.trim()) ? { b: t.trim() } : {}) }); }, setB: (e) => up(x.id, { b: e.target.value }) }; });
  }
  picker(f) {
    const s = this.state, by = {}, lv = {}, put = (o) => this.setState({ err: '', f: { ...f, ...o } }), lvs = f.lvs || [];
    [s.cls || [], ...this.months().map((k) => s.store[k].cls)].forEach((L) => L.forEach((c) => { if (!c.gone) { const a = by[c.title] = by[c.title] || []; if (c.teacher && !a.includes(c.teacher)) a.push(c.teacher); lv[c.title] = lv[c.title] || c.lv || NOLV; } }));
    f.cls.forEach((t) => { by[t] = by[t] || []; lv[t] = lv[t] || NOLV; });
    const all = Object.keys(by).sort((a, b) => a.localeCompare(b, 'ko')), q = (f.pq || '').replace(/\s/g, ''), none = !f.cls.length && !lvs.length, mine = !!f.po2 && !none, byLv = !!f.pby;
    const has = (t) => lvs.includes(lv[t]) || f.cls.includes(t), n = all.filter(has).length, L = all.filter((t) => (!q || (t + this.lvT(lv[t]) + by[t].join('')).replace(/\s/g, '').includes(q)) && (!mine || has(t))), rest = L.filter((t) => !has(t)), sum = this.clsT(f);
    const flip = (t) => put(lvs.includes(lv[t]) ? { lvs: lvs.filter((l) => l !== lv[t]), cls: [...new Set([...f.cls, ...all.filter((x) => lv[x] === lv[t])])].filter((x) => x !== t) } : { cls: f.cls.includes(t) ? f.cls.filter((x) => x !== t) : [...f.cls, t] });
    const row = (t) => ({ t, h: [byLv ? '' : this.lvT(lv[t]), by[t].length > 1 ? by[t][0] + ' 외 ' + (by[t].length - 1) + '명' : by[t][0] || ''].filter(Boolean).join(' · '), on: has(t) ? 'true' : 'false', w: 400, pl: byLv ? '30px' : '4px', bg: 'transparent', go: () => flip(t) });
    const head = (l) => { const own = all.filter((t) => lv[t] === l), on = lvs.includes(l), k = own.filter(has).length; return { t: this.lvT(l) + ' 전체', h: on ? '새 클래스도 포함' : k ? k + '/' + own.length + '개 선택' : own.length + '개', on: on ? 'true' : k ? 'mixed' : 'false', w: 700, pl: '4px', bg: '#F5F5F8', go: () => put(on ? { lvs: lvs.filter((x) => x !== l) } : { lvs: [...lvs, l], cls: f.cls.filter((t) => lv[t] !== l) }) }; };
    const tab = (t, on, v) => ({ t, on: on ? 'true' : 'false', go: () => put({ pby: v }) });
    return { pcSum: sum, pcL: '사용 가능한 클래스, ' + sum, pcOpen: !!f.po, pcX: f.po ? 'true' : 'false', pcV: f.po ? 'M7 14L12 9L17 14' : 'M17 10L12 15L7 10', pcGo: () => put({ po: !f.po, pq: '', po2: false }), pcBy: [tab('클래스별', !byLv, false), tab('레벨별', byLv, true)],
      pcQ: f.pq || '', pcSetQ: (e) => put({ pq: e.target.value }), pcN: none ? '클래스 ' + all.length + '개' : all.length + '개 중 ' + n + '개 선택', pcSome: !none, pcMine: mine ? 'true' : 'false', pcOnlyT: mine ? '전체 목록' : '선택한 것만', pcOnly: () => put({ po2: !mine }),
      pcHit: !!q && rest.length > 1, pcAddT: '찾은 ' + rest.length + '개 전체 선택', pcAdd: () => put({ cls: [...f.cls, ...rest] }), pcNo: !L.length,
      pcs: [...(q || mine ? [] : [{ t: '모든 클래스', h: '새로 만드는 클래스도 포함', on: none ? 'true' : 'false', w: byLv ? 700 : 400, pl: '4px', bg: 'transparent', go: () => put({ cls: [], lvs: [] }) }]), ...(byLv ? [...this.lvIds(), NOLV].flatMap((l) => { const g = L.filter((t) => lv[t] === l); return g.length ? [head(l), ...g.map(row)] : []; }) : L.map(row))] };
  }
  pick(f, patch) {
    const g = { ...f, ...patch }, P = this.plan(g), ds = [...new Set(P.map((x) => x.when.split(' ')[0]))], sub = g.kind === '강사 변경';
    if (g.kind === '휴강') g.picks = P.map((x) => x.key); if (sub) { const ok = this.subs(g).filter((x) => x.h === g.tch).map((x) => x.key); g.act = Object.fromEntries(Object.entries(g.act || {}).filter(([k, v]) => v && ok.includes(k))); }
    if (g.i < 0 || this.linked(g) || !['보강', '강사 변경'].includes(g.kind)) g.on = [...new Set(P.map((x) => x.title))];
    const mk = g.kind === '보강' && this.linked(g) && this.make(g), ok = mk && !mk.no; if (ok) g.on = [mk.title];
    const d = ds.length > 3 ? ds[0] + ' 외 ' + (ds.length - 1) + '일' : ds.join(', '), off = P.every((x) => x.to === 'x');
    const an = ok ? mk.when.split(' ')[0] + ' ' + mk.title + ' 보강 안내' : P.length ? d + (off ? ' 휴강 안내' : ' 강사 변경 안내') : '', ab = ok ? mk.on0 + ' 휴강한 수업을 아래와 같이 보강합니다.\n' + mk.when + ' ' + mk.title + (mk.t.h ? ' · ' + mk.t.h + ' 강사' : '') : !P.length ? '' : (sub ? '아래 수업이 변경됩니다.' : '아래 수업은 휴강합니다.') + '\n' + P.map((x) => x.when + ' ' + x.title + (!sub ? '' : ': ' + g.tch + ' 강사 → ' + x.to + ' 강사')).join('\n');
    if (an || g.i < 0) { if (!g.n || g.n === g.an) g.n = an; if (!g.bio || g.bio === g.ab) g.bio = ab; g.an = an; g.ab = ab; }
    this.setState({ err: '', f: g });
  }
  cancelMany(P) {
    const s = this.state, fix = (m, cls) => cls && cls.map((c) => { const q = P.filter((x) => x.m === m && x.id === c.id); return q.length ? { ...c, ov: { ...c.ov, ...Object.fromEntries(q.map((x) => [x.w, x.to === 'x' ? { ...x.t, x: true } : x.to === 'o' ? { ...x.t, x: false } : { ...x.t, h: x.to }])) } } : c; }).map((c) => { const q = P.filter((x) => x.back && x.m === m && x.id === c.id && c.ov[x.w]).filter((x) => { const b = this.base(c, x.w), o = c.ov[x.w]; return b && !o.x && b.d === o.d && b.s === o.s && b.e === o.e && who(c, b) === who(c, o); }); return q.length ? { ...c, ov: Object.fromEntries(Object.entries(c.ov).filter(([k]) => !q.some((x) => String(x.w) === k))) } : c; });
    const all = (m, g) => ({ ...g, cls: fix(m, g.cls), hist: g.hist.map((h) => ({ ...h, cls: fix(m, h.cls) })) });
    Object.entries(this.live).forEach(([m, g]) => { const q = P.filter((x) => x.m === +m); if (q.length) this.live[m] = { ...g, cls: g.cls.map((c) => { const L = q.filter((x) => x.id === c.id && atOf(c, x.w)); return L.length ? { ...c, ov: { ...c.ov, ...Object.fromEntries(L.map((x) => { const t = atOf(c, x.w); return [x.w, x.to === 'x' ? { ...t, x: true } : x.to === 'o' ? { ...t, x: false } : { ...t, h: x.to }]; })) } } : c; }) }; }); // 아직 공개하지 않은 다른 변경은 함께 공개되지 않게 한다
    const now = all(s.m, { cls: s.cls, hist: s.hist });
    return { cls: now.cls, hist: now.hist, store: Object.fromEntries(Object.entries(s.store).map(([m, g]) => [m, all(+m, g)])) };
  }
  at(c, w) { const o = c.ov[w] || c.rev.filter((r) => r.w <= w).pop(); return o && !o.v ? o : null; }
  commit(cls, note, more) {
    const s = this.state, T = ((more || {}).teachers || s.teachers).map((t) => t.n), ok = (n) => !n || T.includes(n) ? n : ''; // 삭제한 강사가 지난달 수업에서 다시 따라오지 않게 한다
    cls = cls.map((c) => ok(c.teacher) === c.teacher && c.rev.every((x) => ok(x.h) === x.h) ? c : { ...c, teacher: ok(c.teacher), rev: c.rev.map((x) => x.h === undefined ? x : { ...x, h: ok(x.h) }) });
    this.setState({ hist: [...s.hist, { cls: s.cls, off: s.off }], cls, changes: [...s.changes, note], modal: null, drag: null, err: '', ...(more || {}) });
  }
  grabM(ev, c, w) { if (this.state.as) return;
    if (this.state.m < NOW || ev.button || ev.pointerType === 'touch') return;
    if (this.off) this.off();
    const doc = ev.target.ownerDocument, x0 = ev.clientX, y0 = ev.clientY, o = this.at(c, w); let to = '', moved = false;
    const move = (e) => {
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return;
      moved = true; const el = doc.elementFromPoint(e.clientX, e.clientY), q = el && el.closest('[data-c]'); to = q ? q.getAttribute('data-c') : '';
      this.setState({ md: { id: c.id, w, to } });
    };
    const end = (ok) => {
      this.off(); if (!moved) return; this.dropped = Date.now(); this.setState({ md: null });
      if (ok && to) this.moveTo(c, w, o, +to.split('-')[0], +to.split('-')[1]);
    };
    const up = () => end(true), cancel = () => end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    this.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); this.off = null; };
  }
  weeksAfter(x, w) { return Array.from({ length: mi(this.state.m).weeks }, (_, k) => k).filter((k) => { const b = k > w && this.base(x, k), v = x.ov[k]; return b && !(v && v.v) && inM(this.state.m, k, b.d); }); }
  dropAsk(g, go) { // 끌어서 바꾼 수업. 뒤에 같은 수업이 남아 있으면 먼저 묻는다
    const c = this.state.cls.find((x) => x.id === g.id), o = this.at(c, g.w), t = { h: who(c, o), ...g.t };
    if (!go && this.weeksAfter(c, g.w).length) return this.setState({ drag: null, modal: 'ask', err: '', f: { t: c.title, w: g.w, d: o.d, drop: g } });
    if (go !== 'on') return this.apply(true, { id: c.id, w: g.w, t });
    const ov = { ...c.ov }; if (ov[g.w] && !ov[g.w].x) delete ov[g.w];
    this.apply(false, { id: c.id, w: g.w, t, cls: this.state.cls.map((x) => x.id === c.id ? { ...x, ov } : x) });
  }
  moveTo(c, w, o, w2, d2) {
    if (w2 === w && d2 === o.d) return;
    if (!inM(this.state.m, w2, d2)) return this.say('이 달에 없는 날짜입니다');
    if (w2 === w) return this.dropAsk({ id: c.id, w, t: { d: d2, s: o.s, e: o.e, ...(o.x ? { x: true } : {}) } });
    const t = { ...o, d: d2, h: who(c, o) }, one = { ...c, id: c.id[0] + 'v' + Date.now(), rev: [], ov: { [w2]: t } };
    this.commit([...this.state.cls.map((x) => x.id === c.id ? { ...x, ov: { ...x.ov, [w]: { ...o, v: true } } } : x), one], c.title + ' ' + this.dt(w, o.d) + ' 수업을 ' + this.dt(w2, d2) + ' ' + DAY[d2] + ' ' + hm(t.s) + '~' + hm(t.e) + '으로 옮김', this.state.roll[c.id] ? { roll: { ...this.state.roll, [one.id]: this.state.roll[c.id] } } : undefined);
    this.say('저장되었습니다.');
  }
  grab(ev, c, size) { if (this.state.as) return;
    if (this.state.m < NOW || ev.button || ev.pointerType === 'touch' || !this.grid) return;
    ev.stopPropagation(); this.moved = false; if (this.off) this.off();
    const r = this.grid.getBoundingClientRect(), x0 = ev.clientX, y0 = ev.clientY, o = this.at(c, this.state.week);
    let last = null;
    const move = (e) => {
      if (!this.moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return;
      this.moved = true;
      const dm = Math.round((e.clientY - y0) / r.height * SPAN / 5) * 5, len = o.e - o.s;
      if (size) last = { d: o.d, s: o.s, e: Math.min(T0 + SPAN, Math.max(o.s + 20, o.e + dm)) };
      else {
        const s = Math.min(T0 + SPAN - len, Math.max(T0, o.s + dm));
        last = { d: this.state.mode === 'day' ? o.d : Math.min(6, Math.max(0, o.d + Math.round((e.clientX - x0) / r.width * 7))), s, e: s + len };
      }
      this.setState({ drag: { id: c.id, ...last } });
    };
    const end = (ok) => {
      this.off(); if (this.moved) this.dropped = Date.now(); this.moved = false;
      if (ok && last && !inM(this.state.m, this.state.week, last.d)) { this.setState({ drag: null }); this.say('이 달에 없는 날짜입니다'); }
      else if (ok && last && (last.d !== o.d || last.s !== o.s || last.e !== o.e)) this.dropAsk({ id: c.id, w: this.state.week, t: { ...last, ...(o.x ? { x: true } : {}) } });
      else this.setState({ drag: null });
    };
    const up = () => end(true), cancel = () => end(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    this.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); this.off = null; };
  }
  base(c, w) { const o = c.rev.filter((r) => r.w <= w).pop(); return o && !o.v ? o : null; }
  from() { return this.state.m === NOW ? firstWeek(NOW) : 0; }
  edit(c, w) {
    if (this.state.as) return;
    if (this.state.m < NOW) return this.say('지난 시간표는 보기만 할 수 있습니다.');
    const wk = w === undefined ? this.state.week : w, ov = c.ov[wk], b = this.base(c, wk), solo = !b || !!ov && !ov.x, t = solo ? this.at(c, wk) : b;
    const sib = solo ? [c] : this.state.cls.filter((x) => { const y = !x.gone && x.title === c.title && this.base(x, wk); return y && y.s === t.s && y.e === t.e; }), ds = [...new Set(sib.map((x) => solo ? t.d : this.base(x, wk).d))].sort();
    this.setState({ modal: 'class', err: '', f: { ...c, w: wk, solo, d0: t.d, grp: sib.map((x) => x.id), gds: ds, teacher: who(c, t), cx: !!(ov && ov.x), cap: String(c.cap), days: ds, s: hm(t.s), e: hm(t.e), du: String(t.e - t.s), nt: '', nr: '' } });
  }
  fresh(src) {
    const t = src && (this.at(src, this.state.week) || src.rev[0] || Object.values(src.ov)[0]);
    return src ? { id: null, from: src.id, title: src.title, teacher: src.teacher, cap: String(src.cap), lv: src.lv, room: src.room, days: [], s: hm(t.s), e: hm(t.e), du: String(t.e - t.s), nt: '', nr: '' }
      : { id: null, from: '', title: '', teacher: '', cap: '', lv: (this.lvIds().find((i) => !this.state.lvs.find((x) => x.id === i).end)) || '', room: (this.state.rooms.find((x) => !x.end) || { id: '' }).id, days: [0], s: '', e: '', du: '', nt: '', nr: '' };
  }
  addAt(w, d, t) { // 달력의 빈칸을 눌러 그 날짜로 클래스 등록
    const s = this.state; if (s.as || Date.now() - (this.dropped || 0) < 300 || s.m < NOW || !inM(s.m, w, d)) return;
    if (iso(s.m, dayOf(s.m, w, d).getDate()) < today) return this.say('지난 날짜에는 추가할 수 없습니다.');
    this.setState({ modal: 'class', err: '', f: { ...this.fresh(), days: [d], at: { w, d }, rep: true, ...(t === undefined ? {} : { s: hm(t), e: hm(t + 60), du: '60' }) } });
  }
  times(k, v) {
    const f = { ...this.state.f, [k]: v }; if (k === 'du') f.du = v.replace(/\D/g, '').slice(0, 3);
    const a = mm(f.s), b = mm(f.e), du = +f.du;
    if (k === 'e') { if (a >= 0 && b > a) f.du = String(b - a); }
    else if (a >= 0 && du > 0) f.e = a + du < 1440 ? hm(a + du) : '';
    else if (k === 's' && a >= 0 && b > a) f.du = String(b - a);
    else if (k === 'du' && a >= 0) f.e = '';
    this.setState({ err: '', f });
  }
  read(any, g) { // 창에 입력한 내용을 확인해 수업 값으로 만든다
    const { teachers } = this.state, f = g || this.state.f, s = mm(f.s), e = mm(f.e);
    const fail = !f.title.trim() ? '클래스 이름을 입력해 주세요.' : !any && !f.days.length ? '요일을 선택해 주세요.' : !f.s ? '시작 시간을 입력해 주세요.' : !f.e ? '수업 시간이나 종료 시간을 입력해 주세요.' : !(e > s) ? '종료 시간을 시작 시간보다 늦게 입력해 주세요.' : s < T0 || e > T0 + SPAN ? '오전 7시부터 밤 12시 사이로 입력해 주세요.' : f.teacher === '+' && !f.nt.trim() ? '강사 이름을 입력해 주세요.' : '';
    if (fail) return { fail };
    const made = (v, L, name, x) => { if (v !== '+') return [v, null]; const t = (name || '').trim(), old = L.find((y) => y.t.trim() === t); return old ? [old.id, old.end ? L.map((y) => y === old ? { ...y, end: false } : y) : null] : [x.id, [...L, { ...x, t }]]; };
    if (f.room === '+' && !(f.nr || '').trim()) return { fail: '홀 이름을 입력해 주세요.' };
    const [rmId, rmNew] = made(f.room, this.state.rooms, f.nr, { id: 'r' + Date.now() });
    const nt = f.teacher === '+' ? f.nt.trim() : '', teacher = nt || f.teacher;
    if (rmNew) this.r0 = [...this.r0, ...rmNew.filter((x) => !this.state.rooms.some((y) => y.id === x.id))];
    const more = { ...(nt && !teachers.some((t) => t.n === nt) ? { teachers: [...teachers, { n: nt, bio: '', ok: false, k: freeK(teachers) }] } : {}), ...(rmNew ? { rooms: rmNew } : {}) };
    return { s, e, teacher, more, data: { title: f.title.trim(), teacher, cap: f.cap.replace(/\D/g, ''), lv: f.lv, room: rmId } };
  }
  saveClass(scope, g, L) { // scope: 'one' 이 수업만, 'on' 이후 일정도. 비어 있으면 필요할 때 묻는다
    const cls = L || this.state.cls, f = g || this.state.f, got = this.read(false, f); if (got.fail) return this.setState({ err: got.fail });
    const { s, e, teacher, more, data } = got;
    if (!f.id) {
      const at = f.at, m = this.state.m, wOf = (d) => !at ? 0 : f.rep && d < at.d ? at.w + 1 : at.w, miss = at && f.days.find((d) => wOf(d) >= mi(m).weeks || !inM(m, wOf(d), d));
      if (at && miss !== undefined) return this.setState({ err: f.rep ? '이 달에 남은 ' + DAY[miss] + '요일이 없습니다.' : '그 주의 ' + DAY[miss] + '요일은 이 달이 아닙니다.' });
      const add = f.days.map((d, i) => ({ id: 'n' + Date.now() + i, ...data, ...(at && !f.rep ? { rev: [], ov: { [at.w]: { d, s, e, h: teacher } } } : { rev: [{ w: wOf(d), d, s, e }], ov: {} }) }));
      this.commit([...cls, ...add], data.title + ' 추가 (' + (at && !f.rep ? f.days.map((d) => this.dt(at.w, d) + ' ' + DAY[d]).join(', ') : (at ? this.dt(at.w, at.d) + '부터 매주 ' : '') + f.days.map((d) => DAY[d]).join('·')) + ' ' + f.s + ')', more);
      return this.say('저장되었습니다.');
    }
    const c = cls.find((x) => x.id === f.id), wk = f.w, t = f.solo ? this.at(c, wk) : this.base(c, wk), was = who(c, t), swap = was !== teacher, D = f.days;
    const same = ['title', 'lv', 'room'].every((k) => c[k] === data[k]) && String(c.cap) === data.cap, { teacher: _t, ...d0 } = data;
    if (f.solo && this.weeksAfter(c, wk).length) {
      const moved = D[0] !== t.d || t.s !== s || t.e !== e;
      if (!moved && !swap && same) return this.setState({ modal: null });
      if (!scope) return this.setState({ modal: 'ask', err: '', f: { back: { ...f, sig0: this.f0 }, t: c.title, w: wk, d: f.d0 } });
      if (scope === 'on') { const b = this.base(c, wk), ov = { ...c.ov }; if (b) { delete ov[wk]; return this.saveClass('on', { ...f, solo: false, d0: b.d, grp: [c.id], gds: [b.d] }, cls.map((x) => x.id === c.id ? { ...x, ov } : x)); } }
    }
    const only = f.solo && !same && c.rev.length > 0;
    if (f.solo && !only) {
      if (!swap && same && t.d === D[0] && t.s === s && t.e === e) return this.setState({ modal: null });
      if (!inM(this.state.m, wk, D[0])) return this.setState({ err: '이 달에 없는 날짜입니다. 다른 요일을 선택해 주세요.' });
      return this.apply(true, { id: c.id, w: wk, t: { d: D[0], s, e, h: teacher, ...(t.x ? { x: true } : {}) }, data: d0, more });
    }
    const inn = (w, d) => w < mi(this.state.m).weeks && inM(this.state.m, w, d), B = f.grp.map((id) => cls.find((x) => x.id === id)), miss = D.filter((d) => !f.gds.includes(d)), set = { ...c, ...d0 }, stamp = Date.now();
    const when = this.dt(wk, f.d0) + ' ' + DAY[f.d0], diff = (a, b) => [a !== b && a + ' → ' + b, swap && '강사 변경: ' + (was || '미정') + ' → ' + (teacher || '미정')].filter(Boolean).join(', ') || '정보 수정';
    const time = f.gds.join() !== D.join() || t.s !== s || t.e !== e;
    if (!time && !swap && same) return this.setState({ modal: null });
    const later = !f.solo && B.some((x) => Array.from({ length: mi(this.state.m).weeks }, (_, k) => k).some((k) => { const b = k >= wk && this.base(x, k), v = x.ov[k]; return b && !(v && v.v) && inn(k, b.d) && (k > wk || b.d > f.d0); }));
    if (!scope && later) return this.setState({ modal: 'ask', err: '', f: { back: { ...f, sig0: this.f0 }, t: c.title, w: wk, d: f.d0 } });
    if (only || scope === 'one') { // 누른 날만 바꾼다. 이름이나 레벨까지 바뀌면 그날만 따로 떼어 낸다
      const d1 = D.includes(f.d0) ? f.d0 : miss[0], rest = miss.filter((d) => d !== d1), gone = f.gds.filter((d) => d !== f.d0 && !D.includes(d)), far = [d1, ...rest].find((d) => d !== undefined && !inn(wk, d));
      if (far !== undefined) return this.setState({ modal: 'class', f, err: '그 주의 ' + DAY[far] + '요일은 이 달이 아닙니다.' });
      const cur = this.at(c, wk) || t, val = { d: d1, s, e, h: teacher, ...(cur.x && d1 === cur.d ? { x: true } : {}) };
      const out = cls.map((x) => { const b = B.includes(x) && (this.base(x, wk) || this.at(x, wk)); if (x.id === c.id) return { ...x, ov: { ...x.ov, [wk]: d1 === undefined || !same ? { ...cur, v: true } : val } }; return b && gone.includes(b.d) ? { ...x, ov: { ...x.ov, [wk]: { ...b, v: true } } } : x; });
      if (!same && d1 !== undefined && this.state.roll[c.id]) more.roll = { ...this.state.roll, ['n' + stamp]: this.state.roll[c.id] };
      if (!same && d1 !== undefined) out.push({ ...set, id: 'n' + stamp, gone: false, rev: [], ov: { [wk]: val } });
      rest.forEach((d, i) => out.push({ ...set, id: 'm' + stamp + i, gone: false, rev: [], ov: { [wk]: { d, s, e, h: teacher } } }));
      const a = DAY[t.d] + ' ' + hm(t.s) + '~' + hm(t.e), b = D.length ? [d1, ...rest].filter((d) => d !== undefined).map((d) => DAY[d]).join('·') + ' ' + hm(s) + '~' + hm(e) : a;
      this.commit(out, data.title + ' ' + this.dt(wk, f.d0) + ' 하루만 ' + diff(a, b), more); return this.say('저장되었습니다.');
    }
    const w0 = Math.max(wk, this.from()), at0 = (d) => w0 === wk && d < f.d0 ? w0 + 1 : w0, add = [...miss]; // 같은 주라도 누른 날보다 앞선 수업은 그대로 둔다
    const P = B.map((x) => { const o = this.base(x, wk), d = D.includes(o.d) ? o.d : add.shift(); return { id: x.id, o, w: at0(o.d), t: d === undefined ? null : { d, s, e, h: swap ? teacher : who(x, o) } }; }).concat(add.map((d) => ({ id: null, w: at0(d), t: { d, s, e, h: teacher } })));
    const out = [], apart = [];
    cls.forEach((x) => {
      const q = P.find((y) => y.id === x.id); if (!q) return out.push(x);
      const n = this.onward(x, q.t, q.w), past = Array.from({ length: q.w }, (_, k) => k).some((k) => { const o = this.at(x, k); return o && inn(k, o.d); });
      if (same || !q.t || !past) return out.push({ ...x, ...(q.t ? d0 : {}), ...n });
      const old = ([k]) => +k < q.w, cut = Object.entries(n.ov); // 지난 수업의 이름과 레벨은 남기고 이후 수업만 새로 만든다
      out.push({ ...x, rev: [...x.rev.filter((v) => v.w < q.w), { ...q.o, w: q.w, v: true }], ov: Object.fromEntries(cut.filter(old)) });
      if (this.state.roll[x.id]) more.roll = { ...this.state.roll, ...more.roll, ['n' + stamp + apart.length]: this.state.roll[x.id] };
      apart.push({ ...x, ...d0, id: 'n' + stamp + apart.length, rev: [{ ...q.t, w: q.w }], ov: Object.fromEntries(cut.filter((z) => !old(z))) });
    });
    P.filter((q) => !q.id).forEach((q, i) => out.push({ ...set, id: 'm' + stamp + i, gone: false, rev: [{ w: q.w, ...q.t }], ov: {} }));
    const a = this.dayText(P.filter((q) => q.o).map((q) => q.o)), b = this.dayText(P.filter((q) => q.t).map((q) => q.t)), from = w0 === wk ? this.dt(wk, f.d0) : '이번 주';
    const ask = this.askMove(wk, f.d0);
    this.commit([...out, ...apart], data.title + ' ' + from + '부터 이 달 끝까지 ' + diff(a, b), more);
    this.say('저장되었습니다.'); ask();
  }
  dayText(a) { const t = a[0]; return [...new Set(a.map((x) => x.d))].sort().map((d) => DAY[d]).join('·') + ' ' + hm(t.s) + '~' + hm(t.e); }
  onward(c, t, week) {
    const ov = {}; // 하루만 바꾼 내용(휴강, 대체 강사, 옮긴 날)은 그대로 두고 나머지만 새 값으로 바꿈
    Object.entries(c.ov).forEach(([k, o]) => {
      const b = +k >= week && this.base(c, +k); if (!b) { ov[k] = o; return; }
      if (o.v) { ov[k] = o; return; } if (!t) { if (!o.x && o.d !== b.d) ov[k] = o; return; } if (o.x && t.d !== b.d) return;
      const mt = o.s !== b.s || o.e !== b.e; ov[k] = { ...o, d: o.d !== b.d ? o.d : t.d, s: mt ? o.s : t.s, e: mt ? o.e : t.e, h: who(c, o) !== who(c, b) ? who(c, o) : t.h === undefined ? who(c, b) : t.h };
    });
    const { x: _x, ...n } = t || { ...(this.base(c, week) || c.rev[c.rev.length - 1]), v: true };
    return { ov, rev: [...c.rev.filter((r) => r.w < week), { ...n, w: week }] };
  }
  apply(once, g) {
    const s = this.state, f = g || s.f, week = f.w === undefined ? s.week : f.w, cls = f.cls || s.cls, c = cls.find((x) => x.id === f.id); let t = f.t;
    const n = { ...c, ...(f.data || {}) };
    const o = this.at(c, week), h = t.h === undefined ? who(c, o) : t.h, swap = h !== who(c, o), time = o.d !== t.d || o.s !== t.s || o.e !== t.e; t = { d: t.d, s: t.s, e: t.e, h, ...(t.x ? { x: true } : {}) };
    if (once) n.ov = { ...c.ov, [week]: t };
    else Object.assign(n, this.onward(c, t, week));
    const note = n.title + ' ' + (once ? this.dt(week, t.d) + ' 하루만 ' : this.dt(week, t.d) + '부터 이 달 끝까지 ') + (t.x ? '휴강' : [(time || !swap) && DAY[t.d] + ' ' + hm(t.s) + '~' + hm(t.e), swap && '강사 변경: ' + (who(c, o) || '미정') + ' → ' + (h || '미정')].filter(Boolean).join(', '));
    const ask = !once && this.askMove(week, o.d);
    this.commit(cls.map((x) => x.id === c.id ? n : x), note, f.more);
    this.say('저장되었습니다.'); if (ask) ask();
  }
  blocks(wk, all) {
    const { cls, drag, teachers, m, off } = this.state, one = this.state.mode === 'day' && !all, week = wk === undefined ? this.state.week : wk;
    const L = cls.filter((c) => !c.gone && true).map((c) => ({ c, t: drag && drag.id === c.id ? { ...drag, h: who(c, this.at(c, week)) } : this.at(c, week) })).filter((x) => x.t && (all || this.sees(x.c, x.t)) && (!one || x.t.d === this.state.day) && inM(m, week, x.t.d)).sort((a, b) => a.t.d - b.t.d || a.t.s - b.t.s);
    let group = [], end = 0, day = -1; const seal = () => { const n = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => { g.n = n; }); group = []; };
    L.forEach((x) => {
      if (x.t.d !== day || x.t.s >= end) { seal(); end = 0; day = x.t.d; }
      let i = 0; while (group.some((g) => g.lane === i && g.t.e > x.t.s)) i++;
      x.lane = i; group.push(x); end = Math.max(end, x.t.e);
    }); seal();
    return L.map(({ c, t, lane, n }) => {
      const tn = who(c, t), ti = teachers.findIndex((x) => x.n === tn), k = ti < 0 ? ['#F3F2F5', '#BDB5C9'] : TINT[teachers[ti].k];
      const isOff = !!t.x || !!off[dayOf(m, week, t.d).getDate()];
      const note = isOff ? '휴강' : (tn || '강사 미정') + ' · ' + (one ? this.rmT(c.room) + ' · ' : '') + (c.cap ? c.cap + '명' : '인원 입력 필요');
      return {
        d: t.d, off: isOff, title: (c.mk ? '[보강] ' : '') + c.title, time: n > 1 && !one ? hm(t.s) + '~' : hm(t.s) + '~' + hm(t.e), note, full: hm(t.s) + '~' + hm(t.e), sub: isOff ? '휴강' : [tn || '강사 미정', this.rmT(c.room), c.cap && c.cap + '명'].filter(Boolean).join(' · '), nc: '#4A4652', nw: 400,
        label: DAY[t.d] + '요일 ' + hm(t.s) + ' ' + c.title + ', ' + note + ', 수정', l: one ? lane / n * 100 + 0.3 : (t.d + lane / n) / 7 * 100 + 0.3, w: one ? 100 / n - 0.6 : 100 / 7 / n - 0.6, y: (t.s - T0) / SPAN * PX + 1, h: (t.e - t.s) / SPAN * PX - 2,
        bg: k[0], bd: k[1], op: drag && drag.id === c.id ? 0.8 : isOff ? 0.5 : 1,
        down: (e) => this.grab(e, c, false), size: (e) => this.grab(e, c, true), id: c.id, downM: (e) => this.grabM(e, c, week), openM: () => { if (Date.now() - (this.dropped || 0) < 300) return; this.setState({ week }); this.edit(c, week); }, open: () => { if (Date.now() - (this.dropped || 0) > 300) this.edit(c); }
      };
    });
  }
  passFor(x, day) { // 그날 쓸 수 있는 수강권 중 먼저 끝나는 것
    return x.ps.filter((k) => k.s <= day && (!k.e || k.e >= day) && (!k.counted || +k.left > 0)).sort((a, b) => (a.e || '9') < (b.e || '9') ? -1 : 1)[0]; }
  mark(key, list, v) { // 출석하면 횟수권에서 1회를 빼고, 취소하거나 결석으로 바꾸면 돌려준다
    const s = this.state, day = key.split('|')[0], row = { ...(s.marks[key] || {}) }; let studs = s.studs;
    list.forEach((id) => {
      const old = row[id] || {}, add = (kid, n) => { studs = studs.map((x) => x.id !== id ? x : { ...x, ps: x.ps.map((k) => k.id === kid && k.counted ? { ...k, left: String(+k.left + n) } : k) }); };
      if (old.v === 'o' && old.k) add(old.k, 1);
      const keep = old.add ? { add: true, ...(old.mu ? { mu: old.mu } : {}) } : {}, x = studs.find((y) => y.id === id);
      if (old.v === v) { row[id] = keep; return; }
      const k = v === 'o' && !keep.mu ? this.passFor(x, day) : null, m = v === 'x' && !old.add ? this.muPass(x, day) : null; if (k) add(k.id, -1); row[id] = { ...keep, v, k: k ? k.id : '', ...(m ? { mu: m.id } : {}) };
    });
    this.setState({ studs, marks: { ...s.marks, [key]: row } });
  }
  // 결석 보강. 수강권의 bk는 기간 동안 보강할 수 있는 횟수. 결석한 줄의 mu는 보강이 생긴 수강권, 이 날만 넣은(add) 줄의 mu는 보강을 쓴 수강권
  muPass(x, day) { return x.ps.find((k) => +k.bk > 0 && k.s <= day && (!k.e || k.e >= day)); }
  muOf(x, k) { let got = 0, used = 0; Object.values(this.state.marks).forEach((row) => { const z = row[x.id]; if (z && z.mu === k.id) { if (z.add) used += 1; else if (z.v === 'x') got += 1; } }); return { used, left: Math.max(0, Math.min(+k.bk, got) - used) }; }
  // ---- 정기 수강생과 수업 ----
  // roll[수업][수강생] = { s, e }: s부터 e까지 매주 듣는다. 수업 번호는 달이 바뀌어도 그대로라 시간이나 강사만 바뀐 수업은 명단이 따라간다
  isReg(k) { return /^(주 |정기)/.test(k.rule || ''); }
  needOf(k) { return +(/^주 (\d+)/.exec(k.rule || '') || [])[1] || 1; }
  grid1(m) { const s = this.state; return m === s.m ? s : s.store[m]; }
  slots(m) { // 그 달에 매주 하는 수업
    const g = this.grid1(m); if (!g || !g.cls) return [];
    return g.cls.filter((c) => !c.gone && c.rev.length && !c.rev[c.rev.length - 1].v).map((c) => { const t = c.rev[c.rev.length - 1]; return { id: c.id, title: c.title, lv: c.lv, cap: +c.cap || 0, d: t.d, s: t.s, h: who(c, t) || '', w: DAY[t.d] + ' ' + hm(t.s), t: '[' + DAY[t.d] + '] ' + hm(t.s) + ' ' + c.title }; }).sort((a, b) => a.d - b.d || a.s - b.s);
  }
  slotM(day) { // 시작일에 맞는 달. 그 달 시간표가 아직 없으면 가장 가까운 지난 달, 그것도 없으면 다음 달
    const a = day > today ? day : today, m = +a.slice(0, 4) * 12 + +a.slice(5, 7) - 1, has = (x) => this.slots(x).length; for (let i = m; i >= NOW; i--) if (has(i)) return i; for (let i = m; i <= MAX; i++) if (has(i)) return i; return -1;
  }
  onRoll(r, day) { return !!r && (!r.s || r.s <= day) && (!r.e || r.e >= day); }
  takes(u, day, m) { const r = this.state.roll; return this.slots(m).filter((x) => { const z = (r[x.id] || {})[u]; return z && !(z.e && z.e < day); }); }
  cutRoll(roll, id, u, day) { const z = (roll[id] || {})[u]; if (!z) return roll; const row = { ...roll[id] }; if (z.s && z.s >= day) delete row[u]; else if (!z.e || z.e >= day) row[u] = { ...z, e: plus(day, -1) }; return { ...roll, [id]: row }; }
  addRoll(roll, id, u, day) { const z = (roll[id] || {})[u]; if (z && !z.e && (!z.s || z.s <= day)) return roll; return { ...roll, [id]: { ...roll[id], [u]: { s: day, e: '' } } }; }
  setSlots(roll, u, ids, day, m) { const a = day > today ? day : today; this.slots(m).forEach((x) => { roll = ids.includes(x.id) ? this.addRoll(roll, x.id, u, a) : this.cutRoll(roll, x.id, u, a); }); return roll; }
  lost() { // 수강권은 남았는데 들을 수업이 모자란 정기 수강생. 이번 달부터 시간표가 있는 달을 차례로 보고, 처음 생긴 달만 알린다
    const s = this.state, seen = {}, out = [];
    for (let m = NOW; m <= MAX; m++) {
      const L = this.slots(m), a0 = iso(m, 1) > today ? iso(m, 1) : today, z0 = iso(m, 31); if (!L.length) continue;
      s.studs.forEach((x) => { const k = x.ps.find((y) => this.isReg(y) && y.s <= z0 && (!y.e || y.e >= a0)); if (!k || seen[x.id]) return; const day = k.s > a0 ? k.s : a0, own = Object.keys(s.roll).filter((id) => { const z = s.roll[id][x.id]; return z && !(z.e && z.e < day); }), keep = own.filter((id) => L.some((y) => y.id === id)); if (keep.length >= this.needOf(k)) return;
        const old = own.filter((id) => !keep.includes(id) && this.slotT(id, m)); seen[x.id] = 1; out.push({ m, day, x, k, old, n: this.needOf(k) - keep.length }); });
    }
    return out;
  }
  slotT(id, m) { for (let i = m; i >= MIN; i--) { const g = this.grid1(i), c = g && g.cls && g.cls.find((y) => y.id === id && y.rev.length), t = c && [...c.rev].reverse().find((y) => !y.v); if (t) return { title: c.title, d: t.d, s: t.s, t: '[' + DAY[t.d] + '] ' + hm(t.s) + ' ' + c.title }; } return null; }
  mvRoll(roll, us, from, to, day) { us.forEach((u) => { roll = this.cutRoll(roll, from, u, day); if (to) roll = this.addRoll(roll, to, u, day); }); return roll; }
  moveAll(us, from, to, day) { this.setState({ roll: this.mvRoll(this.state.roll, us, from, to, day) }); }
  endDay(id, m) { // 그 달에 수업이 중간에 끝나면 마지막 수업 다음 날. 그 전까지는 원래 수업을 듣는다
    const g = this.grid1(m), c = g && g.cls && g.cls.find((x) => x.id === id && !x.gone); let z = ''; if (c) for (let w = 0; w < mi(m).weeks; w++) { const o = this.at(c, w); if (o && inM(m, w, o.d)) z = plus(iso(m, dayOf(m, w, o.d).getDate()), 1); } return z;
  }
  askMove(w, d) { // 매주 하는 수업을 바꾸거나 지우기 전에 불러 두고, 저장한 뒤에 부르면 정기 수강생을 어떻게 할지 묻는다
    const s0 = this.state, m = s0.m, a = this.slots(m), r0 = s0.roll, dd = iso(m, dayOf(m, w, d).getDate()), day = dd > today ? dd : today;
    return () => this.setState({}, () => {
      const s = this.state, N = this.slots(m), on = (o) => s.studs.filter((x) => { const z = (r0[o.id] || {})[x.id]; return z && !(z.e && z.e < day); }); if (s.as || s.m !== m || !this.props.be.students) return;
      const g = a.map((o) => ({ o, n: N.find((x) => x.id === o.id) || N.find((x) => r0[o.id] && s.roll[x.id] === r0[o.id] && !a.some((y) => y.id === x.id)) || null, us: on(o) })).filter(({ o, n, us }) => us.length && (!n || ['d', 's', 'h', 'title', 'lv'].some((k) => o[k] !== n[k])));
      if (g.length) this.setState({ modal: 'mq', err: '', f: { m, day, g, to: {} } });
    });
  }
  countOf(id, day) { const r = this.state.roll[id] || {}; return this.state.studs.filter((x) => r[x.id] && !(r[x.id].e && r[x.id].e < day)).length; }
  regular(f, m) { // 수강권 창의 수업 고르기, 수업별 명단, 바뀐 수업 옮기기
    const s = this.state, up = (o) => this.setState({ err: '', f: { ...this.state.f, ...o } }), on = (m === 'give' || m === 'stu' && !f.id) && !!f.pn && this.isReg(f), sm = on ? this.slotM(f.s || today) : -1, P = s.prices.find((x) => x.n === f.pn), ok = (x) => !P || !P.cls.length && !(P.lvs || []).length || P.cls.includes(x.title) || (P.lvs || []).includes(x.lv), need = on ? this.needOf(f) : 0, sl = f.sl || [], day0 = f.s > today ? f.s : today;
    const L = on && sm >= 0 ? this.slots(sm).filter((x) => ok(x) || sl.includes(x.id)) : [], full = sl.length >= need, opt = (x, day) => x.t + (x.h ? ' · ' + x.h : '') + ' · ' + this.countOf(x.id, day) + (x.cap ? '/' + x.cap : '') + '명';
    const G = {}, A = m === 'mv' || s.view === 'stu' ? this.lost() : []; A.forEach((q) => { (q.old.length ? q.old.slice(0, q.n) : ['']).forEach((id) => { const k = q.m + '|' + id; (G[k] = G[k] || { k, id, m: q.m, day: q.day, L: [] }).L.push(q); }); });
    Object.values(G).forEach((g) => { const z = g.id && this.endDay(g.id, g.m); if (z > g.day) g.day = z; });
    const near = (g) => { // 이름과 요일이 같은 수업, 없으면 이름이 같은 남은 수업을 요일 순서대로 짝지어 미리 골라 둔다
      const o = this.slotT(g.id, g.m); if (!o) return ''; const c = this.slots(g.m).filter((x) => !g.L.every((z) => { const y = (s.roll[x.id] || {})[z.x.id]; return y && !(y.e && y.e < g.day); })), day = c.find((x) => x.title === o.title && x.d === o.d); if (day) return day.id;
      const kin = Object.values(G).filter((y) => y.m === g.m && y.id).map((y) => ({ y, t: this.slotT(y.id, y.m) })).filter((y) => y.t.title === o.title), same = c.filter((x) => x.title === o.title && !kin.some((y) => y.t.d === x.d)), rest = kin.filter((y) => !c.some((x) => x.title === o.title && x.d === y.t.d)).sort((a, b) => a.t.d - b.t.d), z = same[rest.findIndex((y) => y.y === g)] || same[0] || c.find((x) => x.d === o.d && x.s === o.s); return z ? z.id : '';
    };
    const rs = m === 'rs', now = rs ? this.slotOf(f.m, f.slot) : null, old = rs && f.m < NOW, key = rs ? f.on + '|' + f.slot : '', mk = s.marks[key] || {}, reg = (u) => this.regOn(f.slot, u, f.day), R = rs ? this.inClass(f.slot, f.on).sort((a, b) => reg(b.id) - reg(a.id)) : [], pk = (f.pk || []).filter((u) => R.some((x) => x.id === u)), q = (f.q || '').trim(), qd = q.replace(/\D/g, '');
    const fullR = !!now && +now.cap > 0 && R.filter((x) => (mk[x.id] || {}).v !== 'x').length >= +now.cap, md1 = (d) => +d.slice(5, 7) + '월 ' + +d.slice(8) + '일';
    return {
      slOn: on, slT: need > 1 || /^주/.test(f.rule || '') ? '매주 들을 수업 ' + sl.length + '/' + need : '매주 들을 수업', slM: sm >= 0 ? mn(sm) + '월 시간표' : '', slNone: on && !L.length, ...(() => { const ds = [...new Set(L.map((x) => x.d))], pick = L.filter((x) => sl.includes(x.id)), d0 = ds.includes(f.sd) ? f.sd : pick.length ? pick[0].d : ds[0];
        return { slDays: ds.map((d) => { const c = pick.filter((x) => x.d === d).length; return { t: DAY[d], l: DAY[d] + '요일' + (c ? ', ' + c + '개 선택함' : ''), on: d === d0 ? 'true' : 'false', go: () => up({ sd: d }) }; }), slPick: pick.map((x) => ({ t: x.t, del: () => up({ sd: d0, sl: sl.filter((i) => i !== x.id) }) })),
          slList: L.filter((x) => x.d === d0).map((x) => { const y = sl.includes(x.id); return { t: hm(x.s) + ' ' + x.title, h: [x.h || '강사 미정', this.countOf(x.id, day0) + (x.cap ? '/' + x.cap : '') + '명'].join(' · '), fc: x.cap && this.countOf(x.id, day0) >= x.cap && !y ? '#B02A35' : '#66636E', on: y, no: !y && full && need > 1, bg: y ? '#F6F1FE' : '#FFFFFF', go: () => up({ sd: d0, sl: y ? sl.filter((i) => i !== x.id) : need === 1 ? [x.id] : [...sl, x.id] }) }; }) }; })(),
      slLack: on && L.length > 0 && !sl.length,
      mvN: new Set(A.map((q) => q.x.id)).size, mvT: (() => { const c = A.filter((q) => q.old.length).length, n = A.length - c; return [c && '수업이 바뀌거나 없어진 수강생 ' + c + '명', n && '수업을 정하지 않은 수강생 ' + n + '명'].filter(Boolean).join(', '); })(), mvOpen: () => this.setState({ modal: 'mv', err: '', f: { to: {} } }), mMv: m === 'mv',
      mvG: m === 'mv' ? Object.values(G).sort((a, b) => a.m - b.m || !a.id - !b.id).map((g) => { const o = this.slotT(g.id, g.m), to = (f.to || {})[g.k] === undefined ? near(g) : f.to[g.k], c = this.slots(g.m); return { t: o ? o.t : '수업을 정하지 않음', d: mn(g.m) + '월' + (o ? '에 없는 수업 · ' : ' · ') + g.L.length + '명', names: g.L.map((z) => z.x.n).join(', '), to, l: (o ? o.t : '수업 미정') + ' 대신 들을 수업', opts: c.map((x) => ({ v: x.id, t: opt(x, g.day) })), no: !to, bt: '이동하기', bulk: !!o,
        set: (e) => up({ to: { ...f.to, [g.k]: e.target.value } }), go: () => { this.moveAll(g.L.map((z) => z.x.id), g.id, to, g.day); this.say(g.L.length + '명을 이동했습니다.'); }, one: g.L.map((z) => ({ t: z.x.n, go: () => this.openGive(z.x, z.k) })) }; }) : [], mvDone: m === 'mv' && !A.length,
      mMq: m === 'mq', mqD: m === 'mq' ? +f.day.slice(5, 7) + '월 ' + +f.day.slice(8) + '일부터 바뀝니다.' : '', mqG: m === 'mq' ? f.g.map(({ o, n, us }) => ({ t: o.t, d: n ? '바뀐 수업: ' + [n.t, n.h !== o.h && (n.h || '강사 미정')].filter(Boolean).join(' · ') : '삭제한 수업', c: us.length + '명', names: us.map((x) => x.n).join(', '), l: o.t + ' 정기 수강생이 들을 수업', no: n ? '바뀐 수업 계속 듣기' : '나중에 정하기', to: f.to[o.id] || '', set: (e) => up({ to: { ...f.to, [o.id]: e.target.value } }), opts: this.slots(f.m).filter((x) => !n || x.id !== n.id).map((x) => ({ v: x.id, t: opt(x, f.day) })) })) : [],
      mqGo: () => { let roll = s.roll; f.g.forEach(({ o, n, us }) => { if (f.to[o.id]) roll = this.mvRoll(roll, us.map((x) => x.id), n ? n.id : o.id, f.to[o.id], f.day); }); this.setState({ roll, modal: null, err: '' }); this.say('저장되었습니다.'); },
      mRs: rs, rsN: '전체 선택 (' + pk.length + '/' + R.length + ')', rsAllX: R.length && pk.length === R.length ? 'true' : 'false', rsNone: rs && !R.length,
      rsAllT: R.length && pk.length === R.length ? '전체 해제' : '전체 선택', rsAll: () => up({ pk: pk.length === R.length ? [] : R.map((x) => x.id) }), rsList: R.map((x) => { const y = pk.includes(x.id), r = reg(x.id), k = (mk[x.id] || {}).k ? x.ps.find((z) => z.id === mk[x.id].k) : this.passFor(x, f.on); return { t: x.n, chip: (mk[x.id] || {}).add && mk[x.id].mu ? '보강' : k ? k.kind : '', reg: r, dL: x.n + ' 삭제하기', dOn: r ? !old : !!mk[x.id],
        // 매주 오는 사람은 이 날부터 계속, 나머지는 이 날 명단에서만 빠진다. 출석을 표시한 사람은 횟수가 걸려 있어 남긴다
        del: () => { if (r) { this.moveAll([x.id], f.slot, '', f.day); return this.say(x.n + ' 님을 ' + md1(f.day) + ' 수업부터 삭제했습니다.'); } if ((mk[x.id] || {}).v) return this.say('출석이나 결석 표시를 먼저 취소해 주세요.'); this.setState({ marks: { ...s.marks, [key]: Object.fromEntries(Object.entries(mk).filter(([u]) => u !== x.id)) } }); this.say(x.n + ' 님을 이 날 명단에서 삭제했습니다.'); },
        on: y, bg: y ? '#F6F1FE' : '#FFFFFF', go: () => up({ pk: y ? pk.filter((i) => i !== x.id) : [...pk, x.id] }) }; }),
      rsPick: !old, rsSome: !old && pk.length > 0, rsClr: () => up({ pk: [] }), rsTo: f.to || '', rsSet: (e) => up({ to: e.target.value }), rsOpts: rs ? this.slots(f.m).filter((x) => x.id !== f.slot).map((x) => ({ v: x.id, t: opt(x, f.day) })) : [], rsNo: !f.to || !pk.some(reg), rsMvT: '이동하기', rsGo: () => { const a = pk.filter(reg), n = pk.length - a.length; this.moveAll(a, f.slot, f.to, f.day); up({ pk: [], to: '' }); this.say('정기 수강생 ' + a.length + '명을 ' + md1(f.day) + ' 수업부터 이동했습니다.' + (n ? ' 이 날만 오는 ' + n + '명은 그대로입니다.' : '')); },
      rsFull: fullR, rsOnQ: rs && !!q && !fullR, rsQ: f.q || '', rsSetQ: (e) => up({ q: e.target.value }), rsFind: rs && q && !fullR ? s.studs.filter((x) => x.n.includes(q) || !!qd && x.tel.replace(/\D/g, '').includes(qd)).slice(0, 8).map((x) => { const mp = f.once && !R.includes(x) && this.muPass(x, f.on), mu = mp && this.muOf(x, mp).left > 0 ? mp.id : ''; return { have: f.once ? R.includes(x) : reg(x.id), addT: mu ? '보강으로 추가하기' : '추가하기', t: x.n, h: x.tel.slice(-4), go: () => { if (f.once) { this.setState({ marks: { ...s.marks, [key]: { ...mk, [x.id]: { add: true, ...(mu ? { mu } : {}) } } } }); up({ q: '' }); return this.say(x.n + ' 님을 ' + md1(f.on) + (mu ? ' 수업에 보강으로 추가했습니다.' : ' 수업에만 추가했습니다.')); } this.setState({ roll: this.addRoll(s.roll, f.slot, x.id, f.day) }); up({ q: '' }); this.say(x.n + ' 님을 ' + +f.day.slice(5, 7) + '월 ' + +f.day.slice(8) + '일 수업부터 넣었습니다.'); } }; }) : [],
      ...(() => { const c = m === 'class' && f.id && s.cls.find((x) => x.id === f.id); return c ? this.regBtn(f.id, iso(s.m, dayOf(s.m, f.w, f.d0).getDate()), () => ({ ...f, sig0: this.f0 })) : { rcOn: false }; })()
    };
  }
  slotOf(m, id) { return this.slots(m).find((x) => x.id === id) || ((this.grid1(m) || {}).cls || []).find((x) => x.id === id); }
  regOn(id, u, day) { const z = (this.state.roll[id] || {})[u]; return !!z && !(z.e && z.e < day); }
  inClass(id, dd) { const day = dd > today ? dd : today, L = this.rosterOf(dd + '|' + id, id); return this.state.studs.filter((x) => L.includes(x) || this.regOn(id, x.id, day)); } // 그날 수업의 수강생 전체
  rsT(id, dd, m) { const c = this.slotOf(m, id), n = this.inClass(id, dd).length; return '수강생 리스트 (' + n + (c && +c.cap ? '/' + c.cap : '') + ')'; } // 그날 인원과 정원
  regBtn(id, dd, back) { // 누른 날의 수강생 명단을 여는 버튼
    const s = this.state, day = dd > today ? dd : today; if (s.m < NOW || s.as || !this.props.be.students || !this.slots(s.m).some((x) => x.id === id)) return { rcOn: false };
    return { rcOn: true, rcT: this.rsT(id, dd, s.m), rcGo: () => this.setState({ modal: 'rs', err: '', f: { slot: id, m: s.m, day, on: dd, pk: [], to: '', q: '', back: back() } }) };
  }
  openGive(x, k) { const sl = this.isReg(k) ? this.takes(x.id, k.s > today ? k.s : today, this.slotM(k.s)).map((y) => y.id) : []; this.setState({ modal: 'give', err: '', f: { who: x.id, dt: today, memo: '', ...k, ...(k.dt ? {} : { dt: today }), sl } }); }
  rosterOf(key, id) { const s = this.state, row = s.marks[key] || {}, ids = [...new Set([...Object.entries(s.roll[id] || {}).filter(([, z]) => this.onRoll(z, key.split('|')[0])).map(([u]) => u), ...Object.keys(row).filter((u) => row[u].v || row[u].add)])].filter((u) => !(row[u] || {}).out); return s.studs.filter((x) => ids.includes(x.id)); }
  attend() {
    const s = this.state, on = s.view === 'att', none = { roModes: [], roT: '', roNowT: '오늘', roNone: false, roNoneT: '', roDay: [], roMon: false, roC: '', roSetC: () => {}, roCs: [], roHas: false, roHd: [], roRows: [], roEmpty: false }; if (!on) return none;
    const mon = s.mode === 'month', bl = s.cls ? Array.from({ length: mi(s.m).weeks }, (_, w) => w).filter((w) => mon || w === s.week).flatMap((w) => this.blocks(w).filter((b) => mon || b.d === s.day).map((b) => { const n = dayOf(s.m, w, b.d).getDate(), day = iso(s.m, n); return { ...b, n, day, key: day + '|' + b.id }; })) : [], L = bl.filter((b) => !b.off).sort((a, b) => a.day + a.full < b.day + b.full ? -1 : 1);
    const out = { ...none, roModes: [['day', '일별'], ['month', '월별']].map(([k, t]) => ({ t, on: s.mode === k ? 'true' : 'false', go: () => { this.show(k); if (k === 'day' && s.m === NOW) this.setState(spot(NOW)); } })), roMon: mon && L.length > 0, roNone: !L.length, roNoneT: mon ? '이 달에 수업이 없습니다.' : '이 날은 수업이 없습니다.', roNowT: mon ? '이번 달' : '오늘' };
    // 수강생 관리하기: 그 수업 그날의 수강생 리스트를 연다. 여기서 연 리스트(once)에서 추가하면 이 날에만 들어간다
    const open = (b) => this.setState({ modal: 'rs', err: '', f: { slot: b.id, m: s.m, day: b.day > today ? b.day : today, on: b.day, pk: [], to: '', q: '', once: true } });
    if (mon) {
      const cs = [...new Set(L.map((b) => b.title))].sort(), c = cs.includes(s.ac1) ? s.ac1 : cs[0] || '', D = L.filter((b) => b.title === c), who1 = s.studs.filter((x) => D.some((b) => this.rosterOf(b.key, b.id).includes(x)));
      return { ...out, roT: ym(s.m), roC: c, roCs: cs, roSetC: (e) => this.setState({ ac1: e.target.value }), roHas: who1.length > 0, roEmpty: !who1.length, roHd: D.map((b) => ({ t: String(b.n), w: DAY[b.d], l: b.n + '일 ' + b.title + ' 수강생 관리하기', go: s.as ? null : () => open(b) })), roRows: who1.map((x) => { const v = D.map((b) => ((s.marks[b.key] || {})[x.id] || {}).v); return { n: x.n, sum: v.filter((y) => y === 'o').length + '회', c: v.map((y) => ({ t: y === 'o' ? '출석' : y === 'x' ? '결석' : '-', co: y === 'o' ? '#1E7F4B' : y === 'x' ? '#B02A35' : '#A7A3B0' })) }; }) };
    }
    const dt = dayOf(s.m, s.week, s.day), day = iso(s.m, dt.getDate()), later = day > today;
    return { ...out, roT: mn(s.m) + '월 ' + dt.getDate() + '일 ' + DAY[s.day] + '요일', roDay: L.map((b) => {
      const R = this.rosterOf(b.key, b.id), row = s.marks[b.key] || {}, left = R.filter((x) => !(row[x.id] || {}).v), came = R.filter((x) => (row[x.id] || {}).v === 'o').length;
      return { t: b.title, d: b.full + ' · ' + b.sub.replace(/(\d+명)$/, '정원 $1'), bd: b.bd, n: '출석 ' + came + ' / ' + R.length, mg: !s.as, mgL: b.title + ' 수강생 관리하기', mgGo: () => open(b), on: true, allL: b.title + ' 전체 출석하기', allNo: later || !left.length, all: () => { this.mark(b.key, left.map((x) => x.id), 'o'); this.say(left.length + '명을 출석으로 표시했습니다.'); },
        none: !R.length, noneT: '명단에 수강생이 없습니다.', rows: R.map((x) => { const z = row[x.id] || {}, k = z.k ? x.ps.find((y) => y.id === z.k) : this.passFor(x, day); const reg = this.onRoll((s.roll[b.id] || {})[x.id], day); return { mg: !s.as && !reg, reg, chip: z.add && z.mu ? '보강' : k ? k.kind : '', n: x.n, mu: !z.add && z.v === 'x' && !!this.muPass(x, day), muOn: z.mu ? 'true' : 'false', muT: z.mu ? '보강 가능' : '보강 없음', muL: x.n + ' 보강 가능', muGo: () => { const { mu, ...w } = z; this.setState({ marks: { ...s.marks, [b.key]: { ...row, [x.id]: mu ? w : { ...w, mu: this.muPass(x, day).id } } } }); }, y: z.v === 'o' ? 'true' : 'false', x: z.v === 'x' ? 'true' : 'false', no: later, yL: x.n + ' 출석', xL: x.n + ' 결석', dL: x.n + ' 명단에서 빼기', yGo: () => this.mark(b.key, [x.id], 'o'), xGo: () => this.mark(b.key, [x.id], 'x'),
          del: () => { if (z.v) return this.say('출석이나 결석 표시를 먼저 취소해 주세요.'); this.setState({ marks: { ...s.marks, [b.key]: Object.fromEntries(Object.entries(row).filter(([u]) => u !== x.id)) } }); } }; }) };
    }) };
  }
  students(f, m) { // 학원에서 따로 결제받은 뒤 원장이나 관리자가 수강권을 넣어 준다
    const s = this.state, up = (o) => this.setState({ err: '', f: { ...this.state.f, ...o } }), val = (k) => (e) => up({ [k]: e.target.value }), put = (id, fn) => s.studs.map((x) => x.id === id ? fn(x) : x), md = (d) => d ? d.slice(0, 4) + '.' + +d.slice(5, 7) + '.' + +d.slice(8) : '';
    const q = (s.sq || '').trim(), qd = q.replace(/\D/g, ''), hit = (x) => !q || x.n.includes(q) || !!qd && x.tel.replace(/\D/g, '').includes(qd), rows = s.studs.filter((x) => hit(x) && !s.hS[stuAt(x)]);
    const CO = { '이용 중': ['#E3F5EA', '#14663F'], '만료 예정': ['#FFF1C8', '#6B4A00'], '만료': ['#F0EEF3', '#55525D'], '수강권 없음': ['#F0EEF3', '#55525D'] };
    const invite = (id) => this.setState({ modal: 'inv', err: '', f: { who: id } }), sent = (id) => this.setState({ studs: put(id, (x) => ({ ...x, app: x.app || 1 })) });
    const give = (x) => this.setState({ modal: 'give', err: '', f: { who: x.id, pi: '', pn: '', s: today, e: '', by: '', dt: today, price: '', memo: '' } });
    const gv = m === 'give', st = m === 'stu', iv = m === 'inv', who = gv || iv ? s.studs.find((x) => x.id === f.who) : null, ed = (gv || st) && !!f.id, ask = ed && !!f.rm, gf = gv || st && !f.id;
    return {
      lkOn: false, lkTo: s.askTo || '', lkNo: !s.askTo, lkSet: (e) => this.setState({ askTo: e.target.value }), lkList: s.studs.filter((x) => x.app !== 2).map((x) => ({ v: x.id, t: x.n + ' · ' + x.tel.slice(-4) })), lkX: () => { this.setState({ ask: false, askTo: '' }); this.say('요청을 거절했습니다.'); },
      lkOk: () => { this.setState({ ask: false, askTo: '', studs: put(s.askTo, (x) => ({ ...x, app: 2 })) }); this.say('앱 회원과 연결했습니다.'); }, ...(() => { // 해제는 바로 저장하고, 그 자리에 다시 연결하는 버튼을 보여 준다
        const x = st && f.id ? s.studs.find((y) => y.id === f.id) : null, a = x ? x.app || 0 : 0, cut = a === 2 && !!f.cut;
        return { acOn: false, acYes: a === 2 && !cut, acNo: !!x && a !== 2, acCutOn: cut, acC: cut ? '#B02A35' : '#55525D', acT: cut ? '해제하면 수강생 앱에서 수강권이 보이지 않습니다.' : ['연결되지 않았습니다.', '코드를 보냈습니다.', '연결되었습니다.', '수강생의 수락을 기다리고 있습니다.'][a], acAsk: () => up({ cut: true }), acBack: () => up({ cut: false }),
          acCut: () => { this.setState({ f: { ...f, cut: false }, studs: put(f.id, (y) => ({ ...y, app: 0 })) }); this.say('앱 연결을 해제했습니다.'); }, acLink: () => invite(f.id) };
      })(),
      mStu: st, mGive: gv, mInv: iv, ...(() => {
        const code = '7K2M9P', text = iv ? '[' + (this.i0 || s.info).name + '] ' + who.n + ' 님, 발레메이트 앱에서 ' + (who.ps.length ? '시간표와 내 수강권을' : '학원 시간표를') + ' 확인하세요.\n앱 열기: https://balletmate.kr/app\n연결 코드: ' + code : '';
        const copy = async (note) => { try { await navigator.clipboard.writeText(text); this.say(note); } catch (e) { return this.say('복사하지 못했습니다. 내용을 직접 선택해 복사해 주세요.'); } sent(f.who); };
        const id = !!f.byId;
        return { ivTabs: [['코드 보내기', false], ['앱 회원에게 요청하기', true]].map(([t, v]) => ({ t, on: id === v ? 'true' : 'false', go: () => up({ byId: v }) })), ivById: iv && id, ivByCode: iv && !id, ivIdL: iv ? who.n + ' 님의 이메일' : '', ivIdNo: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.aid || ''), ivSetId: (e) => up({ aid: e.target.value.trim().toLowerCase().slice(0, 254) }),
          ivAsk: () => { this.setState({ modal: null, studs: put(f.who, (x) => ({ ...x, app: 3 })) }); this.say(who.n + ' 님에게 연결을 요청했습니다.'); }, ivWho: iv ? who.n + ' 님의 연결 코드' : '', ivCode: code, ivText: text, ivCopy: () => copy('복사했습니다.'), ivKakao: () => { sent(f.who); this.say('실제 화면에서는 카카오톡이 열리고 받을 사람을 고릅니다.'); } };
      })(), suQ: s.sq || '', suSetQ: (e) => this.setState({ sq: e.target.value }), suNone: !rows.length, suNoneT: s.studs.length ? '찾는 수강생이 없습니다.' : '등록한 수강생이 없습니다.',
      suRows: rows.map((x) => { const c = stuAt(x); return { n: x.n, sub: [x.tel, x.memo].filter(Boolean).join(' · '), cT: c, cBg: CO[c][0], cCo: CO[c][1], editL: x.n + ' 수정하기', giveL: x.n + ' 수강권 지급하기', edit: () => this.setState({ modal: 'stu', err: '', f: { id: x.id, n: x.n, tel: x.tel, memo: x.memo } }), give: () => give(x), apT: ['앱 미연결', '코드 보냄', '앱 연결', '수락 대기 중'][x.app || 0], apBg: ['#F0EEF3', '#FFF1D6', '#EDE4FF', '#FFF1D6'][x.app || 0], apCo: ['#55525D', '#7A4B00', '#5323A8', '#7A4B00'][x.app || 0], inv: false, app: x.app === 2, invL: x.n + ' 앱 연결하기', invGo: () => invite(x.id),
        ...(() => { const row = (k) => { const a = passAt(k), no = k.by === '미결제', end = a === '만료'; return { n: k.pn, tag: a === '이용 중' ? '' : a, d: md(k.s) + ' ~ ' + (k.e ? md(k.e) : '기한 없음') + (+k.bk > 0 ? (({ used, left }) => left ? ' · 보강 ' + left + '회 남음' : ' · 보강 ' + used + '/' + k.bk + '회 사용')(this.muOf(x, k)) : ''), left: k.counted ? k.left + '회 남음' : k.rule || '', pay: no ? won(k.price) + ' 미결제' : won(k.price) + ' · ' + k.by, pc: no ? '#B02A35' : '#55525D', pw: no ? 700 : 400, bg: end ? '#F5F4F7' : '#F6F1FE', bd: end ? '#BDB8C8' : '#B08CF0', l: x.n + ' ' + k.pn + ' 수정하기', go: () => this.openGive(x, k), sl: this.isReg(k) && !end ? this.takes(x.id, k.s > today ? k.s : today, this.slotM(k.s)).map((y) => ({ t: y.t })) : null }; }; const P = [...x.ps].sort((a, b) => a.s < b.s ? 1 : -1), now = P.filter((k) => passAt(k) !== '만료'), old = P.filter((k) => passAt(k) === '만료'), top = now.length ? now : old.splice(0, 1), on = !!(s.pOpen || {})[x.id]; return { old: old.length > 0, oldT: '지난 수강권 ' + old.length + '개 ' + (on ? '접기' : '보기'), oldX: on ? 'true' : 'false', oldL: x.n + ' 지난 수강권', oldGo: () => this.setState({ pOpen: { ...s.pOpen, [x.id]: !on } }), ps: top.map(row), olds: on ? old.map(row) : [] }; })() }; }),
      suAdd: () => this.setState({ modal: 'stu', err: '', f: { n: '', tel: '', memo: '', pi: '', pn: '', s: today, e: '', by: '', dt: today, price: '' } }), suTel: (e) => up({ tel: telOf(e.target.value) }), suMemo: val('memo'),
      suSave: () => {
        const o = { n: f.n.trim(), tel: f.tel, memo: (f.memo || '').trim() }; if (f.id) { this.setState({ modal: null, studs: put(f.id, (x) => ({ ...x, ...o })) }); return this.say('저장되었습니다.'); }
        const x = { id: uid(), ...o, ps: f.pn ? [{ id: uid(), pn: f.pn, kind: f.kind, bk: f.bk || '', rule: f.rule, counted: f.counted, cnt: f.counted ? f.left : '', left: f.left, days: f.days, du: f.du, s: f.s, e: f.e, by: f.by, price: String(n0(f.price)), dt: f.by === '미결제' ? '' : f.dt, memo: '' }] : [] };
        this.setState({ studs: [x, ...s.studs], hS: {}, sq: '', modal: null, ...(f.pn && this.isReg(f) ? { roll: this.setSlots(s.roll, x.id, f.sl || [], f.s, this.slotM(f.s)) } : {}) }); this.say('수강생을 등록했습니다.');
      },
      gvWho: who ? who.n : '', gvTel: who ? who.tel + (f.id ? ' · ' + f.pn : '') : '', gvNew: gv && !f.id, suP: st && !f.id && s.prices.length > 0, gvPi: gf ? String(f.pi === undefined ? '' : f.pi) : '', gvPs: gf ? s.prices.map((x, i) => ({ v: String(i), t: x.n + ' · ' + won(n0(x.price) - (x.de && x.de < today ? 0 : cutOf(x))) })) : [], gvNoP: gv && !f.id && !s.prices.length, gvToP: () => { this.setState({ view: 'price' }); this.renderVals().addP(); }, gvOn: gf && !!f.pn,
      gvPick: (e) => { const x = s.prices[e.target.value]; if (!e.target.value || !x) return up({ pi: '', pn: '' }); const reg = x.kind === '정기 수강권', counted = !reg && !x.free && +x.cnt > 0; up({ pi: e.target.value, pn: x.n, kind: x.kind, bk: reg ? x.bk || '' : '', sl: reg ? this.takes(f.who || '', f.s > today ? f.s : today, this.slotM(f.s)).map((y) => y.id).slice(0, +x.cnt || 1) : [], rule: reg ? (+x.cnt ? '주 ' + x.cnt + '회' : '정기') : x.free ? '횟수 무제한' : '', counted, cnt: counted ? String(x.cnt) : '', left: counted ? String(x.cnt) : '', days: x.days, du: x.du || '일', e: until(f.s, x.days, x.du || '일'), price: String(n0(x.price) - (x.de && x.de < today ? 0 : cutOf(x))) }); },
      gvS: (e) => up({ s: e.target.value, ...(f.id ? {} : { e: until(e.target.value, f.days, f.du) }) }), gvE: val('e'), gvCnt: gf && !!f.counted, gvCntL: f.id ? '남은 횟수' : '횟수', gvLeft: (e) => up({ left: e.target.value.replace(/\D/g, '').slice(0, 3) }), gvBy: val('by'), gvBys: BYS, gvPaid: gf && !!f.by && f.by !== '미결제', gvDt: val('dt'), gvSaveT: f.id ? '저장하기' : '지급하기',
      gvSave: () => {
        const { who: w, rm: _r, pi: _p, sd: _d, sl, ...k } = f; k.price = String(n0(k.price)); if (k.by === '미결제') k.dt = ''; if (!k.id) { k.id = uid(); if (k.counted) k.cnt = k.left; }
        this.setState({ modal: null, hS: {}, ...(this.isReg(k) ? { roll: this.setSlots(s.roll, w, sl || [], k.s, this.slotM(k.s)) } : {}), studs: put(w, (x) => ({ ...x, ps: f.id ? x.ps.map((y) => y.id === k.id ? k : y) : [...x.ps, k] })) }); this.say(f.id ? '저장되었습니다.' : who.n + ' 님에게 수강권을 지급했습니다.');
      },
      suCan: ed && !ask, suNot: !ask, suAsk: ask, suAskGo: () => up({ rm: true }), suAskNo: () => up({ rm: false }), suDelT: gv ? '지급 취소하기' : '삭제하기', suAskT: gv ? '수강권 지급을 취소하시겠습니까?' : '수강생을 삭제하시겠습니까?', suAskD: gv ? '결제한 금액은 결제받은 곳에서 따로 환불해야 합니다.' : '수강권과 결제 기록도 함께 삭제됩니다.',
      suDel: () => { const x0 = gv && s.studs.find((x) => x.id === f.who), cut = gv && this.isReg(f) && !x0.ps.some((y) => y.id !== f.id && this.isReg(y) && passAt(y) !== '만료'); let roll = s.roll; if (cut) Object.keys(roll).forEach((i) => { roll = this.cutRoll(roll, i, f.who, today); }); this.setState({ modal: null, err: '', roll, studs: gv ? put(f.who, (x) => ({ ...x, ps: x.ps.filter((y) => y.id !== f.id) })) : s.studs.filter((x) => x.id !== f.id) }); this.say(gv ? '지급을 취소했습니다.' : '삭제되었습니다.'); }
    };
  }
  renderVals() {
    const s = this.state, f = s.f, go = (o) => () => this.setState(o);
    if (this.m0 !== s.modal) { this.m0 = s.modal; this.f0 = s.modal ? f.sig0 || sig(f) : ''; }
    if (this.i0 === undefined || this.i0 === null) { this.i0 = s.info; this.l0 = s.info.links; this.r0 = s.rooms; this.p0 = s.pics; }
    const same = !!s.modal && !f.quick && !f.asIs && sig(f) === this.f0;
    const cp = s.modal === 'copy', cpGo = (i) => () => { if (i >= NOW && i <= MAX) this.setState({ f: { ...f, cm: i } }); };
    const cpCol = (i, d) => Array.from({ length: mi(i).weeks }, (_, w) => w).filter((w) => inM(i, w, d) && iso(i, dayOf(i, w, d).getDate()) >= today).map((w) => i + '|' + w + '|' + d);
    const pullA = s.modal === 'pull' ? [...(s.cls ? [s.m] : []), ...this.months()].filter((i) => this.groups(i).length).sort((a, b) => b - a) : [], pullI = +f.from;
    const pullG = s.modal === 'pull' ? this.groups(+f.from) : [];
    const isMk = s.modal === 'event' && f.kind === '보강' && this.linked(f), mkv = isMk ? this.make(f) : {}, mkP = (k) => (e) => this.pick(f, { [k]: k === 'mU' ? e.target.value.replace(/\D/g, '').slice(0, 3) : e.target.value });
    const isOff = s.modal === 'event' && f.kind === '휴강', isSub = s.modal === 'event' && f.kind === '강사 변경' && this.linked(f), subAllL = isSub ? this.subs(f) : [], nar = !!f.quick && !f.wide && s.modal === 'event' && f.i < 0 && f.kind !== '보강', subL = subAllL.filter((x) => f.tch && x.h === f.tch && (!nar || x.key === f.quick.key)), act = f.act || {}, got = (x) => this.subOf(f, act[x.key]), subP = subL.filter(got), same1 = subL.length > 0 && subL.every((x) => act[x.key] && act[x.key] === act[subL[0].key]), subBad = subL.filter((x) => act[x.key] && !got(x)), offP = isOff ? this.plan(f) : [], offL = isOff ? this.found(f) : [], offOn = offL.filter((x) => (f.picks || []).includes(x.key));
    const set = (k) => (e) => this.setState({ err: '', f: { ...this.state.f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } });
    const inf = (k) => (e) => this.setState({ info: { ...this.state.info, [k]: e.target.value } });
        const live = (s.cls || []).filter((c) => !c.gone), m = s.modal, n = s.changes.length;
    const sc = {};
    return {
      isJoin: s.view === 'join', isLogin: s.view === 'login', isApp: s.view !== 'join' && s.view !== 'login', logout: async () => { if (await this.flush()) this.props.onOut(); }, login: () => this.props.onLogin(null), inUser: !!this.props.user, outUser: !this.props.user, down: !!s.down,
      stOpen: !!s.st, stOn: s.st ? 'true' : 'false', stL: s.info.name + ', 학원 바꾸기', stGo: () => this.setState({ st: !s.st }), stRows: s.own.map((x) => { const on = x.id === s.cur; return { t: on ? (this.i0 || s.info).name : x.n, on, cur: on ? 'true' : 'false', bg: on ? '#F6F1FE' : 'transparent', fw: on ? 700 : 400, go: () => on ? this.setState({ st: false }) : this.toStudio(x.id) }; }), stAdd: () => this.setState({ view: 'join', step: 0, role: 'own', q: '', hits: [], jErr: '', st: false }),
      shotOn: !!s.shot, shotH: s.shotS ? '공유할 이미지' : '저장될 이미지', shotN: '이미지를 길게 누르거나 마우스 오른쪽 버튼으로 저장해 주세요.', shot: s.shot || '', shotT: s.shotT || '', shotX: go({ shot: '' }),
      boss: !s.as, ...(() => { const pic = (k) => () => { const v = this.renderVals(), a = (this.i0 || s.info).name + ' ' + ym(s.m) + ' 시간표'; return this[k](this.drawMonth(v.cells, a), a + '.png'); }; return { saveImg: pic('file'), shareImg: pic('share') }; })(),
      vTime: s.view === 'time', vAct: s.view === 'time' && !s.as, vTeach: s.view === 'teach', vEvent: s.view === 'event', vInfo: s.view === 'info', vPrice: s.view === 'price', vStu: s.view === 'stu', vAtt: s.view === 'att', ...this.attend(), ...this.students(f, m), ...this.regular(f, m),
      nav: NAV.filter((x) => (!s.as || ['time', 'att'].includes(x[0])) && (this.props.be.students || !['stu', 'att'].includes(x[0]))).map(([v, t, p]) => ({ t, p, cur: s.view === v ? 'page' : 'false', go: () => { const s = this.state; if (v === 'att') { if (s.view === v) return; this.go(NOW); return this.setState({ view: v, tm: null, mode: 'day', tmode: s.mode, ...spot(NOW) }); } this.setState({ view: v, tm: null, ...(s.view === 'att' ? { mode: s.tmode || 'month' } : {}) }); } })), notTime: s.view !== 'time', viewT: (NAV.find((x) => x[0] === s.view) || [])[1] || '', tSide: s.view !== 'time' || s.side, pnC: s.view === 'time' || s.view === 'event' ? '' : 'wide',
      join: go({ view: 'join', step: 0, jErr: '', q: '' }), leave: go({ view: 'time' }), canLeave: !!this.props.data || !!this.props.sample,
      steps: (s.role !== 'own' ? ['계정 만들기', '학원과 연결하기'] : ['계정 만들기', '학원 대표 인증하기']).map((t, i) => { const z = Math.min(s.step, 1), on = i === z, dn = i < z; return { t, go: go({ step: i, jErr: '' }), no: !dn, cur: on ? 'step' : 'false', cu: dn ? 'pointer' : 'default', n: dn ? '✓' : String(i + 1), rb: on ? '#E6E4EA' : 'transparent', nb: dn ? '#1E7F4B' : on ? '#7A3FE0' : '#E1DFE6', nc: dn || on ? '#FFFFFF' : '#55525D', fw: on ? 700 : 400 }; }),
      j9: s.step === 9, roles: [['own', '원장', '학원 대표'], ['mgr', '관리자', '대표가 초대한 직원'], ['ins', '강사', '초대 또는 승인']].map(([v, t, h]) => ({ t, h, on: s.role === v ? 'true' : 'false', go: go({ role: v, jErr: '' }) })),
      unm: s.unm, unmNo: !s.unm.trim(), setUnm: (e) => this.setState({ unm: e.target.value.slice(0, 20), jErr: '' }), jErr: s.jErr,
      mkAcc: () => { if (!s.unm.trim()) return this.setState({ jErr: '이름을 입력해 주세요.' }); const o = { unm: s.unm.trim(), role: s.role, step: s.role === 'own' ? 1 : 9 }; if (!this.props.user) return this.props.onLogin(o); this.setState({ jErr: '', ...o }); },
      joinT: { mgr: '관리자', ins: '강사' }[s.role] ? { mgr: '관리자', ins: '강사' }[s.role] + ' 계정은 두 단계면 끝나요' : '원장 계정은 두 단계면 끝나요', joinD: '',
      code: s.code, setCode: (e) => this.setState({ code: e.target.value.toUpperCase().slice(0, 6) }), codeNo: s.code.length !== 6, useCode: async () => { const z = await this.call('web_accept_invite', { p_code: s.code, p_name: s.unm.trim() }); if (!z) return; if (z.error) return this.setState({ jErr: z.error }); this.props.onOpen(z.studio, true); },
      j0: s.step === 0, j1: s.step === 1, recheck: () => this.props.onOpen('', true),
      q: s.q, setQ: (e) => { const q = e.target.value; this.setState({ q }); clearTimeout(this.qt); this.qt = setTimeout(async () => { const hits = q.trim().length < 2 ? [] : await this.call('web_find_studios', { p_q: q }); if (this.state.q === q) this.setState({ hits: hits || [] }); }, 300); }, qNone: s.q.trim().length > 1 && !s.hits.length,
      found: s.hits.map((x) => ({ n: x.name, a: x.addr, sent: x.sent, askT: x.sent ? '승인 대기 중' : '연결 요청하기', ask: async () => { if (await this.call('web_request_link', { p_studio: x.id, p_role: s.role === 'mgr' ? 'manager' : 'instructor', p_name: s.unm.trim() }) === undefined) return; this.setState({ hits: this.state.hits.map((y) => y.id === x.id ? { ...y, sent: true } : y) }); this.toast('원장님께 연결을 요청했습니다.'); } })),
      mbOn: s.role1 === 'owner', mbs: s.members.map((x) => ({ n: x.name, l: x.name + ' 내보내기', ask: s.mOut === x.id, go: go({ mOut: s.mOut === x.id ? '' : x.id }), ok: async () => { if (await this.call('web_remove_member', { p_studio: s.cur, p_user: x.id }) === undefined) return; this.setState({ mOut: '', members: this.state.members.filter((y) => y.id !== x.id) }); this.toast('관리자를 내보냈습니다.'); } })), mbNone: !s.members.length, mbCode: s.mCode, mbMake: async () => { const c = await this.call('web_invite', { p_studio: s.cur, p_instructor: null }); if (c) this.setState({ mCode: c }); },
      info: s.info, setName: inf('name'), setAddr: inf('addr'), setTel: inf('tel'), setAud: inf('aud'), setIntro: inf('intro'), ...(() => { const o = this.i0, n = s.info, K = ['name', 'addr', 'tel', 'aud'], lk = (L) => sig(L.filter((x) => x.u.trim()).map((x) => [x.k, x.u.trim()])), ps = (L) => sig(L.map((x) => x.id)), hs = (L) => sig(L.filter((x) => !x.end).map((x) => [x.id, x.t.trim()])); return { reqSame: K.every((k) => o[k] === n[k]) || K.some((k) => !n[k].trim()), optSame: o.intro === n.intro && lk(this.l0) === lk(n.links) && ps(this.p0) === ps(s.pics), rmSame: hs(this.r0) === hs(s.rooms) || s.rooms.some((x) => !x.end && !x.t.trim()),
        reqSave: () => { const no = [['name', '학원 이름을'], ['addr', '주소를'], ['tel', '전화번호를']].find(([k]) => !n[k].trim()); if (no) return this.say(no[1] + ' 입력해 주세요.'); this.i0 = { ...this.i0, ...Object.fromEntries(K.map((k) => [k, n[k]])) }; this.setState({ own: s.own.map((x) => x.id === s.cur ? { ...x, n: n.name } : x) }); this.say('저장되었습니다.'); },
        optSave: () => { this.i0 = { ...this.i0, intro: n.intro }; this.l0 = n.links; this.p0 = s.pics; this.say('저장되었습니다.'); },
        rmSave: () => { const a = s.rooms.filter((x) => !x.end).map((x) => x.t.trim()), bad = a.some((t) => !t) ? '홀 이름을 입력해 주세요.' : new Set(a).size < a.length ? '이름이 같은 홀이 있습니다.' : ''; if (!bad) this.r0 = s.rooms; this.say(bad || '저장되었습니다.'); } }; })(), rmRows: this.named('rooms', 'room', '홀'), addRm: () => this.setState({ rooms: [...s.rooms, { id: 'r' + Date.now(), t: '' }] }), fullRm: s.rooms.filter((x) => !x.end).length >= 20,
      ...(() => { // 수업 시작 몇 분 전까지 수강 신청을 취소할 수 있는지. 학원 전체에 하나
        const n = s.info, my = !!n.cutX || !CUTS.some(([x]) => x === n.cut), ok = n.cut !== '' && n.cut <= 10080, at = 19 * 60 + 30 - n.cut, up = (o) => this.setState({ info: { ...this.state.info, ...o } });
        return { cutV: my ? 'my' : String(n.cut), cutMy: my, cutN: String(n.cut), cutOpts: [...CUTS.map(([x, l]) => ({ v: String(x), t: l })), { v: 'my', t: '직접 입력' }], cutSet: (e) => up(e.target.value === 'my' ? { cutX: true, cut: '' } : { cutX: false, cut: +e.target.value }), cutNum: (e) => { const x = e.target.value.replace(/\D/g, '').slice(0, 5); up({ cut: x && +x }); },
          cutEx: !ok ? n.cut === '' ? '' : '7일(10080분) 전까지만 정할 수 있습니다.' : n.cut ? '예: 19:30 수업은 ' + (at >= 0 ? '당일 ' : -Math.floor(at / 1440) === 1 ? '전날 ' : -Math.floor(at / 1440) + '일 전 ') + hm((at % 1440 + 1440) % 1440) + '까지 취소할 수 있습니다.' : '', cutSame: !ok || n.cut === this.i0.cut,
          cutSave: () => { this.i0 = { ...this.i0, cut: n.cut }; this.say('저장되었습니다.'); } };
      })(),
      links: s.info.links.map((l, i) => { const up = (o) => this.setState({ info: { ...this.state.info, links: this.state.info.links.map((x, k) => k === i ? { ...x, ...o } : x) } }); return { ...l, kl: i + 1 + '번째 종류', ul: i + 1 + '번째 주소', dl: i + 1 + '번째 입력란 삭제', setK: (e) => up({ k: e.target.value }), setU: (e) => up({ u: e.target.value }), del: () => this.setState({ info: { ...s.info, links: s.info.links.filter((_, k) => k !== i) } }) }; }),
      picN: String(s.pics.length), canPic: s.pics.length < 10, hasPic: s.pics.length > 0, pickPics: (e) => this.addPics(e),
      pics: s.pics.map((x, i) => ({ id: x.id, src: x.src, no: i ? String(i + 1) : '1 · 대표', nb: i ? '#FFFFFF' : '#7A3FE0', nc: i ? '#201E26' : '#FFFFFF', op: s.pd === x.id ? '.6' : '1', ring: s.pd === x.id ? '0 0 0 3px #7A3FE0' : 'none', ml: i + 1 + '번째 사진' + (i ? '' : ', 대표 사진') + '. 좌우 화살표 키로 순서를 바꿀 수 있습니다', dl: i + 1 + '번째 사진 삭제', down: (e) => this.dragPic(e, x.id), key: (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); this.putPic(x.id, i + k); } }, del: () => this.setState((t) => ({ pics: t.pics.filter((y) => y.id !== x.id) })) })),
      addL: () => this.setState({ info: { ...s.info, links: [...s.info.links, { id: 'n' + (this.ln = (this.ln || 0) + 1), k: '기타', u: '' }] } }), fullL: s.info.links.length >= 10,
      days: DAY.map((d, i) => { const x = dayOf(s.m, s.week, i), ok = inM(s.m, s.week, i), now = ok && iso(s.m, x.getDate()) === today, on = s.mode === 'day' && s.day === i; return { w: d, t: String(x.getDate()), label: this.dt(s.week, i) + ' ' + d + '요일 일간으로 보기', on: on ? 'true' : 'false', no: !ok, go: go({ mode: 'day', day: i }), co: ok ? '#201E26' : '#7A7287', nb: now ? '#7A3FE0' : on ? '#201E26' : 'transparent', nc: now || on ? '#FFFFFF' : 'inherit' }; }), dayNames: DAY, pw: go({ week: s.week - 1 }), nw: go({ week: s.week + 1 }), w0: s.week === 0, w3: s.week === mi(s.m).weeks - 1,
      ...(() => { // 지금 보는 날짜에 오늘이 있고 시간표 시간 안일 때만 표시
        const t = new Date(), k = t.getHours() * 60 + t.getMinutes(), at = (i) => inM(s.m, s.week, i) && dayOf(s.m, s.week, i).toDateString() === t.toDateString();
        return { nowOn: k >= T0 && k <= T0 + SPAN && (s.mode === 'day' ? at(s.day) : s.mode === 'week' && [0, 1, 2, 3, 4, 5, 6].some(at)), nowY: (k - T0) / 60 * 76, nowZ: s.mode === 'day' ? 2 : 0, nowT: hm(k), nowL: '현재 시각 ' + hm(k) };
      })(),
      hours: Array.from({ length: SPAN / 60 }, (_, i) => ({ t: T0 / 60 + i + '시', y: i * 76 - (i ? 8 : 0) })), gridRef: this.gridRef, rootRef: this.rootRef, blocks: s.view === 'time' && s.cls && (s.mode === 'week' || s.mode === 'day') ? this.blocks() : [],
      pm: () => this.go(s.m - 1), nm: () => this.go(s.m + 1), pmNo: s.m <= MIN, nmNo: s.m >= MAX, nowM: () => this.go(NOW), notNow: s.m !== NOW,
      yr: String(Math.floor(s.m / 12)), mon: String(s.m % 12), setYr: (e) => this.go(Math.max(MIN, Math.min(MAX, e.target.value * 12 + s.m % 12))), setMon: (e) => this.go(Math.floor(s.m / 12) * 12 + +e.target.value),
      years: [...new Set([MIN, MIN + 12, NOW, MAX].map((x) => Math.floor(x / 12)))].sort().map((y) => ({ v: String(y), t: y + '년' })), monthOpts: Array.from({ length: 12 }, (_, i) => i).filter((i) => { const x = Math.floor(s.m / 12) * 12 + i; return x >= MIN && x <= MAX; }).map((i) => ({ v: String(i), t: i + 1 + '월' })),
      mStat: !s.cls ? '시간표 없음' : s.m < NOW ? '지난 시간표, 보기 전용' : !s.pub ? '작성 중, 미공개' : n ? '공개 중, 변경 ' + n + '건' : '공개 중',
      blank: !s.cls && s.mode !== 'year', made: !!s.cls, noAdd: !s.cls || s.m < NOW, canMake: s.m >= NOW, mName: ym(s.m), blankT: ym(s.m) + (s.m < NOW ? ' 시간표 기록이 없어요' : ' 시간표가 아직 없어요'), blankD: s.m < NOW ? '발레메이트에서 시간표를 만들기 전입니다.' : '',
      copyM: () => this.copyMonth(), emptyM: go({ cls: [] }), mPull: m === 'pull',
      openPull: () => { const a = [...this.months(), ...(s.cls ? [s.m] : [])].filter((i) => this.groups(i).length), p = this.prevM(); if (!a.length && !s.cls) return this.say('가져올 시간표가 아직 없습니다.'); this.setState({ modal: 'pull', err: '', f: { from: String(a.includes(p) ? p : a.length ? a[0] : ''), picks: [], keep: m === 'class' ? f : null } }); },
      addKinds: m === 'class' || m === 'pull' ? [['새로 만들기', 'M12.0001 4.7998L12 19.1998M19.2 11.9998L4.80005 11.9998'], ['다른 달에서 가져오기', 'M4 20.3827C4.40471 20.778 4.95361 21 5.52595 21H18.4741C19.0464 21 19.5953 20.778 20 20.3827M12.0012 3V14.9425M7.06859 10.3793L12.0012 14.9425L16.9338 10.3793']].map(([t, p], i) => ({ t, p, on: (m === 'pull') === (i === 1) ? 'true' : 'false', go: () => { if ((m === 'pull') === (i === 1)) return; if (i) return this.renderVals().openPull(); this.setState({ modal: 'class', err: '', f: f.keep || this.fresh() }); } })) : [],
      ...(() => { const ok = m === 'pull' && !s.cls && pullA.length > 0, same = ok && f.pw !== 'pick'; return { pullPick: ok, pullSame: same, pullSome: !same, pullKinds: ok ? [['수업 전체 가져오기', 'M4 20.3827C4.40471 20.778 4.95361 21 5.52595 21H18.4741C19.0464 21 19.5953 20.778 20 20.3827M12.0012 3V14.9425M7.06859 10.3793L12.0012 14.9425L16.9338 10.3793', true], ['수업 일부 가져오기', 'M8.7201 6H21.6001M8.7201 12.48H21.6001M8.7201 18.96H21.6001M3.6001 6V6.0128M3.6001 12.48V12.4928M3.6001 18.96V18.9728', false]].map(([t, d, k]) => ({ t, p: d, on: k === same ? 'true' : 'false', go: () => this.setState({ err: '', f: { ...f, pw: k ? 'same' : 'pick' } }) })) : [] }; })(),
      hasPull: pullA.length > 0, noPull: !pullA.length, pullY: String(Math.floor(pullI / 12)), pullM: String(pullI % 12), pullYs: [...new Set(pullA.map((i) => Math.floor(i / 12)))].map((y) => ({ v: String(y), t: y + '년' })), pullMs: pullA.filter((i) => Math.floor(i / 12) === Math.floor(pullI / 12)).sort((a, b) => a - b).map((i) => ({ v: String(i % 12), t: i % 12 + 1 + '월' + (i === s.m ? '' : '') })),
      pullFrom: (e) => this.setState({ err: '', f: { ...f, from: e.target.value, picks: [] } }), pullSetY: (e) => this.setState({ err: '', f: { ...f, picks: [], from: String(pullA.find((i) => Math.floor(i / 12) === +e.target.value)) } }), pullSetM: (e) => this.setState({ err: '', f: { ...f, picks: [], from: String(Math.floor(pullI / 12) * 12 + +e.target.value) } }),
      pullGo: m === 'pull' && !f.picks.length,
      pullList: pullG.map((g) => { const on = f.picks.includes(g.k); const fix = () => { const c = (pullI === s.m ? s.cls : s.store[pullI].cls).find((x) => x.id === g.ids[0]); this.setState({ modal: 'class', err: '', ...(s.cls ? {} : { cls: [] }), f: { ...this.fresh(c), teacher: g.h, s: hm(g.t.s), e: hm(g.t.e), du: String(g.t.e - g.t.s), days: [...new Set(g.ds)].sort(), from: pullI + '|' + g.k, asIs: true, ...(f.keep && f.keep.at ? { at: f.keep.at, rep: f.keep.rep, days: [f.keep.at.d], ...(f.keep.s ? { s: f.keep.s, e: hm(Math.min(T0 + SPAN, mm(f.keep.s) + g.t.e - g.t.s)), du: String(Math.min(T0 + SPAN, mm(f.keep.s) + g.t.e - g.t.s) - mm(f.keep.s)) } : {}) } : {}) } }); }; return { fixL: g.title + ' 복사', t: g.title, d: g.d, on, fix, bg: on ? '#F6F1FE' : '#FFFFFF', go: () => this.setState({ err: '', f: { ...f, picks: on ? f.picks.filter((k) => k !== g.k) : [...f.picks, g.k] } }) }; }),
      pullAllT: pullG.length && pullG.every((g) => f.picks.includes(g.k)) ? '전체 해제' : '전체 선택', pullAll: () => this.setState({ err: '', f: { ...f, picks: pullG.every((g) => f.picks.includes(g.k)) ? [] : pullG.map((g) => g.k) } }),
      pullT: m === 'pull' && f.picks.length ? f.picks.length + '개 가져오기' : '가져오기', doPull: () => this.pull(),
      tg: !!s.cls && (s.mode === 'week' || s.mode === 'day'), gridMin: s.mode === 'day' ? '0' : '720px', gridCol: s.mode === 'day' ? '100%' : '14.2857%', mo: !!s.cls && s.mode === 'month', isYr: s.mode === 'year', notYr: s.mode !== 'year', board: !!s.cls || s.mode === 'year', toWeek: () => this.show('week'), toMonth: () => this.show('month'),
      modes: MODES.map(([k, t]) => ({ t, on: s.mode === k ? 'true' : 'false', go: () => this.show(k) })), 
      prevGo: () => this.move(-1), nextGo: () => this.move(1), ...(() => { const u = { day: ['전날', '다음 날'], week: ['지난주', '다음 주'], month: ['이전 달', '다음 달'], year: ['이전 해', '다음 해'] }[s.mode], y = Math.floor(s.m / 12), sm = spot(MIN), lo = s.mode === 'year' ? y <= Math.floor(MIN / 12) : s.m <= MIN && (s.mode === 'month' || s.week <= sm.week && (s.mode === 'week' || s.day <= sm.day)), hi = s.mode === 'year' ? y >= Math.floor(MAX / 12) : s.m >= MAX && (s.mode === 'month' || s.week >= mi(MAX).weeks - 1 && (s.mode === 'week' || !inM(MAX, s.week, s.day + 1) || s.day === 6)); return { prevL: u[0], nextL: u[1], prevNo: lo, nextNo: hi }; })(),
      toNow: () => { this.go(NOW); this.setState(s.mode === 'year' ? {} : spot(NOW)); },
      side: s.side, sideOn: s.side ? 'true' : 'false', sideBg: s.side ? '#EBE0FF' : '#FFFFFF', sideGo: go({ side: !s.side }), seeAll: go({ hT: {}, hC: {}, hL: {} }),
      ...(() => {
        const box = (t, key, all, co, nm = (n) => n) => { const h = s[key], off = all.filter((n) => h[n]); return { t, none: !all.length, some: all.length > 0, allT: off.length ? '모두 켜기' : '모두 끄기', all: () => this.setState({ [key]: off.length ? {} : Object.fromEntries(all.map((n) => [n, true])) }), rows: all.map((n, i) => { const solo = !h[n] && all.length > 1 && off.length === all.length - 1; return { chk: true, jump: false, t: nm(n), on: h[n] ? 'false' : 'true', co: co(i), bg: h[n] ? '#FFFFFF' : co(i), go: () => this.setState({ [key]: { ...h, [n]: !h[n] } }), solo: solo ? 'true' : 'false', eye: h[n] ? EYE[1] : EYE[0], ec: solo ? '#7A3FE0' : h[n] ? '#8B8795' : '#4A4652', onlyL: solo ? '모두 보기' : nm(n) + '만 보기', only: () => this.setState({ [key]: solo ? {} : Object.fromEntries(all.filter((x) => x !== n).map((x) => [x, true])) }) }; }) }; };
        if (s.view === 'teach') return { sides: [box('강사', 'hI', s.teachers.map((x) => x.n), (i) => DOT[s.teachers[i].k])] };
        if (s.view === 'price') return { sides: [box('종류', 'hP', PKIND, () => '#7A3FE0')] };
        if (s.view === 'stu') return { sides: [box('상태', 'hS', SKIND, () => '#7A3FE0')] };
        if (s.view === 'event') return { sides: [box('분류', 'hE', EKIND, () => '#7A3FE0')] };
        if (s.view === 'info') return { sides: [{ t: '바로 가기', none: false, some: false, allT: '', all: () => {}, rows: [['필수 정보', 'i0'], ['선택 정보', 'i1'], ['홀 설정', 'i3'], ...(s.role1 === 'owner' ? [['관리자', 'i4']] : [])].map(([t, k]) => ({ chk: false, jump: true, t, go: () => this.jump(k) })) }] };
        const C = s.mode === 'year' ? this.yearOf().flatMap(({ g }) => g && g.cls || []) : s.cls || [], L = C.filter((c) => !c.gone && (!s.as || s.view !== 'att' || c.teacher === s.as)), titles = [...new Set(L.map((c) => c.title))].sort(), none = L.some((c) => [...c.rev, ...Object.values(c.ov)].some((t) => !t.v && !who(c, t)));
        const T = [...s.teachers.map((x) => x.n), ...(none ? [NOT] : [])], hid = (h, a) => a.filter((n) => h[n]).length, V = [...this.lvIds(), NOLV].filter((l) => L.some((c) => (c.lv || NOLV) === l));
        return { sides: [...(s.as && s.view === 'att' ? [] : [box('강사', 'hT', T, (i) => i < s.teachers.length ? DOT[s.teachers[i].k] : '#857C93')]), box('레벨', 'hL', V, () => '#7A3FE0', (l) => this.lvT(l)), box('수업', 'hC', titles, () => '#7A3FE0')] };
      })(),
      yearMs: s.view === 'time' && s.mode === 'year' ? this.yearOf().map(({ m, g }) => {
        const no = m < MIN || m > MAX, has = {}, cut = {}; let n = 0;
        if (g && g.cls) for (let w = 0; w < mi(m).weeks; w++) g.cls.forEach((c) => { const t = !c.gone && this.at(c, w); if (!t || !inM(m, w, t.d) || !this.sees(c, t)) return; const d = dayOf(m, w, t.d).getDate(); if (t.x || (g.off || {})[d]) cut[d] = true; else { has[d] = true; n++; } });
        const st = !g || !g.cls ? '' : m >= NOW && !g.pub ? '미공개' : '';
        return { t: mn(m) + '월', st, no, co: m === NOW ? '#7A3FE0' : '#201E26', label: ym(m) + (!g || !g.cls ? ', 시간표 없음' : st && ', ' + st) + ', 월간으로 보기', go: () => { this.go(m); this.setState({ mode: 'month' }); }, days: Array.from({ length: mi(m).weeks * 7 }, (_, i) => { const w = Math.floor(i / 7), ok = inM(m, w, i % 7), d = dayOf(m, w, i % 7).getDate(), now = ok && iso(m, d) === today; return { t: ok ? String(d) : '', bg: now ? '#7A3FE0' : ok && has[d] ? '#EBE0FF' : 'transparent', co: now ? '#FFFFFF' : ok && !has[d] && cut[d] ? '#B02A35' : '#4A4652', fw: now ? 700 : 400 }; }) };
      }) : [],
      cells: s.view === 'time' && s.cls && s.mode === 'month' ? Array.from({ length: mi(s.m).weeks }, (_, w) => { const bl = this.blocks(w); return DAY.map((_, d) => { const ok = inM(s.m, w, d), n = dayOf(s.m, w, d).getDate(), off = !!s.off[n], list = bl.filter((b) => b.d === d); const ov = s.md && s.md.to === w + '-' + d && ok; return { key: w + '-' + d, cur: ok && !s.as && iso(s.m, n) >= today ? 'pointer' : 'default', add: (e) => { if (e.target === e.currentTarget) this.addAt(w, d); }, in: ok, t: String(n), nb: ok && iso(s.m, n) === today ? '#7A3FE0' : 'transparent', nc: ok && iso(s.m, n) === today ? '#FFFFFF' : '#201E26', label: n + '일 ' + DAY[d] + '요일, 수업 ' + list.length + '개' + (off ? ', 휴강' : ''), offText: off ? '휴강' : '', bg: !ok ? '#F8F7FA' : ov ? '#EBE0FF' : off ? '#FFF5F5' : d >= 5 ? '#FBFAFD' : '#FFFFFF', ring: ov ? 'inset 0 0 0 3px #7A3FE0' : 'none', open: () => s.as || s.m < NOW ? this.setState({ mode: 'day', week: w, day: d }) : this.setState({ modal: 'day', f: { w, d, n, count: this.blocks(w, true).filter((b) => b.d === d).length } }), list: list.map((b) => ({ t: b.title, tm: b.off ? '휴강' : b.time.slice(0, 5), label: b.label, bg: b.bg, bd: b.bd, op: s.md && s.md.id === b.id && s.md.w === w ? 0.35 : b.op, open: b.openM, down: b.downM })) }; }); }).flat() : [],
      gridCur: s.m < NOW ? 'default' : 'pointer', gridAdd: (e) => { if (e.target !== e.currentTarget) return; const b = e.currentTarget.getBoundingClientRect(), d = s.mode === 'day' ? s.day : Math.min(6, Math.max(0, Math.floor((e.clientX - b.left) / b.width * 7))); this.addAt(s.week, d, Math.min(T0 + SPAN - 60, T0 + Math.max(0, Math.floor((e.clientY - b.top) / b.height * SPAN / 30) * 30))); },
      dayAdd: () => this.addAt(f.w, f.d), fRep: set('rep'), repT: m === 'class' && f.at ? (f.rep ? this.dt(f.at.w, f.at.d) + '부터 이 달 끝까지 매주 넣습니다.' : this.dt(f.at.w, f.at.d) + ' 그 주에만 한 번 넣습니다.') : '',
      mDay: m === 'day', ...(() => { const L = m === 'day' ? this.blocks(f.w, true).filter((b) => b.d === f.d) : []; return { dayList: L, dayNone: !L.length, dayAllOff: m === 'day' && !!s.off[f.n], dayOffC: s.off[f.n] ? 'inherit' : '#B02A35' }; })(), dayWeek: go({ modal: null, mode: 'day', week: f.w || 0, day: f.d || 0 }), dayOffText: s.off[f.n] ? '전체 휴강 취소하기' : '전체 휴강하기',
      dayOff: () => { const on = !s.off[f.n]; this.commit(s.cls, this.dt(f.w, f.d) + (on ? ' 휴강' : ' 휴강 취소'), { off: { ...s.off, [f.n]: on } }); this.say(on ? '휴강으로 표시했습니다.' : '휴강을 취소했습니다.'); },
      noUndo: !s.hist.length, noPub: !n, pubText: n ? '공개하기' : s.pub && s.pubAt ? s.pubAt + ' 공개' : '', pubVis: n || s.cls && s.pub && s.pubAt ? 'inline-block' : 'none', changes: s.changes,
      undo: () => { const h = s.hist[s.hist.length - 1]; if (h) { this.setState({ ...h, hist: s.hist.slice(0, -1), changes: s.changes.slice(0, -1) }); this.say('되돌렸습니다.'); } },
      add: () => this.setState({ modal: 'class', err: '', f: this.fresh() }), openPub: () => {
        const by = {}, on = {}, all = [...new Set(s.cls.map((c) => c.title))]; s.changes.forEach((c) => {
          const k = sortOf(c); if (!k) return; (by[k] = by[k] || []).push(c);
          const hit = all.filter((t) => c.startsWith(t + ' ')).sort((a, b) => b.length - a.length).slice(0, 1);
          if (!hit.length) for (let w = 0; w < mi(s.m).weeks; w++) this.blocks(w, true).forEach((b) => { if (c.startsWith(this.dt(w, b.d) + ' ')) hit.push(b.title); });
          on[k] = [...new Set([...(on[k] || []), ...hit])];
        });
        const drafts = s.pub ? Object.keys(by).map((kind) => ({ kind, n: mn(s.m) + '월 ' + kind + ' 안내', bio: by[kind].join('\n'), on: on[kind] })) : [{ kind: '안내', n: ym(s.m) + ' 시간표 안내', bio: mn(s.m) + '월 시간표가 나왔습니다. 시간표에서 확인해 주세요.' }];
        this.setState({ modal: 'pub', f: { drafts, also: true } });
      },
      hasDraft: m === 'pub' && !!f.drafts.length, alsoPost: !!f.also, setAlso: set('also'), drafts: (f.drafts || []).map((d, i) => ({ ...d, kind: d.kind + ' 공지', set: (e) => this.setState({ f: { ...this.state.f, drafts: this.state.f.drafts.map((x, k) => k === i ? { ...x, bio: e.target.value } : x) } }) })),
      publish: () => { const add = f.also && f.drafts ? f.drafts.filter((d) => d.bio.trim()).map((d) => ({ ...d, ok: true, at: stamp(new Date()) })) : []; this.setState({ modal: null, hist: [], changes: [], pub: true, pubAt: stamp(new Date()), posts: [...add, ...s.posts] }); this.say('앱 시간표에 공개했습니다.'); },
      modal: !!m, mTitle: { class: f.id ? '클래스 수정' : '수업 등록', pull: s.cls ? '수업 등록' : '수업 가져오기', copy: '어느 날짜에 복사할까요?', ask: '이후 클래스도 수정하시겠습니까?', del: '수업을 삭제하시겠습니까?', pub: '변경 내용 확인', teach: f.old ? '강사 정보 수정' : '강사 등록', event: f.i >= 0 ? '공지 수정' : '공지 등록', price: f.i >= 0 ? '수강권 수정' : '수강권 등록', stu: f.id ? '수강생 정보 수정' : '수강생 등록', give: f.id ? '지급한 수강권 수정' : '수강권 지급하기', inv: '앱 연결하기', rs: m === 'rs' ? this.rsT(f.slot, f.on, f.m) : '', mv: '수업 옮기기', mq: '정기 수강생은 어떻게 할까요?', day: m === 'day' ? mn(s.m) + '월 ' + f.n + '일 ' + DAY[f.d] + '요일' : '' }[m] || '',
      ...(() => { const x = () => this.setState((m === 'ask' || m === 'del' || m === 'rs') && f.back ? { modal: 'class', drag: null, err: '', f: f.back } : { modal: null, drag: null, err: '' }); return { close: x, esc: (e) => { if (e.key === 'Escape') x(); } }; })(),
      mClass: m === 'class', mPub: m === 'pub', mT: m === 'teach', mE: m === 'event', mP: m === 'price', isNew: !f.id, isEdit: !!f.id, sc, err: s.err, f,
      copy: () => { const c = s.cls.find((x) => x.id === f.id), t = this.at(c, f.w) || this.base(c, f.w), g = this.read(true); if (g.fail) return this.setState({ err: g.fail }); const ed = ['title', 'lv', 'room'].some((k) => c[k] !== g.data[k]) || String(c.cap) !== g.data.cap || who(c, t) !== g.teacher || t.s !== g.s || t.e !== g.e; this.setState({ modal: 'copy', err: '', f: { c: { ...c, ...g.data }, t: { d: t.d, s: g.s, e: g.e, h: g.teacher }, more: g.more, ed, back: { ...f, sig0: this.f0 }, cm: s.m, picks: f.days.flatMap((d) => cpCol(s.m, d)).filter((k) => { const [, w, d] = k.split('|').map(Number); return !s.cls.some((x) => { const y = !x.gone && x.title === c.title && this.at(x, w); return y && y.d === d && y.s === t.s; }); }) } }); }, // 고른 요일을 미리 선택하되 이 수업이 이미 있는 날은 뺀다
      cpDays: DAY.map((t, d) => { const a = cp ? cpCol(f.cm, d) : [], on = a.length > 0 && a.every((k) => f.picks.includes(k)); return { t, no: !a.length, on: on ? 'true' : 'false', bg: on ? '#EDE4FF' : 'transparent', l: t + '요일 모두 ' + (on ? '해제' : '선택'), go: () => this.setState({ err: '', f: { ...f, picks: on ? f.picks.filter((k) => !a.includes(k)) : [...new Set([...f.picks, ...a])] } }) }; }),
      cpEd: cp && f.ed, cpBack: () => this.setState(f.back ? { modal: 'class', err: '', f: f.back } : { modal: null, err: '' }),
      mDel: m === 'del', delD: m === 'del' && f.L.length > 0, delSolo: m === 'del' && !f.L.length,
      ...(() => { if (m !== 'ask' && m !== 'del') return { qN: '', qW: '', qOne: '', qAll: '', qBg: '#FFFFFF', qBd: '#FFFFFF' }; const c = s.cls.find((x) => x.id === (f.id || (f.back || f.drop).id)), t = c && (this.at(c, f.w) || this.base(c, f.w)), k = s.teachers.find((x) => c && x.n === who(c, t)), n = mn(s.m) + '월 ' + dayOf(s.m, f.w, f.d).getDate() + '일'; return { qN: f.t, qW: n + ' ' + DAY[f.d] + '요일', qOne: n, qAll: mn(s.m) + '월 마지막 수업까지', qBg: k ? TINT[k.k][0] : '#F3F2F5', qBd: k ? TINT[k.k][1] : '#BDB5C9' }; })(),
      delOne: () => this.delGo(false), delOn: () => this.delGo(true),
      mAsk: m === 'ask', askOne: () => f.drop ? this.dropAsk(f.drop, 'one') : this.saveClass('one', f.back), askOn: () => f.drop ? this.dropAsk(f.drop, 'on') : this.saveClass('on', f.back),
      mCopy: cp, cpT: cp ? f.c.title + ' ' + hm(f.t.s) + '~' + hm(f.t.e) + ' · ' + (f.t.h || '강사 미정') : '', cpPrev: cpGo(f.cm - 1), cpNext: cpGo(f.cm + 1), cpPn: f.cm <= NOW, cpNn: f.cm >= MAX, cpY: cp ? String(Math.floor(f.cm / 12)) : '', cpM: cp ? String(f.cm % 12) : '',
      cpYs: cp ? [...new Set([NOW, MAX].map((i) => Math.floor(i / 12)))].map((y) => ({ v: String(y), t: y + '년' })) : [], cpMs: cp ? Array.from({ length: 12 }, (_, i) => i).filter((i) => { const q = Math.floor(f.cm / 12) * 12 + i; return q >= NOW && q <= MAX; }).map((i) => ({ v: String(i), t: i + 1 + '월' })) : [],
      cpSetY: (e) => cpGo(Math.min(MAX, Math.max(NOW, +e.target.value * 12 + f.cm % 12)))(), cpSetM: (e) => cpGo(Math.floor(f.cm / 12) * 12 + +e.target.value)(),
      cpCells: cp ? Array.from({ length: mi(f.cm).weeks * 7 }, (_, i) => {
        const w = Math.floor(i / 7), d = i % 7, ok = inM(f.cm, w, d), n = dayOf(f.cm, w, d).getDate(), key = f.cm + '|' + w + '|' + d, day = iso(f.cm, n);
        const on = f.picks.includes(key), old = day < today;
        return { n: String(n), s: on ? '복사' : '', vis: ok ? 'visible' : 'hidden', no: !ok || old, on: on ? 'true' : 'false', label: mn(f.cm) + '월 ' + n + '일 ' + DAY[d] + '요일', bg: on ? '#7A3FE0' : '#FFFFFF', co: on ? '#FFFFFF' : '#201E26', go: () => this.setState({ err: '', f: { ...f, picks: on ? f.picks.filter((k) => k !== key) : [...f.picks, key] } }) };
      }) : [], cpNo: cp && !f.picks.length, doCopy: () => this.copyTo(),
      fTitle: set('title'), fTeacher: set('teacher'), fNt: set('nt'), fS: set('s'), fE: set('e'), fCap: set('cap'), fLv: set('lv'), fRoom: set('room'), fNr: set('nr'), newRm: f.room === '+', lvOpts: this.lvIds().map((i) => s.lvs.find((x) => x.id === i)).filter((x) => !x.end || f.lv === x.id).map((x) => ({ v: x.id, t: this.lvT(x.id) })), rmOpts: s.rooms.filter((x) => !x.end || f.room === x.id).map((x) => ({ v: x.id, t: this.rmT(x.id) })), fN: set('n'), fBio: set('bio'), fOk: set('ok'), fKind: (e) => m === 'event' && f.i < 0 ? this.pick(f, { kind: e.target.value }) : set('kind')(e), fPrice: set('price'), fCls: set('cls'),
      newT: f.teacher === '+', tS: (e) => this.times('s', e.target.value), tE: (e) => this.times('e', e.target.value), tD: (e) => this.times('du', e.target.value),
      sBd: !f.s && (f.du || f.e) ? '#B02A35' : '#CBC8D3', twCo: !f.s && (f.du || f.e) ? '#B02A35' : '#66636E', twFw: !f.s && (f.du || f.e) ? 700 : 400,
      tw: !f.s && (f.du || f.e) ? '시작 시간을 입력해 주세요.' : '', isEv: f.kind === '이벤트', isSch: ['휴강', '보강', '강사 변경'].includes(f.kind), isOff, isSch2: ['휴강', '보강', '강사 변경'].includes(f.kind) && !isOff && !isSub && !isMk, today, isMk, mkH: mkP('mH'), mkD: mkP('mDay'), mkS: mkP('mS'), mkU: mkP('mU'), mkPick: isMk && !f.quick, mkNone: isMk && !f.quick && !this.offs().length, mkOpts: isMk ? this.offs().map((x) => ({ v: x.key, t: x.when + ' ' + x.title + ' · ' + (x.h || '강사 미정') })) : [],
      mkC: (e) => { const q = this.offs().find((x) => x.key === e.target.value); this.pick(f, q ? { mk: e.target.value, mH: q.h, mS: hm(q.t.s), mU: String(q.t.e - q.t.s) } : { mk: '' }); }, mkSum: !isMk || !f.mk || !f.mDay || !f.mS || !f.mU ? '' : mkv.no || '', mkWarn: mkv.warn || '', isSub, hasSub: subL.length > 0, subList: subL.map((x) => {
        const a = act[x.key] || '', v = got(x), q = a[0] === '?', hit = v && subAllL.find((y) => y.key !== x.key && y.day === x.day && y.t.s < x.t.e && x.t.s < y.t.e && (got(y) || y.h) === v);
        return { t: x.title, d: x.when, n: a.slice(1), ql: x.when + ' 대체할 강사', setN: (e) => this.pick(f, { act: { ...act, [x.key]: e.target.value ? '?' + e.target.value : '' } }), bg: v ? '#F6F1FE' : '#FFFFFF', warn: hit ? v + ' 강사는 같은 시간에 ' + hit.title + ' 수업이 있습니다.' : q && a.length > 1 && !v ? '등록된 다른 강사 이름을 선택해 주세요.' : '' };
      }), tNames: s.teachers.map((t) => t.n), subNames: s.teachers.map((t) => t.n).filter((n) => n !== f.tch), subT: (e) => this.pick(f, { tch: e.target.value, act: {} }),
      subAllN: same1 ? act[subL[0].key].slice(1) : '', subAllSet: (e) => this.pick(f, { act: Object.fromEntries(subL.map((x) => [x.key, e.target.value ? '?' + e.target.value : ''])) }),
      subSum: nar && f.quick && !f.quick.h ? '담당 강사가 아직 정해지지 않은 수업입니다. 시간표에서 담당 강사를 먼저 정해 주세요.' : !f.tch ? '강사를 고르면 그 기간의 수업이 나옵니다.' : !subL.length ? '이 기간에 ' + f.tch + ' 강사의 수업이 없습니다.' : nar ? '' : !subP.length ? '대신할 강사를 입력해 주세요.' : '',
      schHint: '여기서는 글만 고쳐집니다.',
      offFrom: (e) => this.pick(f, { day: e.target.value, dayE: f.dayE && f.dayE > e.target.value ? f.dayE : '' }), offTo: (e) => this.pick(f, { dayE: e.target.value }),
      hasOff: offL.length > 0, offAllT: offOn.length === offL.length ? '전체 해제' : '전체 선택', offAll: () => { const v = offL.map((x) => x.key), rest = (f.picks || []).filter((k) => !v.includes(k)); this.pick(f, { picks: offOn.length === offL.length ? rest : [...rest, ...v] }); }, offQ: (e) => this.pick(f, { q: e.target.value }),
      offHead: '조회한 클래스',
      offList: [...offP.filter((x) => !offL.some((y) => y.key === x.key)), ...offL].map((x) => { const on = (f.picks || []).includes(x.key); return { t: x.title, d: x.when + ' · ' + x.who + (x.x ? ' · 휴강' : ''), on, bg: on ? '#F6F1FE' : '#FFFFFF', go: () => this.pick(f, { picks: on ? f.picks.filter((k) => k !== x.key) : [...(f.picks || []), x.key] }) }; }),
      offSum: !f.day && !(f.q || '').trim() ? '강사 이름을 넣거나 날짜를 고르면 클래스가 나옵니다.' : !offL.length ? '조건에 맞는 수업이 없습니다. 공개된 시간표와 강사 이름을 확인해 주세요.' : offP.length ? '' : !f.day ? '오늘부터 30일 동안의 수업입니다.' : '', fDay: set('day'), 
      ...(() => { const L = m === 'event' ? [...new Set(live.map((c) => c.title).concat(f.on || []))].sort((a, b) => { const o = (s.posts[f.i] || {}).on || []; return o.includes(b) - o.includes(a) || a.localeCompare(b, 'ko'); }) : [], on = f.on || [], all = L.length > 0 && L.every((t) => on.includes(t)), put = (v) => this.setState({ err: '', f: { ...f, on: v } });
        return { onHas: L.length > 0, onAllT: all ? '전체 해제' : '전체 선택', onAll: () => put(all ? [] : L), onList: L.map((t) => { const k = on.includes(t); return { t, d: [...new Set(live.filter((c) => c.title === t).map((c) => c.teacher || '강사 미정'))].join(', '), on: k, bg: k ? '#F6F1FE' : '#FFFFFF', go: () => put(k ? on.filter((x) => x !== t) : [...on, t]) }; }) }; })(),
      fPin: set('pin'), toTime: go({ modal: null, view: 'time' }), titles: [...new Set(live.map((c) => c.title))],
      dayPick: DAY.map((t, i) => { const on = (f.days || []).includes(i); return { t, on: on ? 'true' : 'false', bg: on ? '#7A3FE0' : '#FFFFFF', co: on ? '#FFFFFF' : '#201E26', pick: () => this.setState({ err: '', f: { ...f, days: f.solo ? [i] : on ? f.days.filter((d) => d !== i) : [...f.days, i].sort() } }) }; }),
      same, lock: same || (() => { // 꼭 필요한 칸이 비어 있으면 저장하기를 끈다
        const no = (...L) => L.some((v) => !String(v || '').trim()), num = (v) => +String(v || '').replace(/\D/g, '');
        if (m === 'class') return no(f.title, f.s, f.e) || !(f.days || []).length || f.teacher === '+' && no(f.nt) || f.room === '+' && no(f.nr);
        if (m === 'teach') return no(f.n);
        if (m === 'price') return no(f.n) || !num(f.price) || f.kind === '횟수권' && !num(f.free ? f.days : f.cnt) || !!f.dk && f.dk !== '할인 없음' && !num(f.dv);
        const gNo = () => no(f.pn, f.s, f.by, f.price) || !!f.counted && no(f.left) || f.by !== '미결제' && no(f.dt) || !!f.e && f.e < f.s || this.regular(f, m).slLack;
        if (m === 'stu') return no(f.n) || String(f.tel).replace(/\D/g, '').length < 9 || !!f.pn && gNo();
        if (m === 'give') return gNo();
        if (m !== 'event') return false;
        const kept = f.k0 === f.kind;
        return no(f.n, f.bio) || f.kind === '이벤트' && no(f.s, f.e) || isOff && !offP.length && !kept || isSub && (no(f.tch) || !subP.length && !kept) || isMk && no(f.mk, f.mDay, f.mS, f.mU) || ['보강', '강사 변경'].includes(f.kind) && !isSub && !(f.on || []).length;
      })(), saveC: () => this.saveClass(),
      oneOff: () => { const c = s.cls.find((x) => x.id === f.id), o = this.at(c, f.w); this.apply(true, { id: c.id, w: f.w, t: { ...o, x: !o.x } }); },
      isSolo: m === 'class' && !!f.solo, canBack: m === 'class' && !!f.solo && f.rev.length > 0,
      back: () => { const c = s.cls.find((x) => x.id === f.id), ov = { ...c.ov }; delete ov[f.w]; this.commit(s.cls.map((x) => x.id === c.id ? { ...x, ov } : x), c.title + ' ' + this.dt(f.w, f.d0) + ' 하루만 바꾼 내용 취소'); this.say('원래대로 돌렸습니다.'); },
eKinds: m === 'event' ? ['안내', '이벤트', '휴강', '보강', '강사 변경'].map((t) => ({ t, p: ICO[t], on: f.kind === t ? 'true' : 'false', go: () => this.pick(f, { kind: t }) })) : [], pKinds: m === 'price' ? ['1회 쿠폰', '정기 수강권', '횟수권', '기타'].map((t) => ({ t, p: ICO[t], on: f.kind === t ? 'true' : 'false', go: () => this.setState({ err: '', f: { ...f, kind: t } }) })) : [],
      noQuick: !f.quick, nar, notNar: !nar, isOffW: isOff && !nar, isSubW: isSub && !nar, hasSubW: subL.length > 1 && !nar, qT: f.quick ? f.quick.title : '', qD: f.quick ? f.quick.d : '', widen: () => this.setState({ f: { ...f, wide: true } }), qTabs: f.kind !== '보강', qOff: () => this.pick(f, { kind: '휴강', day: f.quick.day, picks: [f.quick.key] }), qSub: () => this.pick(f, { kind: '강사 변경', tch: f.quick.h, day: f.quick.day, dayE: '', act: { [f.quick.key]: '?' } }),
      qKinds: f.quick ? [['휴강', () => this.pick(f, { kind: '휴강', day: f.quick.day, picks: [f.quick.key] })], ['강사 변경', () => this.pick(f, { kind: '강사 변경', tch: f.quick.h, day: f.quick.day, dayE: '', act: { [f.quick.key]: '?' } })]].map(([t, go1]) => ({ t, p: ICO[t], on: f.kind === t ? 'true' : 'false', go: go1 })) : [], del: () => this.del(), noCx: !f.cx, notice: () => this.notice(),
      teachers: s.teachers.map((t, i) => { const tMon = s.tm && s.tm[t.n] || s.m, tGo = (i) => this.setState({ tm: { ...this.state.tm, [t.n]: Math.max(MIN, Math.min(MAX, i)) } }), { rows } = this.taught(tMon, t.n); return { ...t, tYl: t.n + ' 수업 연도', tMl: t.n + ' 수업 월', tY: String(Math.floor(tMon / 12)), tM: String(tMon % 12), tMs: Array.from({ length: 12 }, (_, i) => i).filter((i) => { const x = Math.floor(tMon / 12) * 12 + i; return x >= MIN && x <= MAX; }).map((i) => ({ v: String(i), t: i + 1 + '월' })), tSetY: (e) => tGo(+e.target.value * 12 + tMon % 12), tSetM: (e) => tGo(Math.floor(tMon / 12) * 12 + +e.target.value), tNone: tMon === s.m ? (s.cls ? '맡은 수업이 없습니다.' : '시간표가 아직 없습니다.') : s.store[tMon] && s.store[tMon].cls ? '맡은 수업이 없습니다.' : tMon < NOW ? '시간표 기록이 없습니다.' : '시간표가 아직 없습니다.', see: !s.hI[t.n], i: t.n.slice(-2), bg: TINT[t.k][1], bio: t.bio || '', ...CHIP(t.ok), ac: ['계정 미연결', '초대 코드 보냄', '계정 연결'][t.acc || 0], acBg: ['#F0EEF3', '#FFF1D6', '#EDE4FF'][t.acc || 0], acCo: ['#55525D', '#7A4B00', '#5323A8'][t.acc || 0], alt: t.n + ' 강사 사진', noPhoto: !t.photo, none: !rows.length, list: rows.map((g) => ({ t: g.t, h: g.h, reg: !g.once, once: g.once, l: g.once ? g.on.join(', ') : g.d.map((d) => DAY[d]).join(', ') + '요일', ds: DAY.map((n, d) => { const on = g.d.includes(d); return { t: n, w: on ? 700 : 400, b: on ? DOT[t.k] : 'transparent', c: on ? '#201E26' : '#85818E' }; }) })), edit: () => this.setState({ modal: 'teach', err: '', f: { old: t.n, k: t.k, n: t.n, bio: t.bio, ok: t.ok, photo: t.photo || '', acc: t.acc || 0, code: t.code || '' } }) }; }),
      addT: () => this.setState({ modal: 'teach', err: '', f: { old: '', k: freeK(s.teachers), n: '', bio: '', ok: false, photo: '', acc: 0, code: '' } }),
      hues: m === 'teach' ? HUE.map((t, i) => ({ t, c: DOT[i], on: f.k === i ? 'true' : 'false', ring: f.k === i ? '0 0 0 2px #FFFFFF, 0 0 0 4px ' + DOT[i] : 'none', sel: f.k === i, go: () => this.setState({ err: '', f: { ...f, k: i } }) })) : [],
      hueBg: m === 'teach' ? TINT[f.k][1] : '#EDE4FF',
      ac0: !f.acc, ac1: f.acc === 1, ac2: f.acc === 2, acText: ['연결 안 됨', '수락 기다리는 중', '연결됨'][f.acc || 0],
      acHelp: ['강사가 회원가입 시 초대 코드를 넣으면 강사와 연결됩니다.\n연결하지 않아도 강사를 등록할 수 있어요.', f.code ? '이 코드를 강사에게 전해 주세요. 7일 안에 한 번만 쓸 수 있습니다.' : '초대 코드를 보냈습니다. 코드를 잊었다면 새로 만들어 주세요.', '자기 수업 시간표만 볼 수 있습니다.'][f.acc || 0],
      acNew: m === 'teach' && !f.old, acOld: !!f.old,
      invite: async () => { if (!await this.flush()) return; const code = await this.call('web_invite', { p_studio: s.cur, p_instructor: s.teachers.find((x) => x.n === f.old).id }); if (!code) return; this.f0 = ''; this.setState({ f: { ...this.state.f, acc: 1, code, asIs: false }, teachers: this.state.teachers.map((x) => x.n === f.old ? { ...x, acc: 1, code } : x) }, () => { this.f0 = sig({ ...this.state.f, ...Object.fromEntries(['n', 'bio', 'k', 'ok', 'photo'].map((k) => [k, this.state.teachers.find((x) => x.n === f.old)[k]])) }); this.forceUpdate(); }); },
      unlink: async () => { if (!await this.flush()) return; if (await this.call('web_unlink_instructor', { p_studio: s.cur, p_instructor: s.teachers.find((x) => x.n === f.old).id }) === undefined) return; this.reload(f.acc === 2 ? '계정 연결을 끊었습니다.' : '초대를 취소했습니다.'); },
      req: s.reqs.length > 0, ...(() => { const q = s.reqs[0] || {}, mg = q.role === 'manager', end = (id) => async (ok, t) => { if (await this.call('web_decide_link', { p_request: q.id, p_ok: ok, p_instructor: id || null }) !== undefined) this.reload(t); };
        return { reqT: (q.name || '') + ' 님이 ' + (mg ? '관리자' : '강사') + ' 계정 연결을 요청했습니다. 아는 분이 맞는지 확인해 주세요.', reqIns: !mg, reqOff: !mg && !s.reqTo, reqNo: () => end()(false, '연결 요청을 거절했습니다.'),
          reqOk: async () => { if (mg) return end()(true, '관리자 계정을 연결했습니다.'); let t = s.teachers.find((x) => x.n === s.reqTo); if (s.reqTo === '+') { if (s.teachers.some((x) => x.n === q.name)) return this.toast('같은 이름의 강사가 있습니다. 목록에서 선택해 주세요.'); t = { id: uid(), n: q.name, bio: '', ok: false, acc: 0, k: freeK(s.teachers) }; await new Promise((ok) => this.setState({ teachers: [...s.teachers, t] }, ok)); } if (await this.flush()) end(t.id)(true, '강사 계정을 연결했습니다.'); } }; })(),
      reqTo: s.reqTo, setReq: (e) => this.setState({ reqTo: e.target.value }), freeT: s.teachers.filter((t) => t.acc !== 2).map((t) => t.n),
      noPhoto: !f.photo, noPhotoText: '사진 없음', pAlt: '고른 강사 사진', pickPhoto: (e) => this.photo(e, (photo) => this.setState({ f: { ...this.state.f, photo } })), dropPhoto: go({ f: { ...f, photo: '' } }),
      ...(() => {
        const on = m === 'teach' && !!f.old && !!f.rm, W = on ? this.work(f.old) : { mine: [], all: [] }, L = W.mine, ti = [...new Set(L.map((x) => x.c.title))], to = f.rt || '';
        return { rmCan: m === 'teach' && !!f.old && !f.rm, rmGo: () => this.setState({ err: '', f: { ...f, rm: true, rt: '' } }), rmNo: () => this.setState({ f: { ...f, rm: false } }), rmAsk: on, rmNot: !on, rmHas: L.length > 0, rmT: (f.old || '') + ' 강사를 삭제하시겠습니까?', rmTo: to, rmSet: (e) => this.setState({ f: { ...f, rt: e.target.value } }), rmWho: s.teachers.map((t) => t.n).filter((n) => n !== f.old),
          rmD: (L.length ? '오늘부터 맡은 수업은 ' + ti.slice(0, 2).join(', ') + (ti.length > 2 ? ' 외 ' + (ti.length - 2) + '개' : '') + '입니다. ' : '앞으로 맡을 수업이 없습니다. ') + '지난 수업에는 이름이 남고, 사진과 이력은 앱에서 사라집니다.' + (f.acc ? ' 강사 계정 연결도 끊깁니다.' : ''), rmOk: () => this.dropT(f.old, to) };
      })(),
      saveT: () => {
        const name = (f.n || '').trim(); if (!name) return this.setState({ err: '강사 이름을 입력해 주세요.' });
        if (name !== f.old && s.teachers.some((t) => t.n === name)) return this.setState({ err: '같은 이름의 강사가 있습니다. 구분할 수 있게 입력해 주세요.' });
        const t = { ...(f.old ? { id: s.teachers.find((x) => x.n === f.old).id } : {}), n: name, k: f.k, bio: f.bio, ok: f.ok, photo: f.photo, acc: f.acc, code: f.code }, rh = (x) => f.old && x.h === f.old ? { ...x, h: name } : x, ren = (c) => ({ ...c, teacher: f.old && c.teacher === f.old ? name : c.teacher, rev: c.rev.map(rh), ov: Object.fromEntries(Object.entries(c.ov).map(([k, x]) => [k, rh(x)])) });
        if (f.old && f.old !== name) Object.keys(this.live).forEach((m) => { this.live[m] = { ...this.live[m], cls: this.live[m].cls.map((c) => ren(c)) }; });
        this.setState({ modal: null, hT: {}, hI: { ...s.hI, [name]: false }, teachers: f.old ? s.teachers.map((x) => x.n === f.old ? t : x) : [...s.teachers, t], cls: s.cls && s.cls.map(ren), hist: s.hist.map((h) => ({ ...h, cls: h.cls.map(ren) })), store: Object.fromEntries(Object.entries(s.store).map(([k, x]) => [k, { ...x, cls: x.cls && x.cls.map(ren), hist: x.hist.map((h) => ({ ...h, cls: h.cls.map(ren) })) }])) }); this.say('저장되었습니다.');
      },
      posts: s.posts.map((e, i) => ({ e, i })).filter(({ e }) => !s.hE[e.kind]).sort((a, b) => !!b.e.pin - !!a.e.pin).map(({ e, i }) => {
        return { n: e.n, cat: e.kind, pin: !!e.pin, ...CHIP(e.ok), body: e.bio, label: e.n + ' 수정', bg: { 안내: '#EEE8F8', 이벤트: '#FFE4DA', 휴강: '#FFE3E5', 보강: '#D9F0F2', '강사 변경': '#E3F1DC' }[e.kind],
          meta: [e.at + ' 등록', (e.on || []).length > 0 && e.on.join(', '), e.day && e.day + ' 수업', e.kind === '이벤트' && e.s + ' ~ ' + e.e].filter(Boolean).join(' · '), edit: () => this.editE(i) };
      }), noPosts: !s.posts.some((e) => !s.hE[e.kind]),
      addE: () => this.setState({ modal: 'event', err: '', f: { i: -1, n: '', kind: (EKIND.filter((k) => !s.hE[k]).length === 1 && EKIND.find((k) => !s.hE[k])) || '안내', s: iso(NOW, TODAY.getDate()), e: iso(NOW + 1, TODAY.getDate() > 28 ? 28 : TODAY.getDate()), bio: '', pin: false, on: [], picks: [], q: '', act: {}, tch: '', mk: '', mH: '', mDay: '', mS: '', mU: '', dayE: '', day: (this.lessons(today, iso(NOW + 1, 28))[0] || { day: today }).day, ok: true, at: stamp(new Date()) } }),
      saveE: () => {
        if (isSub && !f.tch) return this.setState({ err: '강사를 선택해 주세요.' });
        if (isSub && subBad.length) return this.setState({ err: '대신할 강사를 등록된 이름으로 선택해 주세요.' });
        if (isSub && !subP.length && !(f.k0 === f.kind)) return this.setState({ err: '대신할 강사를 하나 이상 입력해 주세요.' });
        if (isMk && mkv.no) return this.setState({ err: mkv.no });
        if (isOff && !offP.length && f.k0 !== f.kind) return this.setState({ err: '휴강할 클래스를 선택해 주세요.' });
        if (!(f.n || '').trim()) return this.setState({ err: '제목을 입력해 주세요.' });
        if (['보강', '강사 변경'].includes(f.kind) && !isSub && !(f.on || []).length) return this.setState({ err: '알릴 클래스를 선택해 주세요.' });
        if (!(f.bio || '').trim()) return this.setState({ err: '내용을 입력해 주세요.' });
        if (f.kind === '이벤트' && (!f.s || !f.e || f.e < f.s)) return this.setState({ err: '종료일을 시작일과 같거나 늦게 선택해 주세요.' });
        const i0 = f.i, { i, picks, quick: _q, wide: _w, q: _s, act: _a, all: _l, tch, dayE, an, ab, mk: _m, mH: _h, mDay: _d, mS: _t, mU: _u, k0, had: _x, hadS: _y, tch0, past, offs, subs, rm: _r, ...ev } = i0 < 0 ? { ...f, at: stamp(new Date()) } : f, P = isOff || isSub ? this.plan(f) : [], B = this.undo(f, P), old = k0 === f.kind ? past || [] : [];
        if (B.some((x) => x.to === 'o')) { const free = this.offs().map((x) => x.key), mkd = this.offs(true).filter((x) => !free.includes(x.key)).map((x) => x.key), b = B.find((x) => x.to === 'o' && mkd.includes(x.key)); if (b) return this.setState({ err: b.when.split(' ')[0] + ' ' + b.title + ' 수업은 보강을 잡아 휴강을 취소할 수 없습니다. 보강 수업을 먼저 삭제해 주세요.' }); }
        if (isOff || isSub) { const D = [...old.map((k) => k.slice(0, 10)), ...P.map((x) => x.day)].sort(), a = D[0] || '', z = D[D.length - 1] || ''; ev.day = a === z ? a : a + ' ~ ' + z; } else if (isMk) ev.day = mkv.day; else if (!['보강', '강사 변경'].includes(f.kind)) ev.day = '';
        if (isOff) ev.offs = [...old, ...P.map((x) => x.key)]; if (isSub) { ev.tch = tch; ev.subs = { ...Object.fromEntries(old.map((k) => [k, subs[k]])), ...Object.fromEntries(P.map((x) => [x.key, x.to])) }; }
        const moved = P.some((x) => x.to !== 'x' || !x.x) || B.length > 0; this.setState({ ...(P.length + B.length ? this.cancelMany([...B, ...P]) : isMk ? this.addOnce(mkv) : {}), modal: null, hE: { ...s.hE, [f.kind]: false }, posts: i >= 0 ? s.posts.map((x, k) => k === i ? ev : x) : [ev, ...s.posts] }); this.say(moved || isMk ? '저장되었습니다. 시간표도 바뀌었습니다.' : '저장되었습니다.');
      },
      noPrices: !s.prices.some((x) => !s.hP[x.kind]), noCards: s.teachers.length > 0 && s.teachers.every((x) => s.hI[x.n]), prices: [...s.prices.map((x, i) => ({ n: x.n, kind: x.kind, price: won(n0(x.price) - (x.de && x.de < today ? 0 : cutOf(x))), off: cutOf(x) > 0 && !(x.de && x.de < today), was: won(x.price), offT: [x.dn || '할인', x.dk === '비율로 할인' ? n0(x.dv) + '%' : '-' + won(x.dv), x.de && x.de.slice(5).replace('-', '/') + '까지'].filter(Boolean).join(' · '), ...CHIP(x.ok), label: x.n + ' 수정', d: [x.n === x.kind ? '' : x.kind, ...terms(x), this.clsT(x), x.bio].filter(Boolean).join(' · '), edit: () => this.setState({ modal: 'price', err: '', f: { ...x, i } }) })).filter((x) => !s.hP[x.kind])],
      addP: () => this.setState({ modal: 'price', err: '', f: { i: -1, n: '', kind: '정기 수강권', price: '', cnt: '', days: '1', du: '개월', cls: [], bio: '', ok: true } }), fCnt: set('cnt'), isReg: f.kind === '정기 수강권', fBk: (e) => this.setState({ err: '', f: { ...this.state.f, bk: e.target.value.replace(/\D/g, '').slice(0, 2) } }), one: f.kind === '1회 쿠폰', cntVal: f.kind === '1회 쿠폰' ? '1' : f.kind === '횟수권' && f.free ? '' : f.cnt || '', fDays: set('days'), duV: f.du || '일', fDu: set('du'), isPass: f.kind === '횟수권', freeOn: f.free ? 'true' : 'false', freeBg: f.free ? '#F3ECFF' : '#FFFFFF', freeBd: f.free ? '#7A3FE0' : '#CBC8D3', freeCo: f.free ? '#5323A8' : 'inherit', fFree: () => this.setState({ err: '', f: { ...f, free: !f.free } }), cntNo: f.kind === '1회 쿠폰' || f.kind === '횟수권' && !!f.free,
      passT: f.kind !== '횟수권' ? '' : !f.free && !n0(f.cnt) ? '횟수를 입력하거나 무제한을 선택해 주세요.' : !n0(f.days) ? (f.free ? '무제한 수강은 유효기간이 필요합니다.' : '') : '', dk: f.dk || '할인 없음', fDk: (e) => this.setState({ err: '', f: { ...f, dk: e.target.value, dv: '' } }), fDv: set('dv'), fDe: set('de'), fDn: set('dn'), hasD: !!f.dk && f.dk !== '할인 없음', dvL: f.dk === '비율로 할인' ? '할인율(%)' : '할인 금액(원)',
      dSum: !n0(f.price) ? '가격을 먼저 입력해 주세요.' : !n0(f.dv) ? '' : badD(f) || (f.de && f.de < today ? '할인 기간이 끝나 원래 가격 ' + won(f.price) + '으로 보입니다.' : won(f.price) + '에서 ' + won(cutOf(f)) + ' 할인해 ' + won(n0(f.price) - cutOf(f)) + '입니다.'), cntLabel: f.kind === '정기 수강권' ? '주당 횟수' : '사용 횟수', cntHint: f.kind === '횟수권' && f.free ? '제한 없음' : '회',
      ...this.picker(m === 'price' ? f : { cls: [] }),
      ...(() => { const k = m === 'price' ? 'prices' : 'posts', can = (m === 'price' || m === 'event') && f.i >= 0, on = can && !!f.rm, o = can ? s[k][f.i] : null, off = o && m === 'event' && ((o.offs || []).length || Object.keys(o.subs || {}).length || ['휴강', '보강'].includes(o.kind)), up = (rm) => () => this.setState({ err: '', f: { ...f, rm } });
        return { xCan: can && !on, xAsk: on, xNot: !on, xGo: up(true), xNo: up(false), xT: on ? (m === 'price' ? '수강권을' : '공지를') + ' 삭제하시겠습니까?' : '', xNote: on && off ? '시간표에서 바뀐 수업은 그대로 둡니다.' : '', xOk: () => { this.setState({ modal: null, err: '', [k]: s[k].filter((_, i) => i !== f.i) }); this.say('삭제되었습니다.'); } }; })(),
      saveP: () => {
        const num = (v) => String(v || '').replace(/\D/g, ''); if (!(f.n || '').trim()) return this.setState({ err: '상품 이름을 입력해 주세요.' });
        if (!+num(f.price)) return this.setState({ err: '가격을 숫자로 입력해 주세요.' });
        const free = f.kind === '횟수권' && !!f.free;
        if (f.kind === '횟수권' && !free && !+num(f.cnt)) return this.setState({ err: '횟수를 입력하거나 무제한을 선택해 주세요.' });
        if (free && !+num(f.days)) return this.setState({ err: '무제한 수강은 유효기간이 필요합니다.' });
        if (badD(f)) return this.setState({ err: badD(f) });
        const { i, po, pq, po2, pby, rm: _r, ...x } = { ...f, n: f.n.trim(), price: num(f.price), cnt: f.kind === '1회 쿠폰' ? '1' : free ? '' : num(f.cnt), free, bk: f.kind === '정기 수강권' && +f.bk ? String(+f.bk) : '', days: num(f.days), du: f.du || '일' }; this.setState({ modal: null, hP: { ...s.hP, [f.kind]: false }, prices: i >= 0 ? s.prices.map((y, k) => k === i ? x : y) : [...s.prices, x] }); this.say('저장되었습니다.');
      },
      toast: s.toast
    };
  }
  render() { return <View v={this.renderVals()} />; }
}
