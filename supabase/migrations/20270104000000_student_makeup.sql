-- 수강생 앱: 학원 명단과 앱 계정 연결, 결석 알리기, 보강 신청
-- 20270103000000_studio_admin_web.sql 다음에 적용한다. 두 번 적용해도 된다.
begin;

-- 1. 수강생 연결 코드 -----------------------------------------------------------
alter table public.studio_invites add column if not exists student_id uuid references public.studio_students(id) on delete cascade;
alter table public.studio_invites drop constraint if exists studio_invites_role_check;
alter table public.studio_invites drop constraint if exists studio_invites_check;
alter table public.studio_invites drop constraint if exists studio_invites_target;
alter table public.studio_invites add constraint studio_invites_role_check check (role in ('manager', 'instructor', 'student'));
alter table public.studio_invites add constraint studio_invites_target check ((role = 'instructor') = (instructor_id is not null) and (role = 'student') = (student_id is not null));
create index if not exists studio_students_user on public.studio_students(user_id) where user_id is not null; -- 아이 둘을 둔 부모처럼 한 계정에 여러 명이 연결될 수 있다

create or replace function public.web_invite_student(p_studio uuid, p_student uuid) returns text
language plpgsql security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
declare v_abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text := ''; b integer;
begin
  if coalesce(public.web_role(p_studio), '') not in ('owner', 'manager') then raise exception '초대할 권한이 없습니다.' using errcode = '42501'; end if;
  if not exists (select 1 from studio_students where id = p_student and studio_id = p_studio and user_id is null) then raise exception '이미 연결되었거나 없는 수강생입니다.'; end if;
  while char_length(v_code) < 6 loop
    b := get_byte(gen_random_bytes(1), 0);
    if b < 248 then v_code := v_code || substr(v_abc, b % 31 + 1, 1); end if;
  end loop;
  delete from studio_invites where student_id = p_student and used_at is null;
  insert into studio_invites(studio_id, role, student_id, code_hash, expires_at, created_by)
    values (p_studio, 'student', p_student, encode(digest(v_code, 'sha256'), 'hex'), now() + interval '30 days', auth.uid());
  return v_code;
end $$;

create or replace function public.web_unlink_student(p_studio uuid, p_student uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if coalesce(public.web_role(p_studio), '') not in ('owner', 'manager') then raise exception '연결을 해제할 권한이 없습니다.' using errcode = '42501'; end if;
  update studio_students set user_id = null where id = p_student and studio_id = p_studio;
  delete from studio_invites where student_id = p_student and studio_id = p_studio and used_at is null;
end $$;

create or replace function public.app_join_studio(p_code text) returns jsonb -- 수강생이 앱에서 코드를 넣는다
language plpgsql security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
declare z studio_invites;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('invite' || auth.uid()::text, 0));
  if (select count(*) from studio_invite_failures where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', '코드를 여러 번 잘못 입력했습니다. 한 시간 뒤에 다시 시도해 주세요.'); end if;
  select * into z from studio_invites where role = 'student' and code_hash = encode(digest(upper(trim(p_code)), 'sha256'), 'hex') and used_at is null and expires_at > now() for update;
  if z.id is not null then update studio_students set user_id = auth.uid() where id = z.student_id and user_id is null; end if;
  if z.id is null or not found then
    insert into studio_invite_failures(user_id) values (auth.uid()); -- 오류를 던지면 이 기록도 사라지므로 값으로 돌려준다
    return jsonb_build_object('error', '코드가 맞지 않거나 기간이 지났습니다.');
  end if;
  update studio_invites set used_at = now() where id = z.id;
  return jsonb_build_object('student', z.student_id);
end $$;

-- 2. 계산 (앱에서 직접 부를 수 없다) -------------------------------------------------
create or replace function public.makeup_left(p_pass uuid) returns integer -- 결석으로 생긴 보강(한도까지)에서 쓴 보강을 뺀 것
language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select greatest(0, (least(k.makeup_count, count(a.*) filter (where not a.added and a.status = 'absent')) - count(a.*) filter (where a.added))::integer)
  from studio_student_passes k left join studio_attendance a on a.student_id = k.student_id and a.makeup_pass_id = k.id where k.id = p_pass group by k.id;
$$;
create or replace function public.lesson_people(p_studio uuid, p_slot text, p_date date) returns integer -- 그날 오기로 한 사람. 결석한 자리는 빈자리로 본다
language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select count(*)::integer from (
    select student_id from studio_rosters where studio_id = p_studio and slot_id = p_slot and (starts_on is null or starts_on <= p_date) and (ends_on is null or ends_on >= p_date)
    union select student_id from studio_attendance where studio_id = p_studio and slot_id = p_slot and lesson_date = p_date and added) x
  where not exists (select 1 from studio_attendance a where a.studio_id = p_studio and a.slot_id = p_slot and a.lesson_date = p_date and a.student_id = x.student_id and a.status = 'absent');
$$;
create or replace function public.my_student(p_student uuid) returns public.studio_students -- 내 계정에 연결된 수강생인지 확인하고, 같은 학원의 신청을 차례로 처리한다
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare t studio_students;
begin
  select * into t from studio_students where id = p_student and user_id = auth.uid();
  if t.id is null then raise exception '연결된 학원이 아닙니다.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lesson' || t.studio_id::text, 0));
  return t;
