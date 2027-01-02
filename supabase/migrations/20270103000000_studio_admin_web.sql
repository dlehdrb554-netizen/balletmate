-- 학원 관리자 웹의 저장 구조. 기존 표는 지우거나 이름을 바꾸지 않고 새 표와 선택 열만 더한다.
-- 새 표는 모두 직접 읽고 쓸 수 없고, 아래 web_* 함수로만 드나든다.
begin;

-- 1. 표 ---------------------------------------------------------------------
create table if not exists public.studio_members ( -- 대표가 초대한 직원. 대표는 지금처럼 studio_owners에 있다
  studio_id uuid not null references public.studios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (studio_id, user_id)
);
create table if not exists public.studio_profiles ( -- studios에 없는 관리자 웹 전용 정보
  studio_id uuid primary key references public.studios(id) on delete cascade,
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array'),
  rooms jsonb not null default '[]' check (jsonb_typeof(rooms) = 'array'),
  cancel_minutes integer not null default 0 check (cancel_minutes between 0 and 10080), -- 수업 시작 몇 분 전까지 수강 신청을 취소할 수 있는지
  updated_at timestamptz not null default now()
);
create table if not exists public.studio_instructors (
  id uuid primary key,
  studio_id uuid not null references public.studios(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  bio text not null default '' check (char_length(bio) <= 3000),
  photo_path text,
  color smallint not null default 0 check (color between 0 and 7),
  is_public boolean not null default false,
  user_id uuid references auth.users(id) on delete set null,
  sort integer not null default 0,
  rev integer not null default 1,
  ended_at timestamptz, -- 삭제한 강사. 지난 수업에 이름을 남기려고 줄은 지우지 않는다
  created_at timestamptz not null default now()
);
create unique index if not exists studio_instructors_live_name on public.studio_instructors(studio_id, name) where ended_at is null;
create unique index if not exists studio_instructors_live_user on public.studio_instructors(studio_id, user_id) where ended_at is null and user_id is not null;

create table if not exists public.studio_invites ( -- 코드 원문은 저장하지 않는다
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  role text not null check (role in ('manager', 'instructor')),
  instructor_id uuid references public.studio_instructors(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((role = 'instructor') = (instructor_id is not null))
);
create table if not exists public.studio_invite_failures ( -- 코드를 마구 넣어 보는 것을 막는다
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists studio_invite_failures_idx on public.studio_invite_failures(user_id, at);
create table if not exists public.studio_link_requests ( -- 강사나 직원이 학원에 연결을 요청
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('manager', 'instructor')),
  name text not null check (char_length(trim(name)) between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists studio_link_requests_open on public.studio_link_requests(studio_id, user_id) where status = 'pending';

create table if not exists public.studio_products (
  id uuid primary key,
  studio_id uuid not null references public.studios(id) on delete cascade,
  kind text not null check (kind in ('single', 'monthly', 'pass', 'other')),
  name text not null check (char_length(trim(name)) between 1 and 100),
  price_krw integer not null check (price_krw > 0),
  session_count integer check (session_count > 0),      -- monthly는 주당 횟수, 나머지는 전체 횟수. 비어 있으면 무제한 또는 정하지 않음
  unlimited boolean not null default false,
  makeup_count integer not null default 0 check (makeup_count between 0 and 99), -- 정기 수강권 기간 동안 결석을 다른 수업으로 보강할 수 있는 횟수
  valid_count integer check (valid_count > 0),
  valid_unit text not null default 'day' check (valid_unit in ('day', 'month')),
  levels text[] not null default '{}',                  -- levels와 class_titles가 모두 비면 모든 클래스
  class_titles text[] not null default '{}',
  note text not null default '' check (char_length(note) <= 3000),
  discount_kind text check (discount_kind in ('amount', 'rate')),
  discount_value integer check (discount_value > 0),
  discount_name text,
  discount_until date,
  is_public boolean not null default false,
  sort integer not null default 0,
  rev integer not null default 1,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check ((discount_kind is null) = (discount_value is null)),
  check (discount_kind is distinct from 'rate' or discount_value < 100),
  check (not unlimited or (kind = 'pass' and session_count is null and valid_count is not null))
);
create index if not exists studio_products_studio on public.studio_products(studio_id) where ended_at is null;

alter table public.studio_owner_notices
  add column if not exists web_id uuid not null default gen_random_uuid(), -- 기본값으로 채워야 찜한 회원에게 알림을 보내는 UPDATE 트리거가 돌지 않는다
  add column if not exists category text not null default 'info',
  add column if not exists is_pinned boolean not null default false,
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists web_extra jsonb not null default '{}', -- 이 공지로 휴강하거나 강사를 바꾼 수업
  add column if not exists rev integer not null default 1;
do $$ begin
  alter table public.studio_owner_notices add constraint studio_owner_notices_category
    check (category in ('info', 'event', 'cancelled', 'makeup', 'instructor_change'));
exception when duplicate_object then null; end $$;
create unique index if not exists studio_owner_notices_web_id on public.studio_owner_notices(web_id);

alter table public.studio_gallery_images add column if not exists sort integer not null default 0;

create table if not exists public.studio_timetables ( -- 달마다 한 줄. draft는 편집 중인 내용, published는 마지막으로 공개한 내용
  studio_id uuid not null references public.studios(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  draft jsonb not null,
  published jsonb,
  published_at timestamptz,
  rev integer not null default 1,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (studio_id, month)
);
create table if not exists public.studio_lessons ( -- 공개한 시간표를 날짜별로 펼친 것. 앱 시간표와 출석이 이것을 본다
  studio_id uuid not null references public.studios(id) on delete cascade,
  slot_id text not null check (char_length(slot_id) between 1 and 64),
  lesson_date date not null,
  title text not null check (char_length(trim(title)) between 1 and 100),
  level text,
  room text,
  instructor_id uuid references public.studio_instructors(id),
  instructor_name text,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  capacity integer check (capacity between 1 and 999),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  makeup_for text,
  updated_at timestamptz not null default now(),
  primary key (studio_id, slot_id, lesson_date)
);
create index if not exists studio_lessons_by_date on public.studio_lessons(studio_id, lesson_date);

create table if not exists public.studio_students (
  id uuid primary key,
  studio_id uuid not null references public.studios(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  phone text not null default '' check (char_length(phone) <= 20),
  memo text not null default '' check (char_length(memo) <= 1000),
  user_id uuid references auth.users(id) on delete set null,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  unique (studio_id, id)
);
create table if not exists public.studio_student_passes ( -- 지급할 때의 이름과 가격을 그대로 남긴다
  id uuid primary key,
  studio_id uuid not null,
  student_id uuid not null,
  kind text not null check (kind in ('single', 'monthly', 'pass', 'other')),
  name text not null check (char_length(trim(name)) between 1 and 100),
  rule text not null default '',
  makeup_count integer not null default 0 check (makeup_count between 0 and 99),
  total integer check (total > 0),        -- 횟수권의 횟수. 비어 있으면 횟수를 세지 않는다
  adjusted integer not null default 0,    -- 출석 말고 손으로 줄이거나 늘린 횟수
  starts_on date not null,
  ends_on date,
  price_krw integer not null default 0 check (price_krw >= 0),
  paid_by text not null check (paid_by in ('card', 'cash', 'transfer', 'other', 'unpaid')),
  paid_on date,
  memo text not null default '',
  rev integer not null default 1,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (studio_id, student_id) references public.studio_students(studio_id, id) on delete cascade,
  unique (student_id, id),
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists studio_student_passes_student on public.studio_student_passes(studio_id, student_id);
create table if not exists public.studio_rosters ( -- 매주 나오는 수강생
  studio_id uuid not null,
  slot_id text not null check (char_length(slot_id) between 1 and 64),
  student_id uuid not null,
  starts_on date, -- 이날부터 이날까지 이 수업을 듣는다. 비어 있으면 제한 없음. 다른 수업으로 옮겨도 지난 명단이 남는다
  ends_on date,
  primary key (studio_id, slot_id, student_id),
  foreign key (studio_id, student_id) references public.studio_students(studio_id, id) on delete cascade
);
create table if not exists public.studio_attendance (
  studio_id uuid not null,
  slot_id text not null check (char_length(slot_id) between 1 and 64),
  lesson_date date not null,
  student_id uuid not null,
  status text check (status in ('present', 'absent')), -- 비어 있으면 그날 명단에만 넣은 것
  added boolean not null default false,
  pass_id uuid,
  makeup_pass_id uuid, -- 결석이면 보강이 생긴 수강권, added이면 보강을 쓴 수강권
  marked_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (studio_id, slot_id, lesson_date, student_id),
  foreign key (studio_id, student_id) references public.studio_students(studio_id, id) on delete cascade,
  foreign key (student_id, pass_id) references public.studio_student_passes(student_id, id) on delete set null (pass_id),
  foreign key (student_id, makeup_pass_id) references public.studio_student_passes(student_id, id) on delete set null (makeup_pass_id)
);
create index if not exists studio_attendance_pass on public.studio_attendance(pass_id) where status = 'present';

do $$ declare t text; begin
  foreach t in array array['studio_members', 'studio_profiles', 'studio_instructors', 'studio_invites', 'studio_invite_failures', 'studio_link_requests',
    'studio_products', 'studio_timetables', 'studio_lessons', 'studio_students', 'studio_student_passes', 'studio_rosters', 'studio_attendance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- 2. 권한 --------------------------------------------------------------------
create or replace function public.web_role(p_studio uuid) returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case
    when auth.uid() is null then null
    when public.is_studio_owner(p_studio) then 'owner'
    when exists (select 1 from public.studio_members where studio_id = p_studio and user_id = auth.uid()) then 'manager'
    when exists (select 1 from public.studio_instructors where studio_id = p_studio and user_id = auth.uid() and ended_at is null) then 'instructor'
  end;
$$;

create or replace function public.web_my_studios() returns jsonb
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', r.role) order by s.name), '[]')
  from public.studios s
  join lateral (select public.web_role(s.id) as role) r on r.role is not null
  where auth.uid() is not null and s.id in (
    select studio_id from public.studio_owners where user_id = auth.uid()
    union select studio_id from public.studio_members where user_id = auth.uid()
    union select studio_id from public.studio_instructors where user_id = auth.uid() and ended_at is null);
$$;

-- 3. 불러오기 -----------------------------------------------------------------
-- 강사에게는 공개한 시간표와 자기 수업의 명단만 준다. 전화번호, 메모, 결제 금액은 주지 않는다.
create or replace function public.web_load(p_studio uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_role text := public.web_role(p_studio);
  v_boss boolean := v_role in ('owner', 'manager');
  v_me uuid;
  v_slots text[];
  v_ids uuid[];
begin
  if v_role is null then raise exception '이 학원을 볼 권한이 없습니다.' using errcode = '42501'; end if;
  select id into v_me from studio_instructors where studio_id = p_studio and user_id = auth.uid() and ended_at is null;
  if not v_boss then
    select coalesce(array_agg(distinct slot_id), '{}') into v_slots from studio_lessons where studio_id = p_studio and instructor_id = v_me;
    select coalesce(array_agg(distinct x.student_id), '{}') into v_ids from (
      select student_id from studio_rosters where studio_id = p_studio and slot_id = any(v_slots)
      union select a.student_id from studio_attendance a join studio_lessons l using (studio_id, slot_id, lesson_date)
        where a.studio_id = p_studio and l.instructor_id = v_me) x;
  end if;
  return jsonb_build_object(
    'role', v_role, 'me', v_me,
    'info', (select jsonb_build_object('name', s.name, 'addr', coalesce(s.address, ''), 'tel', coalesce(s.phone, ''), 'intro', coalesce(s.description, ''),
        'aud', case when s.adult_classes = s.kids_classes then 'all' when s.adult_classes then 'adult' else 'kids' end, 'active', s.is_active,
        'homepage', coalesce(s.website_url, ''), 'links', coalesce(p.links, '[]'), 'cut', coalesce(p.cancel_minutes, 0), 'rooms', coalesce(p.rooms, '[]'))
      from studios s left join studio_profiles p on p.studio_id = s.id where s.id = p_studio),
    'pics', case when v_boss then (select coalesce(jsonb_agg(image_path order by sort, created_at desc), '[]') from studio_gallery_images where studio_id = p_studio and is_active) else '[]' end,
    'members', case when v_role = 'owner' then (select coalesce(jsonb_agg(jsonb_build_object('id', user_id, 'name', name) order by created_at), '[]') from studio_members where studio_id = p_studio) else '[]' end,
    'instructors', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'color', color, 'ended', ended_at is not null) || case when v_boss then
        jsonb_build_object('bio', bio, 'photo', photo_path, 'public', is_public, 'linked', user_id is not null, 'rev', rev,
          'invited', exists (select 1 from studio_invites v where v.instructor_id = i.id and v.used_at is null and v.expires_at > now())) else '{}' end order by sort, created_at, name), '[]')
      from studio_instructors i where studio_id = p_studio),
    'products', case when v_boss then (select coalesce(jsonb_agg(to_jsonb(x) - 'studio_id' - 'ended_at' - 'created_at' order by sort, created_at), '[]') from studio_products x where studio_id = p_studio and ended_at is null) else '[]' end,
    'notices', case when v_boss then (select coalesce(jsonb_agg(jsonb_build_object('id', web_id, 'title', title, 'body', body, 'public', is_active, 'category', category, 'pinned', is_pinned,
        'from', starts_on, 'to', ends_on, 'extra', web_extra, 'at', created_at, 'rev', rev) order by created_at desc, id desc), '[]') from studio_owner_notices where studio_id = p_studio) else '[]' end,
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'v', case when v_boss then draft else published end, 'pub', published, 'at', published_at, 'rev', rev)), '[]')
      from studio_timetables where studio_id = p_studio and (v_boss or published is not null)),
    'students', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'linked', t.user_id is not null, 'rev', t.rev) || case when v_boss then jsonb_build_object('phone', t.phone, 'memo', t.memo) else '{}' end
        || jsonb_build_object('passes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'name', k.name, 'rule', k.rule, 'makeup', k.makeup_count, 'total', k.total, 'adjusted', k.adjusted, 'from', k.starts_on, 'to', k.ends_on, 'rev', k.rev,
            'used', (select count(*) from studio_attendance a where a.pass_id = k.id and a.status = 'present'))
          || case when v_boss then jsonb_build_object('price', k.price_krw, 'by', k.paid_by, 'paid', k.paid_on, 'memo', k.memo) else '{}' end order by k.created_at), '[]') from studio_student_passes k where k.student_id = t.id))
        order by t.created_at desc, t.name), '[]')
      from studio_students t where t.studio_id = p_studio and (v_boss or t.id = any(v_ids))),
    'rosters', (select coalesce(jsonb_agg(jsonb_build_array(slot_id, student_id, starts_on, ends_on)), '[]') from studio_rosters where studio_id = p_studio and (v_boss or slot_id = any(v_slots))),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_array(a.slot_id, a.lesson_date, a.student_id, a.status, a.added, a.pass_id, a.makeup_pass_id)), '[]') from studio_attendance a
      where a.studio_id = p_studio and (v_boss or exists (select 1 from studio_lessons l where l.studio_id = a.studio_id and l.slot_id = a.slot_id and l.lesson_date = a.lesson_date and l.instructor_id = v_me))),
    'requests', case when v_boss then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by created_at), '[]') from studio_link_requests where studio_id = p_studio and status = 'pending' and (role = 'instructor' or v_role = 'owner')) else '[]' end);
