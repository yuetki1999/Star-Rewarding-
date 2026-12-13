-- Pick up the most recently opened exercise even on another device.
ALTER TABLE public.spark_study_attempts ADD COLUMN last_opened_at timestamptz;
DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_study_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$  RETURN jsonb_build_object('studyAttempt',$f$,
 $f$  UPDATE public.spark_study_attempts SET last_opened_at=clock_timestamp() WHERE id=a.id AND student_id=p_student;
  RETURN jsonb_build_object('studyAttempt',$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Study attempt definition changed'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('public.spark_study_summary(text)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$'dailyLimit',10,$f$,$f$'dailyLimit',10,
 'resumeId',(SELECT a.exercise_id FROM public.spark_study_attempts a JOIN public.spark_study_exercises e ON e.id=a.exercise_id
   WHERE a.student_id=p_student AND a.submitted_at IS NULL AND e.active
    AND e.profile->>'level'=ANY(public.spark_study_levels(p_student))
    AND (e.profile->>'kind' IS DISTINCT FROM 'daily' OR a.exercise_profile#>>'{daily,day}'=(now() AT TIME ZONE 'Asia/Hong_Kong')::date::text)
   ORDER BY coalesce(a.last_opened_at,a.created_at) DESC,a.id LIMIT 1),$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Study summary definition changed'; END IF;
 EXECUTE updated;
END;
$install$;
