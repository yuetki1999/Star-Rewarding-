-- Teacher-only analysis of permanent submitted snapshots. No points or attempts are changed.
CREATE OR REPLACE FUNCTION public.spark_analysis_question(p_profile jsonb,p_question jsonb,p_answer jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE is_text boolean:=coalesce(p_profile->>'family' IN ('vocabulary','grammar'),false);
 expected text; given text; indicator text; picked_indicator text; normalized text; expected_normalized text;
 right_answer boolean:=false; verb_right boolean; time_right boolean; prompt text;
BEGIN
 IF is_text THEN
  expected:=p_question->>'answerText'; given:=p_answer->>'text';
  normalized:=regexp_replace(replace(replace(lower(btrim(coalesce(given,''))),'’',''''),'‘',''''),'\s+',' ','g');
  expected_normalized:=regexp_replace(replace(replace(lower(btrim(coalesce(expected,''))),'’',''''),'‘',''''),'\s+',' ','g');
  IF expected IS NOT NULL AND given IS NOT NULL THEN
   IF p_profile->>'unitId'='healthy-grammar' THEN
    right_answer:=public.spark_should_normalize(given)=public.spark_should_normalize(expected)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(p_question->'acceptedAnswers','[]'::jsonb)) v WHERE public.spark_should_normalize(v)=public.spark_should_normalize(given));
   ELSE
    right_answer:=normalized=expected_normalized OR replace(normalized,'-',' ')=replace(expected_normalized,'-',' ')
     OR coalesce((p_question->'acceptedAnswers') ? normalized,false) OR coalesce((p_question->'acceptedAnswers') ? replace(normalized,'-',' '),false);
   END IF;
  END IF;
  prompt:=coalesce(p_question->>'prompt',p_question->>'transcript','');
 ELSE
  expected:=p_question->'options'->>(p_question->>'answer')::integer;
  given:=p_question->'options'->>(p_answer->>'option')::integer;
  indicator:=p_question->'parts'->>(p_question->>'indicator')::integer;
  picked_indicator:=p_question->'parts'->>(p_answer->>'indicator')::integer;
  verb_right:=coalesce(p_answer->'option'=p_question->'answer',false);
  time_right:=coalesce(p_answer->'indicator'=p_question->'indicator',false);
  right_answer:=verb_right AND time_right;
  SELECT string_agg(v,' ' ORDER BY n) INTO prompt FROM jsonb_array_elements_text(p_question->'parts') WITH ORDINALITY t(v,n);
 END IF;
 RETURN jsonb_build_object('correct',right_answer,'verbCorrect',verb_right,'timeCorrect',time_right,
  'prompt',prompt,'expected',expected,'given',given,'indicator',indicator,'givenIndicator',picked_indicator,
  'skill',coalesce(p_profile->>'format','tense'),'photo',p_question->'photo',
  'explanationZh',p_question->>'explanationZh','explanationEn',p_question->>'explanationEn');
END;
$$;
REVOKE ALL ON FUNCTION public.spark_analysis_question(jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_analysis_question(jsonb,jsonb,jsonb) TO service_role;

CREATE INDEX IF NOT EXISTS spark_study_analysis_date ON public.spark_study_attempts(submitted_at,student_id,exercise_id) WHERE submitted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS spark_study_analysis_student ON public.spark_study_attempts(student_id,exercise_id,submitted_at DESC,id DESC) WHERE submitted_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.spark_teacher_analytics(p_actor text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE from_day date; to_day date; result jsonb;
 class_filter text:=coalesce(p_body->>'classId',''); student_filter text:=coalesce(p_body->>'studentId','');
 unit_filter text:=coalesce(p_body->>'unit',''); mode_filter text:=coalesce(p_body->>'mode','latest');
BEGIN
 IF p_actor IS DISTINCT FROM 'teacher-01' OR NOT EXISTS(SELECT 1 FROM public.spark_identities WHERE id=p_actor AND profile->>'role'='teacher')
  THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
 IF mode_filter NOT IN ('latest','all') OR length(class_filter)>80 OR length(student_filter)>100 OR length(unit_filter)>100
  THEN RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400); END IF;
 BEGIN
  IF coalesce(p_body->>'from','')<>'' THEN
   IF p_body->>'from' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE invalid_datetime_format; END IF;
   from_day:=(p_body->>'from')::date;
  END IF;
  IF coalesce(p_body->>'to','')<>'' THEN
   IF p_body->>'to' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE invalid_datetime_format; END IF;
   to_day:=(p_body->>'to')::date;
  END IF;
 EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
  RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400);
 END;
 IF from_day>to_day THEN RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400); END IF;
 WITH cohort AS MATERIALIZED (
  SELECT id,zh,en,class,no FROM public.spark_students
  WHERE ((class_filter='' AND class<>'7A') OR class=class_filter) AND (student_filter='' OR id=student_filter)
 ), base AS MATERIALIZED (
  SELECT a.id,a.student_id,a.exercise_id,a.exercise_profile,a.correct,jsonb_array_length(a.questions) AS total,a.awarded_points,a.submitted_at,
   row_number() OVER(PARTITION BY a.student_id,a.exercise_id ORDER BY a.submitted_at DESC,a.id DESC) AS last_rank,
   row_number() OVER(PARTITION BY a.student_id,a.exercise_id ORDER BY a.submitted_at,a.id) AS first_rank,
   count(*) OVER(PARTITION BY a.student_id,a.exercise_id) AS pair_count
  FROM public.spark_study_attempts a JOIN cohort c ON c.id=a.student_id
  WHERE a.submitted_at IS NOT NULL
   AND (from_day IS NULL OR a.submitted_at >= (from_day::timestamp AT TIME ZONE 'Asia/Hong_Kong'))
   AND (to_day IS NULL OR a.submitted_at < ((to_day+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'))
   AND (unit_filter='' OR unit_filter=concat_ws(':',a.exercise_profile->>'level',coalesce(a.exercise_profile->>'unitId',CASE WHEN a.exercise_profile->>'family'='grammar' THEN a.exercise_profile->>'format' ELSE 'tenses' END)))
 ), selected AS MATERIALIZED (
  SELECT * FROM base WHERE mode_filter='all' OR last_rank=1
 ), progression AS MATERIALIZED (
  SELECT f.student_id,f.exercise_id,f.correct AS first_correct,f.total AS first_total,l.correct AS last_correct,l.total AS last_total
  FROM base f JOIN base l ON f.student_id=l.student_id AND f.exercise_id=l.exercise_id AND l.last_rank=1
  WHERE f.first_rank=1 AND f.pair_count>1
 ), student_stats AS (
  SELECT c.*,count(a.id) AS analysed_attempts,coalesce(sum(a.correct),0) AS correct,coalesce(sum(a.total),0) AS total,
   round(100.0*sum(a.correct)/nullif(sum(a.total),0),1) AS accuracy,max(a.submitted_at) AS last_submitted
  FROM cohort c LEFT JOIN selected a ON a.student_id=c.id GROUP BY c.id,c.zh,c.en,c.class,c.no
 ), exercise_stats AS (
  SELECT exercise_id AS id,exercise_profile->>'zh' AS zh,exercise_profile->>'en' AS en,exercise_profile->>'level' AS level,
   exercise_profile->>'unitId' AS unit,exercise_profile->>'format' AS format,exercise_profile->>'kind' AS kind,
   count(*) AS attempts,count(DISTINCT student_id) AS learners,sum(correct) AS correct,sum(total) AS total,
   round(100.0*sum(correct)/nullif(sum(total),0),1) AS accuracy
  FROM selected GROUP BY exercise_id,exercise_profile->>'zh',exercise_profile->>'en',exercise_profile->>'level',exercise_profile->>'unitId',exercise_profile->>'format',exercise_profile->>'kind'
 ), flat AS MATERIALIZED (
  SELECT s.id AS attempt_id,s.student_id,s.exercise_id,s.exercise_profile,s.submitted_at,
   public.spark_analysis_question(s.exercise_profile,q.value,a.answers->(q.ordinality::integer-1)) AS detail
  FROM selected s JOIN public.spark_study_attempts a ON a.id=s.id CROSS JOIN LATERAL jsonb_array_elements(a.questions) WITH ORDINALITY q
 ), skill_rows AS (
  SELECT exercise_profile->>'level' AS level,detail->>'skill' AS skill,(detail->>'correct')::boolean AS correct FROM flat WHERE detail->>'skill'<>'tense'
  UNION ALL SELECT exercise_profile->>'level','verbs',(detail->>'verbCorrect')::boolean FROM flat WHERE detail->>'skill'='tense'
  UNION ALL SELECT exercise_profile->>'level','time-indicators',(detail->>'timeCorrect')::boolean FROM flat WHERE detail->>'skill'='tense'
 ), skill_stats AS (
  SELECT level,skill,count(*) AS total,count(*) FILTER(WHERE correct) AS correct,
   round(100.0*count(*) FILTER(WHERE correct)/nullif(count(*),0),1) AS accuracy FROM skill_rows GROUP BY level,skill
 ), keyed AS MATERIALIZED (
  SELECT f.*,md5(concat_ws('|',exercise_id,detail->>'prompt',detail->>'expected',detail->>'indicator')) AS question_key FROM flat f
 ), issues AS (
  SELECT k.question_key AS id,k.exercise_id AS "exerciseId",k.exercise_profile->>'zh' AS zh,k.exercise_profile->>'en' AS en,k.exercise_profile->>'level' AS level,
   k.exercise_profile->>'unitId' AS unit,k.exercise_profile->>'format' AS format,
   (array_agg(k.detail ORDER BY k.submitted_at DESC,k.attempt_id DESC))[1] AS question,
   count(*) AS total,count(*) FILTER(WHERE NOT (k.detail->>'correct')::boolean) AS wrong,
   count(DISTINCT k.student_id) FILTER(WHERE NOT (k.detail->>'correct')::boolean) AS "affectedStudents",
   count(*) FILTER(WHERE k.detail->>'verbCorrect'='false') AS "verbErrors",
   count(*) FILTER(WHERE k.detail->>'timeCorrect'='false') AS "timeErrors",
   to_jsonb((array_agg(jsonb_build_object('studentId',c.id,'zh',c.zh,'en',c.en,'given',k.detail->>'given','givenIndicator',k.detail->>'givenIndicator') ORDER BY k.submitted_at DESC,k.attempt_id DESC) FILTER(WHERE NOT(k.detail->>'correct')::boolean))[1:3]) AS examples
  FROM keyed k JOIN cohort c ON c.id=k.student_id
  GROUP BY k.question_key,k.exercise_id,k.exercise_profile->>'zh',k.exercise_profile->>'en',k.exercise_profile->>'level',k.exercise_profile->>'unitId',k.exercise_profile->>'format'
  HAVING count(*) FILTER(WHERE NOT(k.detail->>'correct')::boolean)>0
 )
 SELECT jsonb_build_object(
  'generatedAt',now(),'filters',jsonb_build_object('from',from_day,'to',to_day,'classId',class_filter,'studentId',student_filter,'unit',unit_filter,'mode',mode_filter),
  'summary',jsonb_build_object('rawAttempts',(SELECT count(*) FROM base),'analysedAttempts',(SELECT count(*) FROM selected),
   'correct',(SELECT coalesce(sum(correct),0) FROM selected),'total',(SELECT coalesce(sum(total),0) FROM selected),
   'accuracy',(SELECT round(100.0*sum(correct)/nullif(sum(total),0),1) FROM selected),
   'activeStudents',(SELECT count(DISTINCT student_id) FROM selected),'students',(SELECT count(*) FROM cohort),
   'zeroPointAttempts',(SELECT count(*) FROM base WHERE awarded_points=0),
   'repeatedExercises',(SELECT count(*) FROM progression),
   'firstAccuracy',(SELECT round(100.0*sum(first_correct)/nullif(sum(first_total),0),1) FROM progression),
   'latestAccuracy',(SELECT round(100.0*sum(last_correct)/nullif(sum(last_total),0),1) FROM progression)),
  'students',coalesce((SELECT jsonb_agg(to_jsonb(s)||jsonb_build_object('attempts',(SELECT count(*) FROM base b WHERE b.student_id=s.id),
    'firstAccuracy',(SELECT round(100.0*sum(first_correct)/nullif(sum(first_total),0),1) FROM progression p WHERE p.student_id=s.id),
    'latestAccuracy',(SELECT round(100.0*sum(last_correct)/nullif(sum(last_total),0),1) FROM progression p WHERE p.student_id=s.id)) ORDER BY s.class,s.no,s.id) FROM student_stats s),'[]'::jsonb),
  'exercises',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.level,e.accuracy,e.id) FROM exercise_stats e),'[]'::jsonb),
  'skills',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.level,s.accuracy,s.skill) FROM skill_stats s),'[]'::jsonb),
  'issues',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.wrong DESC,i."affectedStudents" DESC,i.id) FROM (SELECT * FROM issues ORDER BY wrong DESC,"affectedStudents" DESC,id LIMIT 30) i),'[]'::jsonb),
  'issueCount',(SELECT count(*) FROM issues),
  'recent',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."submittedAt" DESC,r.id DESC) FROM (
    SELECT b.id,b.student_id AS "studentId",c.zh AS "studentZh",c.en AS "studentEn",c.class,c.no,b.exercise_profile->>'zh' AS zh,b.exercise_profile->>'en' AS en,b.exercise_profile->>'level' AS level,b.correct,b.total,
    round(100.0*b.correct/nullif(b.total,0),1) AS accuracy,b.awarded_points AS "awardedPoints",b.submitted_at AS "submittedAt"
    FROM base b JOIN cohort c ON c.id=b.student_id ORDER BY b.submitted_at DESC,b.id DESC LIMIT 20) r),'[]'::jsonb),
  'units',coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY u.id) FROM (
    SELECT DISTINCT concat_ws(':',profile->>'level',coalesce(profile->>'unitId',CASE WHEN profile->>'family'='grammar' THEN profile->>'format' ELSE 'tenses' END)) AS id FROM public.spark_study_exercises) u),'[]'::jsonb)
 ) INTO result;
 RETURN jsonb_build_object('studyAnalytics',result);
END;
$$;
REVOKE ALL ON FUNCTION public.spark_teacher_analytics(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_teacher_analytics(text,jsonb) TO service_role;
