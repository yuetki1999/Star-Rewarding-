-- 5Blue Match Madness. Answers, time, weekly caps and prizes are verified in Postgres.
CREATE TABLE public.spark_verbs(base text PRIMARY KEY,past text NOT NULL,participle text NOT NULL,meaning text NOT NULL);
CREATE TABLE public.spark_verb_weeks(
 week_start date PRIMARY KEY, cutoff timestamptz NOT NULL,
 finalized_at timestamptz, winners jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE public.spark_verb_runs(
 id text PRIMARY KEY, student_id text NOT NULL REFERENCES public.spark_students(id),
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
DECLARE w public.spark_verb_weeks%ROWTYPE; winners jsonb; item jsonb; awarded integer; n integer:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(8301130);
 FOR w IN SELECT * FROM public.spark_verb_weeks WHERE finalized_at IS NULL AND cutoff<=clock_timestamp() ORDER BY week_start FOR UPDATE LOOP
  UPDATE public.spark_verb_runs SET status='expired' WHERE week_start=w.week_start AND status='active';
  winners:=public.spark_verb_ranking(w.week_start);
  FOR item IN SELECT value FROM jsonb_array_elements(winners) WHERE (value->>'prize')::integer>0 LOOP
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor,created_at)
   VALUES('verb-prize-'||w.week_start||'-'||(item->>'studentId'),item->>'studentId',(item->>'prize')::integer,
    'self_study','verb-match-prize',jsonb_build_object('weekStart',w.week_start,'place',item->'place','level',item->'level','elapsedMs',item->'elapsedMs')::text,'system:verb-championship',clock_timestamp())
   ON CONFLICT(id) DO NOTHING;
   GET DIAGNOSTICS awarded=ROW_COUNT;
   IF awarded=1 THEN UPDATE public.spark_students SET balance=balance+(item->>'prize')::integer WHERE id=item->>'studentId'; END IF;
  END LOOP;
  UPDATE public.spark_verb_weeks SET finalized_at=clock_timestamp(),winners=winners WHERE week_start=w.week_start;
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

CREATE OR REPLACE FUNCTION public.spark_verb_state(p_run public.spark_verb_runs) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'id',p_run.id,'mode',p_run.mode,'level',p_run.level,'round',p_run.round_no,
  'total',jsonb_array_length(p_run.deck),'matched',p_run.round_no*5,
  'startedAt',p_run.started_at,'expiresAt',p_run.expires_at,'serverNow',clock_timestamp(),
  'status',p_run.status,'elapsedMs',p_run.elapsed_ms,'awardedPoints',p_run.awarded_points,
  'left',CASE WHEN p_run.status='active' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',v->>'leftId','word',v->>'base') ORDER BY v->>'leftOrder') FROM jsonb_array_elements(p_run.deck) WITH ORDINALITY q(v,i) WHERE i>p_run.round_no*5 AND i<=(p_run.round_no+1)*5),'[]'::jsonb) ELSE '[]'::jsonb END,
  'right',CASE WHEN p_run.status='active' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',v->>'rightId','word',v->>p_run.mode) ORDER BY v->>'rightOrder') FROM jsonb_array_elements(p_run.deck) WITH ORDINALITY q(v,i) WHERE i>p_run.round_no*5 AND i<=(p_run.round_no+1)*5),'[]'::jsonb) ELSE '[]'::jsonb END
 );
$$;

