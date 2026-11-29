-- Coupon availability import from the user-provided academy list.
-- Safe matching: normalized exact academy-name match against active studios only.
-- A row is updated only when exactly one active studio matches its normalized name.
-- This sets the availability flag; it does NOT invent or create coupon terms in public.coupons.

begin;

with requested(name, listed_district) as (
  values
    ('릴드당스', '서초구'),
    ('발레앤코 강남서초점', '서초구'),
    ('빌리바디핏', '서초구'),
    ('엘발레 스튜디오 강남점', '서초구'),
    ('이지라인', '서초구'),
    ('지젤발레스튜디오', '서초구'),
    ('BNS발레 양재점', '서초구'),
    ('더블유발레', '강남구'),
    ('발레슈', '강남구'),
    ('스완발레스튜디오', '강남구'),
    ('에이에스바디', '강남구'),
    ('에이치댄스센터', '강남구'),
    ('엘라인발레', '강남구'),
    ('엘발레 스튜디오 선릉점', '강남구'),
    ('위드발레아카데미', '강남구'),
    ('플로펠로 발레핏 스튜디오', '강남구'),
    ('BNS발레 강남점', '강남구'),
    ('더로얄발레', '송파구'),
    ('발레포러스 잠실신천점', '송파구'),
    ('지스발레', '송파구'),
    ('더이화무용학원', '영등포구'),
    ('르베무용학원', '영등포구'),
    ('발레드본', '영등포구'),
    ('세종키움발레학원', '영등포구'),
    ('나리발레무용학원', '동작구'),
    ('라포즈발레아카데미', '동작구'),
    ('라비드당스', '관악구'),
    ('륀느발레학원', '관악구'),
    ('비너스발레', '관악구'),
    ('발레블리 아카데미', '강서구'),
    ('비에이발레', '강서구'),
    ('엘발레 스튜디오 마곡나루점', '강서구'),
    ('목동 발레리나', '양천구'),
    ('라당스 신도림점', '구로구'),
    ('더시티발레', '마포구'),
    ('발레숲', '마포구'),
    ('발레스테이션', '마포구'),
    ('발레썸', '마포구'),
    ('발레조아', '마포구'),
    ('윤발레 아카데미', '마포구'),
    ('지니발레아카데미', '마포구'),
    ('한양발레 서대문점', '중구'),
    ('SJ발레아카데미', '용산구'),
    ('라미발레', '서대문구'),
    ('서울탄츠스테이션', '서대문구'),
    ('마임발레학원', '종로구'),
    ('발레웨스트', '종로구'),
    ('뮤즈발레학원', '성북구'),
    ('발레에폴망', '성북구'),
    ('발레홀릭', '성북구'),
    ('경희무용학원', '노원구'),
    ('발레앤코 노원점', '노원구'),
    ('발레101', '성동구'),
    ('발레미학', '광진구'),
    ('왕지로얄발레', '광진구')
),
matches as (
  select
    r.name,
    r.listed_district,
    array_agg(s.id order by s.id) as studio_ids,
    count(s.id)::integer as match_count
  from requested r
  left join public.studios s
    on s.is_active = true
   and regexp_replace(lower(s.name), '[[:space:][:punct:]]', '', 'g')
       = regexp_replace(lower(r.name), '[[:space:][:punct:]]', '', 'g')
  group by r.name, r.listed_district
),
updated as (
  update public.studios s
     set coupon_available = true,
         updated_at = now()
    from matches m
   where m.match_count = 1
     and s.id = m.studio_ids[1]
  returning s.id as studio_id
)
select
  m.name as requested_name,
  m.listed_district,
  m.match_count,
  s.name as db_name,
  s.district as db_district,
  case
    when m.match_count = 0 then '미매칭 - DB 학원명 확인 필요'
    when m.match_count > 1 then '중복 매칭 - 자동 수정 안 함'
    when u.studio_id is not null then '반영 완료 - 쿠폰 유'
    else '확인 필요'
  end as result
from matches m
left join updated u on u.studio_id = m.studio_ids[1]
left join public.studios s on s.id = u.studio_id
order by m.listed_district, m.name;

commit;