end $$;

-- 3. 수강생 앱 화면 -------------------------------------------------------------
create or replace function public.app_my_classes() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_now timestamp := now() at time zone 'Asia/Seoul';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'studio', s.name, 'cut', coalesce(p.cancel_minutes, 0),
    'passes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'from', k.starts_on, 'to', k.ends_on, 'makeup', k.makeup_count, 'left', public.makeup_left(k.id),
        'total', k.total, 'remain', k.total - k.adjusted - (select count(*) from studio_attendance a where a.pass_id = k.id and a.status = 'present')) order by k.starts_on, k.created_at), '[]')
      from studio_student_passes k where k.student_id = t.id and (k.ends_on is null or k.ends_on >= v_now::date)),
    'lessons', (select coalesce(jsonb_agg(jsonb_build_object('slot', l.slot_id, 'date', l.lesson_date, 'title', l.title, 'teacher', l.instructor_name, 'room', l.room, 'start', to_char(l.start_time, 'HH24:MI'), 'end', to_char(l.end_time, 'HH24:MI'),
        'off', l.status = 'cancelled', 'makeup', coalesce(a.added and a.makeup_pass_id is not null, false), 'added', coalesce(a.added, false), 'absent', a.status is not distinct from 'absent',
        'open', v_now <= l.lesson_date + l.start_time - make_interval(mins => coalesce(p.cancel_minutes, 0))) order by l.lesson_date, l.start_time), '[]')
      from studio_lessons l left join studio_attendance a on a.studio_id = l.studio_id and a.slot_id = l.slot_id and a.lesson_date = l.lesson_date and a.student_id = t.id
      where l.studio_id = t.studio_id and l.lesson_date + l.end_time > v_now and l.lesson_date <= v_now::date + 30
        and (coalesce(a.added, false) or exists (select 1 from studio_rosters r where r.studio_id = l.studio_id and r.slot_id = l.slot_id and r.student_id = t.id and (r.starts_on is null or r.starts_on <= l.lesson_date) and (r.ends_on is null or r.ends_on >= l.lesson_date))))
    ) order by s.name, t.created_at), '[]')
    from studio_students t join studios s on s.id = t.studio_id left join studio_profiles p on p.studio_id = t.studio_id where t.user_id = auth.uid());
end $$;

create or replace function public.app_makeup_lessons(p_student uuid) returns jsonb -- 지금 보강으로 신청할 수 있는 수업. 남은 보강이 없으면 비어 있다
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slot', l.slot_id, 'date', l.lesson_date, 'title', l.title, 'level', l.level, 'teacher', l.instructor_name, 'room', l.room, 'start', to_char(l.start_time, 'HH24:MI'), 'end', to_char(l.end_time, 'HH24:MI'),
      'seats', l.capacity - public.lesson_people(l.studio_id, l.slot_id, l.lesson_date)) order by l.lesson_date, l.start_time), '[]')
  from studio_students t join studio_lessons l on l.studio_id = t.studio_id
  where t.id = p_student and t.user_id = auth.uid() and l.status = 'scheduled' and l.lesson_date + l.start_time > now() at time zone 'Asia/Seoul'
    and exists (select 1 from studio_student_passes k where k.student_id = t.id and k.starts_on <= l.lesson_date and (k.ends_on is null or k.ends_on >= l.lesson_date) and k.makeup_count > 0 and public.makeup_left(k.id) > 0)
    and not exists (select 1 from studio_rosters r where r.studio_id = l.studio_id and r.slot_id = l.slot_id and r.student_id = t.id and (r.starts_on is null or r.starts_on <= l.lesson_date) and (r.ends_on is null or r.ends_on >= l.lesson_date))
    and not exists (select 1 from studio_attendance a where a.studio_id = l.studio_id and a.slot_id = l.slot_id and a.lesson_date = l.lesson_date and a.student_id = t.id);
$$;

