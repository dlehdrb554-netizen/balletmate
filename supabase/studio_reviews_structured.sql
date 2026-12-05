-- Structured studio reviews: safe to run after studio_reviews.sql.
ALTER TABLE public.studio_reviews
  ADD COLUMN IF NOT EXISTS pros text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cons text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS age_group text,
  ADD COLUMN IF NOT EXISTS level text,
  ADD COLUMN IF NOT EXISTS weekdays smallint[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS time_band text,
  ADD COLUMN IF NOT EXISTS duration_minutes integer,
  ADD COLUMN IF NOT EXISTS hands_on_frequency text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_age_group_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_age_group_check
      CHECK (age_group IS NULL OR age_group IN ('유아','초등','청소년','성인'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_level_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_level_check
      CHECK (level IS NULL OR level IN ('입문','초급','중급','고급'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_weekdays_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_weekdays_check
      CHECK (array_position(weekdays, NULL) IS NULL AND weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_time_band_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_time_band_check
      CHECK (time_band IS NULL OR time_band IN ('오전','오후'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_duration_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_duration_check
      CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 20 AND 240);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='studio_reviews_hands_on_check') THEN
    ALTER TABLE public.studio_reviews ADD CONSTRAINT studio_reviews_hands_on_check
      CHECK (hands_on_frequency IS NULL OR hands_on_frequency IN ('자주 해요','가끔 해요','안 해요'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_studio_review_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text text;
BEGIN
  NEW.pros := coalesce(btrim(NEW.pros), '');
  NEW.cons := coalesce(btrim(NEW.cons), '');

  IF char_length(NEW.pros) > 500 OR char_length(NEW.cons) > 500 OR char_length(NEW.pros)+char_length(NEW.cons)>900 THEN
    RAISE EXCEPTION '좋았던 점과 아쉬웠던 점은 각각 500자 이내로 작성해 주세요.';
  END IF;

  IF NEW.pros <> '' OR NEW.cons <> '' THEN
    NEW.content := concat_ws(E'\n\n',
      CASE WHEN NEW.pros <> '' THEN '좋았던 점: ' || NEW.pros END,
      CASE WHEN NEW.cons <> '' THEN '아쉬웠던 점: ' || NEW.cons END
    );
  END IF;

  IF char_length(btrim(coalesce(NEW.content,''))) < 5 THEN
    RAISE EXCEPTION '리뷰 내용을 5자 이상 작성해 주세요.';
  END IF;

  v_text := concat_ws(' ', NEW.pros, NEW.cons, NEW.content);

  IF v_text ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
     OR v_text ~ '01[016789][ -]?[0-9]{3,4}[ -]?[0-9]{4}'
     OR v_text ~ '[0-9]{6}-?[1-4][0-9]{6}'
     OR v_text ~ '(^|[^0-9])([0-9]{2,4}[- ]?){2,4}[0-9]{2,4}([^0-9]|$)' THEN
    RAISE EXCEPTION '전화번호, 이메일, 계좌번호 등 개인정보는 리뷰에 작성할 수 없습니다.';
  END IF;

  IF v_text ~* '(^|[^가-힣])(시발|씨발|병신|개새끼|좆같|씹새|지랄|꺼져|죽어)([^가-힣]|$)' THEN
    RAISE EXCEPTION '욕설이나 비방 표현은 사용할 수 없습니다. 표현을 바꿔 작성해 주세요.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_studio_review_content() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS studio_reviews_10_content_safety ON public.studio_reviews;
CREATE TRIGGER studio_reviews_10_content_safety
BEFORE INSERT OR UPDATE ON public.studio_reviews
FOR EACH ROW EXECUTE FUNCTION public.validate_studio_review_content();

-- Existing reports already use soft hiding and admin-only resolution RPCs.
-- Keep the admin report payload useful for the new structured fields.
CREATE OR REPLACE FUNCTION public.admin_list_studio_review_reports()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_balletmate_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id',q.id,'review_id',q.review_id,'studio_id',r.studio_id,'studio_name',s.name,
      'reviewer_id',r.user_id,'review_content',r.content,'pros',r.pros,'cons',r.cons,
      'age_group',r.age_group,'level',r.level,'weekdays',r.weekdays,
      'time_band',r.time_band,'duration_minutes',r.duration_minutes,
      'hands_on_frequency',r.hands_on_frequency,'reason',q.reason,
      'details',q.details,'status',q.status,'created_at',q.created_at
    ) ORDER BY q.created_at DESC)
    FROM (SELECT * FROM public.studio_review_reports ORDER BY created_at DESC LIMIT 100) q
    JOIN public.studio_reviews r ON r.id=q.review_id
    LEFT JOIN public.studios s ON s.id=r.studio_id
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_studio_review_reports() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_studio_review_reports() TO authenticated;
