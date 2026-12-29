-- 발레복샵 목록: 누구나 읽고, 서비스 관리자만 쓴다. 다시 실행해도 안전하다.
-- 넣는 정보: 샵이 직접 공개한 이름·매장 여부·주소, 공식 사이트와 공식 인스타그램 계정으로 가는 링크, 직접 쓴 품목과 한 줄 소개.
-- 전화번호는 넣지 않는다. 작은 샵은 대표 전화가 개인 휴대폰일 수 있다.
-- 샵의 허락 없이는 넣지 않는 정보: 제품·매장 사진, 로고, 복사한 소개글, 다른 곳의 후기, 인스타그램 게시물·팔로워 수, 다른 사이트·지도에서 통째로 옮긴 목록.
-- admin_security.sql(is_balletmate_admin)을 먼저 적용한 프로젝트에서 SQL Editor로 실행한다.
create table if not exists public.ballet_shops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 60),
  sells_online boolean not null default true, -- 대부분 온라인으로도 판매하므로 기본값 true
  has_store boolean not null default false, -- 방문할 오프라인 매장이 있으면 true
  region text,
  -- 매장별 이름과 주소: [{"name": "분당점", "address": "경기 성남시 …"}]. 매장이 한 곳이면 name은 생략해도 된다.
  stores jsonb not null default '[]' check (jsonb_typeof(stores) = 'array'),
  items text[] not null default '{}', -- 파는 품목. 기록용이며 지금 화면에는 보이지 않는다
  note text check (note is null or char_length(note) <= 300),
  website_url text check (website_url is null or website_url ~* '^https?://'),
  instagram_url text check (instagram_url is null or instagram_url ~* '^https?://'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.ballet_shops enable row level security;
revoke all on public.ballet_shops from public, anon, authenticated;
grant select on public.ballet_shops to anon, authenticated;
grant insert, update, delete on public.ballet_shops to authenticated;

drop policy if exists "active ballet shops are public" on public.ballet_shops;
create policy "active ballet shops are public" on public.ballet_shops
for select to anon, authenticated using (is_active);

drop policy if exists "admins manage ballet shops" on public.ballet_shops;
create policy "admins manage ballet shops" on public.ballet_shops
for all to authenticated using (public.is_balletmate_admin()) with check (public.is_balletmate_admin());

notify pgrst, 'reload schema';
