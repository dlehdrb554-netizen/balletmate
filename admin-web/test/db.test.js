import { beforeAll, expect, test } from 'vitest';
import { ID, makeDb, rpc } from './db.js';

let db; const S = ID.s1, u = (n) => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
const save = (ops, who = ID.own, s = S) => rpc(db, who, 'web_save', { p_studio: s, p_ops: ops }), load = (who = ID.own, s = S) => rpc(db, who, 'web_load', { p_studio: s });
const day = (n) => new Date(Date.now() + 9 * 36e5 + n * 864e5).toISOString().slice(0, 10), T = day(0), M = T.slice(0, 7);
const teacher = (name, public_ = true) => ({ name, bio: '', photo: '', color: 0, public: public_, sort: 0 });
const lesson = (slot, date, o = {}) => ({ slot, date, title: '성인 기초', level: '초급', room: 'A홀', instructor: u(1), instructor_name: '김서연', start: '10:30', end: '11:50', capacity: 12, off: false, makeup_for: null, ...o });
const pass = { student: u(20), kind: 'pass', name: '10회권', rule: '', total: 10, adjusted: 2, from: day(-30), to: null, price: 1000, by: 'card', paid: day(-30), memo: '비밀 메모' };
beforeAll(async () => { db = await makeDb(); });

