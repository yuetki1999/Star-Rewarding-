-- 5Blue Match Madness. Answers, time, weekly caps and prizes are verified in Postgres.
CREATE TABLE public.spark_verbs(base text PRIMARY KEY,past text NOT NULL,participle text NOT NULL,meaning text NOT NULL);
CREATE TABLE public.spark_verb_weeks(
 week_start date PRIMARY KEY, cutoff timestamptz NOT NULL,
 finalized_at timestamptz, winners jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE public.spark_verb_runs(
 id text PRIMARY KEY, challenge_id text NOT NULL REFERENCES public.spark_verb_runs(id), student_id text NOT NULL REFERENCES public.spark_students(id),
 week_start date NOT NULL REFERENCES public.spark_verb_weeks(week_start),
 mode text NOT NULL CHECK(mode IN ('past','participle')), level integer NOT NULL CHECK(level BETWEEN 1 AND 4),
 deck jsonb NOT NULL CHECK(jsonb_typeof(deck)='array'), round_no integer NOT NULL DEFAULT 0,
 rounds jsonb NOT NULL DEFAULT '[]'::jsonb,
 started_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','expired','abandoned')),
 completed_at timestamptz, elapsed_ms integer, awarded_points integer NOT NULL DEFAULT 0 CHECK(awarded_points BETWEEN 0 AND 1),
 CHECK((status='completed')=(completed_at IS NOT NULL)),
 CHECK(expires_at>started_at)
);
CREATE UNIQUE INDEX spark_verb_challenge_level ON public.spark_verb_runs(challenge_id,level);
CREATE INDEX spark_verb_week_results ON public.spark_verb_runs(week_start,student_id,level DESC,elapsed_ms,completed_at) WHERE status='completed';
CREATE UNIQUE INDEX spark_verb_one_active ON public.spark_verb_runs(student_id) WHERE status='active';
ALTER TABLE public.spark_verbs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_verb_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_verb_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_verbs,public.spark_verb_weeks,public.spark_verb_runs FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_verbs,public.spark_verb_weeks,public.spark_verb_runs TO service_role;

-- Hong Kong Monday 00:00 to Sunday 23:59. The final minute is reserved for settlement.
CREATE OR REPLACE FUNCTION public.spark_verb_week(p_at timestamptz) RETURNS date
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT date_trunc('week',p_at AT TIME ZONE 'Asia/Hong_Kong')::date;
$$;
CREATE OR REPLACE FUNCTION public.spark_verb_ranking(p_week date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH best AS (
  SELECT DISTINCT ON (r.student_id) r.student_id,r.level,r.mode,r.elapsed_ms,r.completed_at
  FROM public.spark_verb_runs r WHERE r.week_start=p_week AND r.status='completed'
  ORDER BY r.student_id,r.level DESC,r.elapsed_ms,r.completed_at,r.id
 ), ordered AS (
  SELECT *,row_number() OVER(ORDER BY level DESC,elapsed_ms,completed_at,student_id) AS position,
   count(*) FILTER(WHERE level>=3) OVER() AS qualified FROM best
 ), placed AS (
  SELECT *,CASE WHEN level>=3 THEN position ELSE position+greatest(0,2-qualified) END AS place FROM ordered
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'studentId',p.student_id,'name',s.en,'zh',s.zh,'no',s.no,'place',place,'level',p.level,
  'mode',p.mode,'elapsedMs',p.elapsed_ms,'achievedAt',p.completed_at,
  'prize',CASE place WHEN 1 THEN 40 WHEN 2 THEN 30 WHEN 3 THEN 20 WHEN 4 THEN 10 ELSE 0 END
 ) ORDER BY place),'[]'::jsonb)
 FROM placed p JOIN public.spark_students s ON s.id=p.student_id;
$$;

-- Idempotent catch-up also runs on game entry, so a delayed scheduler cannot lose prizes.
CREATE OR REPLACE FUNCTION public.spark_verb_settle() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.spark_verb_weeks%ROWTYPE; standings jsonb; item jsonb; awarded integer; n integer:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(8301130);
 FOR w IN SELECT * FROM public.spark_verb_weeks WHERE finalized_at IS NULL AND cutoff<=clock_timestamp() ORDER BY week_start FOR UPDATE LOOP
  UPDATE public.spark_verb_runs SET status='expired' WHERE week_start=w.week_start AND status='active';
  standings:=public.spark_verb_ranking(w.week_start);
  FOR item IN SELECT value FROM jsonb_array_elements(standings) WHERE (value->>'prize')::integer>0 LOOP
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor,created_at)
   VALUES('verb-prize-'||w.week_start||'-'||(item->>'studentId'),item->>'studentId',(item->>'prize')::integer,
    'self_study','verb-match-prize','5Blue · '||w.week_start||' · #'||(item->>'place')||' · Level '||(item->>'level')||' · '||round((item->>'elapsedMs')::numeric/1000,2)||'s','system:verb-championship',clock_timestamp())
   ON CONFLICT(id) DO NOTHING;
   GET DIAGNOSTICS awarded=ROW_COUNT;
   IF awarded=1 THEN UPDATE public.spark_students SET balance=balance+(item->>'prize')::integer WHERE id=item->>'studentId'; END IF;
  END LOOP;
  UPDATE public.spark_verb_weeks SET finalized_at=clock_timestamp(),winners=standings WHERE week_start=w.week_start;
  n:=n+1;
 END LOOP;
 RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.spark_verb_summary(p_student text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM public.spark_students WHERE id=p_student AND class='5Blue') THEN
 jsonb_build_object(
  'weekStart',public.spark_verb_week(now()),
  'cutoff',((public.spark_verb_week(now())+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong')-interval '1 minute',
  'nextWeekAt',((public.spark_verb_week(now())+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'serverNow',clock_timestamp(),
  'weeklyPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_verb_runs WHERE student_id=p_student AND week_start=public.spark_verb_week(now())),0),
  'weeklyLimit',5,
  'studentId',p_student,
  'leaderboard',coalesce((SELECT CASE WHEN finalized_at IS NOT NULL THEN winners ELSE public.spark_verb_ranking(week_start) END FROM public.spark_verb_weeks WHERE week_start=public.spark_verb_week(now())),'[]'::jsonb),
  'finalized',coalesce((SELECT finalized_at IS NOT NULL FROM public.spark_verb_weeks WHERE week_start=public.spark_verb_week(now())),false),
  'previous',(SELECT jsonb_build_object('weekStart',week_start,'finalizedAt',finalized_at,'leaderboard',winners) FROM public.spark_verb_weeks WHERE finalized_at IS NOT NULL AND week_start<public.spark_verb_week(now()) ORDER BY week_start DESC LIMIT 1),
  'activeRunId',(SELECT id FROM public.spark_verb_runs WHERE student_id=p_student AND status='active' AND expires_at>clock_timestamp())
 ) ELSE NULL END;
$$;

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
REVOKE ALL ON FUNCTION public.spark_verb_week(timestamptz),public.spark_verb_ranking(date),public.spark_verb_settle(),public.spark_verb_summary(text),public.spark_verb_state(public.spark_verb_runs),public.spark_verb_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_verb_week(timestamptz),public.spark_verb_ranking(date),public.spark_verb_settle(),public.spark_verb_summary(text),public.spark_verb_state(public.spark_verb_runs),public.spark_verb_api(text,jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.spark_verb_deck(integer),public.spark_verb_response(public.spark_verb_runs,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_verb_deck(integer),public.spark_verb_response(public.spark_verb_runs,text) TO service_role;
