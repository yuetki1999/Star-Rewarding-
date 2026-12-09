-- Existing results remain historical; active games from the old level-picker end without a reward.
ALTER TABLE public.spark_verb_runs ADD COLUMN challenge_id text;
UPDATE public.spark_verb_runs SET status='abandoned' WHERE status='active';
UPDATE public.spark_verb_runs SET challenge_id=id;
ALTER TABLE public.spark_verb_runs ALTER COLUMN challenge_id SET NOT NULL;
ALTER TABLE public.spark_verb_runs ADD CONSTRAINT spark_verb_challenge_fk FOREIGN KEY(challenge_id) REFERENCES public.spark_verb_runs(id);
CREATE UNIQUE INDEX spark_verb_challenge_level ON public.spark_verb_runs(challenge_id,level);

CREATE OR REPLACE FUNCTION public.spark_verb_deck(p_level integer) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_agg(to_jsonb(v)||jsonb_build_object('leftId',gen_random_uuid(),'rightId',gen_random_uuid(),'leftOrder',random(),'rightOrder',random()) ORDER BY ord)
 FROM (SELECT *,row_number() OVER() AS ord FROM (SELECT * FROM public.spark_verbs ORDER BY random() LIMIT (ARRAY[20,30,35,40])[p_level]) chosen) v;
$$;
CREATE OR REPLACE FUNCTION public.spark_verb_state(p_run public.spark_verb_runs) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'id',p_run.id,'challengeId',p_run.challenge_id,'mode',p_run.mode,'level',p_run.level,'round',p_run.round_no,
  'total',jsonb_array_length(p_run.deck),'matched',p_run.round_no*5,
  'bestLevel',coalesce((SELECT max(level) FROM public.spark_verb_runs WHERE challenge_id=p_run.challenge_id AND status='completed'),0),
  'challengePoints',(SELECT coalesce(sum(awarded_points),0) FROM public.spark_verb_runs WHERE challenge_id=p_run.challenge_id),
  'startedAt',p_run.started_at,'expiresAt',p_run.expires_at,'serverNow',clock_timestamp(),
  'status',p_run.status,'elapsedMs',p_run.elapsed_ms,'awardedPoints',p_run.awarded_points,
  'left',CASE WHEN p_run.status='active' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',v->>'leftId','word',v->>'base') ORDER BY v->>'leftOrder') FROM jsonb_array_elements(p_run.deck) WITH ORDINALITY q(v,i) WHERE i>p_run.round_no*5 AND i<=(p_run.round_no+1)*5),'[]'::jsonb) ELSE '[]'::jsonb END,
  'right',CASE WHEN p_run.status='active' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',v->>'rightId','word',v->>p_run.mode) ORDER BY v->>'rightOrder') FROM jsonb_array_elements(p_run.deck) WITH ORDINALITY q(v,i) WHERE i>p_run.round_no*5 AND i<=(p_run.round_no+1)*5),'[]'::jsonb) ELSE '[]'::jsonb END
 );
