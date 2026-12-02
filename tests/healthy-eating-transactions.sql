BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE learner text:=repeat(md5(gen_random_uuid()::text),2); other_session text:=repeat(md5(gen_random_uuid()::text),2);
 result jsonb; resumed jsonb; first_snapshot jsonb; aid text; answers jsonb; q jsonb; phrase text; n integer; r integer; mode text; photo integer; old_start text;
BEGIN
 INSERT INTO public.spark_identities VALUES('__healthy_fixture','{"id":"__healthy_fixture","role":"student","zh":"Test","en":"Test"}');
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color) VALUES('__healthy_fixture','Test','Test','5A','99',gen_random_uuid()::text,'mint');
 INSERT INTO public.spark_sessions VALUES(learner,'__healthy_fixture',now()+interval '5 minutes');
 INSERT INTO public.spark_sessions VALUES(other_session,'student-01',now()+interval '5 minutes');
 ASSERT (SELECT count(*)=4 FROM public.spark_study_exercises WHERE profile->>'unitId'='healthy-eating' AND active),'Four healthy exercises';
 ASSERT (SELECT bool_and(jsonb_array_length(questions)=24) FROM public.spark_study_exercises WHERE profile->>'unitId'='healthy-eating'),'24-word banks';
 ASSERT NOT has_table_privilege('anon','public.spark_study_attempts','SELECT'),'Attempts are private';
 ASSERT NOT has_function_privilege('anon','public.spark_healthy_state(public.spark_study_attempts)','EXECUTE'),'Progress helper is private';
 FOREACH mode IN ARRAY ARRAY['cloze','listen'] LOOP
  FOR n IN SELECT unnest(ARRAY[5,6,9,10]) LOOP
   result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p5-bk5a-ch6-'||mode));aid:=result->'studyAttempt'->>'id';first_snapshot:=result->'studyAttempt';
   ASSERT jsonb_array_length(first_snapshot->'questions')=10,'Ten sampled questions';
   ASSERT NOT EXISTS(SELECT FROM jsonb_array_elements(first_snapshot->'questions') v WHERE v ?| ARRAY['answerText','acceptedAnswers','transcript','explanationZh']),'Answer keys and transcript hidden';
   ASSERT (SELECT count(DISTINCT v->>'photo')=10 FROM jsonb_array_elements(first_snapshot->'questions') v),'No duplicate sample';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId','p5-bk5a-ch6-'||mode));
   ASSERT resumed->'studyAttempt'=first_snapshot,'Resume keeps the same shuffled questions';
   SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN ord<=n THEN upper(qv->>'answerText') ELSE 'wrong' END) ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(qv,ord) WHERE a.id=aid;
   result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
   ASSERT (result->'studyResult'->>'correct')::integer=n,'Cloze/listen answer count';
   ASSERT (result->'studyResult'->>'targetPoints')::integer=CASE WHEN n=10 THEN 2 WHEN n>=6 THEN 1 ELSE 0 END,'0/1/2 point thresholds';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
   ASSERT resumed->'studyResult'=result->'studyResult','Idempotent submission';
  END LOOP;
 END LOOP;
 ASSERT (SELECT balance=4 FROM public.spark_students WHERE id='__healthy_fixture'),'Each text exercise tops up to two only';
 result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-speak"}');aid:=result->'studyAttempt'->>'id';
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
 ASSERT result->>'error'='SPEECH_LOCKED','Cannot submit before speaking';
 result:=public.spark_api(learner,jsonb_build_object('action','study_speak','attemptId',aid,'index',9,'transcript','milk'));
 ASSERT result->>'error'='SPEECH_LOCKED','Cannot skip to a later spoken question';
 result:=public.spark_api(learner,jsonb_build_object('action','study_speak','attemptId',aid,'index',0,'transcript','not a food'));
 ASSERT result->'studySpeech'->>'correct'='false' AND jsonb_array_length(result->'healthyState'->'spoken')=0,'Wrong speech does not unlock';
 FOR r IN 0..9 LOOP
  SELECT questions->r INTO q FROM public.spark_study_attempts WHERE id=aid;
  phrase:=upper(coalesce(q->'acceptedAnswers'->>0,q->>'answerText'))||'.';
  result:=public.spark_api(learner,jsonb_build_object('action','study_speak','attemptId',aid,'index',r,'transcript',phrase));
  ASSERT result->'studySpeech'->>'correct'='true' AND jsonb_array_length(result->'healthyState'->'spoken')=r+1,'Correct speech advances by one';
  resumed:=public.spark_api(learner,jsonb_build_object('action','study_speak','attemptId',aid,'index',r,'transcript',phrase));
  ASSERT jsonb_array_length(resumed->'healthyState'->'spoken')=r+1,'Speech response retry is idempotent';
 END LOOP;
 result:=public.spark_api(other_session,jsonb_build_object('action','study_speak','attemptId',aid,'index',0,'transcript','milk'));
 ASSERT result->>'error'='INVALID_ATTEMPT','Other students cannot access speech progress';
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
 ASSERT result->'studyResult'->>'correct'='10' AND result->'studyResult'->>'awardedPoints'='2','Speech grades server-saved progress';
 FOR n IN SELECT unnest(ARRAY[5,6,9,10]) LOOP
  result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-catch"}');aid:=result->'studyAttempt'->>'id';first_snapshot:=result->'studyAttempt'->'questions';
  ASSERT (SELECT bool_and(jsonb_array_length(v->'choices')=3 AND (v->'choices') @> (v->'photo')) FROM jsonb_array_elements(first_snapshot) v),'Each round includes one target and two distractors';
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'score',100,'answers','[]'::jsonb));
  ASSERT result->>'error'='GAME_RUNNING','Cannot finish before the game starts';
  result:=public.spark_api(learner,jsonb_build_object('action','study_game_begin','attemptId',aid));
  SELECT progress->>'gameStartedAt' INTO old_start FROM public.spark_study_attempts WHERE id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_game_begin','attemptId',aid));
  ASSERT (SELECT progress->>'gameStartedAt'=old_start FROM public.spark_study_attempts WHERE id=aid),'Repeated start cannot reset timer';
  result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',9,'photo',-1));
  ASSERT result->>'error'='GAME_ROUND_EXPIRED','Cannot collect future round early';
  FOR r IN 0..9 LOOP
   -- Simulate elapsed time in this rolled-back fixture, without a one-minute sleep.
   UPDATE public.spark_study_attempts SET progress=jsonb_set(progress,'{gameStartedAt}',to_jsonb(clock_timestamp()-make_interval(secs=>r*6+4.5))) WHERE id=aid;
   SELECT questions->r INTO q FROM public.spark_study_attempts WHERE id=aid;
   photo:=CASE WHEN r<n THEN (q->>'photo')::integer ELSE -1 END;
   result:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',photo));
   ASSERT (result->'healthyState'->'rounds'->>r::text)::integer=photo,'Save round selection';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',photo));
   ASSERT resumed->'healthyState'->'rounds'=result->'healthyState'->'rounds','Round retry is idempotent';
   resumed:=public.spark_api(learner,jsonb_build_object('action','study_game_round','attemptId',aid,'round',r,'photo',CASE WHEN photo=-1 THEN (q->>'photo')::integer ELSE -1 END));
   ASSERT resumed->>'error'='REQUEST_CONFLICT','Cannot replace a locked catch';
  END LOOP;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
  ASSERT result->>'error'='GAME_RUNNING','Still cannot finish at 58.5 seconds';
  UPDATE public.spark_study_attempts SET progress=jsonb_set(progress,'{gameStartedAt}',to_jsonb(clock_timestamp()-interval '61 seconds')) WHERE id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'score',100,'answers','[]'::jsonb));
  ASSERT (result->'studyResult'->>'correct')::integer=n,'Catch score derived from stored rounds, ignores forged score';
  ASSERT (result->'studyResult'->>'targetPoints')::integer=CASE WHEN n=10 THEN 2 WHEN n>=6 THEN 1 ELSE 0 END,'Catch 0/1/2 point thresholds';
  resumed:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-catch"}');
  ASSERT resumed->'studyAttempt'->>'id'<>aid,'A completed game allows a new shuffle';
  -- Leave this new attempt for the next loop; the last one checks missed rounds below.
 END LOOP;
 aid:=resumed->'studyAttempt'->>'id';
 UPDATE public.spark_study_attempts SET progress=jsonb_build_object('gameStartedAt',clock_timestamp()-interval '61 seconds','rounds','{}'::jsonb) WHERE id=aid;
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'score',100,'answers','[]'::jsonb));
 ASSERT result->'studyResult'->>'correct'='0','Missed/unrecorded rounds score zero';
 ASSERT (SELECT balance=8 FROM public.spark_students WHERE id='__healthy_fixture'),'Four healthy exercises each max two';
 FOREACH mode IN ARRAY ARRAY['p5-simple-present','p5-simple-past'] LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId',mode));aid:=result->'studyAttempt'->>'id';
  SELECT jsonb_agg(jsonb_build_object('option',qv->'answer','indicator',qv->'indicator') ORDER BY ord) INTO answers FROM public.spark_study_attempts a,jsonb_array_elements(a.questions) WITH ORDINALITY t(qv,ord) WHERE a.id=aid;
  result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
  ASSERT result->'studyResult'->>'awardedPoints'=CASE WHEN mode='p5-simple-present' THEN '2' ELSE '0' END,'Shared daily cap';
 END LOOP;
 ASSERT (SELECT balance=10 FROM public.spark_students WHERE id='__healthy_fixture'),'Daily ten point ceiling';
 ASSERT (SELECT sum(delta)=10 FROM public.spark_ledger WHERE student_id='__healthy_fixture'),'Ledger agrees';
 UPDATE public.spark_students SET class='3B' WHERE id='__healthy_fixture';
 result:=public.spark_api(learner,'{"action":"study_start","exerciseId":"p5-bk5a-ch6-cloze"}');
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','P3 cannot start P5 foods';
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers',answers));
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','Grade transfer cannot replay old P5 results';
END;
$$;
ROLLBACK;
SELECT 'Healthy Eating assertions passed for grading, timing, shuffle/resume, speech gates, privacy, retries, grade access and shared cap; fixtures rolled back.' AS verification;
