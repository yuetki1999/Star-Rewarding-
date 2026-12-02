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
REVOKE ALL ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_study_summary(text),public.spark_study_api(text,jsonb) TO service_role;

INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES
('p5-bk5a-ch6-should-choice','{"zh":"看圖選 should / shouldn’t","en":"Choose should / shouldn’t","level":"P5","family":"grammar","kind":"healthy-advice","format":"should-choice","unitId":"healthy-grammar","unit":"BK 5A · Ch.6","descriptionZh":"看圖片，選擇 should 或 shouldn’t，完成健康飲食建議。","descriptionEn":"Look at each picture and choose should or shouldn’t to complete the advice."}'::jsonb,'[{"scene":0,"visual":"drink water","verb":"drink","prompt":"He _____ drink some water.","options":["should","shouldn''t"],"answerText":"should","acceptedAnswers":[],"explanationZh":"飲水：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb drink after should or shouldn’t."},{"scene":1,"visual":"eat too many sweets","verb":"eat","prompt":"We _____ eat too many sweets.","options":["should","shouldn''t"],"answerText":"shouldn''t","acceptedAnswers":[],"explanationZh":"吃太多糖果：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":2,"visual":"eat vegetables","verb":"eat","prompt":"She _____ eat more vegetables.","options":["should","shouldn''t"],"answerText":"should","acceptedAnswers":[],"explanationZh":"吃蔬菜：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":3,"visual":"drink too much cola","verb":"drink","prompt":"Tom _____ drink too much cola.","options":["should","shouldn''t"],"answerText":"shouldn''t","acceptedAnswers":[],"explanationZh":"喝太多汽水：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb drink after should or shouldn’t."},{"scene":4,"visual":"wash hands before eating","verb":"wash","prompt":"We _____ wash our hands before eating.","options":["should","shouldn''t"],"answerText":"should","acceptedAnswers":[],"explanationZh":"飯前洗手：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 wash，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb wash after should or shouldn’t."},{"scene":5,"visual":"eat too much fried food","verb":"eat","prompt":"You _____ eat too much fried food.","options":["should","shouldn''t"],"answerText":"shouldn''t","acceptedAnswers":[],"explanationZh":"吃太多油炸食物：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":6,"visual":"eat breakfast","verb":"eat","prompt":"Lily _____ eat breakfast before school.","options":["should","shouldn''t"],"answerText":"should","acceptedAnswers":[],"explanationZh":"吃早餐：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":7,"visual":"add too much salt","verb":"add","prompt":"We _____ add too much salt to our soup.","options":["should","shouldn''t"],"answerText":"shouldn''t","acceptedAnswers":[],"explanationZh":"加太多鹽：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 add，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb add after should or shouldn’t."},{"scene":8,"visual":"choose fresh fruit","verb":"choose","prompt":"They _____ choose fresh fruit for a snack.","options":["should","shouldn''t"],"answerText":"should","acceptedAnswers":[],"explanationZh":"選擇新鮮水果：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 choose，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb choose after should or shouldn’t."},{"scene":9,"visual":"eat too quickly","verb":"eat","prompt":"He _____ eat too quickly.","options":["should","shouldn''t"],"answerText":"shouldn''t","acceptedAnswers":[],"explanationZh":"吃得太快：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."}]'::jsonb,310),
('p5-bk5a-ch6-should-verbs','{"zh":"看圖填寫建議及動詞","en":"Should / shouldn’t + verb","level":"P5","family":"grammar","kind":"healthy-advice","format":"should-verbs","unitId":"healthy-grammar","unit":"BK 5A · Ch.6","descriptionZh":"看圖，輸入 should 或 shouldn’t，加上括號內動詞的原形。","descriptionEn":"Look at the picture. Type should or shouldn’t and the base form of the verb in brackets."}'::jsonb,'[{"scene":0,"visual":"drink water","verb":"drink","prompt":"He _____ some water.","answerText":"should drink","acceptedAnswers":[],"explanationZh":"飲水：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb drink after should or shouldn’t."},{"scene":1,"visual":"eat too many sweets","verb":"eat","prompt":"We _____ too many sweets.","answerText":"shouldn''t eat","acceptedAnswers":[],"explanationZh":"吃太多糖果：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":2,"visual":"eat vegetables","verb":"eat","prompt":"She _____ more vegetables.","answerText":"should eat","acceptedAnswers":[],"explanationZh":"吃蔬菜：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":3,"visual":"drink too much cola","verb":"drink","prompt":"Tom _____ too much cola.","answerText":"shouldn''t drink","acceptedAnswers":[],"explanationZh":"喝太多汽水：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb drink after should or shouldn’t."},{"scene":4,"visual":"wash hands before eating","verb":"wash","prompt":"We _____ our hands before eating.","answerText":"should wash","acceptedAnswers":[],"explanationZh":"飯前洗手：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 wash，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb wash after should or shouldn’t."},{"scene":5,"visual":"eat too much fried food","verb":"eat","prompt":"You _____ too much fried food.","answerText":"shouldn''t eat","acceptedAnswers":[],"explanationZh":"吃太多油炸食物：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":6,"visual":"eat breakfast","verb":"eat","prompt":"Lily _____ breakfast before school.","answerText":"should eat","acceptedAnswers":[],"explanationZh":"吃早餐：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":7,"visual":"add too much salt","verb":"add","prompt":"We _____ too much salt to our soup.","answerText":"shouldn''t add","acceptedAnswers":[],"explanationZh":"加太多鹽：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 add，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb add after should or shouldn’t."},{"scene":8,"visual":"choose fresh fruit","verb":"choose","prompt":"They _____ fresh fruit for a snack.","answerText":"should choose","acceptedAnswers":[],"explanationZh":"選擇新鮮水果：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 choose，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb choose after should or shouldn’t."},{"scene":9,"visual":"eat too quickly","verb":"eat","prompt":"He _____ too quickly.","answerText":"shouldn''t eat","acceptedAnswers":[],"explanationZh":"吃得太快：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."}]'::jsonb,311),
('p5-bk5a-ch6-should-conversation','{"zh":"對話小夥伴：Should I…?","en":"Advice conversations: Should I…?","level":"P5","family":"grammar","kind":"healthy-advice","format":"should-conversation","unitId":"healthy-grammar","unit":"BK 5A · Ch.6","descriptionZh":"閱讀對話，用文字或錄音回答 Should I…?；可用完整建議或正確的簡短回答。","descriptionEn":"Read the conversation and type or record your answer to Should I…? Give full advice or a suitable short answer."}'::jsonb,'[{"scene":0,"visual":"drink water","verb":"drink","prompt":"How would you answer your friend?","conversation":[{"speaker":"Ben","text":"I feel thirsty after playing."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Ben","text":"Should I drink some water?"}],"question":"Should I drink some water?","audioIndex":0,"answerText":"You should drink some water.","acceptedAnswers":["Yes, you should drink some water.","Yes, you should."],"explanationZh":"飲水：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb drink after should or shouldn’t."},{"scene":1,"visual":"eat too many sweets","verb":"eat","prompt":"How would you answer your friend?","conversation":[{"speaker":"Lily","text":"There are lots of sweets on the table. I want to eat them all."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Lily","text":"Should I eat too many sweets?"}],"question":"Should I eat too many sweets?","audioIndex":1,"answerText":"You shouldn''t eat too many sweets.","acceptedAnswers":["No, you shouldn''t eat too many sweets.","No, you shouldn''t."],"explanationZh":"吃太多糖果：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":2,"visual":"eat vegetables","verb":"eat","prompt":"How would you answer your friend?","conversation":[{"speaker":"Mia","text":"I want to make my lunch more balanced."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Mia","text":"Should I eat more vegetables?"}],"question":"Should I eat more vegetables?","audioIndex":2,"answerText":"You should eat more vegetables.","acceptedAnswers":["Yes, you should eat more vegetables.","Yes, you should."],"explanationZh":"吃蔬菜：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":3,"visual":"drink too much cola","verb":"drink","prompt":"How would you answer your friend?","conversation":[{"speaker":"Tom","text":"I have already had several glasses of cola."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Tom","text":"Should I drink too much cola?"}],"question":"Should I drink too much cola?","audioIndex":3,"answerText":"You shouldn''t drink too much cola.","acceptedAnswers":["No, you shouldn''t drink too much cola.","No, you shouldn''t."],"explanationZh":"喝太多汽水：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 drink，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb drink after should or shouldn’t."},{"scene":4,"visual":"wash hands before eating","verb":"wash","prompt":"How would you answer your friend?","conversation":[{"speaker":"Aisha","text":"My hands are dirty and lunch is ready."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Aisha","text":"Should I wash my hands before eating?"}],"question":"Should I wash my hands before eating?","audioIndex":4,"answerText":"You should wash your hands before eating.","acceptedAnswers":["Yes, you should wash your hands before eating.","Yes, you should."],"explanationZh":"飯前洗手：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 wash，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb wash after should or shouldn’t."},{"scene":5,"visual":"eat too much fried food","verb":"eat","prompt":"How would you answer your friend?","conversation":[{"speaker":"Max","text":"My plate is full of fried chicken, chips and onion rings."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Max","text":"Should I eat too much fried food?"}],"question":"Should I eat too much fried food?","audioIndex":5,"answerText":"You shouldn''t eat too much fried food.","acceptedAnswers":["No, you shouldn''t eat too much fried food.","No, you shouldn''t."],"explanationZh":"吃太多油炸食物：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."},{"scene":6,"visual":"eat breakfast","verb":"eat","prompt":"How would you answer your friend?","conversation":[{"speaker":"Sam","text":"It is morning and I have not eaten anything yet."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Sam","text":"Should I eat breakfast before school?"}],"question":"Should I eat breakfast before school?","audioIndex":6,"answerText":"You should eat breakfast before school.","acceptedAnswers":["Yes, you should eat breakfast before school.","Yes, you should."],"explanationZh":"吃早餐：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb eat after should or shouldn’t."},{"scene":7,"visual":"add too much salt","verb":"add","prompt":"How would you answer your friend?","conversation":[{"speaker":"Anna","text":"My soup is already salty."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Anna","text":"Should I add too much salt to my soup?"}],"question":"Should I add too much salt to my soup?","audioIndex":7,"answerText":"You shouldn''t add too much salt to your soup.","acceptedAnswers":["No, you shouldn''t add too much salt to your soup.","No, you shouldn''t."],"explanationZh":"加太多鹽：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 add，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb add after should or shouldn’t."},{"scene":8,"visual":"choose fresh fruit","verb":"choose","prompt":"How would you answer your friend?","conversation":[{"speaker":"Jay","text":"I am choosing a snack for break time."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Jay","text":"Should I choose fresh fruit for a snack?"}],"question":"Should I choose fresh fruit for a snack?","audioIndex":8,"answerText":"You should choose fresh fruit for a snack.","acceptedAnswers":["Yes, you should choose fresh fruit for a snack.","Yes, you should."],"explanationZh":"選擇新鮮水果：這是可以提出的好建議，用 should。should / shouldn’t 後面用動詞原形 choose，不加 -s、-ing 或 to。","explanationEn":"Use should for this positive advice. Use the base verb choose after should or shouldn’t."},{"scene":9,"visual":"eat too quickly","verb":"eat","prompt":"How would you answer your friend?","conversation":[{"speaker":"Zoe","text":"I am rushing through my lunch with big mouthfuls."},{"speaker":"Friend","text":"Let’s think about a healthy choice."},{"speaker":"Zoe","text":"Should I eat too quickly?"}],"question":"Should I eat too quickly?","audioIndex":9,"answerText":"You shouldn''t eat too quickly.","acceptedAnswers":["No, you shouldn''t eat too quickly.","No, you shouldn''t."],"explanationZh":"吃得太快：這個習慣應避免，用 shouldn’t。should / shouldn’t 後面用動詞原形 eat，不加 -s、-ing 或 to。","explanationEn":"Use shouldn’t to advise against this habit. Use the base verb eat after should or shouldn’t."}]'::jsonb,312)
ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=true;

-- Keep the new unit hidden until its client deployment is verified.
UPDATE public.spark_study_exercises SET active=false WHERE profile->>'unitId'='healthy-grammar';
