-- Student overview: activity is counted by Hong Kong date. Wishlist and
-- companion settings are private. A companion never debits a student's balance.
CREATE TABLE public.spark_wishes (
 student_id text NOT NULL REFERENCES public.spark_students(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('gift','outfit','pet')), item_id text NOT NULL,
 selected_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(student_id,kind,item_id)
);
CREATE TABLE public.spark_companions (
 student_id text PRIMARY KEY REFERENCES public.spark_students(id) ON DELETE CASCADE,
 current_pet text NOT NULL DEFAULT 'chick', pets text[] NOT NULL DEFAULT ARRAY['chick']
);
CREATE TABLE public.spark_review_days (
 student_id text NOT NULL REFERENCES public.spark_students(id) ON DELETE CASCADE,
 day date NOT NULL, completed integer NOT NULL DEFAULT 0,
 PRIMARY KEY(student_id,day)
);
ALTER TABLE public.spark_wishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_companions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_review_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_wishes,public.spark_companions,public.spark_review_days FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.spark_wishes,public.spark_companions,public.spark_review_days TO service_role;

CREATE FUNCTION public.spark_review_activity() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 INSERT INTO public.spark_review_days(student_id,day,completed) VALUES(NEW.student_id,(NEW.last_review->>'day')::date,1)
 ON CONFLICT(student_id,day) DO UPDATE SET completed=spark_review_days.completed+1;
 RETURN NEW;
END;
$$;
CREATE TRIGGER spark_record_review_activity AFTER UPDATE OF last_review ON public.spark_mistakes
 FOR EACH ROW WHEN (NEW.last_review IS NOT NULL AND NEW.last_review IS DISTINCT FROM OLD.last_review)
 EXECUTE FUNCTION public.spark_review_activity();

CREATE FUNCTION public.spark_pet_goals() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT '{"chick":0,"bunny":20,"fox":40,"panda":60}'::jsonb;
$$;

CREATE FUNCTION public.spark_save_goal(student text,body jsonb) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE k text:=body->>'kind'; item text:=body->>'itemId'; available integer;
BEGIN
 SELECT balance INTO available FROM public.spark_students WHERE id=student FOR UPDATE;
 IF available IS NULL OR item IS NULL THEN RETURN false; END IF;
 IF body->>'action'='pet_select' THEN
   IF NOT(public.spark_pet_goals() ? item) THEN RETURN false; END IF;
   IF available < (public.spark_pet_goals()->>item)::int AND item<>'chick'
     AND NOT EXISTS(SELECT FROM public.spark_companions WHERE student_id=student AND item=ANY(pets)) THEN RETURN false; END IF;
   INSERT INTO public.spark_companions(student_id,current_pet,pets)
     VALUES(student,item,CASE WHEN item='chick' THEN ARRAY['chick'] ELSE ARRAY['chick',item] END)
   ON CONFLICT(student_id) DO UPDATE SET current_pet=item,
     pets=CASE WHEN item=ANY(spark_companions.pets) THEN spark_companions.pets ELSE array_append(spark_companions.pets,item) END;
   DELETE FROM public.spark_wishes WHERE student_id=student AND kind='pet' AND item_id=item;
   RETURN true;
 END IF;
 IF body->'save'='false'::jsonb THEN
   DELETE FROM public.spark_wishes WHERE student_id=student AND kind=k AND item_id=item;
   RETURN true;
 END IF;
 IF body->'save' IS DISTINCT FROM 'true'::jsonb OR NOT coalesce(
    (k='gift' AND EXISTS(SELECT FROM public.spark_gifts WHERE id=item AND active)) OR
    (k='outfit' AND EXISTS(SELECT FROM public.spark_outfits WHERE id=item AND cost>0)
      AND NOT EXISTS(SELECT FROM public.spark_avatar_items WHERE student_id=student AND outfit_id=item)) OR
    (k='pet' AND public.spark_pet_goals() ? item AND item<>'chick'
      AND NOT EXISTS(SELECT FROM public.spark_companions WHERE student_id=student AND item=ANY(pets))),false)
 THEN RETURN false; END IF;
 INSERT INTO public.spark_wishes(student_id,kind,item_id) VALUES(student,k,item)
 ON CONFLICT(student_id,kind,item_id) DO UPDATE SET selected_at=clock_timestamp();
 RETURN true;
END;
$$;

