-- Run using a database owner connection. No test accounts or answers persist.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $test$
DECLARE
 student text:='__learning_check'; session_id text:=repeat(md5(gen_random_uuid()::text),2);
 today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date;
 a text; r jsonb; item jsonb; m public.spark_mistakes; q jsonb; payload jsonb;
 answers jsonb; task text; idx int; verb jsonb; verb2 jsonb; runner jsonb;
BEGIN
 ASSERT NOT has_table_privilege('anon','public.spark_mistakes','SELECT');
 ASSERT NOT has_function_privilege('authenticated','public.spark_mistake_api(text,jsonb)','EXECUTE');
 ASSERT (SELECT array_agg(public.spark_daily_band(v,100,false)) FROM unnest(ARRAY[0,39,40,59,60,79,80,99,100]) v)=
  ARRAY['reteach','reteach','guided','guided','practise','practise','apply','apply','apply'];
 ASSERT public.spark_daily_band(10,15,true)='challenge';
 INSERT INTO public.spark_identities(id,profile) VALUES(student,jsonb_build_object('id',student,'role','student','zh','Fixture','en','Fixture'));
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES(student,'Fixture','Fixture','7A','98',gen_random_uuid()::text,'mint',100);
 INSERT INTO public.spark_sessions VALUES(session_id,student,now()+interval '1 hour');
 r:=public.spark_api(session_id,'{"action":"study_start","exerciseId":"p3-simple-past"}');
 a:=r#>>'{studyAttempt,id}';
 ASSERT a IS NOT NULL AND r#>>'{selfStudy,resumeId}'='p3-simple-past','resume regular exercise';
 SELECT jsonb_agg(jsonb_build_object('option',v->'answer','indicator',CASE WHEN i=1 THEN ((v->>'indicator')::int+1)%jsonb_array_length(v->'parts') ELSE (v->>'indicator')::int END) ORDER BY i)
 INTO answers FROM public.spark_study_attempts x CROSS JOIN LATERAL jsonb_array_elements(x.questions) WITH ORDINALITY n(v,i) WHERE x.id=a;
 payload:=jsonb_build_object('action','study_submit','attemptId',a,'answers',answers);
 r:=public.spark_api(session_id,payload);
 ASSERT r#>>'{selfStudy,mistakes,new}'='1','time clue only';
 ASSERT r#>>'{learningHome,skills,grammar,score}'='80' AND r#>>'{learningHome,weekDays}'='1';
 ASSERT r#>>'{selfStudy,resumeId}' IS NULL;
 PERFORM public.spark_api(session_id,payload);
 SELECT * INTO STRICT m FROM public.spark_mistakes WHERE student_id=student;
 ASSERT m.misses=1 AND m.due_day=today+1 AND m.card->>'givenIndicator'<>m.card->>'indicator';
 ASSERT public.spark_mistake_api('someone-else',jsonb_build_object('action','mistake_review','id',m.id))->>'__http'='404';
 r:=public.spark_api(session_id,jsonb_build_object('action','mistake_review','id',m.id,'revision',m.revision,'answer',m.card->>'expected'));
 ASSERT r->>'__http'='409','cannot review early';
 UPDATE public.spark_mistakes SET due_day=today WHERE id=m.id;
 payload:=jsonb_build_object('action','mistake_review','id',m.id,'revision',m.revision,'answer',m.card->>'expected','indicator',m.card->>'givenIndicator');
 r:=public.spark_api(session_id,payload);
 ASSERT r->>'correct'='false' AND r->>'stage'='0' AND (r->>'due')::date=today+1;
 ASSERT public.spark_api(session_id,payload)=r,'idempotent retry';
 FOR idx IN 0..3 LOOP
   UPDATE public.spark_mistakes SET due_day=today WHERE id=m.id RETURNING * INTO m;
   item:=public.spark_api(session_id,'{"action":"mistakes_list"}')#>'{items,0}';
   ASSERT item ? 'task' AND NOT(item ? 'solution') AND NOT(item->'task' ? 'expected');
   IF idx=0 THEN ASSERT jsonb_array_length(item#>'{task,options}')>=2; END IF;
   IF idx=2 THEN ASSERT item->'task' ? 'audio'; END IF;
   IF idx=3 THEN ASSERT item#>>'{task,prompt}'<>m.card->>'prompt'; END IF;
   q:=CASE WHEN idx=3 THEN public.spark_review_transfer(m.grade,m.topic,m.card) ELSE m.card END;
   payload:=jsonb_build_object('action','mistake_review','id',m.id,'revision',m.revision,'answer',q->>'expected','indicator',q->>'indicator');
   r:=public.spark_api(session_id,payload);
   ASSERT r->>'correct'='true' AND (r->>'stage')::int=idx+1,'progression';
   ASSERT (r->>'due')::date IS NOT DISTINCT FROM today+(ARRAY[2,4,7,NULL])[idx+1];
   ASSERT public.spark_api(session_id,payload||jsonb_build_object('revision',m.revision+1))->>'__http'='409';
 END LOOP;
 ASSERT public.spark_mistake_counts(student)->>'graduated'='1';
 ASSERT (SELECT balance=101 FROM public.spark_students WHERE id=student),'reviews do not earn points';
 UPDATE public.spark_study_attempts SET learning_day=today-1 WHERE id=a;
 SELECT task_id INTO task FROM public.spark_daily_plan(student,today) d WHERE d.task#>>'{daily,topic}'='p3-simple-past' AND d.task#>>'{daily,accuracy}'='80';
 ASSERT task IS NOT NULL;
 r:=public.spark_api(session_id,jsonb_build_object('action','study_start','dailyUI',1,'exerciseId',task));
 ASSERT r#>>'{studyAttempt,daily,band}'='apply';
 ASSERT NOT(r#>'{studyAttempt,questions,0}' ? 'answer');
 SELECT jsonb_agg(jsonb_build_object('option',v->'answer','indicator',v->'indicator') ORDER BY i) INTO answers
 FROM public.spark_study_attempts x CROSS JOIN LATERAL jsonb_array_elements(x.questions) WITH ORDINALITY n(v,i) WHERE x.id=r#>>'{studyAttempt,id}';
 r:=public.spark_api(session_id,jsonb_build_object('action','study_submit','dailyUI',1,'attemptId',r#>>'{studyAttempt,id}','answers',answers));
 ASSERT r#>>'{studyResult,correct}'='5';
 UPDATE public.spark_students SET class='5Blue' WHERE id=student;
 ASSERT public.spark_mistake_counts(student)->>'graduated'='0','P3 record hidden in P5';
 r:=public.spark_api(session_id,jsonb_build_object('action','verb_start','mode','past','requestId',gen_random_uuid()::text));
 runner:=r->'verbRun';
 ASSERT runner->>'id' IS NOT NULL, '5Blue run';
 SELECT deck->0,deck->1 INTO verb,verb2 FROM public.spark_verb_runs WHERE id=runner->>'id';
 r:=public.spark_api(session_id,jsonb_build_object('action','verb_miss','runId',runner->>'id','round',0,'leftId',verb->>'leftId','rightId',verb2->>'rightId'));
 ASSERT r->>'recorded'='true' AND public.spark_mistake_counts(student)->>'new'='1';
 r:=public.spark_api(session_id,'{"action":"wishlist_set","kind":"pet","itemId":"fox","save":true,"studentId":"another"}');
 ASSERT r#>>'{learningHome,wishes,0,id}'='fox';
 ASSERT NOT public.spark_save_goal(student,'{"action":"pet_select","itemId":"unknown"}');
 ASSERT NOT public.spark_save_goal(student,'{"action":"wishlist_set","kind":"outfit","itemId":"unknown","save":true}');
 ASSERT r#>>'{learningHome,reviewed}'='5','review replays do not add to activity';
 r:=public.spark_api(session_id,jsonb_build_object('action','garden','op','adopt','species','fox','cost',40,'requestId',gen_random_uuid()));
 ASSERT r#>>'{learningHome,pet}'='fox' AND r#>>'{learningHome,wishes}'='[]';
 UPDATE public.spark_students SET balance=0 WHERE id=student;
 ASSERT NOT public.spark_save_goal(student,'{"action":"pet_select","itemId":"panda"}');
 ASSERT public.spark_save_goal(student,'{"action":"pet_select","itemId":"fox"}'),'previously unlocked pets remain available';
 ASSERT public.spark_verb_context('eat','past',false)='Yesterday, I _____ an apple.';
END;
$test$;
ROLLBACK;
SELECT 'Learning checks passed. All fixtures rolled back.' AS verification;
