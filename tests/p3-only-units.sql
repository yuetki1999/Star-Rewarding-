BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE learner text:=repeat(md5(gen_random_uuid()::text),2); result jsonb; ex public.spark_study_exercises%ROWTYPE; aid text; completed text; n integer:=0;
BEGIN
 INSERT INTO public.spark_identities VALUES('__p3_only_fixture','{"id":"__p3_only_fixture","role":"student","zh":"Test","en":"Test"}');
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color) VALUES('__p3_only_fixture','Test','Test','3B','99',gen_random_uuid()::text,'mint');
 INSERT INTO public.spark_sessions VALUES(learner,'__p3_only_fixture',now()+interval '5 minutes');
 result:=public.spark_api(learner,'{"action":"read"}');
 ASSERT jsonb_array_length(result->'selfStudy'->'exercises')=17,'P3 has seventeen eligible exercises including Animal World';
 FOR ex IN SELECT * FROM public.spark_study_exercises WHERE profile->>'unitId' IN ('school-events','ordinal-numbers','prepositions') AND profile->>'level'='P3' LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId',ex.id));
  ASSERT result ? 'studyAttempt','P3 can start every P3-only set';n:=n+1;
 END LOOP;
 ASSERT n=10,'All ten P3-only sets are covered';
 UPDATE public.spark_students SET class='5A' WHERE id='__p3_only_fixture';
 result:=public.spark_api(learner,'{"action":"read"}');
 ASSERT jsonb_array_length(result->'selfStudy'->'exercises')=19,'P5 has nineteen eligible exercises including Healthy Eating vocabulary and grammar';
 ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'selfStudy'->'exercises')e WHERE e->>'unitId' IN ('school-events','ordinal-numbers','prepositions')),'P5 catalogue has none of the three units';
 FOR ex IN SELECT * FROM public.spark_study_exercises WHERE profile->>'unitId' IN ('school-events','ordinal-numbers','prepositions') LOOP
  result:=public.spark_api(learner,jsonb_build_object('action','study_start','exerciseId',ex.id,'classId','3B','level','P3'));
  ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','P5 cannot use P3 IDs or retired P5 IDs';
 END LOOP;
 SELECT * INTO ex FROM public.spark_study_exercises WHERE id='p5-school-events-match';
 aid:=gen_random_uuid()::text;completed:=gen_random_uuid()::text;
 INSERT INTO public.spark_study_attempts(id,student_id,exercise_id,exercise_profile,questions) VALUES(aid,'__p3_only_fixture',ex.id,ex.profile,ex.questions);
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',aid,'answers','[]'::jsonb));
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','Old pending P5 copy cannot be submitted';
 INSERT INTO public.spark_study_attempts(id,student_id,exercise_id,exercise_profile,questions,answers,correct,target_points,awarded_points,learning_day,submitted_at) VALUES(completed,'__p3_only_fixture',ex.id,ex.profile,ex.questions,'[]',0,0,0,(now() AT TIME ZONE 'Asia/Hong_Kong')::date,now());
 result:=public.spark_api(learner,jsonb_build_object('action','study_submit','attemptId',completed,'answers','[]'::jsonb));
 ASSERT result->>'error'='STUDY_LEVEL_FORBIDDEN','Retired submitted P5 copy cannot be replayed';
 ASSERT (SELECT count(*)=1 FROM public.spark_study_attempts WHERE id=completed),'Old history is preserved';
 ASSERT (SELECT balance=0 FROM public.spark_students WHERE id='__p3_only_fixture'),'Rejected requests cannot add points';
 ASSERT NOT EXISTS(SELECT 1 FROM public.spark_ledger WHERE student_id='__p3_only_fixture'),'Rejected requests do not create ledger entries';
END;
$$;
ROLLBACK;
SELECT 'P3 access, P5 catalogue/direct-ID/pending/replay blocking and retained history verified; all fixtures rolled back.' AS verification;
