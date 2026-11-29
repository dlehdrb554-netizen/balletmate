-- Coupon availability import with user-confirmed academy aliases and district-safe matching.
-- Exact normalized target name is preferred. If absent, a unique name-containment
-- candidate in the same district may be used. Ambiguous rows are never updated.
-- This only sets coupon_available; it does not create coupon offer details.

begin;

with requested(requested_name, target_name, listed_district) as (
  values
    ('BNS발레 강남점', 'BNS발레 강남점', '강남구'),
    ('더블유발레', '더블유발레', '강남구'),
    ('발레슈', '발레슈', '강남구'),
    ('스완발레스튜디오', '스완발레스튜디오 선릉점', '강남구'),
    ('에이에스바디', '에이에스바디', '강남구'),
    ('에이치댄스센터', '에이치댄스센터', '강남구'),
    ('엘라인발레', '엘라인발레아카데미', '강남구'),
    ('엘발레 스튜디오 선릉점', '엘발레 스튜디오 선릉점', '강남구'),
    ('위드발레아카데미', '위드발레아카데미', '강남구'),
    ('플로펠로 발레핏 스튜디오', '플로펠로 발레핏 스튜디오', '강남구'),
    ('발레블리 아카데미', '발레블리 아카데미', '강서구'),
    ('비에이발레', '비에이발레학원', '강서구'),
    ('엘발레 스튜디오 마곡나루점', '엘발레 스튜디오 마곡나루점', '강서구'),
    ('라비드당스', '라비드당스발레학원', '관악구'),
    ('륀느발레학원', '륀느발레 당곡점', '관악구'),
    ('비너스발레', '비너스발레학원', '관악구'),
    ('발레미학', '발레미학', '광진구'),
    ('왕지로얄발레', '왕지로얄발레학원', '광진구'),
    ('라당스 신도림점', '라당스스튜디오', '구로구'),
    ('경희무용학원', '경희무용학원', '노원구'),
    ('발레앤코 노원점', '발레앤코', '노원구'),
    ('나리발레무용학원', '나리발레무용학원', '동작구'),
    ('라포즈발레아카데미', '라포즈발레아카데미', '동작구'),
    ('더시티발레', '더시티발레', '마포구'),
    ('발레숲', '발레숲', '마포구'),
    ('발레스테이션', '발레스테이션학원', '마포구'),
    ('발레썸', '발레썸', '마포구'),
    ('발레조아', '발레조아', '마포구'),
    ('윤발레 아카데미', '윤발레아카데미', '마포구'),
    ('지니발레아카데미', '지니발레아카데미', '마포구'),
    ('라미발레', '라미발레', '서대문구'),
    ('서울탄츠스테이션', '서울탄츠스테이션', '서대문구'),
    ('BNS발레 양재점', 'BNS발레 양재점', '서초구'),
    ('릴드당스', '릴드당스', '서초구'),
    ('발레앤코 강남서초점', '발레앤코', '서초구'),
    ('빌리바디핏', '빌리바디핏', '서초구'),
    ('엘발레 스튜디오 강남점', '엘발레 스튜디오 강남점', '서초구'),
    ('이지라인', '이지라인', '서초구'),
    ('지젤발레스튜디오', '지젤발레스튜디오', '서초구'),
    ('발레101', '발레101', '성동구'),
    ('뮤즈발레학원', '뮤즈발레', '성북구'),
    ('발레에폴망', '발레에폴망 보문점', '성북구'),
    ('발레홀릭', '발레홀릭', '성북구'),
    ('더로얄발레', '더로얄발레학원', '송파구'),
    ('발레포러스 잠실신천점', '발레포러스 잠실신천점', '송파구'),
    ('지스발레', '지스발레무용학원', '송파구'),
    ('목동 발레리나', '발레리나', '양천구'),
    ('더이화무용학원', '더이화무용학원', '영등포구'),
    ('르베무용학원', '르베무용학원', '영등포구'),
    ('발레드본', '발레드본', '영등포구'),
    ('세종키움발레학원', '세종키움발레학원', '영등포구'),
    ('SJ발레아카데미', 'SJ발레아카데미', '용산구'),
    ('마임발레학원', '마임발레학원', '종로구'),
    ('발레웨스트', '발레웨스트학원', '종로구'),
    ('한양발레 서대문점', '한양발레 서대문점', '종로구')
),
normalized as (
  select
    r.*,
    regexp_replace(lower(r.target_name), '[[:space:][:punct:]]', '', 'g') as target_norm,
    regexp_replace(lower(r.listed_district), '[[:space:][:punct:]]', '', 'g') as district_norm
  from requested r
),
district_candidates as (
  select
    n.requested_name,
    n.target_name,
    n.listed_district,
    s.id,
    s.name,
    s.district,
    regexp_replace(lower(s.name), '[[:space:][:punct:]]', '', 'g') as db_name_norm,
    n.target_norm
  from normalized n
  join public.studios s
    on s.is_active = true
   and regexp_replace(lower(coalesce(s.district, '')), '[[:space:][:punct:]]', '', 'g')
       = regexp_replace(lower('서울시 ' || n.listed_district), '[[:space:][:punct:]]', '', 'g')
),
exact_candidates as (
  select * from district_candidates
  where db_name_norm = target_norm
),
fallback_candidates as (
  select c.*
  from district_candidates c
  where not exists (
    select 1 from exact_candidates e
    where e.requested_name = c.requested_name
      and e.listed_district = c.listed_district
  )
    and (
      strpos(c.db_name_norm, c.target_norm) > 0
      or strpos(c.target_norm, c.db_name_norm) > 0
    )
),
selected_candidates as (
  select * from exact_candidates
  union all
  select * from fallback_candidates
),
matches as (
  select
    r.requested_name,
    r.target_name,
    r.listed_district,
    coalesce(array_agg(c.id order by c.id) filter (where c.id is not null), array[]::uuid[]) as studio_ids,
    count(c.id)::integer as match_count
  from requested r
  left join selected_candidates c
    on c.requested_name = r.requested_name
   and c.listed_district = r.listed_district
  group by r.requested_name, r.target_name, r.listed_district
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
  m.requested_name,
  m.target_name,
  m.listed_district,
  m.match_count,
  s.name as db_name,
  s.district as db_district,
  case
    when m.match_count = 0 then '미매칭 - 대상 학원 확인 필요'
    when m.match_count > 1 then '중복 매칭 - 자동 수정 안 함'
    when u.studio_id is not null then '반영 완료 - 쿠폰 유'
    else '확인 필요'
  end as result
from matches m
left join updated u on u.studio_id = m.studio_ids[1]
left join public.studios s on s.id = u.studio_id
order by m.listed_district, m.requested_name;

commit;
