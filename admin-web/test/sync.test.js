import { expect, test } from 'vitest';
import { ID, makeDb, rpc } from './db.js';
import { diff, freeze, fromData, toDocs, track, uid } from '../src/sync.js';
import { NOW, today } from '../src/util.js';

const B = 'https://x/', S = ID.s1, docs = (s, z) => toDocs({ s, info: s.info, links: s.info.links, rooms: s.rooms, pics: s.pics, live: track(s, z.live), gone: z.gone, base: B });
test('화면 → DB → 화면을 거쳐도 그대로이고, 출석하면 남은 횟수가 맞다', async () => {
  const db = await makeDb(), load = async (who = ID.own) => fromData(await rpc(db, who, 'web_load', { p_studio: S }), NOW, B), save = async (s, z, who = ID.own) => rpc(db, who, 'web_save', { p_studio: S, p_ops: diff(z.base, docs(s, z), z.revs) });
  const open = async (who) => { const z = await load(who), s = { m: NOW, ...z.state }; z.base = freeze(docs(s, z)); return [s, z]; };
  let [s, z] = await open(); expect(diff(z.base, docs(s, z), z.revs)).toEqual([]);
  const t = { id: uid(), n: '김서연', k: 3, bio: '이력', ok: true, photo: B + S + '/instructors/a.jpg', acc: 0 }, d = (new Date(today + 'T12:00').getDay() + 6) % 7, u = uid(), k = uid();
  s = { ...s, teachers: [t], rooms: [{ id: 'r1', t: 'A홀' }], cls: [{ id: 'c1', title: '기초', teacher: '김서연', cap: '12', lv: '초급', room: 'r1', rev: [{ w: 0, d, s: 630, e: 710 }], ov: {} }], off: {}, changes: [], pub: true, roll: { c1: { [u]: { s: today, e: '' } } },
    prices: [{ id: uid(), n: '10회권', kind: '횟수권', price: '250000', cnt: '10', days: '3', du: '개월', lvs: ['초급'], cls: [], bio: '', ok: true, dk: '비율로 할인', dv: '10', dn: '신규', de: '' }], posts: [{ id: uid(), n: '이벤트', kind: '이벤트', s: today, e: today, bio: '내용', ok: false, pin: true, on: ['기초'] }, ...s.posts],
    studs: [{ id: u, n: '김하늘', tel: '010-1', memo: '', ps: [{ id: k, kind: '횟수권', pn: '10회권', rule: '', counted: true, cnt: '10', left: '9', s: today, e: '', by: '카드', price: '1000', dt: today, memo: '' }] }], marks: { [today + '|c1']: { [u]: { v: 'o', k } } } };
  await save(s, z); [s, z] = await open(); expect(diff(z.base, docs(s, z), z.revs)).toEqual([]);
  expect(s.teachers[0]).toMatchObject({ ...t }); expect(s.cls[0]).toMatchObject({ teacher: '김서연', title: '기초' }); expect(s.prices[0]).toMatchObject({ kind: '횟수권', dk: '비율로 할인', dv: '10', lvs: ['초급'] }); expect(s.posts.map((x) => x.n)).toContain('예전 공지'); expect(s.studs[0].ps[0].left).toBe('9'); expect(s.roll.c1[u]).toEqual({ s: today, e: '' });
  // 결석 보강: 횟수와, 생기고 쓴 기록이 그대로 돌아온다
  { const r = uid(), keep = s; s = { ...s, prices: [...s.prices, { ...s.prices[0], id: uid(), n: '주 1회', kind: '정기 수강권', bk: '2' }], studs: [{ ...s.studs[0], ps: [...s.studs[0].ps, { ...s.studs[0].ps[0], id: r, kind: '정기 수강권', pn: '주 1회', rule: '주 1회', counted: false, cnt: '', left: '', bk: '2' }] }], marks: { [today + '|c1']: { [u]: { v: 'x', k: '', mu: r } } } };
    await save(s, z); [s, z] = await open(); expect(diff(z.base, docs(s, z), z.revs)).toEqual([]); expect(s.prices.find((x) => x.n === '주 1회').bk).toBe('2'); expect(s.studs[0].ps.find((x) => x.id === r).bk).toBe('2'); expect(s.marks[today + '|c1'][u].mu).toBe(r);
    s = { ...s, prices: keep.prices, studs: keep.studs, marks: keep.marks }; await save(s, z); [s, z] = await open(); }
  // 강사가 출석을 취소하면 원장 화면의 남은 횟수가 돌아온다
  await rpc(db, ID.ins, 'web_accept_invite', { p_code: await rpc(db, ID.own, 'web_invite', { p_studio: S, p_instructor: t.id }), p_name: '김' });
  let [a, y] = await open(ID.ins); expect(a.as).toBe('김서연'); a = { ...a, marks: { [today + '|c1']: { [u]: {} } } }; await save(a, y, ID.ins); [s, z] = await open(); expect(s.studs[0].ps[0].left).toBe('10');
  // 삭제한 강사의 이름은 지난 수업에 남는다
  s = { ...s, teachers: [] }; z.gone = [{ id: t.id, n: t.n }]; await save(s, z); [s, z] = await open(); expect(s.teachers).toEqual([]); expect(s.cls[0].teacher).toBe('김서연');
});
