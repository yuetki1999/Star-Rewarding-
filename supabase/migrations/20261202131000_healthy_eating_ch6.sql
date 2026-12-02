-- Add private progress without changing existing attempts, scores or question banks.
ALTER TABLE public.spark_study_exercises DROP CONSTRAINT spark_study_exercises_questions_check;
ALTER TABLE public.spark_study_exercises ADD CONSTRAINT spark_study_exercises_questions_check CHECK(jsonb_array_length(questions) IN (5,8,10,24));
ALTER TABLE public.spark_study_attempts ADD COLUMN progress jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.spark_study_summary(p_student text) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'day',(now() AT TIME ZONE 'Asia/Hong_Kong')::date,
  'nextResetAt',(((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'allowedLevels',to_jsonb(public.spark_study_levels(p_student)),
  'dailyLimit',10,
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
   IF ex.profile->>'unitId'='healthy-eating' THEN
    FOR item IN SELECT value FROM jsonb_array_elements(ex.questions) ORDER BY random() LIMIT 10 LOOP
     IF item ? 'choices' THEN
      SELECT jsonb_agg(value ORDER BY random()) INTO options FROM jsonb_array_elements(item->'choices');
      item:=item||jsonb_build_object('choices',options);
     END IF;
     snapshot:=snapshot||jsonb_build_array(item);
    END LOOP;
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
   'questions',(SELECT jsonb_agg(value-'answer'-'indicator'-'acceptedAnswers'-'answerText'-'transcript'-'explanationZh'-'explanationEn' ORDER BY ordinality) FROM jsonb_array_elements(a.questions) WITH ORDINALITY))||CASE WHEN a.exercise_profile->>'format' IN ('match','cloze','listen-choose') THEN jsonb_build_object('wordBank',(SELECT jsonb_agg(qv->>'answerText' ORDER BY qv->>'answerText') FROM jsonb_array_elements(a.questions) qv)) ELSE '{}'::jsonb END||CASE WHEN a.exercise_profile->>'unitId'='healthy-eating' THEN jsonb_build_object('healthyState',public.spark_healthy_state(a)) ELSE '{}'::jsonb END);
 ELSIF action='study_submit' THEN
  SELECT * INTO a FROM public.spark_study_attempts WHERE id=p_body->>'attemptId' AND student_id=p_student FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_ATTEMPT','__http',404); END IF;
  IF NOT coalesce((a.exercise_profile->>'level')=ANY(public.spark_study_levels(p_student)),false)
   OR NOT EXISTS(SELECT 1 FROM public.spark_study_exercises current_ex WHERE current_ex.id=a.exercise_id AND current_ex.active) THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;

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
     IF response_text=answer_norm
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
   SELECT coalesce(sum(awarded_points),0) INTO previous FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=a.exercise_id AND learning_day=today;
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

INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES
('p5-bk5a-ch6-catch','{"zh":"食物從天降","en":"Food from the sky","level":"P5","family":"vocabulary","kind":"healthy-eating","format":"catch","unit":"BK 5A · Ch.6","unitId":"healthy-eating","questionCount":10,"descriptionZh":"看英文，用搖桿接住正確食物。60 秒，共 10 輪。","descriptionEn":"Read the word and steer the basket. 60 seconds, ten rounds."}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"papaya","answerText":"papaya","acceptedAnswers":[],"transcript":"I cut a ripe papaya for breakfast.","explanationZh":"papaya：木瓜。","explanationEn":"I cut a ripe papaya for breakfast.","choices":[0,7,13]},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"melon","answerText":"melon","acceptedAnswers":[],"transcript":"We share a sweet melon after lunch.","explanationZh":"melon：蜜瓜。","explanationEn":"We share a sweet melon after lunch.","choices":[1,8,14]},{"photo":2,"audioIndex":2,"hintLength":4,"prompt":"rice","answerText":"rice","acceptedAnswers":[],"transcript":"I eat a bowl of rice with my vegetables.","explanationZh":"rice：白飯。","explanationEn":"I eat a bowl of rice with my vegetables.","choices":[2,9,15]},{"photo":3,"audioIndex":3,"hintLength":6,"prompt":"cereal","answerText":"cereal","acceptedAnswers":[],"transcript":"I put cereal in a bowl and add some milk.","explanationZh":"cereal：穀類早餐。","explanationEn":"I put cereal in a bowl and add some milk.","choices":[3,10,16]},{"photo":4,"audioIndex":4,"hintLength":5,"prompt":"pasta","answerText":"pasta","acceptedAnswers":[],"transcript":"Dad cooks pasta with tomato sauce for dinner.","explanationZh":"pasta：意粉。","explanationEn":"Dad cooks pasta with tomato sauce for dinner.","choices":[4,11,17]},{"photo":5,"audioIndex":5,"hintLength":6,"prompt":"cheese","answerText":"cheese","acceptedAnswers":[],"transcript":"I put a slice of cheese in my sandwich.","explanationZh":"cheese：芝士。","explanationEn":"I put a slice of cheese in my sandwich.","choices":[5,12,18]},{"photo":6,"audioIndex":6,"hintLength":7,"prompt":"yoghurt","answerText":"yoghurt","acceptedAnswers":["yogurt"],"transcript":"I eat a cup of plain yoghurt with fruit.","explanationZh":"yoghurt：乳酪。","explanationEn":"I eat a cup of plain yoghurt with fruit.","choices":[6,13,19]},{"photo":7,"audioIndex":7,"hintLength":4,"prompt":"corn","answerText":"corn","acceptedAnswers":[],"transcript":"There is a yellow cob of corn on my plate.","explanationZh":"corn：粟米。","explanationEn":"There is a yellow cob of corn on my plate.","choices":[7,14,20]},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"pumpkin","answerText":"pumpkin","acceptedAnswers":[],"transcript":"Mum makes orange pumpkin soup for dinner.","explanationZh":"pumpkin：南瓜。","explanationEn":"Mum makes orange pumpkin soup for dinner.","choices":[8,15,21]},{"photo":9,"audioIndex":9,"hintLength":7,"prompt":"lettuce","answerText":"lettuce","acceptedAnswers":[],"transcript":"I wash the green lettuce before making a salad.","explanationZh":"lettuce：生菜。","explanationEn":"I wash the green lettuce before making a salad.","choices":[9,16,22]},{"photo":10,"audioIndex":10,"hintLength":4,"prompt":"beef","answerText":"beef","acceptedAnswers":[],"transcript":"The cook cuts the beef into pieces for the stew.","explanationZh":"beef：牛肉。","explanationEn":"The cook cuts the beef into pieces for the stew.","choices":[10,17,23]},{"photo":11,"audioIndex":11,"hintLength":4,"prompt":"pork","answerText":"pork","acceptedAnswers":[],"transcript":"Dad cooks the pork with vegetables for dinner.","explanationZh":"pork：豬肉。","explanationEn":"Dad cooks the pork with vegetables for dinner.","choices":[11,18,0]},{"photo":12,"audioIndex":12,"hintLength":6,"prompt":"banana","answerText":"banana","acceptedAnswers":["bananas"],"transcript":"I peel a yellow banana before I eat it.","explanationZh":"banana：香蕉。","explanationEn":"I peel a yellow banana before I eat it.","choices":[12,19,1]},{"photo":13,"audioIndex":13,"hintLength":6,"prompt":"grapes","answerText":"grapes","acceptedAnswers":["grape"],"transcript":"I wash a bunch of purple grapes for my snack.","explanationZh":"grapes：提子。","explanationEn":"I wash a bunch of purple grapes for my snack.","choices":[13,20,2]},{"photo":14,"audioIndex":14,"hintLength":12,"prompt":"dragon fruit","answerText":"dragon fruit","acceptedAnswers":[],"transcript":"This pink dragon fruit has white flesh and tiny black seeds.","explanationZh":"dragon fruit：火龍果。","explanationEn":"This pink dragon fruit has white flesh and tiny black seeds.","choices":[14,21,3]},{"photo":15,"audioIndex":15,"hintLength":8,"prompt":"biscuits","answerText":"biscuits","acceptedAnswers":["biscuit"],"transcript":"There are three round biscuits on the plate.","explanationZh":"biscuits：餅乾。","explanationEn":"There are three round biscuits on the plate.","choices":[15,22,4]},{"photo":16,"audioIndex":16,"hintLength":5,"prompt":"bread","answerText":"bread","acceptedAnswers":[],"transcript":"I cut two slices of bread for my sandwich.","explanationZh":"bread：麵包。","explanationEn":"I cut two slices of bread for my sandwich.","choices":[16,23,5]},{"photo":17,"audioIndex":17,"hintLength":4,"prompt":"milk","answerText":"milk","acceptedAnswers":[],"transcript":"I drink a glass of milk at breakfast.","explanationZh":"milk：牛奶。","explanationEn":"I drink a glass of milk at breakfast.","choices":[17,0,6]},{"photo":18,"audioIndex":18,"hintLength":6,"prompt":"carrot","answerText":"carrot","acceptedAnswers":["carrots"],"transcript":"The rabbit eats an orange carrot.","explanationZh":"carrot：紅蘿蔔。","explanationEn":"The rabbit eats an orange carrot.","choices":[18,1,7]},{"photo":19,"audioIndex":19,"hintLength":9,"prompt":"mushrooms","answerText":"mushrooms","acceptedAnswers":["mushroom"],"transcript":"I add some brown mushrooms to the soup.","explanationZh":"mushrooms：蘑菇。","explanationEn":"I add some brown mushrooms to the soup.","choices":[19,2,8]},{"photo":20,"audioIndex":20,"hintLength":7,"prompt":"chicken","answerText":"chicken","acceptedAnswers":[],"transcript":"We cook the chicken drumsticks in the oven.","explanationZh":"chicken：雞肉。","explanationEn":"We cook the chicken drumsticks in the oven.","choices":[20,3,9]},{"photo":21,"audioIndex":21,"hintLength":4,"prompt":"fish","answerText":"fish","acceptedAnswers":[],"transcript":"We steam a whole fish for dinner.","explanationZh":"fish：魚。","explanationEn":"We steam a whole fish for dinner.","choices":[21,4,10]},{"photo":22,"audioIndex":22,"hintLength":4,"prompt":"lamb","answerText":"lamb","acceptedAnswers":[],"transcript":"The chef cooks two lamb chops for lunch.","explanationZh":"lamb：羊肉。","explanationEn":"The chef cooks two lamb chops for lunch.","choices":[22,5,11]},{"photo":23,"audioIndex":23,"hintLength":7,"prompt":"spinach","answerText":"spinach","acceptedAnswers":[],"transcript":"I wash the dark green spinach leaves before cooking.","explanationZh":"spinach：菠菜。","explanationEn":"I wash the dark green spinach leaves before cooking.","choices":[23,6,12]}]'::jsonb,300),
('p5-bk5a-ch6-speak','{"zh":"看圖開口說","en":"Look, record & say","level":"P5","family":"vocabulary","kind":"healthy-eating","format":"speak","unit":"BK 5A · Ch.6","unitId":"healthy-eating","questionCount":10,"descriptionZh":"看圖片、聽示範，錄音朗讀。答對才可進入下一題。","descriptionEn":"Look at the picture, listen, then record the word. Say it correctly to unlock the next question."}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"papaya","acceptedAnswers":[],"transcript":"I cut a ripe papaya for breakfast.","explanationZh":"papaya：木瓜。","explanationEn":"I cut a ripe papaya for breakfast."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"Look at the picture and say the food word.","answerText":"melon","acceptedAnswers":[],"transcript":"We share a sweet melon after lunch.","explanationZh":"melon：蜜瓜。","explanationEn":"We share a sweet melon after lunch."},{"photo":2,"audioIndex":2,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"rice","acceptedAnswers":[],"transcript":"I eat a bowl of rice with my vegetables.","explanationZh":"rice：白飯。","explanationEn":"I eat a bowl of rice with my vegetables."},{"photo":3,"audioIndex":3,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"cereal","acceptedAnswers":[],"transcript":"I put cereal in a bowl and add some milk.","explanationZh":"cereal：穀類早餐。","explanationEn":"I put cereal in a bowl and add some milk."},{"photo":4,"audioIndex":4,"hintLength":5,"prompt":"Look at the picture and say the food word.","answerText":"pasta","acceptedAnswers":[],"transcript":"Dad cooks pasta with tomato sauce for dinner.","explanationZh":"pasta：意粉。","explanationEn":"Dad cooks pasta with tomato sauce for dinner."},{"photo":5,"audioIndex":5,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"cheese","acceptedAnswers":[],"transcript":"I put a slice of cheese in my sandwich.","explanationZh":"cheese：芝士。","explanationEn":"I put a slice of cheese in my sandwich."},{"photo":6,"audioIndex":6,"hintLength":7,"prompt":"Look at the picture and say the food word.","answerText":"yoghurt","acceptedAnswers":["yogurt"],"transcript":"I eat a cup of plain yoghurt with fruit.","explanationZh":"yoghurt：乳酪。","explanationEn":"I eat a cup of plain yoghurt with fruit."},{"photo":7,"audioIndex":7,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"corn","acceptedAnswers":[],"transcript":"There is a yellow cob of corn on my plate.","explanationZh":"corn：粟米。","explanationEn":"There is a yellow cob of corn on my plate."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"Look at the picture and say the food word.","answerText":"pumpkin","acceptedAnswers":[],"transcript":"Mum makes orange pumpkin soup for dinner.","explanationZh":"pumpkin：南瓜。","explanationEn":"Mum makes orange pumpkin soup for dinner."},{"photo":9,"audioIndex":9,"hintLength":7,"prompt":"Look at the picture and say the food word.","answerText":"lettuce","acceptedAnswers":[],"transcript":"I wash the green lettuce before making a salad.","explanationZh":"lettuce：生菜。","explanationEn":"I wash the green lettuce before making a salad."},{"photo":10,"audioIndex":10,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"beef","acceptedAnswers":[],"transcript":"The cook cuts the beef into pieces for the stew.","explanationZh":"beef：牛肉。","explanationEn":"The cook cuts the beef into pieces for the stew."},{"photo":11,"audioIndex":11,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"pork","acceptedAnswers":[],"transcript":"Dad cooks the pork with vegetables for dinner.","explanationZh":"pork：豬肉。","explanationEn":"Dad cooks the pork with vegetables for dinner."},{"photo":12,"audioIndex":12,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"banana","acceptedAnswers":["bananas"],"transcript":"I peel a yellow banana before I eat it.","explanationZh":"banana：香蕉。","explanationEn":"I peel a yellow banana before I eat it."},{"photo":13,"audioIndex":13,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"grapes","acceptedAnswers":["grape"],"transcript":"I wash a bunch of purple grapes for my snack.","explanationZh":"grapes：提子。","explanationEn":"I wash a bunch of purple grapes for my snack."},{"photo":14,"audioIndex":14,"hintLength":12,"prompt":"Look at the picture and say the food word.","answerText":"dragon fruit","acceptedAnswers":[],"transcript":"This pink dragon fruit has white flesh and tiny black seeds.","explanationZh":"dragon fruit：火龍果。","explanationEn":"This pink dragon fruit has white flesh and tiny black seeds."},{"photo":15,"audioIndex":15,"hintLength":8,"prompt":"Look at the picture and say the food word.","answerText":"biscuits","acceptedAnswers":["biscuit"],"transcript":"There are three round biscuits on the plate.","explanationZh":"biscuits：餅乾。","explanationEn":"There are three round biscuits on the plate."},{"photo":16,"audioIndex":16,"hintLength":5,"prompt":"Look at the picture and say the food word.","answerText":"bread","acceptedAnswers":[],"transcript":"I cut two slices of bread for my sandwich.","explanationZh":"bread：麵包。","explanationEn":"I cut two slices of bread for my sandwich."},{"photo":17,"audioIndex":17,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"milk","acceptedAnswers":[],"transcript":"I drink a glass of milk at breakfast.","explanationZh":"milk：牛奶。","explanationEn":"I drink a glass of milk at breakfast."},{"photo":18,"audioIndex":18,"hintLength":6,"prompt":"Look at the picture and say the food word.","answerText":"carrot","acceptedAnswers":["carrots"],"transcript":"The rabbit eats an orange carrot.","explanationZh":"carrot：紅蘿蔔。","explanationEn":"The rabbit eats an orange carrot."},{"photo":19,"audioIndex":19,"hintLength":9,"prompt":"Look at the picture and say the food word.","answerText":"mushrooms","acceptedAnswers":["mushroom"],"transcript":"I add some brown mushrooms to the soup.","explanationZh":"mushrooms：蘑菇。","explanationEn":"I add some brown mushrooms to the soup."},{"photo":20,"audioIndex":20,"hintLength":7,"prompt":"Look at the picture and say the food word.","answerText":"chicken","acceptedAnswers":[],"transcript":"We cook the chicken drumsticks in the oven.","explanationZh":"chicken：雞肉。","explanationEn":"We cook the chicken drumsticks in the oven."},{"photo":21,"audioIndex":21,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"fish","acceptedAnswers":[],"transcript":"We steam a whole fish for dinner.","explanationZh":"fish：魚。","explanationEn":"We steam a whole fish for dinner."},{"photo":22,"audioIndex":22,"hintLength":4,"prompt":"Look at the picture and say the food word.","answerText":"lamb","acceptedAnswers":[],"transcript":"The chef cooks two lamb chops for lunch.","explanationZh":"lamb：羊肉。","explanationEn":"The chef cooks two lamb chops for lunch."},{"photo":23,"audioIndex":23,"hintLength":7,"prompt":"Look at the picture and say the food word.","answerText":"spinach","acceptedAnswers":[],"transcript":"I wash the dark green spinach leaves before cooking.","explanationZh":"spinach：菠菜。","explanationEn":"I wash the dark green spinach leaves before cooking."}]'::jsonb,301),
('p5-bk5a-ch6-cloze','{"zh":"食物句子填空","en":"Picture sentence blanks","level":"P5","family":"vocabulary","kind":"healthy-eating","format":"cloze","unit":"BK 5A · Ch.6","unitId":"healthy-eating","questionCount":10,"descriptionZh":"用圖片提示，在句子中填上食物詞彙。","descriptionEn":"Use the picture to complete the sentence with a food word."}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"I cut a ripe _____ for breakfast.","answerText":"papaya","acceptedAnswers":[],"transcript":"I cut a ripe papaya for breakfast.","explanationZh":"papaya：木瓜。","explanationEn":"I cut a ripe papaya for breakfast."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"We share a sweet _____ after lunch.","answerText":"melon","acceptedAnswers":[],"transcript":"We share a sweet melon after lunch.","explanationZh":"melon：蜜瓜。","explanationEn":"We share a sweet melon after lunch."},{"photo":2,"audioIndex":2,"hintLength":4,"prompt":"I eat a bowl of _____ with my vegetables.","answerText":"rice","acceptedAnswers":[],"transcript":"I eat a bowl of rice with my vegetables.","explanationZh":"rice：白飯。","explanationEn":"I eat a bowl of rice with my vegetables."},{"photo":3,"audioIndex":3,"hintLength":6,"prompt":"I put _____ in a bowl and add some milk.","answerText":"cereal","acceptedAnswers":[],"transcript":"I put cereal in a bowl and add some milk.","explanationZh":"cereal：穀類早餐。","explanationEn":"I put cereal in a bowl and add some milk."},{"photo":4,"audioIndex":4,"hintLength":5,"prompt":"Dad cooks _____ with tomato sauce for dinner.","answerText":"pasta","acceptedAnswers":[],"transcript":"Dad cooks pasta with tomato sauce for dinner.","explanationZh":"pasta：意粉。","explanationEn":"Dad cooks pasta with tomato sauce for dinner."},{"photo":5,"audioIndex":5,"hintLength":6,"prompt":"I put a slice of _____ in my sandwich.","answerText":"cheese","acceptedAnswers":[],"transcript":"I put a slice of cheese in my sandwich.","explanationZh":"cheese：芝士。","explanationEn":"I put a slice of cheese in my sandwich."},{"photo":6,"audioIndex":6,"hintLength":7,"prompt":"I eat a cup of plain _____ with fruit.","answerText":"yoghurt","acceptedAnswers":["yogurt"],"transcript":"I eat a cup of plain yoghurt with fruit.","explanationZh":"yoghurt：乳酪。","explanationEn":"I eat a cup of plain yoghurt with fruit."},{"photo":7,"audioIndex":7,"hintLength":4,"prompt":"There is a yellow cob of _____ on my plate.","answerText":"corn","acceptedAnswers":[],"transcript":"There is a yellow cob of corn on my plate.","explanationZh":"corn：粟米。","explanationEn":"There is a yellow cob of corn on my plate."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"Mum makes orange _____ soup for dinner.","answerText":"pumpkin","acceptedAnswers":[],"transcript":"Mum makes orange pumpkin soup for dinner.","explanationZh":"pumpkin：南瓜。","explanationEn":"Mum makes orange pumpkin soup for dinner."},{"photo":9,"audioIndex":9,"hintLength":7,"prompt":"I wash the green _____ before making a salad.","answerText":"lettuce","acceptedAnswers":[],"transcript":"I wash the green lettuce before making a salad.","explanationZh":"lettuce：生菜。","explanationEn":"I wash the green lettuce before making a salad."},{"photo":10,"audioIndex":10,"hintLength":4,"prompt":"The cook cuts the _____ into pieces for the stew.","answerText":"beef","acceptedAnswers":[],"transcript":"The cook cuts the beef into pieces for the stew.","explanationZh":"beef：牛肉。","explanationEn":"The cook cuts the beef into pieces for the stew."},{"photo":11,"audioIndex":11,"hintLength":4,"prompt":"Dad cooks the _____ with vegetables for dinner.","answerText":"pork","acceptedAnswers":[],"transcript":"Dad cooks the pork with vegetables for dinner.","explanationZh":"pork：豬肉。","explanationEn":"Dad cooks the pork with vegetables for dinner."},{"photo":12,"audioIndex":12,"hintLength":6,"prompt":"I peel a yellow _____ before I eat it.","answerText":"banana","acceptedAnswers":["bananas"],"transcript":"I peel a yellow banana before I eat it.","explanationZh":"banana：香蕉。","explanationEn":"I peel a yellow banana before I eat it."},{"photo":13,"audioIndex":13,"hintLength":6,"prompt":"I wash a bunch of purple _____ for my snack.","answerText":"grapes","acceptedAnswers":["grape"],"transcript":"I wash a bunch of purple grapes for my snack.","explanationZh":"grapes：提子。","explanationEn":"I wash a bunch of purple grapes for my snack."},{"photo":14,"audioIndex":14,"hintLength":12,"prompt":"This pink _____ has white flesh and tiny black seeds.","answerText":"dragon fruit","acceptedAnswers":[],"transcript":"This pink dragon fruit has white flesh and tiny black seeds.","explanationZh":"dragon fruit：火龍果。","explanationEn":"This pink dragon fruit has white flesh and tiny black seeds."},{"photo":15,"audioIndex":15,"hintLength":8,"prompt":"There are three round _____ on the plate.","answerText":"biscuits","acceptedAnswers":["biscuit"],"transcript":"There are three round biscuits on the plate.","explanationZh":"biscuits：餅乾。","explanationEn":"There are three round biscuits on the plate."},{"photo":16,"audioIndex":16,"hintLength":5,"prompt":"I cut two slices of _____ for my sandwich.","answerText":"bread","acceptedAnswers":[],"transcript":"I cut two slices of bread for my sandwich.","explanationZh":"bread：麵包。","explanationEn":"I cut two slices of bread for my sandwich."},{"photo":17,"audioIndex":17,"hintLength":4,"prompt":"I drink a glass of _____ at breakfast.","answerText":"milk","acceptedAnswers":[],"transcript":"I drink a glass of milk at breakfast.","explanationZh":"milk：牛奶。","explanationEn":"I drink a glass of milk at breakfast."},{"photo":18,"audioIndex":18,"hintLength":6,"prompt":"The rabbit eats an orange _____.","answerText":"carrot","acceptedAnswers":["carrots"],"transcript":"The rabbit eats an orange carrot.","explanationZh":"carrot：紅蘿蔔。","explanationEn":"The rabbit eats an orange carrot."},{"photo":19,"audioIndex":19,"hintLength":9,"prompt":"I add some brown _____ to the soup.","answerText":"mushrooms","acceptedAnswers":["mushroom"],"transcript":"I add some brown mushrooms to the soup.","explanationZh":"mushrooms：蘑菇。","explanationEn":"I add some brown mushrooms to the soup."},{"photo":20,"audioIndex":20,"hintLength":7,"prompt":"We cook the _____ drumsticks in the oven.","answerText":"chicken","acceptedAnswers":[],"transcript":"We cook the chicken drumsticks in the oven.","explanationZh":"chicken：雞肉。","explanationEn":"We cook the chicken drumsticks in the oven."},{"photo":21,"audioIndex":21,"hintLength":4,"prompt":"We steam a whole _____ for dinner.","answerText":"fish","acceptedAnswers":[],"transcript":"We steam a whole fish for dinner.","explanationZh":"fish：魚。","explanationEn":"We steam a whole fish for dinner."},{"photo":22,"audioIndex":22,"hintLength":4,"prompt":"The chef cooks two _____ chops for lunch.","answerText":"lamb","acceptedAnswers":[],"transcript":"The chef cooks two lamb chops for lunch.","explanationZh":"lamb：羊肉。","explanationEn":"The chef cooks two lamb chops for lunch."},{"photo":23,"audioIndex":23,"hintLength":7,"prompt":"I wash the dark green _____ leaves before cooking.","answerText":"spinach","acceptedAnswers":[],"transcript":"I wash the dark green spinach leaves before cooking.","explanationZh":"spinach：菠菜。","explanationEn":"I wash the dark green spinach leaves before cooking."}]'::jsonb,302),
('p5-bk5a-ch6-listen','{"zh":"聽句子串字","en":"Listen & spell","level":"P5","family":"vocabulary","kind":"healthy-eating","format":"listen","unit":"BK 5A · Ch.6","unitId":"healthy-eating","questionCount":10,"descriptionZh":"聽完整英語句子，串出缺少的食物詞彙。","descriptionEn":"Listen to the sentence and spell the missing food word."}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"I cut a ripe _____ for breakfast.","answerText":"papaya","acceptedAnswers":[],"transcript":"I cut a ripe papaya for breakfast.","explanationZh":"papaya：木瓜。","explanationEn":"I cut a ripe papaya for breakfast."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"We share a sweet _____ after lunch.","answerText":"melon","acceptedAnswers":[],"transcript":"We share a sweet melon after lunch.","explanationZh":"melon：蜜瓜。","explanationEn":"We share a sweet melon after lunch."},{"photo":2,"audioIndex":2,"hintLength":4,"prompt":"I eat a bowl of _____ with my vegetables.","answerText":"rice","acceptedAnswers":[],"transcript":"I eat a bowl of rice with my vegetables.","explanationZh":"rice：白飯。","explanationEn":"I eat a bowl of rice with my vegetables."},{"photo":3,"audioIndex":3,"hintLength":6,"prompt":"I put _____ in a bowl and add some milk.","answerText":"cereal","acceptedAnswers":[],"transcript":"I put cereal in a bowl and add some milk.","explanationZh":"cereal：穀類早餐。","explanationEn":"I put cereal in a bowl and add some milk."},{"photo":4,"audioIndex":4,"hintLength":5,"prompt":"Dad cooks _____ with tomato sauce for dinner.","answerText":"pasta","acceptedAnswers":[],"transcript":"Dad cooks pasta with tomato sauce for dinner.","explanationZh":"pasta：意粉。","explanationEn":"Dad cooks pasta with tomato sauce for dinner."},{"photo":5,"audioIndex":5,"hintLength":6,"prompt":"I put a slice of _____ in my sandwich.","answerText":"cheese","acceptedAnswers":[],"transcript":"I put a slice of cheese in my sandwich.","explanationZh":"cheese：芝士。","explanationEn":"I put a slice of cheese in my sandwich."},{"photo":6,"audioIndex":6,"hintLength":7,"prompt":"I eat a cup of plain _____ with fruit.","answerText":"yoghurt","acceptedAnswers":["yogurt"],"transcript":"I eat a cup of plain yoghurt with fruit.","explanationZh":"yoghurt：乳酪。","explanationEn":"I eat a cup of plain yoghurt with fruit."},{"photo":7,"audioIndex":7,"hintLength":4,"prompt":"There is a yellow cob of _____ on my plate.","answerText":"corn","acceptedAnswers":[],"transcript":"There is a yellow cob of corn on my plate.","explanationZh":"corn：粟米。","explanationEn":"There is a yellow cob of corn on my plate."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"Mum makes orange _____ soup for dinner.","answerText":"pumpkin","acceptedAnswers":[],"transcript":"Mum makes orange pumpkin soup for dinner.","explanationZh":"pumpkin：南瓜。","explanationEn":"Mum makes orange pumpkin soup for dinner."},{"photo":9,"audioIndex":9,"hintLength":7,"prompt":"I wash the green _____ before making a salad.","answerText":"lettuce","acceptedAnswers":[],"transcript":"I wash the green lettuce before making a salad.","explanationZh":"lettuce：生菜。","explanationEn":"I wash the green lettuce before making a salad."},{"photo":10,"audioIndex":10,"hintLength":4,"prompt":"The cook cuts the _____ into pieces for the stew.","answerText":"beef","acceptedAnswers":[],"transcript":"The cook cuts the beef into pieces for the stew.","explanationZh":"beef：牛肉。","explanationEn":"The cook cuts the beef into pieces for the stew."},{"photo":11,"audioIndex":11,"hintLength":4,"prompt":"Dad cooks the _____ with vegetables for dinner.","answerText":"pork","acceptedAnswers":[],"transcript":"Dad cooks the pork with vegetables for dinner.","explanationZh":"pork：豬肉。","explanationEn":"Dad cooks the pork with vegetables for dinner."},{"photo":12,"audioIndex":12,"hintLength":6,"prompt":"I peel a yellow _____ before I eat it.","answerText":"banana","acceptedAnswers":["bananas"],"transcript":"I peel a yellow banana before I eat it.","explanationZh":"banana：香蕉。","explanationEn":"I peel a yellow banana before I eat it."},{"photo":13,"audioIndex":13,"hintLength":6,"prompt":"I wash a bunch of purple _____ for my snack.","answerText":"grapes","acceptedAnswers":["grape"],"transcript":"I wash a bunch of purple grapes for my snack.","explanationZh":"grapes：提子。","explanationEn":"I wash a bunch of purple grapes for my snack."},{"photo":14,"audioIndex":14,"hintLength":12,"prompt":"This pink _____ has white flesh and tiny black seeds.","answerText":"dragon fruit","acceptedAnswers":[],"transcript":"This pink dragon fruit has white flesh and tiny black seeds.","explanationZh":"dragon fruit：火龍果。","explanationEn":"This pink dragon fruit has white flesh and tiny black seeds."},{"photo":15,"audioIndex":15,"hintLength":8,"prompt":"There are three round _____ on the plate.","answerText":"biscuits","acceptedAnswers":["biscuit"],"transcript":"There are three round biscuits on the plate.","explanationZh":"biscuits：餅乾。","explanationEn":"There are three round biscuits on the plate."},{"photo":16,"audioIndex":16,"hintLength":5,"prompt":"I cut two slices of _____ for my sandwich.","answerText":"bread","acceptedAnswers":[],"transcript":"I cut two slices of bread for my sandwich.","explanationZh":"bread：麵包。","explanationEn":"I cut two slices of bread for my sandwich."},{"photo":17,"audioIndex":17,"hintLength":4,"prompt":"I drink a glass of _____ at breakfast.","answerText":"milk","acceptedAnswers":[],"transcript":"I drink a glass of milk at breakfast.","explanationZh":"milk：牛奶。","explanationEn":"I drink a glass of milk at breakfast."},{"photo":18,"audioIndex":18,"hintLength":6,"prompt":"The rabbit eats an orange _____.","answerText":"carrot","acceptedAnswers":["carrots"],"transcript":"The rabbit eats an orange carrot.","explanationZh":"carrot：紅蘿蔔。","explanationEn":"The rabbit eats an orange carrot."},{"photo":19,"audioIndex":19,"hintLength":9,"prompt":"I add some brown _____ to the soup.","answerText":"mushrooms","acceptedAnswers":["mushroom"],"transcript":"I add some brown mushrooms to the soup.","explanationZh":"mushrooms：蘑菇。","explanationEn":"I add some brown mushrooms to the soup."},{"photo":20,"audioIndex":20,"hintLength":7,"prompt":"We cook the _____ drumsticks in the oven.","answerText":"chicken","acceptedAnswers":[],"transcript":"We cook the chicken drumsticks in the oven.","explanationZh":"chicken：雞肉。","explanationEn":"We cook the chicken drumsticks in the oven."},{"photo":21,"audioIndex":21,"hintLength":4,"prompt":"We steam a whole _____ for dinner.","answerText":"fish","acceptedAnswers":[],"transcript":"We steam a whole fish for dinner.","explanationZh":"fish：魚。","explanationEn":"We steam a whole fish for dinner."},{"photo":22,"audioIndex":22,"hintLength":4,"prompt":"The chef cooks two _____ chops for lunch.","answerText":"lamb","acceptedAnswers":[],"transcript":"The chef cooks two lamb chops for lunch.","explanationZh":"lamb：羊肉。","explanationEn":"The chef cooks two lamb chops for lunch."},{"photo":23,"audioIndex":23,"hintLength":7,"prompt":"I wash the dark green _____ leaves before cooking.","answerText":"spinach","acceptedAnswers":[],"transcript":"I wash the dark green spinach leaves before cooking.","explanationZh":"spinach：菠菜。","explanationEn":"I wash the dark green spinach leaves before cooking."}]'::jsonb,303)
ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=true;

CREATE OR REPLACE FUNCTION public.spark_api(p_session text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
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
 IF action NOT IN ('read','message_thread') THEN PERFORM pg_advisory_xact_lock(8301130); END IF;
 IF action='scan_points' THEN
  SELECT id INTO student FROM public.spark_students WHERE token=p_body->>'qrToken';
  IF student IS NULL THEN RETURN jsonb_build_object('error','INVALID_QR','__http',404); END IF;
  IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' OR jsonb_typeof(p_body->'delta') IS DISTINCT FROM 'number' OR coalesce(p_body->>'delta','') !~ '^-?[0-9]{1,4}$' THEN RETURN jsonb_build_object('error','INVALID_AMOUNT','__http',400); END IF;
  delta:=(p_body->>'delta')::integer;
  IF delta=0 OR abs(delta)>1000 OR length(coalesce(p_body->>'note',''))>200 THEN RETURN jsonb_build_object('error','INVALID_AMOUNT','__http',400); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.spark_reasons WHERE id=p_body->>'reason' AND category=p_body->>'category' AND sign=sign(delta)) THEN RETURN jsonb_build_object('error','INVALID_REASON','__http',400); END IF;
  SELECT * INTO old FROM public.spark_ledger WHERE id=key;
  IF old.id IS NULL THEN
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor) VALUES(key,student,delta,p_body->>'category',p_body->>'reason',trim(coalesce(p_body->>'note','')),'qr_scan');
   UPDATE public.spark_students SET balance=balance+delta WHERE id=student;
  ELSIF old.actor!='qr_scan' OR old.student_id!=student OR old.delta!=delta OR old.category!=p_body->>'category' OR old.reason!=p_body->>'reason' OR old.note!=trim(coalesce(p_body->>'note','')) THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409);
  END IF;
  RETURN jsonb_build_object('ok',true,'delta',delta,'student',(SELECT jsonb_build_object('id',id,'zh',zh,'en',en,'class',class,'no',no,'avatar_style',avatar_style,'avatar_outfit',avatar_outfit,'avatar_hair',avatar_hair,'avatar_hair_color',avatar_hair_color,'avatar_version',avatar_version,'avatar_updated_at',avatar_updated_at) FROM public.spark_students WHERE id=student));
 END IF;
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
  INSERT INTO public.spark_sessions(id,identity,expires_at) VALUES(p_session,actor_id,now()+interval '8 hours');
 ELSE
  SELECT i.id,i.profile INTO actor_id,actor_profile FROM public.spark_sessions s JOIN public.spark_identities i ON i.id=s.identity WHERE s.id=p_session AND s.expires_at>now();
  IF actor_id IS NULL THEN
   IF action='read' THEN RETURN jsonb_build_object('user',null); END IF;
   RETURN jsonb_build_object('error','UNAUTHORIZED','__http',401);
  END IF;
 END IF;
 teacher:=actor_profile->>'role'='teacher';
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
 IF action='export' THEN result:=result||jsonb_build_object('schemaVersion',9,'privateMessages',CASE WHEN actor_id='teacher-01' THEN (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY created_at,id),'[]'::jsonb) FROM public.spark_messages m) ELSE '[]'::jsonb END,'hairItems',(SELECT coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) FROM public.spark_hair_items h),'studyAttempts',(SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) FROM public.spark_study_attempts a),'exportedAt',now(),'avatarItems',(SELECT coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) FROM public.spark_avatar_items i)); END IF;
 IF action='pin_reset' THEN result:=result||jsonb_build_object('issuedPin',p_body->>'newPin'); END IF;
 RETURN result||study_response;
END;
$$;
REVOKE ALL ON FUNCTION public.spark_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_api(text,jsonb) TO service_role;
