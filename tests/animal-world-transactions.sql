BEGIN;
SELECT pg_advisory_xact_lock(8301130);
-- The staged release is enabled only inside this rolled-back test transaction.
UPDATE public.spark_study_exercises SET active=true WHERE profile->>'unitId'='animal-world';
DO $$
DECLARE learner text:=repeat(md5(gen_random_uuid()::text),2); outsider text:=repeat(md5(gen_random_uuid()::text),2);
 result jsonb; resumed jsonb; snapshot jsonb; aid text; answers jsonb; mode text; n integer; r integer; photo integer; wrong_photo integer;
BEGIN
 INSERT INTO public.spark_identities VALUES('__animal_fixture','{"id":"__animal_fixture","role":"student","zh":"Test","en":"Test"}');
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color) VALUES('__animal_fixture','Test','Test','3B','99',gen_random_uuid()::text,'mint');
 INSERT INTO public.spark_sessions VALUES(learner,'__animal_fixture',now()+interval '5 minutes');
 INSERT INTO public.spark_sessions VALUES(outsider,'student-03',now()+interval '5 minutes');
 ASSERT (SELECT count(*)=4 AND bool_and(jsonb_array_length(questions)=13) FROM public.spark_study_exercises WHERE profile->>'unitId'='animal-world' AND active),'Four P3 exercises with thirteen animals';
 ASSERT NOT has_table_privilege('anon','public.spark_study_exercises','SELECT'),'Bank remains private';
 ASSERT NOT has_table_privilege('authenticated','public.spark_study_attempts','SELECT'),'Attempts remain private';
 ASSERT NOT has_function_privilege('anon','public.spark_study_api(text,jsonb)','EXECUTE'),'API helper remains private';
 ASSERT jsonb_array_length(public.spark_study_summary('__animal_fixture')->'exercises')=17,'P3 catalogue has seventeen exercises';
 FOREACH mode IN ARRAY ARRAY['match','cloze','listen','catch'] LOOP
  FOR n IN SELECT unnest(ARRAY[5,6,9,10]) LOOP
   result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p3-bk3a-ch6-animal-'||mode));
   ASSERT NOT(result ? 'error'),'P3 can start each Animal World exercise';
   aid:=result->'studyAttempt'->>'id';snapshot:=result->'studyAttempt';
   ASSERT jsonb_array_length(snapshot->'questions')=10,'Ten sampled questions';
   ASSERT (SELECT count(DISTINCT q->>'photo')=10 FROM jsonb_array_elements(snapshot->'questions') q),'No repeated animals in sample';
   ASSERT NOT EXISTS(SELECT FROM jsonb_array_elements(snapshot->'questions') q WHERE q ?| ARRAY['answerText','acceptedAnswers','transcript','explanationZh','explanationEn']),'Answer keys and listening transcripts are hidden';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p3-bk3a-ch6-animal-'||mode));
   ASSERT resumed->'studyAttempt'->'questions'=snapshot->'questions','Pending order and choices stay fixed';
   result:=public.spark_api(outsider,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
   ASSERT result->>'error'='INVALID_ATTEMPT','Other student cannot submit';
   result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
   ASSERT result->>'error'='INCOMPLETE_EXERCISE','Incomplete work cannot earn points';
   IF mode='catch' THEN
    result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',0,'photo',0));
    ASSERT result->>'error'='INVALID_GAME_ROUND','Must begin before catching';
    result:=public.spark_api(learner,jsonb_build_object('action','study_game_begin','attemptId',aid));
    ASSERT result->'healthyState'->>'started'='true','Server starts game';
    result:=public.spark_api(outsider,jsonb_build_object('action','study_game_begin','attemptId',aid));
    ASSERT result->>'error'='INVALID_ATTEMPT','Other student cannot start game';
    photo:=(snapshot->'questions'->1->>'photo')::integer;
    result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',1,'photo',photo));
    ASSERT result->>'error'='INVALID_GAME_ROUND','Cannot skip ahead to later rounds';
    result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',0,'photo',13));
    ASSERT result->>'error'='INVALID_GAME_ROUND','Out-of-bank animal rejected';
    FOR r IN 0..9 LOOP
     SELECT (v#>>'{}')::integer INTO wrong_photo FROM jsonb_array_elements(snapshot->'questions'->r->'choices') v WHERE (v#>>'{}')::integer<>(snapshot->'questions'->r->>'photo')::integer LIMIT 1;
     photo:=CASE WHEN r<n THEN (snapshot->'questions'->r->>'photo')::integer WHEN r=9 THEN -1 ELSE wrong_photo END;
     result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',photo));
     ASSERT result->'healthyState'->'rounds'->>r::text=photo::text,'Each first catch is saved';
     resumed:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',photo));
     ASSERT resumed->'healthyState'->'rounds'=result->'healthyState'->'rounds','Retry does not duplicate a catch';
     resumed:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',CASE WHEN photo=-1 THEN wrong_photo ELSE -1 END));
     ASSERT resumed->>'error'='REQUEST_CONFLICT','Cannot replace first catch';
    END LOOP;
    resumed:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p3-bk3a-ch6-animal-catch'));
    ASSERT resumed->'studyAttempt'->'healthyState'->'rounds'=result->'healthyState'->'rounds','Reload preserves all caught animals';
    -- Pretending every answer is correct must not replace the stored catch outcomes.
    SELECT jsonb_agg(jsonb_build_object('text',q->>'answerText')) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) q WHERE a.id=aid;
   ELSE
    SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN ord<=n THEN '  '||upper(q->>'answerText')||'  ' ELSE 'wrong' END) ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
   END IF;
   result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers,'score',100,'studentId','student-01'));
   ASSERT (result->'studyResult'->>'correct')::integer=n,'Server grades answers or locked catches';
   ASSERT (result->'studyResult'->>'targetPoints')::integer=CASE WHEN n=10 THEN 2 WHEN n>=6 THEN 1 ELSE 0 END,'5/6/9/10 thresholds';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
   ASSERT resumed->'studyResult'=result->'studyResult','Idempotent submission';
   ASSERT jsonb_array_length(result->'studyResult'->'questions')=10,'Review contains all questions';
  END LOOP;
 END LOOP;
 ASSERT (SELECT balance=8 FROM public.spark_students WHERE id='__animal_fixture'),'Four units earn at most two each through improvement';
 result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p3-simple-present"}');aid:=result->'studyAttempt'->>'id';
 SELECT jsonb_agg(jsonb_build_object('option',q->'answer','indicator',q->'indicator') ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->'studyResult'->>'awardedPoints'='2','Tenses share allowance with Animal World';
 ASSERT (SELECT balance=10 FROM public.spark_students WHERE id='__animal_fixture'),'Daily cap ten';
 ASSERT (SELECT sum(delta)=10 FROM public.spark_ledger WHERE student_id='__animal_fixture'),'Ledger equals balance';
 result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p3-simple-past"}');aid:=result->'studyAttempt'->>'id';
 SELECT jsonb_agg(jsonb_build_object('option',q->'answer','indicator',q->'indicator') ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(q,ord) WHERE a.id=aid;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->'studyResult'->>'correct'='5' AND result->'studyResult'->>'awardedPoints'='0','Can still practise but cannot exceed ten points';
 UPDATE public.spark_students SET class='5Blue' WHERE id='__animal_fixture';
 ASSERT jsonb_array_length(public.spark_study_summary('__animal_fixture')->'exercises')=19,'P5 catalogue unchanged';
 FOREACH mode IN ARRAY ARRAY['match','catch','cloze','listen'] LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p3-bk3a-ch6-animal-'||mode,'classId','3B','level','P3'));
  ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','P5 cannot forge access to P3 Animal World';
 END LOOP;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','Transferred student cannot replay old P3 result';
END;
$$;
ROLLBACK;
SELECT 'Animal World: all four formats, 13-to-10 sampling, hidden keys, stable resume, 0/1/2 thresholds, catch ownership/order/retries/immutability, grade access and shared cap verified; all fixtures rolled back.' AS verification;
