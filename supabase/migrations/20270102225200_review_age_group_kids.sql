-- 리뷰 연령 선택의 "유아"·"초등"을 "키즈"로 합친다. 예전 앱이 보내는 값은 계속 허용한다.
alter table public.studio_reviews drop constraint if exists studio_reviews_age_group_check,
  add constraint studio_reviews_age_group_check check (age_group is null or age_group in ('키즈','유아','초등','청소년','성인'));