end $$;

-- 4. 저장하기 -----------------------------------------------------------------
-- 바뀐 것만 [{k: 종류, id, rev, v}]로 받는다. v가 null이면 삭제. 하나라도 안 되면 모두 취소한다.
-- rev가 지금 저장된 것과 다르면 다른 사람이 먼저 고친 것이므로 덮어쓰지 않는다.
create or replace function public.web_save(p_studio uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_role text := public.web_role(p_studio);
  v_boss boolean := v_role in ('owner', 'manager');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_out jsonb := '{}';
  o jsonb; v jsonb; x jsonb; k text; i text; r integer; n integer; v_month date; v_p text[]; v_uid uuid; v_text text;
begin
  if v_role is null then raise exception '이 학원을 고칠 권한이 없습니다.' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) is distinct from 'array' or jsonb_array_length(p_ops) > 3000 then raise exception '저장할 내용을 읽을 수 없습니다.'; end if;
  -- 같은 학원을 동시에 저장하면 차례로 처리한다
  perform pg_advisory_xact_lock(hashtextextended(p_studio::text, 0));
  -- 먼저 있어야 하는 것부터: 강사, 수강생, 수강권, 시간표, 명단, 출석. 삭제는 거꾸로
  for o in select e from jsonb_array_elements(p_ops) with ordinality q(e, ord)
    order by case when jsonb_typeof(e->'v') = 'null' then 1 else 0 end,
      case when jsonb_typeof(e->'v') = 'null' then -1 else 1 end * coalesce(array_position(array['info', 'pics', 'instructor', 'product', 'student', 'pass', 'month', 'notice', 'roster', 'attendance'], e->>'k'), 0), ord
  loop
    k := o->>'k'; i := o->>'id'; r := coalesce((o->>'rev')::integer, 0); v := o->'v'; n := null;
    if jsonb_typeof(v) = 'null' then v := null; end if;
    if not v_boss and k <> 'attendance' then raise exception '강사는 출석만 저장할 수 있습니다.' using errcode = '42501'; end if;

    if k = 'info' then
      if char_length(trim(coalesce(v->>'name', ''))) not between 2 and 100 then raise exception '학원 이름은 2~100자로 입력해 주세요.'; end if;
      v_text := (select trim(l->>'u') from jsonb_array_elements(coalesce(v->'links', '[]')) l where l->>'k' = '홈페이지' and trim(l->>'u') <> '' limit 1);
      for x in select l from jsonb_array_elements(coalesce(v->'links', '[]')) l loop
        if x->>'u' !~* '^https?://[^[:space:]]+$' or char_length(x->>'u') > 500 then raise exception '홈페이지나 SNS 주소는 https://로 시작하게 입력해 주세요.'; end if;
      end loop;
      update studios set name = trim(v->>'name'), address = nullif(trim(v->>'addr'), ''), phone = nullif(trim(v->>'tel'), ''), description = nullif(trim(v->>'intro'), ''),
        website_url = case when v_text ~* '^https://' then v_text when v_text is null then null else website_url end,
        adult_classes = v->>'aud' in ('all', 'adult'), kids_classes = v->>'aud' in ('all', 'kids'), updated_at = now() where id = p_studio;
      insert into studio_profiles(studio_id, links, rooms, cancel_minutes) values (p_studio, coalesce(v->'links', '[]'), coalesce(v->'rooms', '[]'), coalesce((v->>'cut')::integer, 0))
        on conflict (studio_id) do update set links = excluded.links, rooms = excluded.rooms, cancel_minutes = excluded.cancel_minutes, updated_at = now();

    elsif k = 'pics' then -- 순서대로 적은 사진 경로. 맨 앞이 대표 사진
      if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v) > 60 or exists (select 1 from jsonb_array_elements_text(v) t where t !~ ('^' || p_studio || '/gallery/[A-Za-z0-9._-]+\.jpg$'))
        then raise exception '사진을 저장할 수 없습니다.'; end if;
      update studio_gallery_images set is_active = false where studio_id = p_studio and is_active and not v ? image_path;
      update studio_gallery_images g set is_active = true, sort = q.ord from jsonb_array_elements_text(v) with ordinality q(t, ord) where g.studio_id = p_studio and g.image_path = q.t;
      insert into studio_gallery_images(studio_id, image_path, created_by, is_active, sort)
        select p_studio, q.t, auth.uid(), true, q.ord from jsonb_array_elements_text(v) with ordinality q(t, ord) where not exists (select 1 from studio_gallery_images g where g.studio_id = p_studio and g.image_path = q.t);
      update studios set representative_image_path = v->>0, updated_at = now() where id = p_studio;

    elsif k = 'instructor' then
      if v is null then
        update studio_instructors set ended_at = now(), user_id = null, photo_path = null, bio = '', is_public = false, rev = rev + 1
          where id = i::uuid and studio_id = p_studio and rev = r and ended_at is null returning rev into n;
        delete from studio_invites where instructor_id = i::uuid and studio_id = p_studio and used_at is null;
      elsif r = 0 then
        insert into studio_instructors(id, studio_id, name, bio, photo_path, color, is_public, sort)
          values (i::uuid, p_studio, trim(v->>'name'), coalesce(v->>'bio', ''), nullif(v->>'photo', ''), (v->>'color')::smallint, (v->>'public')::boolean, coalesce((v->>'sort')::integer, 0))
          on conflict (id) do nothing returning rev into n;
      else
        update studio_instructors set name = trim(v->>'name'), bio = coalesce(v->>'bio', ''), photo_path = nullif(v->>'photo', ''), color = (v->>'color')::smallint,
          is_public = (v->>'public')::boolean, sort = coalesce((v->>'sort')::integer, 0), rev = rev + 1
          where id = i::uuid and studio_id = p_studio and rev = r and ended_at is null returning rev into n;
      end if;

    elsif k = 'product' then
      if v is null then
        update studio_products set ended_at = now(), rev = rev + 1 where id = i::uuid and studio_id = p_studio and rev = r and ended_at is null returning rev into n;
      else
        if r = 0 then
          insert into studio_products(id, studio_id, kind, name, price_krw) values (i::uuid, p_studio, v->>'kind', v->>'name', (v->>'price_krw')::integer)
            on conflict (id) do nothing returning rev into n;
          if n is null then raise exception '다른 곳에서 먼저 바뀌었습니다.' using errcode = 'PT409'; end if;
          r := 1;
        end if;
        update studio_products set kind = v->>'kind', name = trim(v->>'name'), price_krw = (v->>'price_krw')::integer, session_count = (v->>'session_count')::integer,
          unlimited = coalesce((v->>'unlimited')::boolean, false), makeup_count = coalesce((v->>'makeup_count')::integer, 0), valid_count = (v->>'valid_count')::integer, valid_unit = coalesce(v->>'valid_unit', 'day'),
          levels = array(select jsonb_array_elements_text(coalesce(v->'levels', '[]'))), class_titles = array(select jsonb_array_elements_text(coalesce(v->'class_titles', '[]'))),
          note = coalesce(v->>'note', ''), discount_kind = v->>'discount_kind', discount_value = (v->>'discount_value')::integer, discount_name = nullif(v->>'discount_name', ''),
          discount_until = (v->>'discount_until')::date, is_public = coalesce((v->>'is_public')::boolean, false), sort = coalesce((v->>'sort')::integer, 0),
          rev = case when o->>'rev' = '0' then rev else rev + 1 end
          where id = i::uuid and studio_id = p_studio and rev = r and ended_at is null returning rev into n;
      end if;

    elsif k = 'notice' then
      if v is null then
        delete from studio_owner_notices where web_id = i::uuid and studio_id = p_studio and rev = r returning rev into n;
      elsif r = 0 then
        insert into studio_owner_notices(web_id, studio_id, title, body, is_active, category, is_pinned, starts_on, ends_on, web_extra, created_by)
          values (i::uuid, p_studio, trim(v->>'title'), trim(v->>'body'), (v->>'public')::boolean, v->>'category', (v->>'pinned')::boolean, (v->>'from')::date, (v->>'to')::date, coalesce(v->'extra', '{}'), auth.uid())
          on conflict (web_id) do nothing returning rev into n;
      else
        update studio_owner_notices set title = trim(v->>'title'), body = trim(v->>'body'), is_active = (v->>'public')::boolean, category = v->>'category', is_pinned = (v->>'pinned')::boolean,
          starts_on = (v->>'from')::date, ends_on = (v->>'to')::date, web_extra = coalesce(v->'extra', '{}'), rev = rev + 1, updated_at = now()
          where web_id = i::uuid and studio_id = p_studio and rev = r returning rev into n;
      end if;

    elsif k = 'student' then
      if v is null then
        delete from studio_students where id = i::uuid and studio_id = p_studio and rev = r returning rev into n;
      elsif r = 0 then
        insert into studio_students(id, studio_id, name, phone, memo) values (i::uuid, p_studio, trim(v->>'name'), coalesce(v->>'phone', ''), coalesce(v->>'memo', ''))
          on conflict (id) do nothing returning rev into n;
      else
        update studio_students set name = trim(v->>'name'), phone = coalesce(v->>'phone', ''), memo = coalesce(v->>'memo', ''), rev = rev + 1
          where id = i::uuid and studio_id = p_studio and rev = r returning rev into n;
      end if;

    elsif k = 'pass' then
      if v is null then
        delete from studio_student_passes where id = i::uuid and studio_id = p_studio and rev = r returning rev into n;
        if n is null and not exists (select 1 from studio_student_passes where id = i::uuid) then n := r; end if; -- 수강생과 함께 이미 지워진 것
      elsif r = 0 then
        insert into studio_student_passes(id, studio_id, student_id, kind, name, rule, makeup_count, total, adjusted, starts_on, ends_on, price_krw, paid_by, paid_on, memo, created_by)
          values (i::uuid, p_studio, (v->>'student')::uuid, v->>'kind', trim(v->>'name'), coalesce(v->>'rule', ''), coalesce((v->>'makeup')::integer, 0), (v->>'total')::integer, coalesce((v->>'adjusted')::integer, 0), (v->>'from')::date, (v->>'to')::date,
            (v->>'price')::integer, v->>'by', (v->>'paid')::date, coalesce(v->>'memo', ''), auth.uid())
          on conflict (id) do nothing returning rev into n;
      else
        update studio_student_passes set adjusted = coalesce((v->>'adjusted')::integer, 0), total = (v->>'total')::integer, starts_on = (v->>'from')::date, ends_on = (v->>'to')::date,
          price_krw = (v->>'price')::integer, paid_by = v->>'by', paid_on = (v->>'paid')::date, memo = coalesce(v->>'memo', ''), rev = rev + 1
          where id = i::uuid and studio_id = p_studio and student_id = (v->>'student')::uuid and rev = r returning rev into n;
      end if;

    elsif k = 'month' then
      v_month := (i || '-01')::date;
      if v is null or (o ? 'lessons') <> (o ? 'pub') then raise exception '시간표는 통째로 지울 수 없습니다.'; end if;
      if v_month < date_trunc('month', v_today)::date then raise exception '지난달 시간표는 바꿀 수 없습니다.'; end if;
      if pg_column_size(v) > 2000000 then raise exception '시간표가 너무 큽니다.'; end if;
      if r = 0 then
        insert into studio_timetables(studio_id, month, draft, updated_by) values (p_studio, v_month, v, auth.uid()) on conflict do nothing returning rev into n;
      else
        update studio_timetables set draft = v, rev = rev + 1, updated_by = auth.uid(), updated_at = now() where studio_id = p_studio and month = v_month and rev = r returning rev into n;
      end if;
      if n is not null and o ? 'lessons' then -- 공개
        if exists (select 1 from jsonb_array_elements(o->'lessons') l where (l->>'date')::date < v_month or (l->>'date')::date >= v_month + interval '1 month') then raise exception '다른 달의 수업이 섞여 있습니다.'; end if;
        if exists (select 1 from jsonb_array_elements(o->'lessons') l where l->>'instructor' is not null and not exists (select 1 from studio_instructors t where t.id = (l->>'instructor')::uuid and t.studio_id = p_studio))
          then raise exception '이 학원의 강사가 아닌 사람이 있습니다.'; end if;
        update studio_timetables set published = o->'pub', published_at = now() where studio_id = p_studio and month = v_month;
        -- 지난 수업은 그대로 두고, 오늘부터의 수업만 새 내용으로 바꾼다
        insert into studio_lessons as s (studio_id, slot_id, lesson_date, title, level, room, instructor_id, instructor_name, start_time, end_time, capacity, status, makeup_for)
          select p_studio, l->>'slot', (l->>'date')::date, trim(l->>'title'), nullif(l->>'level', ''), nullif(l->>'room', ''), (l->>'instructor')::uuid, nullif(l->>'instructor_name', ''),
            (l->>'start')::time, (l->>'end')::time, (l->>'capacity')::integer, case when (l->>'off')::boolean then 'cancelled' else 'scheduled' end, nullif(l->>'makeup_for', '')
          from jsonb_array_elements(o->'lessons') l where (l->>'date')::date >= v_today or not exists (select 1 from studio_lessons e where e.studio_id = p_studio and e.slot_id = l->>'slot' and e.lesson_date = (l->>'date')::date)
          on conflict (studio_id, slot_id, lesson_date) do update set title = excluded.title, level = excluded.level, room = excluded.room, instructor_id = excluded.instructor_id, instructor_name = excluded.instructor_name,
            start_time = excluded.start_time, end_time = excluded.end_time, capacity = excluded.capacity, status = excluded.status, makeup_for = excluded.makeup_for, updated_at = now();
        delete from studio_lessons s where s.studio_id = p_studio and s.lesson_date >= greatest(v_today, v_month) and s.lesson_date < v_month + interval '1 month'
          and not exists (select 1 from jsonb_array_elements(o->'lessons') l where l->>'slot' = s.slot_id and (l->>'date')::date = s.lesson_date);
      end if;

    elsif k = 'roster' then -- id는 '수업|수강생'
      v_p := string_to_array(i, '|'); n := 1;
      if v is null then delete from studio_rosters where studio_id = p_studio and slot_id = v_p[1] and student_id = v_p[2]::uuid;
      else insert into studio_rosters(studio_id, slot_id, student_id, starts_on, ends_on) values (p_studio, v_p[1], v_p[2]::uuid, (v->>'from')::date, (v->>'to')::date)
        on conflict (studio_id, slot_id, student_id) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on; end if;

    elsif k = 'attendance' then -- id는 '날짜|수업|수강생'
      v_p := string_to_array(i, '|'); n := 1;
      if v_p[1]::date > v_today and v->>'status' = 'present' then raise exception '앞으로의 수업은 출석을 체크할 수 없습니다.'; end if;
      if not v_boss then
        if not exists (select 1 from studio_lessons l join studio_instructors t on t.id = l.instructor_id and t.user_id = auth.uid() and t.ended_at is null
            where l.studio_id = p_studio and l.slot_id = v_p[2] and l.lesson_date = v_p[1]::date and l.status = 'scheduled')
          then raise exception '자기 수업의 출석만 체크할 수 있습니다.' using errcode = '42501'; end if;
        if not exists (select 1 from studio_rosters where studio_id = p_studio and slot_id = v_p[2] and student_id = v_p[3]::uuid)
          and not exists (select 1 from studio_attendance where studio_id = p_studio and slot_id = v_p[2] and lesson_date = v_p[1]::date and student_id = v_p[3]::uuid)
          then raise exception '명단에 없는 수강생입니다.' using errcode = '42501'; end if;
      end if;
      if v is null then
        delete from studio_attendance where studio_id = p_studio and slot_id = v_p[2] and lesson_date = v_p[1]::date and student_id = v_p[3]::uuid;
      else
        insert into studio_attendance(studio_id, slot_id, lesson_date, student_id, status, added, pass_id, makeup_pass_id, marked_by)
          values (p_studio, v_p[2], v_p[1]::date, v_p[3]::uuid, v->>'status', coalesce((v->>'added')::boolean, false), case when v->>'status' = 'present' then (v->>'pass')::uuid end,
            case when v->>'status' = 'absent' or (v->>'added')::boolean then (v->>'makeup')::uuid end, auth.uid())
          on conflict (studio_id, slot_id, lesson_date, student_id) do update set status = excluded.status, added = excluded.added, pass_id = excluded.pass_id, makeup_pass_id = excluded.makeup_pass_id, marked_by = excluded.marked_by, updated_at = now();
      end if;
    else
      raise exception '알 수 없는 저장 종류입니다: %', k;
    end if;

    if n is null and k not in ('info', 'pics') then raise exception '다른 곳에서 먼저 바뀌었습니다.' using errcode = 'PT409'; end if;
    if k not in ('info', 'pics', 'roster', 'attendance') then v_out := v_out || jsonb_build_object(k || ':' || i, n); end if;
  end loop;
  return v_out;