CREATE OR REPLACE FUNCTION public.spark_verb_api(p_student text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a public.spark_verb_runs%ROWTYPE; act text:=p_body->>'action'; stamp timestamptz; wk date; cutoff_at timestamptz;
 lvl integer; duration integer; target integer; shuffled jsonb; pair jsonb; verb jsonb; left_seen text[]; right_seen text[]; earned integer; award integer:=0;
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
  IF coalesce(p_body->>'requestId','') !~ '^[a-f0-9-]{36}$' OR coalesce(p_body->>'level','') !~ '^[1-4]$' OR coalesce(p_body->>'mode','') NOT IN ('past','participle') THEN
   RETURN jsonb_build_object('error','INVALID_VERB_GAME','__http',400);
  END IF;
  SELECT * INTO a FROM public.spark_verb_runs WHERE id=p_body->>'requestId';
  IF a.id IS NOT NULL THEN
   IF a.student_id!=p_student OR a.level!=(p_body->>'level')::integer OR a.mode!=p_body->>'mode' THEN RETURN jsonb_build_object('error','VERB_CONFLICT','__http',409); END IF;
  ELSE
   IF stamp>=cutoff_at THEN RETURN jsonb_build_object('error','VERB_WEEK_CLOSED','__http',409); END IF;
   lvl:=(p_body->>'level')::integer; duration:=(ARRAY[90,70,60,40])[lvl]; target:=(ARRAY[20,30,35,40])[lvl];
   INSERT INTO public.spark_verb_weeks(week_start,cutoff) VALUES(wk,cutoff_at) ON CONFLICT(week_start) DO NOTHING;
   SELECT jsonb_agg(to_jsonb(v)||jsonb_build_object('leftId',gen_random_uuid(),'rightId',gen_random_uuid(),'leftOrder',random(),'rightOrder',random()) ORDER BY ord) INTO shuffled
   FROM (SELECT *,row_number() OVER() AS ord FROM (SELECT * FROM public.spark_verbs ORDER BY random() LIMIT target) chosen) v;
   UPDATE public.spark_verb_runs SET status='abandoned' WHERE student_id=p_student AND status='active';
   INSERT INTO public.spark_verb_runs(id,student_id,week_start,mode,level,deck,started_at,expires_at)
   VALUES(p_body->>'requestId',p_student,wk,p_body->>'mode',lvl,shuffled,stamp,least(stamp+make_interval(secs=>duration),cutoff_at)) RETURNING * INTO a;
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
   RETURN jsonb_build_object('verbRun',public.spark_verb_state(a),'verbSummary',public.spark_verb_summary(p_student));
  END IF;
  IF (p_body->>'round')::integer!=a.round_no THEN RETURN jsonb_build_object('error','VERB_CONFLICT','__http',409); END IF;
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
   IF verb IS NULL OR pair->>'leftId'=ANY(left_seen) OR pair->>'rightId'=ANY(right_seen) THEN
    RETURN jsonb_build_object('error','INVALID_VERB_MATCH','__http',400);
   END IF;
   left_seen:=array_append(left_seen,pair->>'leftId');right_seen:=array_append(right_seen,pair->>'rightId');
  END LOOP;
  IF (a.round_no+1)*5=jsonb_array_length(a.deck) THEN
   SELECT coalesce(sum(awarded_points),0) INTO earned FROM public.spark_verb_runs WHERE student_id=p_student AND week_start=a.week_start;
   award:=CASE WHEN earned<5 THEN 1 ELSE 0 END;
   UPDATE public.spark_verb_runs SET round_no=round_no+1,rounds=rounds||jsonb_build_array(p_body->'matches'),status='completed',completed_at=stamp,
    elapsed_ms=greatest(1,ceil(extract(epoch FROM stamp-started_at)*1000)::integer),awarded_points=award WHERE id=a.id RETURNING * INTO a;
   IF award>0 THEN
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor,created_at)
    VALUES('verb-complete-'||a.id,p_student,1,'self_study','verb-match-completion',jsonb_build_object('mode',a.mode,'level',a.level,'weekStart',a.week_start)::text,p_student,stamp);
    UPDATE public.spark_students SET balance=balance+1 WHERE id=p_student;
   END IF;
  ELSE
   UPDATE public.spark_verb_runs SET round_no=round_no+1,rounds=rounds||jsonb_build_array(p_body->'matches') WHERE id=a.id RETURNING * INTO a;
  END IF;
 END IF;
 RETURN jsonb_build_object('verbRun',public.spark_verb_state(a),'verbSummary',public.spark_verb_summary(p_student));
END;
$$;
REVOKE ALL ON FUNCTION public.spark_verb_week(timestamptz),public.spark_verb_ranking(date),public.spark_verb_settle(),public.spark_verb_summary(text),public.spark_verb_state(public.spark_verb_runs),public.spark_verb_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_verb_week(timestamptz),public.spark_verb_ranking(date),public.spark_verb_settle(),public.spark_verb_summary(text),public.spark_verb_state(public.spark_verb_runs),public.spark_verb_api(text,jsonb) TO service_role;

