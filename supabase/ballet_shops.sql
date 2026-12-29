-- 발레복샵 목록: 누구나 읽고, 서비스 관리자만 쓴다. 다시 실행해도 안전하다.
-- 넣는 정보: 샵이 직접 공개한 이름·판매 방식·주소·대표 전화·공식 사이트와 인스타그램 주소, 직접 쓴 품목과 한 줄 소개.
-- 샵의 허락 없이는 넣지 않는 정보: 제품·매장 사진, 로고, 복사한 소개글, 다른 곳의 후기, 개인 휴대폰 번호, 다른 사이트·지도에서 통째로 옮긴 목록.
-- admin_security.sql(is_balletmate_admin)을 먼저 적용한 프로젝트에서 SQL Editor로 실행한다.
create table if not exists public.ballet_shops (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 60),
  sells_online boolean not null default false,
  sells_offline boolean not null default false,
  region text,
  address text,
  items text[] not null default '{}',
  note text check (note is null or char_length(note) <= 300),
  website_url text check (website_url is null or website_url ~* '^https?://'),
  instagram_url text check (instagram_url is null or instagram_url ~* '^https?://'),
  phone text,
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