end $$;

-- 5. 초대와 연결 요청 -----------------------------------------------------------
create or replace function public.web_invite(p_studio uuid, p_instructor uuid default null) returns text -- 강사를 주지 않으면 관리자 초대
language plpgsql security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
declare v_abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text := ''; b integer;
begin
  if coalesce(public.web_role(p_studio), '') not in ('owner', 'manager') or (p_instructor is null and public.web_role(p_studio) <> 'owner') then raise exception '초대할 권한이 없습니다.' using errcode = '42501'; end if;
  if p_instructor is not null and not exists (select 1 from studio_instructors where id = p_instructor and studio_id = p_studio and ended_at is null and user_id is null) then raise exception '이미 연결되었거나 없는 강사입니다.'; end if;
  while char_length(v_code) < 6 loop
    b := get_byte(gen_random_bytes(1), 0);
    if b < 248 then v_code := v_code || substr(v_abc, b % 31 + 1, 1); end if;
  end loop;
  if p_instructor is not null then delete from studio_invites where instructor_id = p_instructor and used_at is null; end if;
  insert into studio_invites(studio_id, role, instructor_id, code_hash, created_by)
    values (p_studio, case when p_instructor is null then 'manager' else 'instructor' end, p_instructor, encode(digest(v_code, 'sha256'), 'hex'), auth.uid());
  return v_code;
