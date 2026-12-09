CREATE OR REPLACE FUNCTION public.spark_study_summary(p_student text) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'day',(now() AT TIME ZONE 'Asia/Hong_Kong')::date,
  'nextResetAt',(((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'allowedLevels',to_jsonb(public.spark_study_levels(p_student)),
  'dailyLimit',10,
  'dailyPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
  'exercises',coalesce((SELECT jsonb_agg(e.profile||jsonb_build_object(
    'id',e.id,'questionCount',coalesce((e.profile->>'questionCount')::integer,jsonb_array_length(e.questions)),
    'todayPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=e.id AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
    'todayBest', (SELECT max(correct*100/jsonb_array_length(questions)) FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=e.id AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date)
  ) ORDER BY e.sort_order) FROM public.spark_study_exercises e WHERE e.active AND (e.profile->>'level')=ANY(public.spark_study_levels(p_student))),'[]'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(r ORDER BY "submittedAt" DESC,id DESC) FROM (
    SELECT id,exercise_id AS "exerciseId",exercise_profile->>'zh' AS zh,exercise_profile->>'en' AS en,exercise_profile->>'level' AS level,correct,jsonb_array_length(questions) AS total,
      awarded_points AS "awardedPoints",target_points AS "targetPoints",submitted_at AS "submittedAt",learning_day AS "learningDay"
    FROM public.spark_study_attempts WHERE student_id=p_student AND submitted_at IS NOT NULL ORDER BY submitted_at DESC,id DESC LIMIT 12
  ) r),'[]'::jsonb)
 );
$$;

-- User cancelled the weekly rule. Restore the daily allowance without changing points.
DO $migration$
DECLARE source text:=pg_get_functiondef('public.spark_study_api(text,jsonb)'::regprocedure);
 old_award text:=$anchor$SELECT coalesce(sum(awarded_points),0) INTO previous FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=a.exercise_id AND learning_day BETWEEN public.spark_study_week(now()) AND today;$anchor$;
BEGIN
 IF strpos(source,old_award)=0 THEN RAISE EXCEPTION 'Unexpected study reward definition'; END IF;
 EXECUTE replace(source,old_award,$anchor$SELECT coalesce(sum(awarded_points),0) INTO previous FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=a.exercise_id AND learning_day=today;$anchor$);
END;
$migration$;
DROP FUNCTION public.spark_study_week(timestamptz);
REVOKE ALL ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) TO service_role;
