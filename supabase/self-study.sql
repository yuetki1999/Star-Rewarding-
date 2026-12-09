-- Private question bank and permanent practice history. Only the server role can access these.
CREATE TABLE public.spark_study_exercises (
 id text PRIMARY KEY, profile jsonb NOT NULL, questions jsonb NOT NULL CHECK(jsonb_array_length(questions) IN (5,8,10,13,24)),
 sort_order integer NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.spark_study_attempts (
 id text PRIMARY KEY, student_id text NOT NULL REFERENCES public.spark_students(id),
 exercise_id text NOT NULL REFERENCES public.spark_study_exercises(id), exercise_profile jsonb NOT NULL,
 questions jsonb NOT NULL, progress jsonb NOT NULL DEFAULT '{}'::jsonb, answers jsonb, correct integer CHECK(correct BETWEEN 0 AND jsonb_array_length(questions)),
 target_points integer CHECK(target_points BETWEEN 0 AND 2), awarded_points integer CHECK(awarded_points BETWEEN 0 AND 2),
 learning_day date, created_at timestamptz NOT NULL DEFAULT now(), submitted_at timestamptz,
 CHECK((submitted_at IS NULL AND answers IS NULL AND learning_day IS NULL AND correct IS NULL AND target_points IS NULL AND awarded_points IS NULL)
   OR (submitted_at IS NOT NULL AND answers IS NOT NULL AND learning_day IS NOT NULL AND correct IS NOT NULL AND target_points IS NOT NULL AND awarded_points IS NOT NULL))
);
CREATE UNIQUE INDEX spark_study_pending ON public.spark_study_attempts(student_id,exercise_id) WHERE submitted_at IS NULL;
CREATE INDEX spark_study_daily ON public.spark_study_attempts(student_id,learning_day,exercise_id) WHERE submitted_at IS NOT NULL;
CREATE INDEX spark_study_exercise ON public.spark_study_attempts(exercise_id);
ALTER TABLE public.spark_study_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_study_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_study_exercises,public.spark_study_attempts FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_study_exercises,public.spark_study_attempts TO service_role;

-- Grade access is derived from the authenticated student's stored class.
-- Only the original fictional 7A test class can exercise both year groups.
CREATE OR REPLACE FUNCTION public.spark_study_levels(p_student text) RETURNS text[]
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE
  WHEN class='7A' THEN ARRAY['P3','P5']
  WHEN substring(class FROM '^[0-9]+')='3' THEN ARRAY['P3']
  WHEN substring(class FROM '^[0-9]+')='5' THEN ARRAY['P5']
  ELSE ARRAY[]::text[] END FROM public.spark_students WHERE id=p_student),ARRAY[]::text[]);