CREATE FUNCTION public.spark_learning_home(student text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 WITH dates AS (
   SELECT (now() AT TIME ZONE 'Asia/Hong_Kong')::date AS today,
    date_trunc('week',now() AT TIME ZONE 'Asia/Hong_Kong')::date AS monday
 ), attempts AS MATERIALIZED (
   SELECT DISTINCT ON (a.learning_day,a.exercise_id) a.learning_day AS day, a.correct,
     jsonb_array_length(a.questions) AS total, a.exercise_profile->>'format' AS fmt,
     public.spark_daily_skill(a.exercise_id,a.exercise_profile) AS topic
   FROM public.spark_study_attempts a WHERE a.student_id=student AND a.submitted_at IS NOT NULL
   ORDER BY a.learning_day,a.exercise_id,a.submitted_at,a.id
 ), days AS (
   SELECT day FROM attempts
   UNION SELECT day FROM public.spark_review_days WHERE student_id=student
   UNION SELECT (completed_at AT TIME ZONE 'Asia/Hong_Kong')::date FROM public.spark_verb_runs
     WHERE student_id=student AND status='completed' AND completed_at IS NOT NULL
 ), samples AS (
   SELECT a.*,s.skill FROM attempts a CROSS JOIN dates d CROSS JOIN LATERAL (
     SELECT CASE WHEN topic IN ('animals','ordinals','events','food','cooking') THEN 'vocabulary' ELSE 'grammar' END skill
     UNION ALL SELECT 'listening' WHERE a.fmt IN ('listen','listen-choose')
     UNION ALL SELECT 'spelling' WHERE a.fmt IN ('spell','calendar-spell','listen')
   ) s WHERE a.day BETWEEN d.today-27 AND d.today AND a.topic IS NOT NULL
 ), stats AS (
   SELECT skill,sum(total) AS n,sum(correct) AS correct,
     round(100.0*sum(correct)/nullif(sum(total),0)) AS score,
     round(100.0*sum(correct) FILTER(WHERE day>=d.monday)/nullif(sum(total) FILTER(WHERE day>=d.monday),0)) AS current_week,
     round(100.0*sum(correct) FILTER(WHERE day>=d.monday-7 AND day<d.monday)/
       nullif(sum(total) FILTER(WHERE day>=d.monday-7 AND day<d.monday),0)) AS prior_week
   FROM samples CROSS JOIN dates d GROUP BY skill
 )
 SELECT jsonb_build_object(
  'skills',coalesce((SELECT jsonb_object_agg(skill,jsonb_build_object('total',n,'correct',correct,'score',score,
       'thisWeek',current_week,'lastWeek',prior_week)) FROM stats),'{}'::jsonb),
  'weekDays',(SELECT count(*) FROM days WHERE day BETWEEN d.monday AND d.today),
  'days',(SELECT count(*) FROM days),
  'perfect',(SELECT count(*) FROM attempts WHERE correct=total),
  'completed',(SELECT count(*) FROM attempts),
  'correct',coalesce((SELECT sum(correct) FROM attempts),0),
  'listened',(SELECT count(*) FROM attempts WHERE fmt IN ('listen','listen-choose')),
  'reviewed',coalesce((SELECT completed FROM public.spark_review_days WHERE student_id=student AND day=d.today),0),
  'wishes',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'id',item_id) ORDER BY selected_at DESC)
   FROM public.spark_wishes WHERE student_id=student),'[]'::jsonb),
  'pet',coalesce((SELECT current_pet FROM public.spark_companions WHERE student_id=student),'chick'),
  'ownedPets',coalesce((SELECT pets FROM public.spark_companions WHERE student_id=student),ARRAY['chick']),
  'petGoals',public.spark_pet_goals()) FROM dates d;
$$;

REVOKE ALL ON FUNCTION public.spark_review_activity(),public.spark_pet_goals(),public.spark_save_goal(text,jsonb),public.spark_learning_home(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_review_activity(),public.spark_pet_goals(),public.spark_save_goal(text,jsonb),public.spark_learning_home(text) TO service_role;

DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$ IF action IN ('mistakes_list','mistake_review','verb_miss') THEN$f$,
 $f$ IF action IN ('wishlist_set','pet_select') THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF NOT public.spark_save_goal(actor_id,p_body) THEN RETURN jsonb_build_object('error','INVALID_GOAL','__http',400); END IF;
  action:='read';
 END IF;
 IF action IN ('mistakes_list','mistake_review','verb_miss') THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Gateway changed'; END IF;
 ddl:=updated;
 updated:=replace(ddl,$f$'selfStudy',CASE WHEN teacher THEN null ELSE public.spark_study_summary(actor_id) END,$f$,
 $f$'selfStudy',CASE WHEN teacher THEN null ELSE public.spark_study_summary(actor_id) END,
 'learningHome',CASE WHEN teacher THEN null ELSE public.spark_learning_home(actor_id) END,$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Dashboard changed'; END IF;
 updated:=replace(updated,$f$INSERT INTO public.spark_avatar_items(student_id,outfit_id,purchase_id,cost_paid)$f$,
  $f$DELETE FROM public.spark_wishes WHERE student_id=actor_id AND kind='outfit' AND item_id=outfit.id;
    INSERT INTO public.spark_avatar_items(student_id,outfit_id,purchase_id,cost_paid)$f$);
 updated:=replace(updated,$f$UPDATE public.spark_gifts SET stock=stock-1$f$,
  $f$DELETE FROM public.spark_wishes WHERE student_id=actor_id AND kind='gift' AND item_id=gift.id;
   UPDATE public.spark_gifts SET stock=stock-1$f$);
 EXECUTE updated;
END;
$install$;