create or replace function public.app_book_makeup(p_student uuid, p_slot text, p_date date) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t studio_students := public.my_student(p_student); l studio_lessons; v_pass uuid;
begin
  select * into l from studio_lessons where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date;
  if l.slot_id is null or l.status <> 'scheduled' then raise exception '신청할 수 없는 수업입니다.'; end if;
  if l.lesson_date + l.start_time <= now() at time zone 'Asia/Seoul' then raise exception '이미 시작한 수업입니다.'; end if;
  if exists (select 1 from studio_attendance where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date and student_id = t.id)
    or exists (select 1 from studio_rosters where studio_id = t.studio_id and slot_id = p_slot and student_id = t.id and (starts_on is null or starts_on <= p_date) and (ends_on is null or ends_on >= p_date))
    then raise exception '이미 명단에 있는 수업입니다.'; end if;
  select id into v_pass from studio_student_passes k where k.student_id = t.id and k.starts_on <= p_date and (k.ends_on is null or k.ends_on >= p_date) and public.makeup_left(k.id) > 0 order by k.ends_on nulls last, k.created_at limit 1;
  if v_pass is null then raise exception '이 날 쓸 수 있는 보강이 없습니다.'; end if;
  if l.capacity is not null and public.lesson_people(t.studio_id, p_slot, p_date) >= l.capacity then raise exception '자리가 다 찼습니다.'; end if;
  insert into studio_attendance(studio_id, slot_id, lesson_date, student_id, added, makeup_pass_id, marked_by) values (t.studio_id, p_slot, p_date, t.id, true, v_pass, auth.uid());
end $$;

create or replace function public.app_cancel_lesson(p_student uuid, p_slot text, p_date date) returns void -- 매주 듣는 수업은 결석으로, 보강은 신청 취소로
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t studio_students := public.my_student(p_student); l studio_lessons; a studio_attendance; v_pass uuid;
begin
  select * into l from studio_lessons where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date;
  if l.slot_id is null or l.status <> 'scheduled' then raise exception '취소할 수 없는 수업입니다.'; end if;
  if now() at time zone 'Asia/Seoul' > l.lesson_date + l.start_time - make_interval(mins => coalesce((select cancel_minutes from studio_profiles where studio_id = t.studio_id), 0))
    then raise exception '취소할 수 있는 시간이 지났습니다. 학원에 문의해 주세요.'; end if;
  select * into a from studio_attendance where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date and student_id = t.id;
  if a.status is not null then raise exception '이미 출석이나 결석으로 표시된 수업입니다.'; end if;
  if a.added then
    if a.makeup_pass_id is null then raise exception '학원에서 넣은 수업입니다. 학원에 문의해 주세요.'; end if;
    delete from studio_attendance where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date and student_id = t.id; return;
  end if;
  if not exists (select 1 from studio_rosters where studio_id = t.studio_id and slot_id = p_slot and student_id = t.id and (starts_on is null or starts_on <= p_date) and (ends_on is null or ends_on >= p_date))
    then raise exception '명단에 없는 수업입니다.'; end if;
  select id into v_pass from studio_student_passes where student_id = t.id and makeup_count > 0 and starts_on <= p_date and (ends_on is null or ends_on >= p_date) order by created_at limit 1;
  insert into studio_attendance(studio_id, slot_id, lesson_date, student_id, status, makeup_pass_id, marked_by) values (t.studio_id, p_slot, p_date, t.id, 'absent', v_pass, auth.uid())
    on conflict (studio_id, slot_id, lesson_date, student_id) do update set status = 'absent', pass_id = null, makeup_pass_id = excluded.makeup_pass_id, marked_by = excluded.marked_by, updated_at = now();
end $$;

create or replace function public.app_undo_absence(p_student uuid, p_slot text, p_date date) returns void -- 결석을 알렸다가 다시 가기로 할 때
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t studio_students := public.my_student(p_student); l studio_lessons; a studio_attendance; v_used integer;
begin
  select * into l from studio_lessons where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date;
  if l.slot_id is null or l.status <> 'scheduled' or l.lesson_date + l.start_time <= now() at time zone 'Asia/Seoul' then raise exception '되돌릴 수 없는 수업입니다.'; end if;
  if l.capacity is not null and public.lesson_people(t.studio_id, p_slot, p_date) >= l.capacity then raise exception '그사이 자리가 다 찼습니다.'; end if;
  delete from studio_attendance where studio_id = t.studio_id and slot_id = p_slot and lesson_date = p_date and student_id = t.id and status = 'absent' and not added returning * into a;
  if a.student_id is null then raise exception '결석으로 표시된 수업이 아닙니다.'; end if;
  if a.makeup_pass_id is not null then
    select count(*) into v_used from studio_attendance where student_id = t.id and makeup_pass_id = a.makeup_pass_id and added;
    if v_used > (select count(*) from studio_attendance where student_id = t.id and makeup_pass_id = a.makeup_pass_id and not added and status = 'absent')
      then raise exception '이 결석으로 생긴 보강을 이미 신청했습니다. 보강을 먼저 취소해 주세요.'; end if;
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['makeup_left(uuid)', 'lesson_people(uuid, text, date)', 'my_student(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['web_invite_student(uuid, uuid)', 'web_unlink_student(uuid, uuid)', 'app_join_studio(text)', 'app_my_classes()', 'app_makeup_lessons(uuid)', 'app_book_makeup(uuid, text, date)',
    'app_cancel_lesson(uuid, text, date)', 'app_undo_absence(uuid, text, date)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
