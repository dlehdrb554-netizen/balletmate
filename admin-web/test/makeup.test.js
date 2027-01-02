// 수강생 앱: 코드로 연결, 결석 알리기, 보강 신청
import { beforeAll, expect, test } from 'vitest';
import { ID, makeDb, rpc } from './db.js';

let db; const S = ID.s1, u = (n) => '30000000-0000-4000-8000-' + String(n).padStart(12, '0'), ME = ID.ins, OTHER = ID.mgr;
const day = (n) => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10), A = day(2), B = day(3);
const app = (name, args = {}, who = ME) => rpc(db, who, 'app_' + name, args), at = (slot, date, st = u(1)) => ({ p_student: st, p_slot: slot, p_date: date });
const save = (ops) => rpc(db, ID.own, 'web_save', { p_studio: S, p_ops: ops }), mine = async () => (await app('my_classes'))[0];
const pass = (st, o = {}) => ({ student: st, kind: 'monthly', name: '주 1회', rule: '주 1회', makeup: 1, total: null, adjusted: 0, from: day(-10), to: day(20), price: 0, by: 'card', paid: null, memo: '', ...o });
const put = (slot, date, o = {}) => db.query(`insert into studio_lessons(studio_id, slot_id, lesson_date, title, start_time, end_time, capacity, status) values ($1, $2, $3, $2, '10:00', '11:00', $4, $5)`, [S, slot, date, o.cap ?? 2, o.off ? 'cancelled' : 'scheduled']);
beforeAll(async () => {
  db = await makeDb();
  await save([1, 2, 3].flatMap((n) => [{ k: 'student', id: u(n), rev: 0, v: { name: '수강생' + n, phone: '010', memo: '비밀' } }, { k: 'pass', id: u(10 + n), rev: 0, v: pass(u(n)) }]));
  for (const [s, d, o] of [['a', A], ['a', day(9)], ['b', B], ['c', B], ['off', B, { off: true }], ['late', day(25)], ['b', day(-1)]]) await put(s, d, o);
  await save([{ k: 'roster', id: 'a|' + u(1), v: { from: null, to: null } }, { k: 'roster', id: 'b|' + u(2), v: { from: null, to: null } }]);
});

test('코드로 한 번만 연결된다. 연결 전에는 아무것도 보이지 않는다', async () => {
  expect(await app('my_classes')).toEqual([]); await expect(rpc(db, ME, 'web_invite_student', { p_studio: S, p_student: u(1) })).rejects.toThrow('권한'); await expect(app('my_classes', {}, null)).rejects.toThrow('permission denied');
  const code = await rpc(db, ID.own, 'web_invite_student', { p_studio: S, p_student: u(1) });
  expect(await rpc(db, OTHER, 'web_accept_invite', { p_code: code, p_name: 'x' })).toHaveProperty('error'); expect(await app('join_studio', { p_code: 'AAAAAA' })).toHaveProperty('error');
  expect(await app('join_studio', { p_code: code.toLowerCase() })).toEqual({ student: u(1) }); expect(await app('join_studio', { p_code: code }, OTHER)).toHaveProperty('error');
  const m = await mine(); expect(m).toMatchObject({ name: '수강생1', passes: [{ makeup: 1, left: 0 }] }); expect(m.lessons.map((x) => x.date)).toEqual([A, day(9)]); expect(JSON.stringify(m)).not.toContain('비밀');
  await expect(app('book_makeup', at('b', B), OTHER)).rejects.toThrow('연결된 학원'); expect(await app('makeup_lessons', { p_student: u(1) }, OTHER)).toEqual([]);
});
test('결석을 알리면 보강이 생기고, 직접 신청하고 취소한다', async () => {
  expect(await app('makeup_lessons', { p_student: u(1) })).toEqual([]); await expect(app('book_makeup', at('b', B))).rejects.toThrow('보강이 없습니다');
  await app('cancel_lesson', at('a', A)); expect((await mine()).passes[0].left).toBe(1); await expect(app('cancel_lesson', at('a', A))).rejects.toThrow('이미');
  // 쉬는 수업, 수강권 기간 뒤의 수업, 지난 수업, 내가 듣는 수업은 나오지 않는다
  expect((await app('makeup_lessons', { p_student: u(1) })).map((x) => [x.slot, x.seats])).toEqual([['b', 1], ['c', 2]]);
  for (const [s, d] of [['off', B], ['late', day(25)], ['b', day(-1)], ['a', day(9)]]) await expect(app('book_makeup', at(s, d))).rejects.toThrow();
  await app('book_makeup', at('b', B)); let m = await mine(); expect(m.passes[0].left).toBe(0); expect(m.lessons.find((x) => x.slot === 'b')).toMatchObject({ makeup: true, open: true });
  await expect(app('book_makeup', at('c', B))).rejects.toThrow('보강이 없습니다'); await expect(app('undo_absence', at('a', A))).rejects.toThrow('먼저 취소');
  // 원장 화면에도 보강으로 보인다
  expect((await rpc(db, ID.own, 'web_load', { p_studio: S })).attendance.find((x) => x[0] === 'b')).toEqual(['b', B, u(1), null, true, null, u(11)]);
  // 한도는 1회. 한 번 더 결석해도 늘지 않는다
  await app('cancel_lesson', at('a', day(9))); expect((await mine()).passes[0].left).toBe(0); await app('undo_absence', at('a', day(9)));
  await app('cancel_lesson', at('b', B)); expect((await mine()).passes[0].left).toBe(1); await app('undo_absence', at('a', A)); m = await mine(); expect(m.passes[0].left).toBe(0); expect(m.lessons).toHaveLength(2);
});
test('자리가 차면 신청도, 결석 되돌리기도 막는다', async () => {
  await db.query("update studio_lessons set capacity = 1 where slot_id in ('a', 'b')"); await app('cancel_lesson', at('a', A)); await expect(app('book_makeup', at('b', B))).rejects.toThrow('자리가');
  await save([{ k: 'attendance', id: `${A}|a|${u(3)}`, v: { status: null, added: true, pass: null, makeup: null } }]); await expect(app('undo_absence', at('a', A))).rejects.toThrow('자리가');
});
test('학원이 정한 취소 마감이 지나면 결석을 알릴 수 없다', async () => {
  await save([{ k: 'info', id: '', v: { name: '온화발레', aud: 'adult', cut: 10080, links: [], rooms: [] } }]); expect((await mine()).lessons.map((x) => x.open)).toEqual([false, true]);
  const m = new Date(Date.now() + 9 * 36e5 + 864e5).toISOString().slice(0, 10); await put('a', m); await expect(app('cancel_lesson', at('a', m))).rejects.toThrow('시간이 지났습니다');
});
test('연결을 해제하면 바로 보이지 않는다', async () => { await rpc(db, ID.own, 'web_unlink_student', { p_studio: S, p_student: u(1) }); expect(await app('my_classes')).toEqual([]); });