test('마이그레이션은 기존 공지로 알림을 보내지 않고, 두 번 적용해도 된다', async () => {
  expect((await db.query('select * from pushes')).rows).toHaveLength(0);
  const { readFileSync } = await import('node:fs'); await db.exec(readFileSync(new URL('../../supabase/migrations/20270103000000_studio_admin_web.sql', import.meta.url), 'utf8'));
  expect((await load()).notices[0].title).toBe('예전 공지');
});
test('남의 학원과 로그인하지 않은 사람은 막는다. 표도 직접 읽을 수 없다', async () => {
  await expect(load(ID.other)).rejects.toThrow('권한'); await expect(save([], ID.other)).rejects.toThrow('권한'); await expect(load(null)).rejects.toThrow('permission denied');
  expect(await rpc(db, ID.ins, 'web_my_studios')).toEqual([]); expect((await rpc(db, ID.own, 'web_my_studios')).map((x) => x.id)).toEqual([S]);
  await expect(db.transaction(async (t) => { await t.exec('set local role authenticated'); await t.query('select * from studio_students'); })).rejects.toThrow('permission denied');
});
test('저장하고 불러오기, 동시에 고친 것은 덮어쓰지 않기, 하나라도 틀리면 모두 취소', async () => {
  expect(await save([{ k: 'instructor', id: u(1), rev: 0, v: teacher('김서연') }, { k: 'instructor', id: u(2), rev: 0, v: { ...teacher('박지우', false), sort: 1 } }])).toEqual({ ['instructor:' + u(1)]: 1, ['instructor:' + u(2)]: 1 });
  await save([{ k: 'instructor', id: u(1), rev: 1, v: { ...teacher('김서연'), bio: '이력' } }]);
  await expect(save([{ k: 'instructor', id: u(1), rev: 1, v: teacher('다른 이름') }])).rejects.toMatchObject({ code: 'PT409' });
  await expect(save([{ k: 'instructor', id: u(2), rev: 1, v: null }, { k: 'product', id: u(9), rev: 0, v: { kind: 'monthly', name: '주 2회', price_krw: 0 } }])).rejects.toThrow();
  expect((await load()).instructors.map((x) => [x.name, x.bio, x.ended])).toEqual([['김서연', '이력', false], ['박지우', '', false]]);
  await expect(save([{ k: 'instructor', id: u(1), rev: 2, v: teacher('훔치기') }], ID.other, ID.s2)).rejects.toMatchObject({ code: 'PT409' });
});
test('학원 정보와 사진', async () => {
  await save([{ k: 'info', id: '', v: { name: '온화발레', addr: '서울', tel: '02-1', aud: 'adult', intro: '', cut: 180, links: [{ k: '홈페이지', u: 'https://a.kr' }], rooms: [{ id: 'r1', t: 'A홀' }] } }, { k: 'pics', id: '', v: [S + '/gallery/b.jpg', S + '/gallery/a.jpg'] }]);
  await save([{ k: 'pics', id: '', v: [S + '/gallery/a.jpg'] }]); const d = await load();
  expect(d.info).toMatchObject({ name: '온화발레', aud: 'adult', cut: 180, homepage: 'https://a.kr', rooms: [{ id: 'r1', t: 'A홀' }] }); expect(d.pics).toEqual([S + '/gallery/a.jpg']);
  await expect(save([{ k: 'pics', id: '', v: [ID.s2 + '/gallery/a.jpg'] }])).rejects.toThrow('사진');
  await expect(save([{ k: 'info', id: '', v: { name: '온화발레', aud: 'all', links: [{ k: '기타', u: 'javascript:alert(1)' }] } }])).rejects.toThrow('주소');
});
test('시간표: 작성 중인 것은 공개되지 않고, 공개하면 날짜별 수업이 바뀌며 지난 수업은 남는다', async () => {
  const k = { k: 'month', id: M }, rows = async () => (await db.query("select slot_id, lesson_date::text d, title, status from studio_lessons order by 2, 1")).rows;
  await save([{ ...k, rev: 0, v: { cls: [] } }]); expect(await rows()).toEqual([]); expect((await load()).months[0].pub).toBe(null);
  await save([{ ...k, rev: 1, v: { cls: [1] }, pub: { cls: [1] }, lessons: [lesson('a', M + '-01'), lesson('a', T), lesson('b', T, { instructor: u(2), instructor_name: '박지우' })].filter((x, i, L) => L.findIndex((y) => y.slot + y.date === x.slot + x.date) === i) }]);
  const n = (await rows()).length;
  await save([{ ...k, rev: 2, v: { cls: [2] }, pub: { cls: [2] }, lessons: [lesson('a', T, { title: '바뀐 이름', off: true })] }]); const r = await rows();
  expect(r.find((x) => x.slot_id === 'a' && x.d === T)).toMatchObject({ title: '바뀐 이름', status: 'cancelled' }); expect(r.some((x) => x.slot_id === 'b')).toBe(false); expect(r.length).toBe(n - 1);
  await expect(save([{ k: 'month', id: '2020-01', rev: 0, v: {} }])).rejects.toThrow('지난달');
  await expect(save([{ ...k, rev: 3, v: {}, pub: {}, lessons: [lesson('z', T, { instructor: u(77) })] }])).rejects.toThrow('강사가 아닌');
  await save([{ ...k, rev: 3, v: {}, pub: { cls: [3] }, lessons: [lesson('a', T), lesson('b', T, { instructor: u(2) })] }]);
});
test('공지: 공개할 때만 알림', async () => {
  const v = { title: '휴강', body: '쉽니다', public: false, category: 'cancelled', pinned: false, from: null, to: null, extra: { offs: ['x'] } };
  await save([{ k: 'notice', id: u(5), rev: 0, v }]); expect((await db.query('select * from pushes')).rows).toHaveLength(0);
  await save([{ k: 'notice', id: u(5), rev: 1, v: { ...v, public: true } }]); expect((await db.query('select * from pushes')).rows).toHaveLength(1);
  expect((await load()).notices.find((x) => x.id === u(5))).toMatchObject({ category: 'cancelled', extra: { offs: ['x'] }, rev: 2 }); await save([{ k: 'notice', id: u(5), rev: 2, v: null }]);
});
test('수강생, 수강권, 출석: 온 횟수만큼 세고 삭제하면 함께 지워진다', async () => {
  await save([{ k: 'attendance', id: `${T}|a|${u(20)}`, v: { status: 'present', added: false, pass: u(30) } }, { k: 'roster', id: 'a|' + u(20), v: { from: null, to: null } }, { k: 'pass', id: u(30), rev: 0, v: pass }, { k: 'student', id: u(20), rev: 0, v: { name: '김하늘', phone: '010-1', memo: '' } }]);
  expect((await load()).students[0].passes[0]).toMatchObject({ total: 10, adjusted: 2, used: 1 });
  await save([{ k: 'attendance', id: `${T}|a|${u(20)}`, v: { status: 'absent', added: false, pass: u(30) } }]); expect((await load()).students[0].passes[0].used).toBe(0);
  await expect(save([{ k: 'attendance', id: `${day(1)}|a|${u(20)}`, v: { status: 'present' } }])).rejects.toThrow('앞으로');
  // 앞으로의 결석은 미리 적을 수 있고, 생긴 보강이 함께 저장된다
  await save([{ k: 'attendance', id: `${day(1)}|a|${u(20)}`, v: { status: 'absent', added: false, pass: null, makeup: u(30) } }]); expect((await load()).attendance.find((x) => x[1] === day(1))).toEqual(['a', day(1), u(20), 'absent', false, null, u(30)]);
});
test('강사 초대: 자기 수업 출석만, 전화번호와 금액은 보이지 않는다', async () => {
  const code = await rpc(db, ID.own, 'web_invite', { p_studio: S, p_instructor: u(1) }); expect(code).toMatch(/^[A-Z2-9]{6}$/);
  expect((await db.query('select code_hash from studio_invites')).rows[0].code_hash).not.toContain(code);
  expect((await rpc(db, ID.ins, 'web_accept_invite', { p_code: 'AAAAAA', p_name: '김' })).error).toBeTruthy();
  expect(await rpc(db, ID.ins, 'web_accept_invite', { p_code: code.toLowerCase(), p_name: '김' })).toEqual({ studio: S }); expect((await rpc(db, ID.mgr, 'web_accept_invite', { p_code: code, p_name: '김' })).error).toBeTruthy();
  const d = await load(ID.ins), t = JSON.stringify(d); expect(d.role).toBe('instructor'); expect(d.me).toBe(u(1)); expect(d.students).toHaveLength(1);
  for (const x of ['010-1', '비밀', '"price"', '"phone"', '"bio"', '"rules"']) expect(t).not.toContain(x); expect(d.months[0].v).toEqual({ cls: [3] }); expect(d.products).toEqual([]);
  await save([{ k: 'attendance', id: `${T}|a|${u(20)}`, v: { status: 'present', pass: u(30) } }], ID.ins);
  await expect(save([{ k: 'attendance', id: `${T}|b|${u(20)}`, v: { status: 'present' } }], ID.ins)).rejects.toThrow('자기 수업'); await expect(save([{ k: 'student', id: u(20), rev: 1, v: null }], ID.ins)).rejects.toThrow('출석만');
  await expect(rpc(db, ID.ins, 'web_invite', { p_studio: S })).rejects.toThrow('권한'); for (let i = 0; i < 9; i++) await rpc(db, ID.mgr, 'web_accept_invite', { p_code: 'BBBBBB', p_name: '김' });
  expect((await rpc(db, ID.mgr, 'web_accept_invite', { p_code: 'BBBBBB', p_name: '김' })).error).toContain('여러 번');
  await rpc(db, ID.own, 'web_unlink_instructor', { p_studio: S, p_instructor: u(1) }); await expect(load(ID.ins)).rejects.toThrow('권한');
});
test('연결 요청: 관리자는 원장만 승인하고 내보낼 수 있다', async () => {
  expect((await rpc(db, ID.mgr, 'web_find_studios', { p_q: '온화' }))[0]).toMatchObject({ id: S, sent: false });
  await rpc(db, ID.mgr, 'web_request_link', { p_studio: S, p_role: 'manager', p_name: '이직원' }); await rpc(db, ID.ins, 'web_request_link', { p_studio: S, p_role: 'instructor', p_name: '박지우' });
  const [a, b] = (await load()).requests; await expect(rpc(db, ID.mgr, 'web_decide_link', { p_request: a.id, p_ok: true })).rejects.toThrow('권한'); await rpc(db, ID.own, 'web_decide_link', { p_request: a.id, p_ok: true });
  expect((await load(ID.mgr)).role).toBe('manager'); await rpc(db, ID.mgr, 'web_decide_link', { p_request: b.id, p_ok: true, p_instructor: u(2) }); expect((await load(ID.ins)).me).toBe(u(2));
  await expect(rpc(db, ID.mgr, 'web_remove_member', { p_studio: S, p_user: ID.mgr })).rejects.toThrow('원장만'); await rpc(db, ID.own, 'web_remove_member', { p_studio: S, p_user: ID.mgr }); await expect(load(ID.mgr)).rejects.toThrow('권한');
});
test('수강생을 삭제하면 기록도 함께 지워진다', async () => {
  const r = (await load()).students[0]; await save([{ k: 'student', id: u(20), rev: r.rev, v: null }, { k: 'pass', id: u(30), rev: 1, v: null }, { k: 'attendance', id: `${T}|a|${u(20)}`, v: null }, { k: 'roster', id: 'a|' + u(20), v: null }]);
  const d = await load(); expect([d.students, d.rosters, d.attendance]).toEqual([[], [], []]);
});
