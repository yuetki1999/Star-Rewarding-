BEGIN;
SELECT pg_advisory_xact_lock(8301130);
-- The new catalogue stays hidden until the matching browser client is deployed.
UPDATE public.spark_study_exercises SET active=true WHERE profile->>'unitId'='healthy-grammar';
DO $$
DECLARE learner text:=repeat(md5(gen_random_uuid()::text),2); other_session text:=repeat(md5(gen_random_uuid()::text),2);
 result jsonb; resumed jsonb; aid text; answers jsonb; snapshot jsonb; mode text; n integer; phrase text;
BEGIN
 INSERT INTO public.spark_identities VALUES('__should_fixture','{"id":"__should_fixture","role":"student","zh":"Test","en":"Test"}');
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color) VALUES('__should_fixture','Test','Test','5A','99',gen_random_uuid()::text,'mint');
 INSERT INTO public.spark_sessions VALUES(learner,'__should_fixture',now()+interval '5 minutes');
 INSERT INTO public.spark_sessions VALUES(other_session,'student-01',now()+interval '5 minutes');
 ASSERT public.spark_should_normalize('  NO, you SHOULD NOT eat too many sweets!  ')='no you shouldn''t eat too many sweets','Normalize punctuation, case and should not';
 ASSERT public.spark_should_normalize('You shouldn’t eat too quickly.')='you shouldn''t eat too quickly','Curly apostrophe';
 ASSERT NOT has_function_privilege('anon','public.spark_should_normalize(text)','EXECUTE'),'Helper remains private';
 FOREACH mode IN ARRAY ARRAY['choice','verbs','conversation'] LOOP
  FOR n IN SELECT unnest(ARRAY[5,6,9,10]) LOOP
   result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p5-bk5a-ch6-should-'||mode));aid:=result->'studyAttempt'->>'id';snapshot:=result->'studyAttempt';
   ASSERT jsonb_array_length(snapshot->'questions')=10,'Ten questions';
   ASSERT (SELECT count(DISTINCT q->>'scene')=10 FROM jsonb_array_elements(snapshot->'questions') q),'All ten picture scenes';
   ASSERT NOT EXISTS(SELECT FROM jsonb_array_elements(snapshot->'questions') q WHERE q ?| ARRAY['answerText','acceptedAnswers','explanationZh','explanationEn']),'Keys hidden before submission';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p5-bk5a-ch6-should-'||mode));
   ASSERT resumed->'studyAttempt'=snapshot,'Pending question order is stable';
   result:=public.spark_api(other_session,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
   ASSERT result->>'error'='INVALID_ATTEMPT','Other students cannot submit';
   result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
   ASSERT result->>'error'='INCOMPLETE_EXERCISE','Incomplete rejected';
   SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN ord<=n THEN replace(upper(q->>'answerText'),'SHOULDN''T','SHOULD NOT') ELSE 'wrong' END) ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
   result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers,'score',100,'studentId','student-01'));
   ASSERT (result->'studyResult'->>'correct')::integer=n,'Server computes score';
   ASSERT (result->'studyResult'->>'targetPoints')::integer=CASE WHEN n=10 THEN 2 WHEN n>=6 THEN 1 ELSE 0 END,'5/6/9/10 thresholds';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
   ASSERT resumed->'studyResult'=result->'studyResult','Idempotent retry';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',jsonb_set(answers,'{0,text}','"different"')));
   ASSERT resumed->>'error'='REQUEST_CONFLICT','Cannot replace submitted answers';
  END LOOP;
 END LOOP;
 ASSERT (SELECT balance=6 FROM public.spark_students WHERE id='__should_fixture'),'Three units top up only to two each';
 FOREACH phrase IN ARRAY ARRAY['should eats','should to eat','should eating','should ate','should'] LOOP
  result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-should-verbs"}');aid:=result->'studyAttempt'->>'id';
  SELECT jsonb_agg(jsonb_build_object('text',phrase)) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) q WHERE a.id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
  ASSERT result->'studyResult'->>'correct'='0','Reject missing/non-base verbs';
 END LOOP;
 FOR n IN 0..1 LOOP
  result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-should-conversation"}');aid:=result->'studyAttempt'->>'id';
  SELECT jsonb_agg(jsonb_build_object('text',q->'acceptedAnswers'->>n) ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
  ASSERT result->'studyResult'->>'correct'='10','Accept full and short conversational replies';
 END LOOP;
 result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-should-conversation"}');aid:=result->'studyAttempt'->>'id';
 SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN q->>'answerText' LIKE '%shouldn''t%' THEN 'Yes, you should.' ELSE 'No, you shouldn''t.' END) ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->'studyResult'->>'correct'='0','Wrong polarity in short replies rejected';
 FOREACH mode IN ARRAY ARRAY['p5-simple-present','p5-future','p5-simple-past'] LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId',mode));aid:=result->'studyAttempt'->>'id';
  SELECT jsonb_agg(jsonb_build_object('option',q->'answer','indicator',q->'indicator') ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
  ASSERT result->'studyResult'->>'awardedPoints'=CASE WHEN mode='p5-simple-past' THEN '0' ELSE '2' END,'All gardens share daily cap';
 END LOOP;
 ASSERT (SELECT balance=10 FROM public.spark_students WHERE id='__should_fixture'),'Daily limit ten';
 ASSERT (SELECT sum(delta)=10 FROM public.spark_ledger WHERE student_id='__should_fixture'),'Ledger agrees';
 UPDATE public.spark_students SET class='3B' WHERE id='__should_fixture';
 FOREACH mode IN ARRAY ARRAY['choice','verbs','conversation'] LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p5-bk5a-ch6-should-'||mode,'classId','5A','level','P5'));
  ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','P3 denied even with forged grade';
 END LOOP;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','Transferred student cannot replay old P5 work';
END;
$$;
ROLLBACK;
SELECT 'Should grammar: thresholds, base verbs, punctuation, full/short replies, hidden keys, stable order, retries, grade access and shared cap verified; fixtures rolled back.' AS verification;