$$;
CREATE OR REPLACE FUNCTION public.spark_verb_response(p_run public.spark_verb_runs,p_student text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('verbRun',public.spark_verb_state(latest),'verbSummary',public.spark_verb_summary(p_student))
 FROM (SELECT * FROM public.spark_verb_runs WHERE challenge_id=p_run.challenge_id AND student_id=p_student ORDER BY level DESC LIMIT 1) latest;
$$;
CREATE OR REPLACE FUNCTION public.spark_verb_api(p_student text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a public.spark_verb_runs%ROWTYPE; act text:=p_body->>'action'; stamp timestamptz; wk date; cutoff_at timestamptz;
 pair jsonb; verb jsonb; left_seen text[]; right_seen text[]; earned integer; award integer:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(8301130);
 IF NOT EXISTS(SELECT 1 FROM public.spark_students s JOIN public.spark_identities i ON i.id=s.id WHERE s.id=p_student AND s.class='5Blue' AND i.profile->>'role'='student') THEN
  RETURN jsonb_build_object('error','VERB_CLASS_FORBIDDEN','__http',403);
 END IF;
 PERFORM public.spark_verb_settle();
 stamp:=clock_timestamp(); wk:=public.spark_verb_week(stamp);
 cutoff_at:=((wk+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong')-interval '1 minute';
 IF act='verb_summary' THEN RETURN jsonb_build_object('verbSummary',public.spark_verb_summary(p_student)); END IF;
 IF act='verb_start' THEN
  -- Old clients may send level=1; no client can choose a higher entry level.
  IF coalesce(p_body->>'requestId','') !~ '^[a-f0-9-]{36}$' OR (p_body ? 'level' AND p_body->>'level' IS DISTINCT FROM '1') OR coalesce(p_body->>'mode','') NOT IN ('past','participle') THEN
   RETURN jsonb_build_object('error','INVALID_VERB_GAME','__http',400);
  END IF;
  SELECT * INTO a FROM public.spark_verb_runs WHERE id=p_body->>'requestId';
  IF a.id IS NOT NULL THEN
   IF a.student_id!=p_student OR a.level!=1 OR a.mode!=p_body->>'mode' THEN RETURN jsonb_build_object('error','VERB_CONFLICT','__http',409); END IF;
  ELSE
   IF stamp>=cutoff_at THEN RETURN jsonb_build_object('error','VERB_WEEK_CLOSED','__http',409); END IF;
   INSERT INTO public.spark_verb_weeks(week_start,cutoff) VALUES(wk,cutoff_at) ON CONFLICT(week_start) DO NOTHING;
   UPDATE public.spark_verb_runs SET status='abandoned' WHERE student_id=p_student AND status='active';
   INSERT INTO public.spark_verb_runs(id,challenge_id,student_id,week_start,mode,level,deck,started_at,expires_at)
   VALUES(p_body->>'requestId',p_body->>'requestId',p_student,wk,p_body->>'mode',1,public.spark_verb_deck(1),stamp,least(stamp+interval '90 seconds',cutoff_at)) RETURNING * INTO a;
  END IF;
 ELSIF act IN ('verb_state','verb_round','verb_abandon') THEN
  SELECT * INTO a FROM public.spark_verb_runs WHERE id=p_body->>'runId' AND student_id=p_student FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error','VERB_NOT_FOUND','__http',404); END IF;
 ELSE RETURN jsonb_build_object('error','INVALID_VERB_ACTION','__http',400);
 END IF;
 IF act='verb_round' THEN
  IF jsonb_typeof(p_body->'matches') IS DISTINCT FROM 'array' OR coalesce(p_body->>'round','') !~ '^[0-7]$' THEN RETURN jsonb_build_object('error','INVALID_VERB_MATCH','__http',400); END IF;
  IF (p_body->>'round')::integer<a.round_no THEN
   IF a.rounds->(p_body->>'round')::integer IS DISTINCT FROM p_body->'matches' THEN RETURN jsonb_build_object('error','VERB_CONFLICT','__http',409); END IF;
   RETURN public.spark_verb_response(a,p_student);
  END IF;
  IF (p_body->>'round')::integer!=a.round_no THEN RETURN jsonb_build_object('error','VERB_CONFLICT','__http',409); END IF;
 ELSE
  -- Resume, abandon and a replayed root start always refer to the current level.
  SELECT * INTO a FROM public.spark_verb_runs WHERE challenge_id=a.challenge_id ORDER BY level DESC LIMIT 1 FOR UPDATE;
 END IF;
 IF a.status='active' AND stamp>=a.expires_at THEN
  UPDATE public.spark_verb_runs SET status='expired' WHERE id=a.id RETURNING * INTO a;
 END IF;
 IF act='verb_abandon' AND a.status='active' THEN
  UPDATE public.spark_verb_runs SET status='abandoned' WHERE id=a.id RETURNING * INTO a;
 ELSIF act='verb_round' AND a.status='active' THEN
  IF jsonb_array_length(p_body->'matches')!=5 THEN RETURN jsonb_build_object('error','INVALID_VERB_MATCH','__http',400); END IF;
  left_seen:=ARRAY[]::text[];right_seen:=ARRAY[]::text[];
  FOR pair IN SELECT value FROM jsonb_array_elements(p_body->'matches') LOOP
   SELECT v INTO verb FROM jsonb_array_elements(a.deck) WITH ORDINALITY q(v,i)
    WHERE i>a.round_no*5 AND i<=(a.round_no+1)*5 AND v->>'leftId'=pair->>'leftId' AND v->>'rightId'=pair->>'rightId';
   IF verb IS NULL OR pair->>'leftId'=ANY(left_seen) OR pair->>'rightId'=ANY(right_seen) THEN RETURN jsonb_build_object('error','INVALID_VERB_MATCH','__http',400); END IF;
   left_seen:=array_append(left_seen,pair->>'leftId');right_seen:=array_append(right_seen,pair->>'rightId');
  END LOOP;
  IF (a.round_no+1)*5=jsonb_array_length(a.deck) THEN
   SELECT coalesce(sum(awarded_points),0) INTO earned FROM public.spark_verb_runs WHERE student_id=p_student AND week_start=a.week_start;
   award:=CASE WHEN a.level=2 AND earned<5 AND EXISTS(SELECT 1 FROM public.spark_verb_runs WHERE challenge_id=a.challenge_id AND level=1 AND status='completed') THEN 1 ELSE 0 END;
   UPDATE public.spark_verb_runs SET round_no=round_no+1,rounds=rounds||jsonb_build_array(p_body->'matches'),status='completed',completed_at=stamp,
    elapsed_ms=greatest(1,ceil(extract(epoch FROM stamp-started_at)*1000)::integer),awarded_points=award WHERE id=a.id RETURNING * INTO a;
   IF award>0 THEN
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor,created_at)
    VALUES('verb-complete-'||a.id,p_student,1,'self_study','verb-match-completion','5Blue · Completed Level 2 · '||CASE WHEN a.mode='past' THEN 'Past tense' ELSE 'Past participle' END||' · '||a.week_start,p_student,stamp);
    UPDATE public.spark_students SET balance=balance+1 WHERE id=p_student;
   END IF;
   IF a.level<4 AND stamp<cutoff_at THEN
    INSERT INTO public.spark_verb_runs(id,challenge_id,student_id,week_start,mode,level,deck,started_at,expires_at)
    VALUES(gen_random_uuid()::text,a.challenge_id,p_student,a.week_start,a.mode,a.level+1,public.spark_verb_deck(a.level+1),stamp,
      least(stamp+make_interval(secs=>(ARRAY[90,70,60,40])[a.level+1]),cutoff_at));
   END IF;
  ELSE
   UPDATE public.spark_verb_runs SET round_no=round_no+1,rounds=rounds||jsonb_build_array(p_body->'matches') WHERE id=a.id RETURNING * INTO a;
  END IF;
 END IF;
 RETURN public.spark_verb_response(a,p_student);
END;
$$;
REVOKE ALL ON FUNCTION public.spark_verb_deck(integer),public.spark_verb_response(public.spark_verb_runs,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_verb_deck(integer),public.spark_verb_response(public.spark_verb_runs,text) TO service_role;
