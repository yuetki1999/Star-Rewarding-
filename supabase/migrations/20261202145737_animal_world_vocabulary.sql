-- Keep the new catalogue hidden until the compatible Pages frontend is deployed.
ALTER TABLE public.spark_study_exercises DROP CONSTRAINT spark_study_exercises_questions_check;
ALTER TABLE public.spark_study_exercises ADD CONSTRAINT spark_study_exercises_questions_check CHECK(jsonb_array_length(questions) IN (5,8,10,13,24));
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
REVOKE ALL ON FUNCTION public.spark_study_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_api(text,jsonb) TO service_role;
INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order,active) VALUES
('p3-bk3a-ch6-animal-match','{"zh":"圖片配對","en":"Picture & word match","descriptionZh":"先讀單字，再點選相應的動物圖片。","descriptionEn":"Read a word and match it to its animal picture.","level":"P3","family":"vocabulary","kind":"animal-world","format":"match","unit":"BK 3A · Ch.6","unitId":"animal-world","questionCount":10}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"Match the animal.","answerText":"turtle","acceptedAnswers":[],"transcript":"The turtle has a hard shell.","explanationZh":"turtle：烏龜。The turtle has a hard shell.","explanationEn":"The turtle has a hard shell."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"Match the animal.","answerText":"shark","acceptedAnswers":[],"transcript":"The shark has sharp teeth and a fin on its back.","explanationZh":"shark：鯊魚。The shark has sharp teeth and a fin on its back.","explanationEn":"The shark has sharp teeth and a fin on its back."},{"photo":2,"audioIndex":2,"hintLength":7,"prompt":"Match the animal.","answerText":"giraffe","acceptedAnswers":[],"transcript":"The giraffe has a very long neck.","explanationZh":"giraffe：長頸鹿。The giraffe has a very long neck.","explanationEn":"The giraffe has a very long neck."},{"photo":3,"audioIndex":3,"hintLength":7,"prompt":"Match the animal.","answerText":"dolphin","acceptedAnswers":[],"transcript":"The dolphin jumps out of the sea.","explanationZh":"dolphin：海豚。The dolphin jumps out of the sea.","explanationEn":"The dolphin jumps out of the sea."},{"photo":4,"audioIndex":4,"hintLength":8,"prompt":"Match the animal.","answerText":"flamingo","acceptedAnswers":[],"transcript":"The pink flamingo stands on one leg.","explanationZh":"flamingo：紅鶴。The pink flamingo stands on one leg.","explanationEn":"The pink flamingo stands on one leg."},{"photo":5,"audioIndex":5,"hintLength":7,"prompt":"Match the animal.","answerText":"gorilla","acceptedAnswers":[],"transcript":"The gorilla is a large animal with strong arms.","explanationZh":"gorilla：大猩猩。The gorilla is a large animal with strong arms.","explanationEn":"The gorilla is a large animal with strong arms."},{"photo":6,"audioIndex":6,"hintLength":5,"prompt":"Match the animal.","answerText":"rhino","acceptedAnswers":["rhinoceros"],"transcript":"The rhino has a horn on its nose.","explanationZh":"rhino：犀牛。The rhino has a horn on its nose.","explanationEn":"The rhino has a horn on its nose."},{"photo":7,"audioIndex":7,"hintLength":10,"prompt":"Match the animal.","answerText":"giant panda","acceptedAnswers":[],"transcript":"The giant panda has black and white fur and eats bamboo.","explanationZh":"giant panda：大熊貓。The giant panda has black and white fur and eats bamboo.","explanationEn":"The giant panda has black and white fur and eats bamboo."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"Match the animal.","answerText":"peacock","acceptedAnswers":[],"transcript":"The peacock has a beautiful fan-shaped tail.","explanationZh":"peacock：孔雀。The peacock has a beautiful fan-shaped tail.","explanationEn":"The peacock has a beautiful fan-shaped tail."},{"photo":9,"audioIndex":9,"hintLength":5,"prompt":"Match the animal.","answerText":"camel","acceptedAnswers":[],"transcript":"The camel has humps on its back.","explanationZh":"camel：駱駝。The camel has humps on its back.","explanationEn":"The camel has humps on its back."},{"photo":10,"audioIndex":10,"hintLength":10,"prompt":"Match the animal.","answerText":"woodpecker","acceptedAnswers":[],"transcript":"The woodpecker taps on a tree with its beak.","explanationZh":"woodpecker：啄木鳥。The woodpecker taps on a tree with its beak.","explanationEn":"The woodpecker taps on a tree with its beak."},{"photo":11,"audioIndex":11,"hintLength":5,"prompt":"Match the animal.","answerText":"llama","acceptedAnswers":[],"transcript":"The fluffy llama has long ears and a long neck.","explanationZh":"llama：美洲駝。The fluffy llama has long ears and a long neck.","explanationEn":"The fluffy llama has long ears and a long neck."},{"photo":12,"audioIndex":12,"hintLength":5,"prompt":"Match the animal.","answerText":"whale","acceptedAnswers":[],"transcript":"The huge whale lives in the sea.","explanationZh":"whale：鯨魚。The huge whale lives in the sea.","explanationEn":"The huge whale lives in the sea."}]'::jsonb,320,false),
('p3-bk3a-ch6-animal-catch','{"zh":"動物捕捉大冒險","en":"Animal Catch","descriptionZh":"讀出目標單字，在移動的動物中點選正確的一隻。每題只可捕捉一次，可暫停移動。","descriptionEn":"Read the target word and catch its animal as different animals move across the screen. One catch per question; pause motion whenever you need.","level":"P3","family":"vocabulary","kind":"animal-world","format":"catch","unit":"BK 3A · Ch.6","unitId":"animal-world","questionCount":10}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"turtle","answerText":"turtle","acceptedAnswers":[],"transcript":"The turtle has a hard shell.","choices":[0,1,3,6,9],"explanationZh":"turtle：烏龜。The turtle has a hard shell.","explanationEn":"The turtle has a hard shell."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"shark","answerText":"shark","acceptedAnswers":[],"transcript":"The shark has sharp teeth and a fin on its back.","choices":[1,2,4,7,10],"explanationZh":"shark：鯊魚。The shark has sharp teeth and a fin on its back.","explanationEn":"The shark has sharp teeth and a fin on its back."},{"photo":2,"audioIndex":2,"hintLength":7,"prompt":"giraffe","answerText":"giraffe","acceptedAnswers":[],"transcript":"The giraffe has a very long neck.","choices":[2,3,5,8,11],"explanationZh":"giraffe：長頸鹿。The giraffe has a very long neck.","explanationEn":"The giraffe has a very long neck."},{"photo":3,"audioIndex":3,"hintLength":7,"prompt":"dolphin","answerText":"dolphin","acceptedAnswers":[],"transcript":"The dolphin jumps out of the sea.","choices":[3,4,6,9,12],"explanationZh":"dolphin：海豚。The dolphin jumps out of the sea.","explanationEn":"The dolphin jumps out of the sea."},{"photo":4,"audioIndex":4,"hintLength":8,"prompt":"flamingo","answerText":"flamingo","acceptedAnswers":[],"transcript":"The pink flamingo stands on one leg.","choices":[4,5,7,10,0],"explanationZh":"flamingo：紅鶴。The pink flamingo stands on one leg.","explanationEn":"The pink flamingo stands on one leg."},{"photo":5,"audioIndex":5,"hintLength":7,"prompt":"gorilla","answerText":"gorilla","acceptedAnswers":[],"transcript":"The gorilla is a large animal with strong arms.","choices":[5,6,8,11,1],"explanationZh":"gorilla：大猩猩。The gorilla is a large animal with strong arms.","explanationEn":"The gorilla is a large animal with strong arms."},{"photo":6,"audioIndex":6,"hintLength":5,"prompt":"rhino","answerText":"rhino","acceptedAnswers":["rhinoceros"],"transcript":"The rhino has a horn on its nose.","choices":[6,7,9,12,2],"explanationZh":"rhino：犀牛。The rhino has a horn on its nose.","explanationEn":"The rhino has a horn on its nose."},{"photo":7,"audioIndex":7,"hintLength":10,"prompt":"giant panda","answerText":"giant panda","acceptedAnswers":[],"transcript":"The giant panda has black and white fur and eats bamboo.","choices":[7,8,10,0,3],"explanationZh":"giant panda：大熊貓。The giant panda has black and white fur and eats bamboo.","explanationEn":"The giant panda has black and white fur and eats bamboo."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"peacock","answerText":"peacock","acceptedAnswers":[],"transcript":"The peacock has a beautiful fan-shaped tail.","choices":[8,9,11,1,4],"explanationZh":"peacock：孔雀。The peacock has a beautiful fan-shaped tail.","explanationEn":"The peacock has a beautiful fan-shaped tail."},{"photo":9,"audioIndex":9,"hintLength":5,"prompt":"camel","answerText":"camel","acceptedAnswers":[],"transcript":"The camel has humps on its back.","choices":[9,10,12,2,5],"explanationZh":"camel：駱駝。The camel has humps on its back.","explanationEn":"The camel has humps on its back."},{"photo":10,"audioIndex":10,"hintLength":10,"prompt":"woodpecker","answerText":"woodpecker","acceptedAnswers":[],"transcript":"The woodpecker taps on a tree with its beak.","choices":[10,11,0,3,6],"explanationZh":"woodpecker：啄木鳥。The woodpecker taps on a tree with its beak.","explanationEn":"The woodpecker taps on a tree with its beak."},{"photo":11,"audioIndex":11,"hintLength":5,"prompt":"llama","answerText":"llama","acceptedAnswers":[],"transcript":"The fluffy llama has long ears and a long neck.","choices":[11,12,1,4,7],"explanationZh":"llama：美洲駝。The fluffy llama has long ears and a long neck.","explanationEn":"The fluffy llama has long ears and a long neck."},{"photo":12,"audioIndex":12,"hintLength":5,"prompt":"whale","answerText":"whale","acceptedAnswers":[],"transcript":"The huge whale lives in the sea.","choices":[12,0,2,5,8],"explanationZh":"whale：鯨魚。The huge whale lives in the sea.","explanationEn":"The huge whale lives in the sea."}]'::jsonb,321,false),
('p3-bk3a-ch6-animal-cloze','{"zh":"看圖句子填空","en":"Picture sentence gaps","descriptionZh":"看動物圖片及句子，填入正確的動物名稱。","descriptionEn":"Use the picture and sentence to fill in the animal name.","level":"P3","family":"vocabulary","kind":"animal-world","format":"cloze","unit":"BK 3A · Ch.6","unitId":"animal-world","questionCount":10}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"The _____ has a hard shell.","answerText":"turtle","acceptedAnswers":[],"transcript":"The turtle has a hard shell.","explanationZh":"turtle：烏龜。The turtle has a hard shell.","explanationEn":"The turtle has a hard shell."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"The _____ has sharp teeth and a fin on its back.","answerText":"shark","acceptedAnswers":[],"transcript":"The shark has sharp teeth and a fin on its back.","explanationZh":"shark：鯊魚。The shark has sharp teeth and a fin on its back.","explanationEn":"The shark has sharp teeth and a fin on its back."},{"photo":2,"audioIndex":2,"hintLength":7,"prompt":"The _____ has a very long neck.","answerText":"giraffe","acceptedAnswers":[],"transcript":"The giraffe has a very long neck.","explanationZh":"giraffe：長頸鹿。The giraffe has a very long neck.","explanationEn":"The giraffe has a very long neck."},{"photo":3,"audioIndex":3,"hintLength":7,"prompt":"The _____ jumps out of the sea.","answerText":"dolphin","acceptedAnswers":[],"transcript":"The dolphin jumps out of the sea.","explanationZh":"dolphin：海豚。The dolphin jumps out of the sea.","explanationEn":"The dolphin jumps out of the sea."},{"photo":4,"audioIndex":4,"hintLength":8,"prompt":"The pink _____ stands on one leg.","answerText":"flamingo","acceptedAnswers":[],"transcript":"The pink flamingo stands on one leg.","explanationZh":"flamingo：紅鶴。The pink flamingo stands on one leg.","explanationEn":"The pink flamingo stands on one leg."},{"photo":5,"audioIndex":5,"hintLength":7,"prompt":"The _____ is a large animal with strong arms.","answerText":"gorilla","acceptedAnswers":[],"transcript":"The gorilla is a large animal with strong arms.","explanationZh":"gorilla：大猩猩。The gorilla is a large animal with strong arms.","explanationEn":"The gorilla is a large animal with strong arms."},{"photo":6,"audioIndex":6,"hintLength":5,"prompt":"The _____ has a horn on its nose.","answerText":"rhino","acceptedAnswers":["rhinoceros"],"transcript":"The rhino has a horn on its nose.","explanationZh":"rhino：犀牛。The rhino has a horn on its nose.","explanationEn":"The rhino has a horn on its nose."},{"photo":7,"audioIndex":7,"hintLength":10,"prompt":"The _____ has black and white fur and eats bamboo.","answerText":"giant panda","acceptedAnswers":[],"transcript":"The giant panda has black and white fur and eats bamboo.","explanationZh":"giant panda：大熊貓。The giant panda has black and white fur and eats bamboo.","explanationEn":"The giant panda has black and white fur and eats bamboo."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"The _____ has a beautiful fan-shaped tail.","answerText":"peacock","acceptedAnswers":[],"transcript":"The peacock has a beautiful fan-shaped tail.","explanationZh":"peacock：孔雀。The peacock has a beautiful fan-shaped tail.","explanationEn":"The peacock has a beautiful fan-shaped tail."},{"photo":9,"audioIndex":9,"hintLength":5,"prompt":"The _____ has humps on its back.","answerText":"camel","acceptedAnswers":[],"transcript":"The camel has humps on its back.","explanationZh":"camel：駱駝。The camel has humps on its back.","explanationEn":"The camel has humps on its back."},{"photo":10,"audioIndex":10,"hintLength":10,"prompt":"The _____ taps on a tree with its beak.","answerText":"woodpecker","acceptedAnswers":[],"transcript":"The woodpecker taps on a tree with its beak.","explanationZh":"woodpecker：啄木鳥。The woodpecker taps on a tree with its beak.","explanationEn":"The woodpecker taps on a tree with its beak."},{"photo":11,"audioIndex":11,"hintLength":5,"prompt":"The fluffy _____ has long ears and a long neck.","answerText":"llama","acceptedAnswers":[],"transcript":"The fluffy llama has long ears and a long neck.","explanationZh":"llama：美洲駝。The fluffy llama has long ears and a long neck.","explanationEn":"The fluffy llama has long ears and a long neck."},{"photo":12,"audioIndex":12,"hintLength":5,"prompt":"The huge _____ lives in the sea.","answerText":"whale","acceptedAnswers":[],"transcript":"The huge whale lives in the sea.","explanationZh":"whale：鯨魚。The huge whale lives in the sea.","explanationEn":"The huge whale lives in the sea."}]'::jsonb,322,false),
('p3-bk3a-ch6-animal-listen','{"zh":"聽句子串字","en":"Listen & spell","descriptionZh":"聽英文句子，拼出所提及的動物。可重播及慢速播放。","descriptionEn":"Listen to the sentence and spell the animal. Replay or slow down the recording.","level":"P3","family":"vocabulary","kind":"animal-world","format":"listen","unit":"BK 3A · Ch.6","unitId":"animal-world","questionCount":10}'::jsonb,'[{"photo":0,"audioIndex":0,"hintLength":6,"prompt":"The _____ has a hard shell.","answerText":"turtle","acceptedAnswers":[],"transcript":"The turtle has a hard shell.","explanationZh":"turtle：烏龜。The turtle has a hard shell.","explanationEn":"The turtle has a hard shell."},{"photo":1,"audioIndex":1,"hintLength":5,"prompt":"The _____ has sharp teeth and a fin on its back.","answerText":"shark","acceptedAnswers":[],"transcript":"The shark has sharp teeth and a fin on its back.","explanationZh":"shark：鯊魚。The shark has sharp teeth and a fin on its back.","explanationEn":"The shark has sharp teeth and a fin on its back."},{"photo":2,"audioIndex":2,"hintLength":7,"prompt":"The _____ has a very long neck.","answerText":"giraffe","acceptedAnswers":[],"transcript":"The giraffe has a very long neck.","explanationZh":"giraffe：長頸鹿。The giraffe has a very long neck.","explanationEn":"The giraffe has a very long neck."},{"photo":3,"audioIndex":3,"hintLength":7,"prompt":"The _____ jumps out of the sea.","answerText":"dolphin","acceptedAnswers":[],"transcript":"The dolphin jumps out of the sea.","explanationZh":"dolphin：海豚。The dolphin jumps out of the sea.","explanationEn":"The dolphin jumps out of the sea."},{"photo":4,"audioIndex":4,"hintLength":8,"prompt":"The pink _____ stands on one leg.","answerText":"flamingo","acceptedAnswers":[],"transcript":"The pink flamingo stands on one leg.","explanationZh":"flamingo：紅鶴。The pink flamingo stands on one leg.","explanationEn":"The pink flamingo stands on one leg."},{"photo":5,"audioIndex":5,"hintLength":7,"prompt":"The _____ is a large animal with strong arms.","answerText":"gorilla","acceptedAnswers":[],"transcript":"The gorilla is a large animal with strong arms.","explanationZh":"gorilla：大猩猩。The gorilla is a large animal with strong arms.","explanationEn":"The gorilla is a large animal with strong arms."},{"photo":6,"audioIndex":6,"hintLength":5,"prompt":"The _____ has a horn on its nose.","answerText":"rhino","acceptedAnswers":["rhinoceros"],"transcript":"The rhino has a horn on its nose.","explanationZh":"rhino：犀牛。The rhino has a horn on its nose.","explanationEn":"The rhino has a horn on its nose."},{"photo":7,"audioIndex":7,"hintLength":10,"prompt":"The _____ has black and white fur and eats bamboo.","answerText":"giant panda","acceptedAnswers":[],"transcript":"The giant panda has black and white fur and eats bamboo.","explanationZh":"giant panda：大熊貓。The giant panda has black and white fur and eats bamboo.","explanationEn":"The giant panda has black and white fur and eats bamboo."},{"photo":8,"audioIndex":8,"hintLength":7,"prompt":"The _____ has a beautiful fan-shaped tail.","answerText":"peacock","acceptedAnswers":[],"transcript":"The peacock has a beautiful fan-shaped tail.","explanationZh":"peacock：孔雀。The peacock has a beautiful fan-shaped tail.","explanationEn":"The peacock has a beautiful fan-shaped tail."},{"photo":9,"audioIndex":9,"hintLength":5,"prompt":"The _____ has humps on its back.","answerText":"camel","acceptedAnswers":[],"transcript":"The camel has humps on its back.","explanationZh":"camel：駱駝。The camel has humps on its back.","explanationEn":"The camel has humps on its back."},{"photo":10,"audioIndex":10,"hintLength":10,"prompt":"The _____ taps on a tree with its beak.","answerText":"woodpecker","acceptedAnswers":[],"transcript":"The woodpecker taps on a tree with its beak.","explanationZh":"woodpecker：啄木鳥。The woodpecker taps on a tree with its beak.","explanationEn":"The woodpecker taps on a tree with its beak."},{"photo":11,"audioIndex":11,"hintLength":5,"prompt":"The fluffy _____ has long ears and a long neck.","answerText":"llama","acceptedAnswers":[],"transcript":"The fluffy llama has long ears and a long neck.","explanationZh":"llama：美洲駝。The fluffy llama has long ears and a long neck.","explanationEn":"The fluffy llama has long ears and a long neck."},{"photo":12,"audioIndex":12,"hintLength":5,"prompt":"The huge _____ lives in the sea.","answerText":"whale","acceptedAnswers":[],"transcript":"The huge whale lives in the sea.","explanationZh":"whale：鯨魚。The huge whale lives in the sea.","explanationEn":"The huge whale lives in the sea."}]'::jsonb,323,false)
ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=excluded.active;