end $$;

create or replace function public.web_accept_invite(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
declare z studio_invites;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('invite' || auth.uid()::text, 0));
  if (select count(*) from studio_invite_failures where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', '코드를 여러 번 잘못 입력했습니다. 한 시간 뒤에 다시 시도해 주세요.'); end if;
  select * into z from studio_invites where code_hash = encode(digest(upper(trim(p_code)), 'sha256'), 'hex') and used_at is null and expires_at > now() for update;
  if z.id is null then
    insert into studio_invite_failures(user_id) values (auth.uid()); -- 오류를 던지면 이 기록도 사라지므로 값으로 돌려준다
    return jsonb_build_object('error', '초대 코드가 맞지 않거나 기간이 지났습니다.');
  end if;
  if public.web_role(z.studio_id) is not null then return jsonb_build_object('error', '이미 연결된 학원입니다.'); end if;
  if z.role = 'manager' then insert into studio_members(studio_id, user_id, name) values (z.studio_id, auth.uid(), trim(p_name));
  else
    update studio_instructors set user_id = auth.uid(), rev = rev + 1 where id = z.instructor_id and ended_at is null and user_id is null;
    if not found then return jsonb_build_object('error', '초대 코드가 맞지 않거나 기간이 지났습니다.'); end if;
  end if;
  update studio_invites set used_at = now() where id = z.id;
  return jsonb_build_object('studio', z.studio_id);
end $$;

create or replace function public.web_find_studios(p_q text) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select s.id, s.name, coalesce(s.address, '') as addr,
      exists (select 1 from studio_link_requests r where r.studio_id = s.id and r.user_id = auth.uid() and r.status = 'pending') as sent
    from studios s where auth.uid() is not null and s.is_active and char_length(trim(p_q)) >= 2
      and position(lower(replace(trim(p_q), ' ', '')) in lower(replace(s.name, ' ', ''))) > 0 order by s.name limit 20) x;
