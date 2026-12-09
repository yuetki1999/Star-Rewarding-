-- End-to-end grading and reward checks use temporary identities and roll back.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
CREATE FUNCTION pg_temp.weekly_practice(p_session text,p_exercise text,p_correct integer) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE response jsonb; attempt text; choices jsonb;
BEGIN
 response:=public.spark_api(p_session,jsonb_build_object('action','study_start','exerciseId',p_exercise));
 ASSERT NOT(response ? 'error'),'Fixture can start practice';
 attempt:=response->'studyAttempt'->>'id';
 SELECT jsonb_agg(jsonb_build_object('option',CASE WHEN ord<=p_correct THEN (q->>'answer')::integer ELSE ((q->>'answer')::integer+1)%4 END,'indicator',q->'indicator') ORDER BY ord)
 INTO choices FROM public.spark_study_attempts a CROSS JOIN LATERAL jsonb_array_elements(a.questions) WITH ORDINALITY AS items(q,ord) WHERE a.id=attempt;
 response:=public.spark_api(p_session,jsonb_build_object('action','study_submit','attemptId',attempt,'answers',choices,'awardedPoints',999,'learningDay','2099-01-01','weekStart','2099-01-01'));
 ASSERT NOT(response ? 'error'),'Fixture can submit practice';
 RETURN response;
END;
$$;
DO $$
DECLARE
 learner text:='__weekly_learner'; quota text:='__weekly_quota'; legacy text:='__weekly_legacy';
 session_a text:=repeat(md5(gen_random_uuid()::text),2); session_b text:=repeat(md5(gen_random_uuid()::text),2); session_c text:=repeat(md5(gen_random_uuid()::text),2);
 response jsonb; summary jsonb; card jsonb; original_attempt text; ex text; attempt_id text; template public.spark_study_attempts%ROWTYPE;
 today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date; week_start date:=public.spark_study_week(now());
