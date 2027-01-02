// 체험판(npm run build:try)에서만 쓰는 예시 데이터. 저장되지 않는다
import { NOW, TODAY, dayOf, inM, iso, mi, mm, plus, stamp, today, until } from './util.js';
import { at } from './sync.js';

const mk = (id, title, teacher, d, s, e, cap, lv, room) => ({ id, title, teacher, cap, lv, room, rev: [{ w: 0, d, s: mm(s), e: mm(e) }], ov: {} });
export function sample() {
  const z = {
      info: { name: '온화발레 (예시)', addr: '서울 마포구 예시로 12, 3층', tel: '02-000-0000', aud: '전체', intro: '', cut: 180, links: [{ id: 'l1', k: '홈페이지', u: '' }, { id: 'l2', k: '인스타그램', u: '' }] },
      teachers: [
        { n: '김서연', bio: '발레단 활동 8년\n성인 취미 발레 지도 6년', ok: true, acc: 2, k: 7 },
        { n: '박지우', bio: '무용학과 졸업\n키즈 발레 지도 4년', ok: true, k: 0 },
        { n: '이하린', bio: '바 워크아웃 지도 3년', ok: false, k: 5 }],
      cls: [
        mk('a1', '성인 기초 발레', '김서연', 0, '10:30', '11:50', 12, '초급', 'A홀'), mk('a2', '성인 기초 발레', '김서연', 2, '10:30', '11:50', 12, '초급', 'A홀'),
        mk('b1', '키즈 발레', '박지우', 0, '16:00', '17:00', 10, '입문', 'B홀'), mk('b2', '키즈 발레', '박지우', 2, '16:00', '17:00', 10, '입문', 'B홀'), mk('b3', '키즈 발레', '박지우', 4, '16:00', '17:00', 10, '입문', 'B홀'),
        mk('c1', '퇴근 후 입문', '김서연', 1, '19:30', '20:50', 14, '입문', 'A홀'), mk('c2', '퇴근 후 입문', '김서연', 3, '19:30', '20:50', 14, '입문', 'A홀'),
        mk('d1', '바 스트레칭', '이하린', 1, '12:00', '12:50', 12, '입문', 'B홀'), mk('d2', '바 스트레칭', '이하린', 3, '12:00', '12:50', 12, '입문', 'B홀'),
        mk('e1', '초급 센터', '김서연', 0, '19:30', '21:00', 12, '초급', 'A홀'), mk('e2', '저녁 바 워크', '이하린', 0, '20:00', '20:50', 10, '초급', 'B홀'),
        mk('f1', '중급 포인트', '김서연', 5, '11:00', '12:30', 8, '중급', 'A홀'), mk('g1', '토요 입문', '박지우', 5, '13:30', '14:50', 14, '입문', 'A홀')],
      prices: [
        { n: '1회 쿠폰', kind: '1회 쿠폰', price: '30000', cnt: '1', days: '30', du: '일', cls: [], bio: '', ok: true },
        { n: '주 1회 정기 수강', bk: '1', kind: '정기 수강권', price: '110000', cnt: '1', days: '1', du: '개월', cls: [], bio: '', ok: true },
        { n: '주 2회 정기 수강', bk: '2', kind: '정기 수강권', price: '180000', cnt: '2', days: '1', du: '개월', cls: [], bio: '', ok: true },
        { n: '1개월 자유 수강', kind: '횟수권', price: '280000', cnt: '', free: true, days: '1', du: '개월', cls: [], bio: '', ok: true },
        { n: '10회 수강권', kind: '횟수권', price: '250000', cnt: '10', days: '3', du: '개월', cls: [], bio: '', dk: '비율로 할인', dv: '10', de: '', dn: '신규 등록 할인', ok: true },
        { n: '키즈 정기 수강', kind: '정기 수강권', price: '150000', cnt: '2', days: '1', du: '개월', cls: ['키즈 발레'], bio: '', ok: false }],
      studs: [
        { id: 'u1', app: 2, n: '김하늘 (예시)', tel: '010-0000-1201', memo: '', ps: [{ id: 'k1', pn: '주 2회 정기 수강', bk: '2', kind: '정기 수강권', rule: '주 2회', s: plus(today, -12), e: until(plus(today, -12), 1, '개월'), price: '180000', by: '카드', dt: plus(today, -12) }, { id: 'k11', pn: '주 2회 정기 수강', bk: '2', kind: '정기 수강권', rule: '주 2회', s: plus(today, -43), e: plus(today, -13), price: '180000', by: '카드', dt: plus(today, -43) }, { id: 'k12', pn: '1회 쿠폰', kind: '1회 쿠폰', rule: '', counted: true, cnt: '1', left: '0', s: plus(today, -60), e: plus(today, -30), price: '30000', by: '현금', dt: plus(today, -60) }] },
        { id: 'u2', app: 2, n: '이도윤 (예시)', tel: '010-0000-3480', memo: '', ps: [{ id: 'k2', pn: '10회 수강권', kind: '횟수권', rule: '', counted: true, cnt: '10', left: '4', s: plus(today, -40), e: until(plus(today, -40), 3, '개월'), price: '225000', by: '카드', dt: plus(today, -40) }] },
        { id: 'u3', app: 1, n: '박서아 (예시)', tel: '010-0000-7755', memo: '오전 수업 선호', ps: [{ id: 'k3', pn: '1개월 자유 수강', kind: '횟수권', rule: '횟수 무제한', s: plus(today, -26), e: plus(today, 4), price: '280000', by: '계좌이체', dt: plus(today, -26) }] },
        { id: 'u4', n: '정유나 (예시)', tel: '010-0000-9024', memo: '', ps: [{ id: 'k4', pn: '주 1회 정기 수강', bk: '1', kind: '정기 수강권', rule: '주 1회', s: today, e: until(today, 1, '개월'), price: '110000', by: '미결제', dt: '' }] },
        { id: 'u5', n: '최민서 (예시)', tel: '010-0000-5512', memo: '', ps: [] },
        { id: 'u6', n: '노은서 (예시)', tel: '010-0000-6643', memo: '', ps: [{ id: 'k6', pn: '1회 쿠폰', kind: '1회 쿠폰', rule: '', counted: true, cnt: '1', left: '1', s: today, e: until(today, 1, '개월'), price: '30000', by: '현금', dt: today }] }],
      posts: [
        { n: '수업 전 준비 안내', kind: '안내', bio: '수업 10분 전까지 도착해 몸을 풀어 주세요.', pin: true, ok: true, at: (TODAY.getFullYear() - 1) + '.12.20 10:30' },
        { n: '첫 수업 무료 체험', kind: '이벤트', s: iso(NOW, 4), e: iso(NOW, 28), bio: '발레가 처음이신 분은 퇴근 후 입문 수업을 한 번 무료로 들을 수 있습니다. 10명까지 받습니다.', ok: true, at: (TODAY.getFullYear() - 1) + '.12.28 14:30' },
        { n: '토요 입문 체험', kind: '이벤트', s: iso(NOW, 9), e: iso(NOW, 28), bio: '토요 입문 수업을 10,000원에 한 번 들어 보세요. 6명까지 받습니다.', ok: true, at: (TODAY.getFullYear() - 1) + '.12.28 14:30' }]
  };
  z.posts.forEach((x, i) => { x.id = 'e' + i; }); z.prices.forEach((x, i) => { x.id = 'p' + i; }); z.teachers.forEach((x, i) => { x.id = 't' + i; x.acc = x.acc || 0; });
  z.rooms = ['A홀', 'B홀'].map((t) => ({ id: t, t }));
  const at1 = (b) => stamp(new Date(Math.floor((NOW - b) / 12), (NOW - b) % 12, 28, 14, 30)), grid = (cls, b) => ({ cls: cls.map((c) => ({ ...c })), hist: [], changes: [], pub: true, pubAt: at1(b), off: {} });
  // 퇴근 후 입문과 토요 입문을 듣는 수강생. 다음 달에는 이 두 수업의 번호가 바뀌어 옮길 수강생이 생긴다
  ['강예린', '고은채', '문지호', '배수아', '서다인', '신유진', '오하늘', '윤가온', '임나은', '장도희', '조아라', '한소율'].forEach((n, i) => z.studs.push({ id: 'w' + i, n: n + ' (예시)', tel: '010-0000-' + (3100 + i * 7), memo: '', ps: [i < 8 ? { id: 'kw' + i, pn: '주 2회 정기 수강', bk: '2', kind: '정기 수강권', rule: '주 2회', s: plus(today, -i), e: until(plus(today, -i), 2, '개월'), price: '360000', by: '카드', dt: plus(today, -i) } : { id: 'kw' + i, pn: '주 1회 정기 수강', bk: '1', kind: '정기 수강권', rule: '주 1회', s: plus(today, -i), e: until(plus(today, -i), 2, '개월'), price: '220000', by: '계좌이체', dt: plus(today, -i) }] }));
  const W = (a, b) => Object.fromEntries(Array.from({ length: b - a }, (_, i) => ['w' + (a + i), { s: '', e: '' }])), r = { s: '', e: '' };
  z.roll = { a1: { u1: r }, a2: { u1: r }, c1: W(0, 8), c2: W(0, 8), g1: { u4: r, ...W(8, 12) } }; z.marks = {};
  const next = [...z.cls.filter((c) => !['c', 'g'].includes(c.id[0])), mk('x1', '퇴근 후 입문', '김서연', 1, '20:00', '21:20', 14, '입문', 'A홀'), mk('x2', '퇴근 후 입문', '김서연', 4, '20:00', '21:20', 14, '입문', 'A홀'), mk('x3', '토요 입문', '박지우', 5, '14:00', '15:20', 14, '입문', 'A홀')];
  z.store = { [NOW - 1]: grid(z.cls.filter((c) => c.id[0] !== 'd'), 2), [NOW + 1]: { ...grid(next, 0), pub: false, pubAt: '', changes: ['다음 달 시간표 작성'] } };
  for (const c of z.cls) for (let w = 0; w < mi(NOW).weeks; w++) { const t = at(c, w); if (!t || !inM(NOW, w, t.d)) continue; const day = iso(NOW, dayOf(NOW, w, t.d).getDate()); if (day >= today && c.id === 'c1') z.marks[day + '|c1'] = { u2: { add: true }, u5: { add: true }, u6: { add: true }, ...(day <= plus(today, 4) ? { u3: { add: true } } : {}) }; if (day < today) Object.keys(z.roll[c.id] || {}).forEach((u, i) => { const k = z.studs.find((x) => x.id === u).ps[0]; if (day >= k.s) (z.marks[day + '|' + c.id] = z.marks[day + '|' + c.id] || {})[u] = { v: (w + i) % 4 === 1 ? 'x' : 'o', k: k.id }; }); }
  { const first = (id) => Array.from({ length: mi(NOW).weeks }, (_, w) => w).map((w) => { const c = z.cls.find((x) => x.id === id), t = c && at(c, w); return t && inM(NOW, w, t.d) ? iso(NOW, dayOf(NOW, w, t.d).getDate()) : ''; }).find((d) => d >= today), g = first('g1'), c = first('c1');
    if (g && c) { z.marks[g + '|g1'] = { ...z.marks[g + '|g1'], w8: { v: 'x', k: '', mu: 'kw8' } }; z.marks[c + '|c1'].w8 = { add: true, mu: 'kw8' }; } } // 토요일 수업을 결석하고 다른 수업에 보강을 신청한 수강생
  return { ...z, ...grid(z.cls, 1), role1: 'owner', as: '' };
}