INSERT INTO public.spark_verbs(base,past,participle,meaning) VALUES
('be','was / were','been','是／在'),
('become','became','become','成為'),
('begin','began','begun','開始'),
('break','broke','broken','打破'),
('bring','brought','brought','帶來'),
('buy','bought','bought','購買'),
('come','came','come','來'),
('do','did','done','做'),
('drink','drank','drunk','喝'),
('eat','ate','eaten','吃'),
('find','found','found','找到'),
('get','got','got','得到'),
('give','gave','given','給予'),
('go','went','gone','去'),
('have','had','had','有'),
('know','knew','known','知道'),
('leave','left','left','離開'),
('make','made','made','製作'),
('meet','met','met','見面'),
('read','read','read','閱讀'),
('run','ran','run','跑'),
('say','said','said','說'),
('see','saw','seen','看見'),
('sit','sat','sat','坐'),
('speak','spoke','spoken','說話'),
('swim','swam','swum','游泳'),
('take','took','taken','拿／乘搭'),
('think','thought','thought','想／認為'),
('wear','wore','worn','穿戴'),
('write','wrote','written','寫'),
('ask','asked','asked','問'),
('carry','carried','carried','攜帶'),
('clean','cleaned','cleaned','清潔'),
('enjoy','enjoyed','enjoyed','享受'),
('finish','finished','finished','完成'),
('help','helped','helped','幫助'),
('like','liked','liked','喜歡'),
('live','lived','lived','居住'),
('plan','planned','planned','計劃'),
('play','played','played','玩'),
('practise','practised','practised','練習'),
('stop','stopped','stopped','停止'),
('study','studied','studied','學習'),
('visit','visited','visited','探訪／參觀'),
('watch','watched','watched','觀看');