$$;
REVOKE ALL ON FUNCTION public.spark_study_levels(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_levels(text) TO service_role;

CREATE OR REPLACE FUNCTION public.spark_study_week(p_at timestamptz) RETURNS date
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT date_trunc('week',p_at AT TIME ZONE 'Asia/Hong_Kong')::date;
$$;
REVOKE ALL ON FUNCTION public.spark_study_week(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_week(timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.spark_study_summary(p_student text) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'day',(now() AT TIME ZONE 'Asia/Hong_Kong')::date,
  'nextResetAt',(((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'allowedLevels',to_jsonb(public.spark_study_levels(p_student)),
  'weekStart',public.spark_study_week(now()),
  'nextWeekResetAt',((public.spark_study_week(now())+7)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'exerciseWeeklyLimit',2,
  'dailyLimit',10,
  'dailyPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
  'exercises',coalesce((SELECT jsonb_agg(e.profile||jsonb_build_object(
    'id',e.id,'questionCount',coalesce((e.profile->>'questionCount')::integer,jsonb_array_length(e.questions)),
    'weekPoints',least(2,coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=e.id AND learning_day BETWEEN public.spark_study_week(now()) AND (now() AT TIME ZONE 'Asia/Hong_Kong')::date),0)),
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


-- Healthy Eating progress is private, authenticated and never supplied by the client.
CREATE OR REPLACE FUNCTION public.spark_healthy_state(p_attempt public.spark_study_attempts) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'started',p_attempt.progress ? 'gameStartedAt',
  'remainingMs',CASE WHEN p_attempt.progress ? 'gameStartedAt' THEN greatest(0,ceil(60000-extract(epoch FROM (clock_timestamp()-(p_attempt.progress->>'gameStartedAt')::timestamptz))*1000))::integer ELSE 60000 END,
  'rounds',coalesce(p_attempt.progress->'rounds','{}'::jsonb),
  'spoken',coalesce(p_attempt.progress->'spoken','[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.spark_healthy_state(public.spark_study_attempts) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_healthy_state(public.spark_study_attempts) TO service_role;

-- Chapter 6 advice: match grammar while ignoring punctuation/case and expanding the negative form.
CREATE OR REPLACE FUNCTION public.spark_should_normalize(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT regexp_replace(regexp_replace(btrim(regexp_replace(lower(replace(replace(replace(p_text,'’',''''),'‘',''''),'`','''')),'[.,!?;:]',' ','g')),'\s+',' ','g'),'\mshould not\M','shouldn''t','g');
$$;
REVOKE ALL ON FUNCTION public.spark_should_normalize(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_should_normalize(text) TO service_role;

CREATE OR REPLACE FUNCTION public.spark_study_api(p_student text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 action text:=p_body->>'action'; ex public.spark_study_exercises%ROWTYPE; a public.spark_study_attempts%ROWTYPE;
 q jsonb; options jsonb; snapshot jsonb:='[]'::jsonb; chosen jsonb; n integer; answer_index integer; question_total integer; response_text text; answer_norm text; item jsonb;
 elapsed numeric; round_no integer; photo_no integer; speech_index integer; spoken jsonb; speech_text text; is_correct boolean;
 correct_count integer:=0; target integer; earned integer; previous integer; award integer;
 today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date;
BEGIN
 -- The parent API authenticates p_student and holds the shared write lock.

 IF action IN ('study_game_begin','study_game_round','study_speak') THEN
  SELECT * INTO a FROM public.spark_study_attempts WHERE id=p_body->>'attemptId' AND student_id=p_student FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_ATTEMPT','__http',404); END IF;
  -- Animal Catch: sequential first-choice records, resumed without reshuffling.
  IF a.exercise_profile->>'unitId'='animal-world' AND action IN ('study_game_begin','study_game_round') THEN
   IF a.exercise_profile->>'format' IS DISTINCT FROM 'catch'
    OR NOT coalesce((a.exercise_profile->>'level')=ANY(public.spark_study_levels(p_student)),false)
    OR NOT EXISTS(SELECT 1 FROM public.spark_study_exercises e WHERE e.id=a.exercise_id AND e.active)
    THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;
   IF a.submitted_at IS NOT NULL THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
   IF action='study_game_begin' THEN
    IF NOT(a.progress ? 'gameStartedAt') THEN
     UPDATE public.spark_study_attempts SET progress=jsonb_build_object('gameStartedAt',clock_timestamp(),'rounds','{}'::jsonb) WHERE id=a.id RETURNING * INTO a;
    END IF;
   ELSE
    IF NOT(a.progress ? 'gameStartedAt') OR coalesce(p_body->>'round','') !~ '^[0-9]$'
     OR coalesce(p_body->>'photo','') !~ '^(-1|[0-9]|1[0-2])$' THEN RETURN jsonb_build_object('error','INVALID_GAME_ROUND','__http',400); END IF;
    round_no:=(p_body->>'round')::integer; photo_no:=(p_body->>'photo')::integer;
    IF photo_no<>-1 AND NOT(a.questions->round_no->'choices') @> to_jsonb(photo_no) THEN RETURN jsonb_build_object('error','INVALID_GAME_ROUND','__http',400); END IF;
    IF (a.progress->'rounds') ? round_no::text THEN
     IF (a.progress->'rounds'->>round_no::text)::integer<>photo_no THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
    ELSE
     IF round_no<>(SELECT count(*) FROM jsonb_object_keys(a.progress->'rounds')) THEN RETURN jsonb_build_object('error','INVALID_GAME_ROUND','__http',409); END IF;
     UPDATE public.spark_study_attempts SET progress=jsonb_set(progress,'{rounds}',(progress->'rounds')||jsonb_build_object(round_no::text,photo_no)) WHERE id=a.id RETURNING * INTO a;
    END IF;
   END IF;
   RETURN jsonb_build_object('healthyState',public.spark_healthy_state(a));
  END IF;
  IF a.exercise_profile->>'unitId' IS DISTINCT FROM 'healthy-eating'
   OR NOT coalesce((a.exercise_profile->>'level')=ANY(public.spark_study_levels(p_student)),false)
   OR NOT EXISTS(SELECT 1 FROM public.spark_study_exercises e WHERE e.id=a.exercise_id AND e.active)
   THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;
  IF a.submitted_at IS NOT NULL THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
  IF action IN ('study_game_begin','study_game_round') THEN
   IF a.exercise_profile->>'format' IS DISTINCT FROM 'catch' THEN RETURN jsonb_build_object('error','INVALID_ACTION','__http',400); END IF;
   IF action='study_game_begin' THEN
    IF NOT (a.progress ? 'gameStartedAt') THEN
     UPDATE public.spark_study_attempts SET progress=jsonb_build_object('gameStartedAt',clock_timestamp(),'rounds','{}'::jsonb) WHERE id=a.id RETURNING * INTO a;
    END IF;
   ELSE
    IF NOT (a.progress ? 'gameStartedAt') OR coalesce(p_body->>'round','') !~ '^[0-9]$'
     OR coalesce(p_body->>'photo','') !~ '^(-1|[0-9]|1[0-9]|2[0-3])$' THEN RETURN jsonb_build_object('error','INVALID_GAME_ROUND','__http',400); END IF;
    round_no:=(p_body->>'round')::integer; photo_no:=(p_body->>'photo')::integer;
    IF photo_no<>-1 AND NOT (a.questions->round_no->'choices') @> to_jsonb(photo_no) THEN RETURN jsonb_build_object('error','INVALID_GAME_ROUND','__http',400); END IF;
    IF (a.progress->'rounds') ? round_no::text THEN
     IF (a.progress->'rounds'->>round_no::text)::integer<>photo_no THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
    ELSE
     elapsed:=extract(epoch FROM (clock_timestamp()-(a.progress->>'gameStartedAt')::timestamptz));
     -- The food reaches the basket at 4.5s in each six-second round; allow network grace.
     IF elapsed<round_no*6+3.5 OR elapsed>round_no*6+7.5 THEN RETURN jsonb_build_object('error','GAME_ROUND_EXPIRED','__http',409); END IF;
     UPDATE public.spark_study_attempts SET progress=jsonb_set(progress,'{rounds}',(progress->'rounds')||jsonb_build_object(round_no::text,photo_no)) WHERE id=a.id RETURNING * INTO a;
    END IF;
   END IF;
   RETURN jsonb_build_object('healthyState',public.spark_healthy_state(a));
  END IF;
  IF a.exercise_profile->>'format' IS DISTINCT FROM 'speak' THEN RETURN jsonb_build_object('error','INVALID_ACTION','__http',400); END IF;
  IF coalesce(p_body->>'index','') !~ '^[0-9]$' OR jsonb_typeof(p_body->'transcript') IS DISTINCT FROM 'string' OR char_length(p_body->>'transcript')>80
   THEN RETURN jsonb_build_object('error','INVALID_SPEECH','__http',400); END IF;
  speech_index:=(p_body->>'index')::integer; spoken:=coalesce(a.progress->'spoken','[]'::jsonb);
  speech_text:=regexp_replace(lower(btrim(p_body->>'transcript')),'[.!?,]+$','','g');
  speech_text:=regexp_replace(speech_text,'\s+',' ','g');
  IF speech_index>jsonb_array_length(spoken) THEN RETURN jsonb_build_object('error','SPEECH_LOCKED','__http',409); END IF;
  q:=a.questions->speech_index;
  is_correct:=speech_text=q->>'answerText' OR coalesce((q->'acceptedAnswers') ? speech_text,false);
  IF is_correct AND speech_index=jsonb_array_length(spoken) THEN
   UPDATE public.spark_study_attempts SET progress=jsonb_set(progress,'{spoken}',spoken||jsonb_build_array(q->>'answerText')) WHERE id=a.id RETURNING * INTO a;
  END IF;
  RETURN jsonb_build_object('healthyState',public.spark_healthy_state(a),'studySpeech',jsonb_build_object('correct',is_correct,'heard',speech_text));
 END IF;
 IF action='study_start' THEN
  SELECT * INTO ex FROM public.spark_study_exercises WHERE id=p_body->>'exerciseId';
  IF ex.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_EXERCISE','__http',404); END IF;
  IF NOT ex.active OR NOT coalesce((ex.profile->>'level')=ANY(public.spark_study_levels(p_student)),false) THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;
  SELECT * INTO a FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=ex.id AND submitted_at IS NULL;
  IF a.id IS NULL THEN
   IF ex.profile->>'unitId' IN ('healthy-eating','animal-world') THEN
    FOR item IN SELECT value FROM jsonb_array_elements(ex.questions) ORDER BY random() LIMIT 10 LOOP
     IF item ? 'choices' THEN
      SELECT jsonb_agg(value ORDER BY random()) INTO options FROM jsonb_array_elements(item->'choices');
      item:=item||jsonb_build_object('choices',options);
     END IF;
     snapshot:=snapshot||jsonb_build_array(item);
    END LOOP;
   ELSIF ex.profile->>'unitId'='healthy-grammar' THEN
    SELECT jsonb_agg(value ORDER BY random()) INTO snapshot FROM jsonb_array_elements(ex.questions);
   ELSIF ex.profile->>'family'='grammar' AND ex.profile->>'format'='prepositions' THEN
    SELECT jsonb_agg(value ORDER BY random()) INTO snapshot FROM jsonb_array_elements(ex.questions);
   ELSIF ex.profile->>'family'='grammar' THEN
    snapshot:=ex.questions; -- Preserve the numbered recipe order.
   ELSIF ex.profile->>'family'='vocabulary' THEN
    snapshot:='[]'::jsonb;
    FOR item IN SELECT value FROM jsonb_array_elements(ex.questions) ORDER BY random() LOOP
     IF jsonb_typeof(item->'options')='array' AND jsonb_array_length(item->'options')>0 THEN
      SELECT jsonb_agg(value ORDER BY random()) INTO options FROM jsonb_array_elements(item->'options');
      snapshot:=snapshot||jsonb_build_array(item||jsonb_build_object('options',options));
     ELSE
      snapshot:=snapshot||jsonb_build_array(item);
     END IF;
    END LOOP;
   ELSE
   FOR q IN SELECT value FROM jsonb_array_elements(ex.questions) LOOP
    SELECT jsonb_agg(value ORDER BY random()) INTO options FROM jsonb_array_elements(q->'options');
    SELECT ordinality::integer-1 INTO answer_index FROM jsonb_array_elements(options) WITH ORDINALITY WHERE value=q->'options'->(q->>'answer')::integer;
    snapshot:=snapshot||jsonb_build_array(q||jsonb_build_object('options',options,'answer',answer_index));
   END LOOP;
   END IF;
   INSERT INTO public.spark_study_attempts(id,student_id,exercise_id,exercise_profile,questions)
     VALUES(gen_random_uuid()::text,p_student,ex.id,ex.profile,snapshot) RETURNING * INTO a;
  END IF;
  RETURN jsonb_build_object('studyAttempt',a.exercise_profile||jsonb_build_object('id',a.id,'exerciseId',a.exercise_id,
   'questions',(SELECT jsonb_agg(value-'answer'-'indicator'-'acceptedAnswers'-'answerText'-'transcript'-'explanationZh'-'explanationEn' ORDER BY ordinality) FROM jsonb_array_elements(a.questions) WITH ORDINALITY))||CASE WHEN a.exercise_profile->>'format' IN ('match','cloze','listen-choose') THEN jsonb_build_object('wordBank',(SELECT jsonb_agg(qv->>'answerText' ORDER BY qv->>'answerText') FROM jsonb_array_elements(a.questions) qv)) ELSE '{}'::jsonb END||CASE WHEN a.exercise_profile->>'unitId' IN ('healthy-eating','animal-world') THEN jsonb_build_object('healthyState',public.spark_healthy_state(a)) ELSE '{}'::jsonb END);
 ELSIF action='study_submit' THEN
  SELECT * INTO a FROM public.spark_study_attempts WHERE id=p_body->>'attemptId' AND student_id=p_student FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_ATTEMPT','__http',404); END IF;
  IF NOT coalesce((a.exercise_profile->>'level')=ANY(public.spark_study_levels(p_student)),false)
   OR NOT EXISTS(SELECT 1 FROM public.spark_study_exercises current_ex WHERE current_ex.id=a.exercise_id AND current_ex.active) THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;

  IF a.exercise_profile->>'unitId'='animal-world' AND a.exercise_profile->>'format'='catch' THEN
   IF NOT(a.progress ? 'gameStartedAt') OR (SELECT count(*) FROM jsonb_object_keys(coalesce(a.progress->'rounds','{}'::jsonb)))<>jsonb_array_length(a.questions)
    THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
   SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN (a.progress->'rounds'->>((ord-1)::text))::integer=(qv->>'photo')::integer THEN qv->>'answerText' ELSE '__miss__' END) ORDER BY ord)
    INTO chosen FROM jsonb_array_elements(a.questions) WITH ORDINALITY t(qv,ord);
   p_body:=jsonb_set(p_body,'{answers}',chosen);
  END IF;
  IF a.exercise_profile->>'unitId'='healthy-eating' THEN
   IF a.exercise_profile->>'format'='catch' THEN
    IF NOT(a.progress ? 'gameStartedAt') OR clock_timestamp()<(a.progress->>'gameStartedAt')::timestamptz+interval '60 seconds'
     THEN RETURN jsonb_build_object('error','GAME_RUNNING','__http',409); END IF;
    -- Grade the locked round records, never client-supplied answer text or score.
    SELECT jsonb_agg(jsonb_build_object('text',CASE WHEN (a.progress->'rounds'->>((ord-1)::text))::integer=(qv->>'photo')::integer THEN qv->>'answerText' ELSE '__miss__' END) ORDER BY ord)
     INTO chosen FROM jsonb_array_elements(a.questions) WITH ORDINALITY t(qv,ord);
    p_body:=jsonb_set(p_body,'{answers}',chosen);
   ELSIF a.exercise_profile->>'format'='speak' THEN
    IF jsonb_array_length(coalesce(a.progress->'spoken','[]'::jsonb))<>jsonb_array_length(a.questions)
     THEN RETURN jsonb_build_object('error','SPEECH_LOCKED','__http',409); END IF;
    SELECT jsonb_agg(jsonb_build_object('text',v) ORDER BY ord) INTO chosen FROM jsonb_array_elements(a.progress->'spoken') WITH ORDINALITY t(v,ord);
    p_body:=jsonb_set(p_body,'{answers}',chosen);
   END IF;
  END IF;
  IF a.submitted_at IS NOT NULL THEN
   IF a.answers IS DISTINCT FROM p_body->'answers' THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
  ELSE
   IF jsonb_typeof(p_body->'answers') IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
   IF jsonb_array_length(p_body->'answers')!=jsonb_array_length(a.questions) THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
   question_total:=jsonb_array_length(a.questions);
   FOR n IN 0..question_total-1 LOOP
    q:=a.questions->n; chosen:=p_body->'answers'->n;
    IF a.exercise_profile->>'family' IN ('vocabulary','grammar') THEN
     IF jsonb_typeof(chosen) IS DISTINCT FROM 'object' OR jsonb_typeof(chosen->'text') IS DISTINCT FROM 'string' THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
     response_text:=lower(btrim(chosen->>'text'));
     response_text:=replace(replace(replace(response_text,'’',''''),'‘',''''),'‘','''');
     response_text:=regexp_replace(response_text,'\s+',' ','g');
     IF char_length(response_text)=0 OR char_length(response_text)>80 THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
     answer_norm:=lower(btrim(q->>'answerText'));
     answer_norm:=replace(replace(replace(answer_norm,'’',''''),'‘',''''),'‘','''');
     answer_norm:=regexp_replace(answer_norm,'\s+',' ','g');
     IF a.exercise_profile->>'unitId'='healthy-grammar' THEN
      IF public.spark_should_normalize(response_text)=public.spark_should_normalize(q->>'answerText')
       OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(q->'acceptedAnswers','[]'::jsonb)) v WHERE public.spark_should_normalize(v)=public.spark_should_normalize(response_text)) THEN
       correct_count:=correct_count+1;
      END IF;
     ELSIF response_text=answer_norm
        OR replace(response_text,'-',' ')=replace(answer_norm,'-',' ')
        OR (q->'acceptedAnswers') ? response_text
        OR (q->'acceptedAnswers') ? replace(response_text,'-',' ') THEN
       correct_count:=correct_count+1;
     END IF;
    ELSE
    IF jsonb_typeof(chosen) IS DISTINCT FROM 'object' OR jsonb_typeof(chosen->'option') IS DISTINCT FROM 'number'
      OR jsonb_typeof(chosen->'indicator') IS DISTINCT FROM 'number' THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
    IF (chosen->>'option') !~ '^[0-3]$' OR (chosen->>'indicator') !~ '^[0-9]{1,2}$' THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
    IF (chosen->>'indicator')::integer>=jsonb_array_length(q->'parts') OR q->'parts'->>((chosen->>'indicator')::integer)='_____' THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
    IF chosen->'option'=q->'answer' AND chosen->'indicator'=q->'indicator' THEN correct_count:=correct_count+1; END IF;
    END IF;
   END LOOP;
   target:=CASE WHEN correct_count=question_total THEN 2 WHEN correct_count*100>=60*question_total THEN 1 ELSE 0 END;
   SELECT coalesce(sum(awarded_points),0) INTO earned FROM public.spark_study_attempts WHERE student_id=p_student AND learning_day=today;
   SELECT coalesce(sum(awarded_points),0) INTO previous FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=a.exercise_id AND learning_day BETWEEN public.spark_study_week(now()) AND today;
   award:=least(greatest(0,target-previous),greatest(0,10-earned));
   UPDATE public.spark_study_attempts SET answers=p_body->'answers',correct=correct_count,target_points=target,
    awarded_points=award,learning_day=today,submitted_at=now() WHERE id=a.id RETURNING * INTO a;
   IF award>0 THEN
    INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor)
     VALUES('study-'||a.id,p_student,award,'self_study',a.exercise_id,correct_count||'/'||question_total||' · '||(a.exercise_profile->>'level')||' English · '||(a.exercise_profile->>'en'),p_student);
    UPDATE public.spark_students SET balance=balance+award WHERE id=p_student;
   END IF;
  END IF;
  RETURN jsonb_build_object('studyResult',a.exercise_profile||jsonb_build_object('id',a.id,'exerciseId',a.exercise_id,
   'questions',a.questions,'answers',a.answers,'correct',a.correct,'total',jsonb_array_length(a.questions),'percent',a.correct*100/jsonb_array_length(a.questions),
   'targetPoints',a.target_points,'awardedPoints',a.awarded_points,'learningDay',a.learning_day,'submittedAt',a.submitted_at));
 END IF;
 RETURN jsonb_build_object('error','INVALID_ACTION','__http',400);
END;
$$;
REVOKE ALL ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) TO service_role;