$$;

create or replace function public.web_request_link(p_studio uuid, p_role text, p_name text) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if public.web_role(p_studio) is not null then raise exception '이미 연결된 학원입니다.'; end if;
  if not exists (select 1 from studios where id = p_studio and is_active) then raise exception '학원을 찾을 수 없습니다.'; end if;
  if (select count(*) from studio_link_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception '연결 요청은 하루에 다섯 번까지 보낼 수 있습니다.'; end if;
  insert into studio_link_requests(studio_id, user_id, role, name) values (p_studio, auth.uid(), p_role, trim(p_name)) on conflict do nothing;
end $$;

create or replace function public.web_decide_link(p_request uuid, p_ok boolean, p_instructor uuid default null) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare z studio_link_requests; v_role text;
begin
  select * into z from studio_link_requests where id = p_request and status = 'pending' for update;
  v_role := public.web_role(z.studio_id);
  if z.id is null or coalesce(v_role, '') not in ('owner', 'manager') or (z.role = 'manager' and v_role <> 'owner') then raise exception '승인할 권한이 없거나 이미 처리한 요청입니다.' using errcode = '42501'; end if;
  if p_ok then
    if z.role = 'manager' then insert into studio_members(studio_id, user_id, name) values (z.studio_id, z.user_id, z.name) on conflict do nothing;
    else
      update studio_instructors set user_id = z.user_id, rev = rev + 1 where id = p_instructor and studio_id = z.studio_id and ended_at is null and user_id is null;
      if not found then raise exception '연결할 강사를 다시 선택해 주세요.'; end if;
    end if;
  end if;
  update studio_link_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = z.id;
end $$;

create or replace function public.web_unlink_instructor(p_studio uuid, p_instructor uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if coalesce(public.web_role(p_studio), '') not in ('owner', 'manager') then raise exception '연결을 끊을 권한이 없습니다.' using errcode = '42501'; end if;
  update studio_instructors set user_id = null, rev = rev + 1 where id = p_instructor and studio_id = p_studio;
  delete from studio_invites where instructor_id = p_instructor and studio_id = p_studio and used_at is null;
end $$;

create or replace function public.web_remove_member(p_studio uuid, p_user uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if coalesce(public.web_role(p_studio), '') <> 'owner' then raise exception '원장만 관리자를 내보낼 수 있습니다.' using errcode = '42501'; end if;
  delete from studio_members where studio_id = p_studio and user_id = p_user;
end $$;

-- 사진 올리기: 대표는 기존 규칙으로 되고, 초대받은 관리자에게도 같은 폴더를 연다
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  execute 'drop policy if exists "web managers upload studio materials" on storage.objects';
  execute $p$create policy "web managers upload studio materials" on storage.objects for insert to authenticated with check (
    bucket_id = 'studio-public-materials' and case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.web_role(((storage.foldername(name))[1])::uuid) = 'manager' else false end)$p$;
end $$;

do $$ declare f text; begin
  foreach f in array array['web_role(uuid)', 'web_my_studios()', 'web_load(uuid)', 'web_save(uuid, jsonb)', 'web_invite(uuid, uuid)', 'web_accept_invite(text, text)',
    'web_find_studios(text)', 'web_request_link(uuid, text, text)', 'web_decide_link(uuid, boolean, uuid)', 'web_unlink_instructor(uuid, uuid)', 'web_remove_member(uuid, uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