CREATE OR REPLACE FUNCTION public.spark_study_summary(p_student text) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'day',(now() AT TIME ZONE 'Asia/Hong_Kong')::date,
  'nextResetAt',(((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'allowedLevels',to_jsonb(public.spark_study_levels(p_student)),
  'dailyLimit',10,
  'verbMatch',public.spark_verb_summary(p_student),
  'dailyPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
  'exercises',coalesce((SELECT jsonb_agg(e.profile||jsonb_build_object(
    'id',e.id,'questionCount',coalesce((e.profile->>'questionCount')::integer,jsonb_array_length(e.questions)),
    'todayPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=e.id AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
    'todayBest', (SELECT max(correct*100/jsonb_array_length(questions)) FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=e.id AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date)
  ) ORDER BY e.sort_order) FROM public.spark_study_exercises e WHERE e.active AND (e.profile->>'level')=ANY(public.spark_study_levels(p_student))),'[]'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(r ORDER BY "submittedAt" DESC,id DESC) FROM (
    SELECT id,exercise_id AS "exerciseId",exercise_profile->>'zh' AS zh,exercise_profile->>'en' AS en,exercise_profile->>'level' AS level,correct,jsonb_array_length(questions) AS total,
      awarded_points AS "awardedPoints",target_points AS "targetPoints",submitted_at AS "submittedAt",learning_day AS "learningDay"
    FROM public.spark_study_attempts WHERE student_id=p_student AND submitted_at IS NOT NULL ORDER BY submitted_at DESC,id DESC LIMIT 12
  ) r),'[]'::jsonb)
 );
$$;
CREATE OR REPLACE FUNCTION public.spark_api(p_session text, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 action text:=coalesce(p_body->>'action','read');
 actor_id text; actor_profile jsonb; teacher boolean; result jsonb; study_response jsonb:='{}'::jsonb;
 key text:=p_body->>'requestId'; student text:=p_body->>'studentId'; delta integer; chosen_friends integer:=0; total_cost integer;
 gift public.spark_gifts%ROWTYPE; booking public.spark_redemptions%ROWTYPE;
 hair public.spark_hairstyles%ROWTYPE; hair_item public.spark_hair_items%ROWTYPE; current_avatar public.spark_students%ROWTYPE; chosen_hair_id text; hair_color text;
 outfit public.spark_outfits%ROWTYPE; item public.spark_avatar_items%ROWTYPE; chosen_style text:=p_body->>'style';
 credential public.spark_credentials%ROWTYPE; login_student text;
 old public.spark_ledger%ROWTYPE; selected_slot text:=p_body->>'slot'; allowed_slots jsonb;
BEGIN
 -- Small demo: serialize writes in the transaction to guard balance, stock and pickup capacity.
 IF action NOT IN ('read','message_thread','study_analytics') THEN PERFORM pg_advisory_xact_lock(8301130); END IF;
 IF action='login_options' THEN
  IF coalesce(p_body->>'qrToken','')!='' THEN
   SELECT id INTO login_student FROM public.spark_students WHERE token=p_body->>'qrToken';
   IF login_student IS NULL THEN RETURN jsonb_build_object('error','INVALID_QR','__http',404); END IF;
  END IF;
  RETURN jsonb_build_object('classes',(SELECT jsonb_agg(id ORDER BY sort_order) FROM public.spark_classes),
   'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'zh',zh,'en',en,'class',class,'no',no)||CASE WHEN login_student IS NOT NULL THEN jsonb_build_object('avatar_style',avatar_style,'avatar_outfit',avatar_outfit,'avatar_hair',avatar_hair,'avatar_hair_color',avatar_hair_color,'avatar_version',avatar_version,'avatar_updated_at',avatar_updated_at) ELSE '{}'::jsonb END ORDER BY no,id) FROM public.spark_students WHERE (login_student IS NOT NULL AND id=login_student) OR (login_student IS NULL AND class=p_body->>'classId')),'[]'::jsonb));
 END IF;
 IF action='login' THEN
  SELECT profile INTO actor_profile FROM public.spark_identities WHERE id=p_body->>'identity';
  SELECT * INTO credential FROM public.spark_credentials WHERE identity=p_body->>'identity' FOR UPDATE;
  IF actor_profile IS NULL OR credential.identity IS NULL THEN RETURN jsonb_build_object('error','INVALID_LOGIN','__http',401); END IF;
  IF credential.locked_until>now() THEN RETURN jsonb_build_object('error','LOGIN_LOCKED','__http',429); END IF;
  IF credential.locked_until IS NOT NULL THEN
   UPDATE public.spark_credentials SET failed_attempts=0,locked_until=null WHERE identity=credential.identity;
   credential.failed_attempts:=0;
  END IF;
  IF coalesce(p_body->>'pin','') !~ (CASE WHEN actor_profile->>'role'='teacher' THEN '^[0-9]{8}$' ELSE '^[0-9]{6}$' END)
   OR extensions.crypt(coalesce(p_body->>'pin',''),credential.pin_hash)!=credential.pin_hash
   OR (actor_profile->>'role'='student' AND NOT EXISTS(SELECT 1 FROM public.spark_students WHERE id=credential.identity AND ((coalesce(p_body->>'qrToken','')!='' AND token=p_body->>'qrToken') OR (coalesce(p_body->>'qrToken','')='' AND class=p_body->>'classId')))) THEN
   UPDATE public.spark_credentials SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE null END WHERE identity=credential.identity;
   RETURN jsonb_build_object('error',CASE WHEN credential.failed_attempts+1>=5 THEN 'LOGIN_LOCKED' ELSE 'INVALID_LOGIN' END,'__http',CASE WHEN credential.failed_attempts+1>=5 THEN 429 ELSE 401 END);
  END IF;
  UPDATE public.spark_credentials SET failed_attempts=0,locked_until=null WHERE identity=credential.identity;
  actor_id:=p_body->>'identity';
  DELETE FROM public.spark_sessions WHERE expires_at<now();
  INSERT INTO public.spark_sessions(id,identity,expires_at) VALUES(p_session,actor_id,now()+CASE WHEN actor_profile->>'role'='teacher' AND p_body->'rememberMe'='true'::jsonb THEN interval '30 days' ELSE interval '8 hours' END);
 ELSE
  SELECT i.id,i.profile INTO actor_id,actor_profile FROM public.spark_sessions s JOIN public.spark_identities i ON i.id=s.identity WHERE s.id=p_session AND s.expires_at>now();
  IF actor_id IS NULL THEN
   IF action='read' THEN RETURN jsonb_build_object('user',null); END IF;
   RETURN jsonb_build_object('error','UNAUTHORIZED','__http',401);
  END IF;
 END IF;
 teacher:=actor_profile->>'role'='teacher';
 IF action='scan_points' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  SELECT id INTO student FROM public.spark_students WHERE token=p_body->>'qrToken';
  IF student IS NULL THEN RETURN jsonb_build_object('error','INVALID_QR','__http',404); END IF;
  action:='points';
 END IF;
 IF action LIKE 'verb_%' THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  RETURN public.spark_verb_api(actor_id,p_body);
 END IF;
 IF action='study_analytics' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  RETURN public.spark_teacher_analytics(actor_id,p_body);
 END IF;
 IF action='logout' THEN DELETE FROM public.spark_sessions WHERE id=p_session;RETURN jsonb_build_object('ok',true); END IF;
 SELECT jsonb_agg(to_char(d,'YYYY-MM-DD')||'T'||tm||':00+08:00' ORDER BY d,tm) INTO allowed_slots
 FROM generate_series((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1,(now() AT TIME ZONE 'Asia/Hong_Kong')::date+21,interval '1 day') d
 CROSS JOIN unnest(ARRAY['12:30','15:30','16:00']) tm WHERE extract(isodow FROM d)<6;
 IF action IN ('message_thread','message_send','message_read') THEN
  study_response:=public.spark_message_api(actor_id,p_body);
  IF study_response ? 'error' THEN RETURN study_response; END IF;
 ELSIF action IN ('study_start','study_submit','study_game_begin','study_game_round','study_speak') THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  study_response:=public.spark_study_api(actor_id,p_body);
  IF study_response ? 'error' THEN RETURN study_response; END IF;
 ELSIF action IN ('avatar_save','avatar_buy','hair_buy') THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF chosen_style IS NULL OR chosen_style NOT IN ('boy','girl') THEN RETURN jsonb_build_object('error','INVALID_AVATAR','__http',400); END IF;
  SELECT * INTO current_avatar FROM public.spark_students WHERE id=actor_id;
  SELECT * INTO outfit FROM public.spark_outfits WHERE id=CASE WHEN action='hair_buy' AND NOT(p_body ? 'outfitId') THEN current_avatar.avatar_outfit ELSE p_body->>'outfitId' END;
  IF outfit.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_AVATAR','__http',400); END IF;
  chosen_hair_id:=CASE WHEN p_body ? 'hairId' THEN p_body->>'hairId' ELSE current_avatar.avatar_hair END;
  SELECT * INTO hair FROM public.spark_hairstyles WHERE id=chosen_hair_id;
  -- Old clients may change avatar style without sending hair fields.
  IF NOT(p_body ? 'hairId') AND hair.style NOT IN ('any',chosen_style) THEN SELECT * INTO hair FROM public.spark_hairstyles WHERE id='original'; END IF;
  IF hair.id IS NULL OR hair.style NOT IN ('any',chosen_style) THEN RETURN jsonb_build_object('error','INVALID_HAIR','__http',400); END IF;
  hair_color:=lower(CASE WHEN p_body ? 'hairColor' THEN p_body->>'hairColor' ELSE current_avatar.avatar_hair_color END);
  IF hair_color IS NULL OR hair_color !~ '^#[0-9a-f]{6}$' THEN RETURN jsonb_build_object('error','INVALID_HAIR_COLOR','__http',400); END IF;
  IF action!='hair_buy' AND hair.cost>0 AND NOT EXISTS(SELECT 1 FROM public.spark_hair_items WHERE student_id=actor_id AND hair_id=hair.id) THEN RETURN jsonb_build_object('error','HAIR_LOCKED','__http',403); END IF;
  IF action='avatar_buy' THEN
   IF outfit.cost=0 THEN RETURN jsonb_build_object('error','FREE_OUTFIT','__http',400); END IF;
   IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' THEN RETURN jsonb_build_object('error','INVALID_REQUEST','__http',400); END IF;
   SELECT * INTO item FROM public.spark_avatar_items WHERE purchase_id=key;
   IF item.student_id IS NOT NULL AND (item.student_id!=actor_id OR item.outfit_id!=outfit.id) THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
   IF NOT EXISTS(SELECT 1 FROM public.spark_avatar_items WHERE student_id=actor_id AND outfit_id=outfit.id) THEN
    IF NOT public.spark_outfit_on_sale(outfit.sale_month,now()) THEN RETURN jsonb_build_object('error','OUTFIT_NOT_IN_SEASON','__http',409); END IF;
    IF (SELECT balance FROM public.spark_students WHERE id=actor_id)<outfit.cost THEN RETURN jsonb_build_object('error','INSUFFICIENT_POINTS','__http',409); END IF;
    INSERT INTO public.spark_avatar_items(student_id,outfit_id,purchase_id,cost_paid) VALUES(actor_id,outfit.id,key,outfit.cost);
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,actor) VALUES('avatar-'||key,actor_id,-outfit.cost,'avatar',outfit.id,actor_id);
    UPDATE public.spark_students SET balance=balance-outfit.cost WHERE id=actor_id;
   END IF;
  ELSIF outfit.cost>0 AND NOT EXISTS(SELECT 1 FROM public.spark_avatar_items WHERE student_id=actor_id AND outfit_id=outfit.id) THEN RETURN jsonb_build_object('error','OUTFIT_LOCKED','__http',403);
  END IF;
  IF action='hair_buy' THEN
   IF hair.cost=0 THEN RETURN jsonb_build_object('error','FREE_HAIR','__http',400); END IF;
   IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' THEN RETURN jsonb_build_object('error','INVALID_REQUEST','__http',400); END IF;
   SELECT * INTO hair_item FROM public.spark_hair_items WHERE purchase_id=key;
   IF hair_item.student_id IS NOT NULL AND (hair_item.student_id!=actor_id OR hair_item.hair_id!=hair.id) THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
   IF NOT EXISTS(SELECT 1 FROM public.spark_hair_items WHERE student_id=actor_id AND hair_id=hair.id) THEN
    IF current_avatar.balance<hair.cost THEN RETURN jsonb_build_object('error','INSUFFICIENT_POINTS','__http',409); END IF;
    INSERT INTO public.spark_hair_items(student_id,hair_id,purchase_id,cost_paid) VALUES(actor_id,hair.id,key,hair.cost);
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,actor) VALUES('hair-'||key,actor_id,-hair.cost,'avatar',hair.id,actor_id);
    UPDATE public.spark_students SET balance=balance-hair.cost WHERE id=actor_id;
   END IF;
  END IF;
  UPDATE public.spark_students SET avatar_style=chosen_style,avatar_outfit=outfit.id,avatar_hair=hair.id,avatar_hair_color=hair_color,avatar_version=avatar_version+1,avatar_updated_at=now() WHERE id=actor_id AND (avatar_style!=chosen_style OR avatar_outfit!=outfit.id OR avatar_hair!=hair.id OR avatar_hair_color!=hair_color);
 ELSIF action='pin_reset' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.spark_students WHERE id=student) OR coalesce(p_body->>'newPin','') !~ '^[0-9]{6}$' THEN RETURN jsonb_build_object('error','INVALID_PIN','__http',400); END IF;
  INSERT INTO public.spark_credentials(identity,pin_hash) VALUES(student,extensions.crypt(p_body->>'newPin',extensions.gen_salt('bf',10))) ON CONFLICT(identity) DO UPDATE SET pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null;
  DELETE FROM public.spark_sessions WHERE identity=student;
 ELSIF action='points' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' OR jsonb_typeof(p_body->'delta')!='number' OR (p_body->>'delta') !~ '^-?[0-9]{1,4}$' THEN RETURN jsonb_build_object('error','INVALID_AMOUNT','__http',400); END IF;
  delta:=(p_body->>'delta')::integer;
  IF delta=0 OR abs(delta)>1000 OR length(coalesce(p_body->>'note',''))>200 THEN RETURN jsonb_build_object('error','INVALID_AMOUNT','__http',400); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.spark_students WHERE id=student) OR NOT EXISTS(SELECT 1 FROM public.spark_reasons WHERE id=p_body->>'reason' AND category=p_body->>'category' AND sign=sign(delta)) THEN RETURN jsonb_build_object('error','INVALID_REASON','__http',400); END IF;
  SELECT * INTO old FROM public.spark_ledger WHERE id=key;
  IF old.id IS NULL THEN
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor) VALUES(key,student,delta,p_body->>'category',p_body->>'reason',trim(coalesce(p_body->>'note','')),actor_id);
   UPDATE public.spark_students SET balance=balance+delta WHERE id=student;
  ELSIF old.student_id!=student OR old.delta!=delta OR old.category!=p_body->>'category' OR old.reason!=p_body->>'reason' OR old.note!=trim(coalesce(p_body->>'note','')) THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409);
  END IF;
 ELSIF action='redeem' THEN
  IF p_body ? 'friendCount' THEN
   IF jsonb_typeof(p_body->'friendCount') IS DISTINCT FROM 'number' OR coalesce(p_body->>'friendCount','') !~ '^[01]$' THEN RETURN jsonb_build_object('error','INVALID_FRIEND','__http',400); END IF;
   chosen_friends:=(p_body->>'friendCount')::integer;
  END IF;
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' OR NOT (allowed_slots ? coalesce(selected_slot,'')) THEN RETURN jsonb_build_object('error','INVALID_BOOKING','__http',400); END IF;
  SELECT * INTO booking FROM public.spark_redemptions WHERE id=key;
  IF booking.id IS NOT NULL THEN
   IF booking.student_id!=actor_id OR booking.gift_id!=p_body->>'giftId' OR booking.slot!=selected_slot OR booking.friend_count!=chosen_friends THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
  ELSE
   SELECT * INTO gift FROM public.spark_gifts WHERE id=p_body->>'giftId';
   IF gift.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_BOOKING','__http',400); END IF;
   IF NOT gift.active THEN RETURN jsonb_build_object('error','GIFT_UNAVAILABLE','__http',409); END IF;
   IF chosen_friends=1 AND gift.friend_cost<=0 THEN RETURN jsonb_build_object('error','INVALID_FRIEND','__http',400); END IF;
   total_cost:=gift.cost+chosen_friends*gift.friend_cost;
   IF (SELECT balance FROM public.spark_students WHERE id=actor_id)<total_cost THEN RETURN jsonb_build_object('error','INSUFFICIENT_POINTS','__http',409); END IF;
   IF gift.stock IS NOT NULL AND gift.stock<1 THEN RETURN jsonb_build_object('error','OUT_OF_STOCK','__http',409); END IF;
   IF (SELECT count(*) FROM public.spark_redemptions WHERE slot=selected_slot AND status!='cancelled')>=3 THEN RETURN jsonb_build_object('error','SLOT_FULL','__http',409); END IF;
   INSERT INTO public.spark_redemptions(id,student_id,gift_id,cost,slot,friend_count) VALUES(key,actor_id,gift.id,total_cost,selected_slot,chosen_friends);
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor) VALUES('redeem-'||key,actor_id,-total_cost,'redemption',gift.id,CASE WHEN chosen_friends=1 THEN '包括多 1 位朋友 / Includes one extra friend' ELSE '' END,actor_id);
   UPDATE public.spark_students SET balance=balance-total_cost WHERE id=actor_id;
   UPDATE public.spark_gifts SET stock=stock-1 WHERE id=gift.id AND stock IS NOT NULL;
  END IF;
 ELSIF action IN ('cancel','collect') THEN
  SELECT * INTO booking FROM public.spark_redemptions WHERE id=p_body->>'id';
  IF booking.id IS NULL THEN RETURN jsonb_build_object('error','NOT_FOUND','__http',404); END IF;
  IF (action='collect' AND NOT teacher) OR (NOT teacher AND booking.student_id!=actor_id) THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF booking.status='reserved' THEN
   UPDATE public.spark_redemptions SET status=CASE WHEN action='cancel' THEN 'cancelled' ELSE 'collected' END,updated_at=now() WHERE id=booking.id;
   IF action='cancel' THEN
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,actor) VALUES('refund-'||booking.id,booking.student_id,booking.cost,'refund',booking.gift_id,actor_id);
    UPDATE public.spark_students SET balance=balance+booking.cost WHERE id=booking.student_id;
    UPDATE public.spark_gifts SET stock=stock+1 WHERE id=booking.gift_id AND stock IS NOT NULL;
   END IF;
  ELSIF booking.status!=(CASE WHEN action='cancel' THEN 'cancelled' ELSE 'collected' END) THEN RETURN jsonb_build_object('error','INVALID_STATUS','__http',409);
  END IF;
 ELSIF action='export' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
 ELSIF action NOT IN ('read','login') THEN RETURN jsonb_build_object('error','INVALID_ACTION','__http',400);
 END IF;
 SELECT jsonb_build_object('user',actor_profile,
 'messageBox',public.spark_message_summary(actor_id),
 'selfStudy',CASE WHEN teacher THEN null ELSE public.spark_study_summary(actor_id) END,
 'outfits',(SELECT jsonb_agg(to_jsonb(o)||jsonb_build_object('availableToBuy',public.spark_outfit_on_sale(o.sale_month,now())) ORDER BY cost,id) FROM public.spark_outfits o),
 'hairstyles',(SELECT jsonb_agg(to_jsonb(h) ORDER BY sort_order) FROM public.spark_hairstyles h),
 'ownedHairstyles',coalesce((SELECT jsonb_agg(id ORDER BY sort_order) FROM public.spark_hairstyles WHERE cost=0 OR EXISTS(SELECT 1 FROM public.spark_hair_items WHERE student_id=actor_id AND hair_id=id)),'[]'::jsonb),
 'ownedOutfits',coalesce((SELECT jsonb_agg(id ORDER BY id) FROM public.spark_outfits WHERE cost=0 OR EXISTS(SELECT 1 FROM public.spark_avatar_items WHERE student_id=actor_id AND outfit_id=id)),'[]'::jsonb),
 'classes',(SELECT jsonb_agg(id ORDER BY sort_order) FROM public.spark_classes),
 'students',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY id) FROM public.spark_students s WHERE teacher OR id=actor_id),'[]'::jsonb),
 -- Classmates are a separate allowlist projection; students still contains only the viewer.
 -- Resolve the class from the authenticated actor, never from client-supplied fields.
 'classmates',CASE WHEN teacher THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object(
  'id',s.id,'zh',s.zh,'en',s.en,'class',s.class,'no',s.no,
  'avatar_style',s.avatar_style,'avatar_outfit',s.avatar_outfit,'avatar_hair',s.avatar_hair,
  'avatar_hair_color',s.avatar_hair_color,'avatar_version',s.avatar_version,'avatar_updated_at',s.avatar_updated_at
 ) ORDER BY CASE WHEN s.no ~ '^[0-9]+$' THEN s.no::numeric ELSE 2147483647 END,s.no,s.en,s.id)
 FROM public.spark_students s WHERE s.class=(SELECT class FROM public.spark_students WHERE id=actor_id)),'[]'::jsonb) END,
 'ledger',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY created_at DESC,id DESC) FROM public.spark_ledger l WHERE teacher OR student_id=actor_id),'[]'::jsonb),
 'redemptions',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC,id DESC) FROM public.spark_redemptions r WHERE teacher OR student_id=actor_id),'[]'::jsonb),
 'gifts',(SELECT jsonb_agg(profile||jsonb_build_object('cost',cost,'stock',stock,'active',active,'sortOrder',sort_order,'friendCost',friend_cost) ORDER BY active DESC,sort_order,cost,id) FROM public.spark_gifts),
 'slots',(SELECT jsonb_agg(jsonb_build_object('slot',v,'remaining',greatest(0,3-(SELECT count(*) FROM public.spark_redemptions WHERE slot=v AND status!='cancelled'))) ORDER BY v) FROM jsonb_array_elements_text(allowed_slots) v),
 'serverTime',now()) INTO result;
 IF action='export' THEN result:=result||jsonb_build_object('schemaVersion',10,'verbRuns',(SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) FROM public.spark_verb_runs v),'verbWeeks',(SELECT coalesce(jsonb_agg(to_jsonb(w)),'[]'::jsonb) FROM public.spark_verb_weeks w),'privateMessages',CASE WHEN actor_id='teacher-01' THEN (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY created_at,id),'[]'::jsonb) FROM public.spark_messages m) ELSE '[]'::jsonb END,'hairItems',(SELECT coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) FROM public.spark_hair_items h),'studyAttempts',(SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) FROM public.spark_study_attempts a),'exportedAt',now(),'avatarItems',(SELECT coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) FROM public.spark_avatar_items i)); END IF;
 IF action='pin_reset' THEN result:=result||jsonb_build_object('issuedPin',p_body->>'newPin'); END IF;
 RETURN result||study_response;
END;
$function$;

-- Check once a minute: Sunday 23:59 HKT settles immediately; other runs are a cheap catch-up check.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('spark-verb-weekly-settlement','* * * * *','SELECT public.spark_verb_settle();');
