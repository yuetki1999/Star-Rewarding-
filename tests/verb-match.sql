-- Run against the deployed server. Fixtures, rewards, settlements and sessions all roll back.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE learner text:='__verb_test_1'; token text:=repeat(md5(gen_random_uuid()::text),2); other_token text:=repeat(md5(gen_random_uuid()::text),2);
 teacher_token text:=repeat(md5(gen_random_uuid()::text),2); outsider_token text:=repeat(md5(gen_random_uuid()::text),2);
 response jsonb; replay jsonb; a public.spark_verb_runs%ROWTYPE; choices jsonb; forged jsonb; request jsonb; body jsonb; run_id text;
 lvl integer; mode_name text; cutoff_at timestamptz; wk date:=public.spark_verb_week(clock_timestamp()); old_week date:='2026-11-02'; board jsonb; prize_count integer;
BEGIN
 ASSERT public.spark_verb_week('2026-12-13T23:58:59+08:00')='2026-12-07','HK Sunday remains current week';
 ASSERT public.spark_verb_week('2026-12-14T00:00:00+08:00')='2026-12-14','HK Monday starts new week';
 ASSERT (SELECT count(*)=45 AND count(DISTINCT past)=45 AND count(DISTINCT participle)=45 FROM public.spark_verbs),'Exactly 45 unambiguous source verbs';
 ASSERT (SELECT past='was / were' AND participle='been' FROM public.spark_verbs WHERE base='be'),'Both forms of be preserved';
 ASSERT (SELECT past='got' AND participle='got' FROM public.spark_verbs WHERE base='get'),'British got matches source table';
 FOR n IN 1..6 LOOP
  INSERT INTO public.spark_identities VALUES('__verb_test_'||n,jsonb_build_object('id','__verb_test_'||n,'role','student','zh','Fixture','en','Fixture '||n));
  INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES('__verb_test_'||n,'Fixture','Fixture '||n,CASE WHEN n=6 THEN '5B' ELSE '5Blue' END,'99',gen_random_uuid()::text,'mint',100);
 END LOOP;
 INSERT INTO public.spark_sessions VALUES(token,learner,now()+interval '1 hour'),(other_token,'__verb_test_2',now()+interval '1 hour'),(teacher_token,'teacher-01',now()+interval '1 hour'),(outsider_token,'__verb_test_6',now()+interval '1 hour');
 ASSERT public.spark_api(NULL,'{"action":"verb_start"}')->>'__http'='401','Anonymous game denied';
 ASSERT public.spark_api(teacher_token,'{"action":"verb_summary"}')->>'__http'='403','Teacher cannot submit as student';
 response:=public.spark_api(teacher_token,'{"action":"export"}');
 ASSERT response->>'schemaVersion'='10' AND jsonb_typeof(response->'verbRuns')='array' AND jsonb_typeof(response->'verbWeeks')='array','Teacher backup includes competition runs and finalized weeks';
 ASSERT public.spark_api(outsider_token,'{"action":"verb_summary","class":"5Blue","studentId":"__verb_test_1"}')->>'__http'='403','Class and identity cannot be forged';
 ASSERT public.spark_study_summary('__verb_test_6')->'verbMatch'='null'::jsonb,'Other P5 classes have no game card';
 ASSERT public.spark_study_summary(learner)->'verbMatch'->>'weeklyLimit'='5','5Blue sees dedicated weekly cap';
 ASSERT public.spark_study_summary(learner)->>'dailyLimit'='10','Existing normal study reward limit unchanged';
 ASSERT NOT has_table_privilege('anon','public.spark_verb_runs','SELECT') AND NOT has_table_privilege('authenticated','public.spark_verb_runs','SELECT'),'Runs private';
 ASSERT NOT has_function_privilege('anon','public.spark_verb_settle()','EXECUTE') AND NOT has_function_privilege('authenticated','public.spark_verb_api(text,jsonb)','EXECUTE'),'No public direct prize or game RPC';
 ASSERT EXISTS(SELECT 1 FROM cron.job WHERE jobname='spark-verb-weekly-settlement' AND active),'Automatic settlement scheduled';
 cutoff_at:=((wk+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong')-interval '1 minute';
 IF clock_timestamp()>=cutoff_at OR cutoff_at-clock_timestamp()<interval '3 minutes' THEN RAISE EXCEPTION 'Run this test outside the Sunday cutoff minute'; END IF;
 FOR game_no IN 1..6 LOOP
  mode_name:=CASE WHEN game_no%2=0 THEN 'participle' ELSE 'past' END;
  FOR forbidden_level IN 2..4 LOOP
   ASSERT public.spark_api(token,jsonb_build_object('action','verb_start','mode',mode_name,'level',forbidden_level,'requestId',gen_random_uuid()))->>'__http'='400','Higher entry levels cannot be selected or forged';
  END LOOP;
  request:=jsonb_build_object('action','verb_start','mode',mode_name,'requestId',gen_random_uuid());
  response:=public.spark_api(token,request);
  ASSERT response->'verbRun'->>'level'='1','Every challenge starts at level one';
  FOR current_level IN 1..4 LOOP
   lvl:=current_level;
   run_id:=response->'verbRun'->>'id'; SELECT * INTO a FROM public.spark_verb_runs WHERE id=run_id;
   ASSERT a.level=lvl AND a.challenge_id=request->>'requestId','Levels share a challenge and advance in order';
   ASSERT jsonb_array_length(a.deck)=(ARRAY[20,30,35,40])[lvl],'Exact requested number of pairs';
   ASSERT extract(epoch FROM a.expires_at-a.started_at)=(ARRAY[90,70,60,40])[lvl],'Exact requested time limit';
   ASSERT (SELECT count(DISTINCT v->>'base')=jsonb_array_length(a.deck) FROM jsonb_array_elements(a.deck) v),'No repeated verbs within a level';
   ASSERT NOT(response->'verbRun' ? 'deck') AND jsonb_array_length(response->'verbRun'->'left')=5,'Only current five pairs exposed';
   replay:=public.spark_api(token,request);
   ASSERT replay->'verbRun'->>'startedAt'=response->'verbRun'->>'startedAt','Replayed root start resumes current level without resetting time';
   ASSERT public.spark_api(other_token,jsonb_build_object('action','verb_state','runId',run_id))->>'__http'='404','Cannot access another learner run';
   body:=jsonb_build_object('action','verb_round','runId',run_id,'round',0,'matches','[]'::jsonb);
   ASSERT public.spark_api(token,body)->>'__http'='400','Empty submission rejected';
   ASSERT public.spark_api(token,body||'{"round":1}')->>'__http'='409','Future round rejected';
   FOR round_index IN 0..jsonb_array_length(a.deck)/5-1 LOOP
    SELECT jsonb_agg(jsonb_build_object('leftId',v->>'leftId','rightId',v->>'rightId') ORDER BY i) INTO choices FROM jsonb_array_elements(a.deck) WITH ORDINALITY q(v,i) WHERE i>round_index*5 AND i<=(round_index+1)*5;
    IF round_index=0 THEN
     forged:=jsonb_set(choices,'{0,rightId}',choices->1->'rightId');
     ASSERT public.spark_api(token,body||jsonb_build_object('matches',forged))->>'__http'='400','Wrong pair rejected by server';
     ASSERT public.spark_api(token,body||jsonb_build_object('matches',jsonb_build_array(choices->0,choices->0,choices->2,choices->3,choices->4)))->>'__http'='400','Duplicate pair rejected';
     ASSERT (SELECT round_no=0 FROM public.spark_verb_runs WHERE id=run_id),'Forged submissions never advance';
    END IF;
    body:=jsonb_build_object('action','verb_round','runId',run_id,'round',round_index,'matches',choices,'elapsedMs',1,'points',40,'level',4);
    response:=public.spark_api(token,body);
    ASSERT NOT(response ? 'error'),'Valid board accepted';
   END LOOP;
   SELECT * INTO a FROM public.spark_verb_runs WHERE id=run_id;
   ASSERT a.status='completed' AND a.elapsed_ms>0,'Level completed with server timing';
   ASSERT a.awarded_points=CASE WHEN lvl=2 AND game_no<=5 THEN 1 ELSE 0 END,'Only completed level two awards one point per challenge, capped at five weekly';
   ASSERT (response->'verbRun'->>'challengePoints')::integer=CASE WHEN lvl>=2 AND game_no<=5 THEN 1 ELSE 0 END,'No points for level one or extra points for level three/four';
   IF lvl<4 THEN
    ASSERT response->'verbRun'->>'level'=(lvl+1)::text AND response->'verbRun'->>'status'='active','Next level starts automatically';
   ELSE ASSERT response->'verbRun'->>'status'='completed','Level four ends the challenge'; END IF;
   replay:=public.spark_api(token,body);
   ASSERT (replay->'verbRun')-'serverNow'=(response->'verbRun')-'serverNow','Lost level-pass response replays current stage without duplicate children';
   ASSERT public.spark_api(token,body||jsonb_build_object('matches','[]'::jsonb))->>'__http'='409','Changed replay rejected';
   ASSERT (SELECT count(*)=lvl+CASE WHEN lvl<4 THEN 1 ELSE 0 END FROM public.spark_verb_runs WHERE challenge_id=request->>'requestId'),'Exactly one row per sequential level';
  END LOOP;
 END LOOP;
 ASSERT (SELECT balance=105 FROM public.spark_students WHERE id=learner),'Exactly five completion points credited';
 ASSERT (SELECT count(*)=5 FROM public.spark_ledger WHERE student_id=learner),'No duplicate reward ledger entries';
 ASSERT public.spark_study_summary(learner)->>'dailyPoints'='0','Competition points do not consume normal daily garden points';
 ASSERT public.spark_verb_summary(learner)->>'weeklyPoints'='5','Summary reconciles weekly completion cap';
 response:=public.spark_api(token,jsonb_build_object('action','verb_start','mode','past','level',1,'requestId',gen_random_uuid()));
 run_id:=response->'verbRun'->>'id';
 UPDATE public.spark_verb_runs SET started_at=clock_timestamp()-interval '100 seconds',expires_at=clock_timestamp()-interval '1 second' WHERE id=run_id;
 response:=public.spark_api(token,jsonb_build_object('action','verb_round','runId',run_id,'round',0,'matches',choices));
 ASSERT response->'verbRun'->>'status'='expired' AND response->'verbRun'->>'awardedPoints'='0','Expired games never score even with forged timing';
 response:=public.spark_api(token,jsonb_build_object('action','verb_start','mode','past','level',1,'requestId',gen_random_uuid()));
 run_id:=response->'verbRun'->>'id';
 response:=public.spark_api(token,jsonb_build_object('action','verb_start','mode','past','level',1,'requestId',gen_random_uuid()));
 ASSERT (SELECT status='abandoned' FROM public.spark_verb_runs WHERE id=run_id),'New attempt invalidates previous active attempt';
 ASSERT (SELECT count(*)=1 FROM public.spark_verb_runs WHERE student_id=learner AND status='active'),'Only one active game per student';
 -- Stopping after Level 1 earns nothing; stopping after Level 2 keeps exactly one point.
 FOR reached_level IN 1..2 LOOP
  response:=public.spark_verb_api('__verb_test_5',jsonb_build_object('action','verb_start','mode','past','requestId',gen_random_uuid()));
  FOR level_to_finish IN 1..reached_level LOOP
   run_id:=response->'verbRun'->>'id';SELECT * INTO a FROM public.spark_verb_runs WHERE id=run_id;
   FOR round_index IN 0..jsonb_array_length(a.deck)/5-1 LOOP
    SELECT jsonb_agg(jsonb_build_object('leftId',v->>'leftId','rightId',v->>'rightId') ORDER BY i) INTO choices FROM jsonb_array_elements(a.deck) WITH ORDINALITY q(v,i) WHERE i>round_index*5 AND i<=(round_index+1)*5;
    response:=public.spark_verb_api('__verb_test_5',jsonb_build_object('action','verb_round','runId',run_id,'round',round_index,'matches',choices));
   END LOOP;
  END LOOP;
  response:=public.spark_verb_api('__verb_test_5',jsonb_build_object('action','verb_abandon','runId',response->'verbRun'->>'id'));
  ASSERT response->'verbRun'->>'status'='abandoned','Stopping a challenge ends its current level';
  ASSERT (response->'verbRun'->>'bestLevel')::integer=reached_level,'Completed levels remain on the challenge record';
  ASSERT (response->'verbRun'->>'challengePoints')::integer=reached_level-1,'Level 1 only is zero; Level 2 keeps one point after abandoning Level 3';
 END LOOP;
 ASSERT (SELECT balance=101 FROM public.spark_students WHERE id='__verb_test_5'),'One completion award retained after stopping higher level';
 -- Historic isolated week: do not modify any real student's result.
 INSERT INTO public.spark_verb_weeks VALUES(old_week,((old_week+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong')-interval '1 minute',NULL,'[]');
 FOR n IN 1..4 LOOP
  INSERT INTO public.spark_verb_runs(id,challenge_id,student_id,week_start,mode,level,deck,started_at,expires_at,status,completed_at,elapsed_ms)
  VALUES('__verb_rank_'||n,'__verb_rank_'||n,'__verb_test_'||n,old_week,'past',CASE WHEN n<=2 THEN 2 ELSE 1 END,'[]',old_week::timestamp,old_week::timestamp+interval '90 seconds','completed',old_week::timestamp+interval '20 seconds',n*1000);
 END LOOP;
 board:=public.spark_verb_ranking(old_week);
 ASSERT board->0->>'place'='3' AND board->1->>'place'='4','No level-three qualifiers leaves first and second vacant';
 UPDATE public.spark_verb_runs SET level=3 WHERE id='__verb_rank_1';
 board:=public.spark_verb_ranking(old_week);
 ASSERT board->0->>'place'='1' AND board->1->>'place'='3','One qualifier fills first only';
 UPDATE public.spark_verb_runs SET level=3 WHERE id='__verb_rank_2';
 UPDATE public.spark_verb_runs SET level=4,elapsed_ms=39000 WHERE id='__verb_rank_3';
 -- A slower duplicate result in the second mode cannot occupy another prize place.
 INSERT INTO public.spark_verb_runs(id,challenge_id,student_id,week_start,mode,level,deck,started_at,expires_at,status,completed_at,elapsed_ms)
 VALUES('__verb_rank_duplicate','__verb_rank_duplicate','__verb_test_3',old_week,'participle',4,'[]',old_week::timestamp,old_week::timestamp+interval '40 seconds','completed',old_week::timestamp+interval '39.5 seconds',39500);
 board:=public.spark_verb_ranking(old_week);
 ASSERT jsonb_array_length(board)=4 AND board->0->>'studentId'='__verb_test_3' AND board->0->>'place'='1','Highest level outranks faster lower level; both modes share one best result';
 ASSERT board->1->>'studentId'='__verb_test_1' AND board->1->>'prize'='30','Fastest same-level result wins second';
 ASSERT board->2->>'prize'='20' AND board->3->>'prize'='10','Third and fourth awards match request';
 UPDATE public.spark_verb_runs SET elapsed_ms=1000,completed_at=old_week::timestamp+interval '21 seconds' WHERE id='__verb_rank_2';
 ASSERT public.spark_verb_ranking(old_week)->1->>'studentId'='__verb_test_1','Exact time tie favors earlier achievement';
 UPDATE public.spark_verb_runs SET completed_at=old_week::timestamp+interval '19 seconds' WHERE id='__verb_rank_2';
 ASSERT public.spark_verb_ranking(old_week)->1->>'studentId'='__verb_test_2','Achievement timestamp breaks exact time tie';
 UPDATE public.spark_verb_runs SET elapsed_ms=2000,completed_at=old_week::timestamp+interval '20 seconds' WHERE id='__verb_rank_2';
 PERFORM public.spark_verb_settle();
 ASSERT (SELECT finalized_at IS NOT NULL AND winners=board FROM public.spark_verb_weeks WHERE week_start=old_week),'Finalized snapshot matches ranking';
 ASSERT (SELECT balance=140 FROM public.spark_students WHERE id='__verb_test_3'),'First prize credited';
 ASSERT (SELECT balance=135 FROM public.spark_students WHERE id='__verb_test_1'),'Second prize plus prior five completion points credited';
 ASSERT (SELECT balance=120 FROM public.spark_students WHERE id='__verb_test_2'),'Third prize credited';
 ASSERT (SELECT balance=110 FROM public.spark_students WHERE id='__verb_test_4'),'Fourth prize credited';
 SELECT count(*) INTO prize_count FROM public.spark_ledger WHERE id LIKE 'verb-prize-'||old_week||'-%';
 PERFORM public.spark_verb_settle();
 ASSERT (SELECT count(*)=prize_count FROM public.spark_ledger WHERE id LIKE 'verb-prize-'||old_week||'-%'),'Settlement is idempotent';
 UPDATE public.spark_verb_runs SET elapsed_ms=1 WHERE id='__verb_rank_4';
 ASSERT (SELECT winners=board FROM public.spark_verb_weeks WHERE week_start=old_week),'Finalized snapshot cannot change with late scores';
END;
$$;
ROLLBACK;
SELECT 'PASS: both modes, mandatory level-one entry, automatic progression through all four levels, level-two minimum and one point per challenge, random unique boards, ownership/class access, server grading/time, replay safety, weekly five-point cap, normal daily cap unchanged, qualification, shared ranking, frozen settlement and exactly-once prizes. All fixtures rolled back.' AS verification;
