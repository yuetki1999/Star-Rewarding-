-- Confirm cancellation restored daily rewards; all fixture data rolls back.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE learner text:='__daily_restore'; token text:=repeat(md5(gen_random_uuid()::text),2);
 response jsonb; attempt text; choices jsonb; today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date;
BEGIN
 INSERT INTO public.spark_identities(id,profile) VALUES(learner,jsonb_build_object('id',learner,'role','student','zh','Fixture','en','Fixture'));
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES(learner,'Fixture','Fixture','7A','98',gen_random_uuid()::text,'mint',100);
 INSERT INTO public.spark_sessions VALUES(token,learner,now()+interval '1 hour');
 FOR round_no IN 1..3 LOOP
  response:=public.spark_api(token,'{"action":"study_start","exerciseId":"p5-simple-present"}');
  ASSERT NOT(response ? 'error'),'Fixture starts practice';
  attempt:=response->'studyAttempt'->>'id';
  SELECT jsonb_agg(jsonb_build_object('option',q->'answer','indicator',q->'indicator') ORDER BY ord) INTO choices
  FROM public.spark_study_attempts a CROSS JOIN LATERAL jsonb_array_elements(a.questions) WITH ORDINALITY items(q,ord) WHERE a.id=attempt;
  response:=public.spark_api(token,jsonb_build_object('action','study_submit','attemptId',attempt,'answers',choices));
  ASSERT NOT(response ? 'error'),'Fixture submits practice';
  IF round_no=1 THEN
   ASSERT response->'studyResult'->>'awardedPoints'='2','First daily completion earns two points';
   UPDATE public.spark_study_attempts SET learning_day=today-1 WHERE id=attempt;
  ELSIF round_no=2 THEN
   ASSERT response->'studyResult'->>'awardedPoints'='2','Yesterday reward does not block today reward';
  ELSE
   ASSERT response->'studyResult'->>'awardedPoints'='0','Same-day repetition remains capped at two';
  END IF;
 END LOOP;
 ASSERT (SELECT balance=104 FROM public.spark_students WHERE id=learner),'Daily rewards reconcile to balance';
 ASSERT public.spark_study_summary(learner)->>'dailyPoints'='2' AND public.spark_study_summary(learner)->>'dailyLimit'='10','Daily total retains ten-point limit';
 ASSERT NOT(public.spark_study_summary(learner) ? 'weekStart'),'No weekly rule remains';
END;
$$;
ROLLBACK;
SELECT 'Daily rule restored: previous-day rewards do not block today, same-day exercise cap is two, whole-garden cap is ten. All fixtures rolled back.' AS verification;
