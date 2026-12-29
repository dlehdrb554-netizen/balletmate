-- 발레복샵 첫 목록 27곳 (2026-12-29 사용자 확인). ballet_shops.sql을 먼저 실행한 뒤 SQL Editor에서 실행한다.
-- 같은 이름의 샵이 이미 있으면 건너뛰므로 다시 실행해도 나중에 고친 내용을 덮어쓰지 않는다.
-- 품목이 '{}'인 샵은 파는 품목을 확인하지 못한 곳이다. 품목은 지금 화면에 보이지 않는다.
insert into public.ballet_shops (name, sells_online, has_store, stores, items, note, website_url, instagram_url, sort_order) values
  ('브이데니에', true, false, '[]'::jsonb, array['레오타드','무용복']::text[], null, 'http://vdenie.co.kr/', null, 10),
  ('발레샵아비', true, false, '[]'::jsonb, array['레오타드','발레 원피스']::text[], null, 'https://balletabby.co.kr/index.html', null, 20),
  ('유어샵', true, true, '[{"address": "서울 강남구 개포동 1239-20"}]'::jsonb, array['토슈즈','발레슈즈','레오타드','무용복']::text[], null, 'http://yourshop.co.kr', 'https://www.instagram.com/yourshopballet', 30),
  ('이발레샵', true, true, '[{"name": "예술의전당점", "address": "서울 서초구 반포대로 10 신원빌딩 2층"}, {"name": "분당점", "address": "경기 성남시 분당구 성남대로 170 한국프라자 4층 406호"}]'::jsonb, array['레오타드','발레용품']::text[], null, 'https://www.eballetshop.com', null, 40),
  ('챠코트 코리아', true, false, '[]'::jsonb, array['발레용품','리듬체조용품']::text[], null, 'http://www.chacottkorea.com', null, 50),
  ('카페지오', true, true, '[{"address": "서울 강남구 선릉로 840 로데오빌딩 1층"}]'::jsonb, array['레오타드','스커트','발레슈즈','타이즈']::text[], null, 'http://www.capezio.co.kr', 'https://www.instagram.com/seoul_capezio/', 60),
  ('코다발레', true, true, '[{"address": "서울 마포구 성미산로27길 34, 2층 204호"}]'::jsonb, array['레오타드','스커트','토슈즈','타이즈']::text[], null, 'https://smartstore.naver.com/codaballet', 'https://www.instagram.com/coda.balletshop', 70),
  ('탑토', true, true, '[{"address": "서울 성동구 왕십리로8길 24 GOCCE빌딩 3층"}]'::jsonb, array['토슈즈','천슈즈','레오타드','워머']::text[], null, 'http://www.toptoe.kr', 'https://www.instagram.com/toptoe.kr/', 80),
  ('포인핏', true, true, '[{"address": "서울 성동구 뚝섬로1길 31 서울숲M타워 208호"}]'::jsonb, array['토슈즈','댄스슈즈','워머']::text[], null, 'http://www.pointefit.kr', 'https://www.instagram.com/pointefit_official/', 90),
  ('감정생활위드발레', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/gamjung_life_withballet', null, 100),
  ('그랑바뜨망', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/grandbatte', null, 110),
  ('다프네 로럴', true, false, '[]'::jsonb, array['발레복','스커트']::text[], null, 'https://smartstore.naver.com/daphnelaurel', 'https://www.instagram.com/daphnelaurel_official/', 120),
  ('라라웨어', true, false, '[]'::jsonb, array['레오타드','상의','하의','워머']::text[], null, 'https://lalawearballet.com', null, 130),
  ('레브당스', true, false, '[]'::jsonb, array['레오타드','스커트','튜튜']::text[], null, 'http://levdance.com/', 'https://www.instagram.com/levdance/', 140),
  ('루시앨리스', true, false, '[]'::jsonb, array['댄스웨어']::text[], null, 'https://smartstore.naver.com/lucyalice', null, 150),
  ('메시아댄스웨어', true, true, '[{"name": "발레클로젯 서울", "address": "서울 강남구 선릉로 819 한울빌딩 2층"}, {"name": "발레클로젯 부산", "address": "부산 동구 초량동 1189-6"}]'::jsonb, array['레오타드','스커트','땀복','키즈 발레복']::text[], null, 'https://www.messiah-kr.com/', 'https://www.instagram.com/messiah__kr/', 160),
  ('미뇽발레', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/mignonballet', null, 170),
  ('바이플리에', true, false, '[]'::jsonb, array['레오타드','스커트','워머','튜튜']::text[], null, 'http://byplie.com/', 'https://www.instagram.com/byplie/', 180),
  ('발레시모', true, false, '[]'::jsonb, array['스커트','레오타드','발레용품']::text[], null, 'https://ballessimo.com/', null, 190),
  ('보우낸져', true, false, '[]'::jsonb, array['레오타드','워머']::text[], null, 'https://smartstore.naver.com/bonanazaballet', null, 200),
  ('비비프로젝트', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/bbp_roject', null, 210),
  ('슬로우노브', true, false, '[]'::jsonb, array['레오타드','스커트','땀복','워머']::text[], null, 'https://smartstore.naver.com/slownov', null, 220),
  ('위캔발레', true, false, '[]'::jsonb, array['레오타드','발레슈즈','타이즈','키즈 발레복']::text[], null, 'https://smartstore.naver.com/wecanballet', null, 230),
  ('포인테', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/pointeballet', null, 240),
  ('댄프', true, false, '[]'::jsonb, array['운동복']::text[], null, 'https://www.danp.kr/', 'https://www.instagram.com/danp_kr/', 250),
  ('데비웨어', true, false, '[]'::jsonb, array['운동복']::text[], null, 'https://www.devi-wear.com/', null, 260),
  ('러브앤댄싱', true, false, '[]'::jsonb, '{}'::text[], null, 'https://smartstore.naver.com/lovendancing', null, 270)
on conflict (name) do nothing;
