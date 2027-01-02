-- 비로그인 사용자도 숨김이 아닌 리뷰는 읽을 수 있게 한다(쓰기는 불가).
-- 기존 규칙은 is_balletmate_admin()을 함께 실행해 anon에게 401이 났다.
alter policy "Public can read visible studio reviews" on public.studio_reviews to authenticated;
drop policy if exists "Anon can read visible studio reviews" on public.studio_reviews;
create policy "Anon can read visible studio reviews" on public.studio_reviews for select to anon using (is_hidden = false);