BEGIN
 ASSERT public.spark_study_week('2026-12-13 15:59:59+00')='2026-12-07'::date,'Sunday 23:59:59 HK remains in old week';
 ASSERT public.spark_study_week('2026-12-13 16:00:00+00')='2026-12-14'::date,'Monday midnight HK starts new week';
 INSERT INTO public.spark_identities(id,profile) SELECT id,jsonb_build_object('id',id,'role','student','zh','Fixture','en','Fixture') FROM unnest(ARRAY[learner,quota,legacy]) id;
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES
 (learner,'Fixture','Fixture','7A','96',gen_random_uuid()::text,'mint',100),
 (quota,'Fixture','Fixture','7A','97',gen_random_uuid()::text,'mint',100),
 (legacy,'Fixture','Fixture','7A','98',gen_random_uuid()::text,'mint',100);
 INSERT INTO public.spark_sessions VALUES(session_a,learner,now()+interval '1 hour'),(session_b,quota,now()+interval '1 hour'),(session_c,legacy,now()+interval '1 hour');
 response:=pg_temp.weekly_practice(session_a,'p5-simple-present',3);
 ASSERT response->'studyResult'->>'awardedPoints'='1','Initial 60 percent earns one point';
 response:=pg_temp.weekly_practice(session_a,'p5-simple-present',5);
 ASSERT response->'studyResult'->>'awardedPoints'='1','Perfect improvement adds only one remaining weekly point';
 response:=pg_temp.weekly_practice(session_a,'p5-simple-present',5);
 ASSERT response->'studyResult'->>'awardedPoints'='0','Repeated perfect score earns no duplicate weekly reward';
 UPDATE public.spark_study_attempts SET learning_day=week_start WHERE student_id=learner AND awarded_points>0;
 response:=pg_temp.weekly_practice(session_a,'p5-simple-present',5);
 ASSERT response->'studyResult'->>'awardedPoints'='0','Rewards earlier this week block another daily award';
 ASSERT response->'studyResult'->>'learningDay'=today::text,'Forged client dates cannot alter grading day';
 summary:=public.spark_study_summary(learner);
 SELECT value INTO card FROM jsonb_array_elements(summary->'exercises') WHERE value->>'id'='p5-simple-present';
 ASSERT card->>'weekPoints'='2','Directory shows weekly reward progress';
 ASSERT summary->>'weekStart'=week_start::text AND summary->>'exerciseWeeklyLimit'='2' AND summary->>'dailyLimit'='10','Directory publishes correct week and caps';
 ASSERT (summary->>'nextWeekResetAt')::timestamptz=((week_start+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),'Weekly reset is next Monday HK midnight';
 ASSERT (SELECT balance=102 FROM public.spark_students WHERE id=learner),'Unrewarded retries leave balance unchanged';
 UPDATE public.spark_study_attempts SET learning_day=week_start-1 WHERE student_id=learner AND awarded_points>0;
 response:=pg_temp.weekly_practice(session_a,'p5-simple-present',5);
 ASSERT response->'studyResult'->>'awardedPoints'='2','Previous-week rewards do not consume this week allowance';
 SELECT * INTO template FROM public.spark_study_attempts WHERE id=response->'studyResult'->>'id';
 response:=pg_temp.weekly_practice(session_a,'p5-present-continuous',0);
 ASSERT response->'studyResult'->>'awardedPoints'='0','Incorrect work does not consume reward allowance';
 response:=pg_temp.weekly_practice(session_a,'p5-present-continuous',3);
 ASSERT response->'studyResult'->>'awardedPoints'='1','Another exercise has an independent weekly allowance';
 response:=pg_temp.weekly_practice(session_a,'p5-present-continuous',5);
 ASSERT response->'studyResult'->>'awardedPoints'='1','Weekly improvement can reach two points';
 -- Historical awards from the previous daily policy are counted, never deducted.
 FOR i IN 1..3 LOOP
  attempt_id:=gen_random_uuid()::text;
  INSERT INTO public.spark_study_attempts(id,student_id,exercise_id,exercise_profile,questions,answers,correct,target_points,awarded_points,learning_day,submitted_at)
  VALUES(attempt_id,legacy,template.exercise_id,template.exercise_profile,template.questions,template.answers,template.correct,2,2,week_start,now());
  INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,actor) VALUES('study-'||attempt_id,legacy,2,'self_study',template.exercise_id,legacy);
  UPDATE public.spark_students SET balance=balance+2 WHERE id=legacy;
 END LOOP;
 response:=pg_temp.weekly_practice(session_c,'p5-simple-present',5);
 ASSERT response->'studyResult'->>'awardedPoints'='0' AND (SELECT balance=106 FROM public.spark_students WHERE id=legacy),'Legacy six points remain but no additional reward is granted';
 summary:=public.spark_study_summary(legacy);
 SELECT value INTO card FROM jsonb_array_elements(summary->'exercises') WHERE value->>'id'='p5-simple-present';
 ASSERT card->>'weekPoints'='2','Legacy over-limit progress displays as completed';
 FOREACH ex IN ARRAY ARRAY['p5-simple-present','p5-present-continuous','p5-simple-past','p5-future','p5-present-perfect'] LOOP
  response:=pg_temp.weekly_practice(session_b,ex,5);
  ASSERT response->'studyResult'->>'awardedPoints'='2','Separate student and exercises have independent weekly rewards';
 END LOOP;
 response:=pg_temp.weekly_practice(session_b,'p5-mixed-tenses',5);
 ASSERT response->'studyResult'->>'awardedPoints'='0','Combined daily allowance remains ten';
 original_attempt:=response->'studyResult'->>'id';
 response:=public.spark_api(session_b,jsonb_build_object('action','study_submit','attemptId',original_attempt,'answers',(SELECT answers FROM public.spark_study_attempts WHERE id=original_attempt)));
 ASSERT response->'studyResult'->>'awardedPoints'='0' AND (SELECT balance=110 FROM public.spark_students WHERE id=quota),'Submitted-attempt retry cannot issue a duplicate reward';
 UPDATE public.spark_study_attempts SET learning_day=today-1 WHERE student_id=quota AND exercise_id='p5-simple-present' AND awarded_points=2;
 response:=pg_temp.weekly_practice(session_b,'p5-mixed-tenses',5);
 ASSERT response->'studyResult'->>'awardedPoints'='2','Work done after daily cap can earn later if weekly allowance remains';
 ASSERT (SELECT sum(awarded_points)=10 FROM public.spark_study_attempts WHERE student_id=quota AND learning_day=today),'Daily cap remains ten across all exercises';
 ASSERT (SELECT sum(delta)=12 FROM public.spark_ledger WHERE student_id=quota AND category='self_study') AND (SELECT balance=112 FROM public.spark_students WHERE id=quota),'Awards reconcile to ledger and student balance';
 ASSERT NOT has_function_privilege('anon','public.spark_study_api(text,jsonb)','EXECUTE') AND NOT has_table_privilege('authenticated','public.spark_study_attempts','UPDATE'),'Client cannot edit award history or invoke private grading';
END;
$$;
ROLLBACK;
SELECT 'Weekly caps verified: Hong Kong Monday boundary, cross-day repetition, improvement, independent exercises/students, daily cap, next-week eligibility, historical awards, forged dates and idempotent submissions. All fixtures rolled back.' AS verification;
