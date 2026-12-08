-- Teacher-only analysis of permanent submitted snapshots. No points or attempts are changed.
CREATE OR REPLACE FUNCTION public.spark_analysis_question(p_profile jsonb,p_question jsonb,p_answer jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE is_text boolean:=coalesce(p_profile->>'family' IN ('vocabulary','grammar'),false);
 expected text; given text; indicator text; picked_indicator text; normalized text; expected_normalized text;
 right_answer boolean:=false; verb_right boolean; time_right boolean; prompt text;
BEGIN
 IF is_text THEN
  expected:=p_question->>'answerText'; given:=p_answer->>'text';
  normalized:=regexp_replace(replace(replace(lower(btrim(coalesce(given,''))),'’',''''),'‘',''''),'\s+',' ','g');
  expected_normalized:=regexp_replace(replace(replace(lower(btrim(coalesce(expected,''))),'’',''''),'‘',''''),'\s+',' ','g');
  IF expected IS NOT NULL AND given IS NOT NULL THEN
   IF p_profile->>'unitId'='healthy-grammar' THEN
    right_answer:=public.spark_should_normalize(given)=public.spark_should_normalize(expected)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(p_question->'acceptedAnswers','[]'::jsonb)) v WHERE public.spark_should_normalize(v)=public.spark_should_normalize(given));
   ELSE
    right_answer:=normalized=expected_normalized OR replace(normalized,'-',' ')=replace(expected_normalized,'-',' ')
     OR coalesce((p_question->'acceptedAnswers') ? normalized,false) OR coalesce((p_question->'acceptedAnswers') ? replace(normalized,'-',' '),false);
   END IF;
  END IF;
  prompt:=coalesce(p_question->>'prompt',p_question->>'transcript','');
 ELSE
  expected:=p_question->'options'->>(p_question->>'answer')::integer;
  given:=p_question->'options'->>(p_answer->>'option')::integer;
  indicator:=p_question->'parts'->>(p_question->>'indicator')::integer;
  picked_indicator:=p_question->'parts'->>(p_answer->>'indicator')::integer;
  verb_right:=coalesce(p_answer->'option'=p_question->'answer',false);
  time_right:=coalesce(p_answer->'indicator'=p_question->'indicator',false);
  right_answer:=verb_right AND time_right;
  SELECT string_agg(v,' ' ORDER BY n) INTO prompt FROM jsonb_array_elements_text(p_question->'parts') WITH ORDINALITY t(v,n);
 END IF;
 RETURN jsonb_build_object('correct',right_answer,'verbCorrect',verb_right,'timeCorrect',time_right,
  'prompt',prompt,'expected',expected,'given',given,'indicator',indicator,'givenIndicator',picked_indicator,
  'skill',coalesce(p_profile->>'format','tense'),'photo',p_question->'photo',
  'explanationZh',p_question->>'explanationZh','explanationEn',p_question->>'explanationEn');
END;
$$;
REVOKE ALL ON FUNCTION public.spark_analysis_question(jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_analysis_question(jsonb,jsonb,jsonb) TO service_role;

CREATE INDEX IF NOT EXISTS spark_study_analysis_date ON public.spark_study_attempts(submitted_at,student_id,exercise_id) WHERE submitted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS spark_study_analysis_student ON public.spark_study_attempts(student_id,exercise_id,submitted_at DESC,id DESC) WHERE submitted_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.spark_teacher_analytics(p_actor text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE from_day date; to_day date; result jsonb;
 class_filter text:=coalesce(p_body->>'classId',''); student_filter text:=coalesce(p_body->>'studentId','');
 unit_filter text:=coalesce(p_body->>'unit',''); mode_filter text:=coalesce(p_body->>'mode','latest');
BEGIN
 IF p_actor IS DISTINCT FROM 'teacher-01' OR NOT EXISTS(SELECT 1 FROM public.spark_identities WHERE id=p_actor AND profile->>'role'='teacher')
  THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
 IF mode_filter NOT IN ('latest','all') OR length(class_filter)>80 OR length(student_filter)>100 OR length(unit_filter)>100
  THEN RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400); END IF;
 BEGIN
  IF coalesce(p_body->>'from','')<>'' THEN
   IF p_body->>'from' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE invalid_datetime_format; END IF;
   from_day:=(p_body->>'from')::date;
  END IF;
  IF coalesce(p_body->>'to','')<>'' THEN
   IF p_body->>'to' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE invalid_datetime_format; END IF;
   to_day:=(p_body->>'to')::date;
  END IF;
 EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
  RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400);
 END;
 IF from_day>to_day THEN RETURN jsonb_build_object('error','INVALID_ANALYSIS_FILTER','__http',400); END IF;
 WITH cohort AS MATERIALIZED (
  SELECT id,zh,en,class,no FROM public.spark_students
  WHERE ((class_filter='' AND class<>'7A') OR class=class_filter) AND (student_filter='' OR id=student_filter)
 ), base AS MATERIALIZED (
  SELECT a.id,a.student_id,a.exercise_id,a.exercise_profile,a.correct,jsonb_array_length(a.questions) AS total,a.awarded_points,a.submitted_at,
   row_number() OVER(PARTITION BY a.student_id,a.exercise_id ORDER BY a.submitted_at DESC,a.id DESC) AS last_rank,
   row_number() OVER(PARTITION BY a.student_id,a.exercise_id ORDER BY a.submitted_at,a.id) AS first_rank,
   count(*) OVER(PARTITION BY a.student_id,a.exercise_id) AS pair_count
  FROM public.spark_study_attempts a JOIN cohort c ON c.id=a.student_id
  WHERE a.submitted_at IS NOT NULL
   AND (from_day IS NULL OR a.submitted_at >= (from_day::timestamp AT TIME ZONE 'Asia/Hong_Kong'))
   AND (to_day IS NULL OR a.submitted_at < ((to_day+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'))
   AND (unit_filter='' OR unit_filter=concat_ws(':',a.exercise_profile->>'level',coalesce(a.exercise_profile->>'unitId',CASE WHEN a.exercise_profile->>'family'='grammar' THEN a.exercise_profile->>'format' ELSE 'tenses' END)))
 ), selected AS MATERIALIZED (
  SELECT * FROM base WHERE mode_filter='all' OR last_rank=1
 ), progression AS MATERIALIZED (
  SELECT f.student_id,f.exercise_id,f.correct AS first_correct,f.total AS first_total,l.correct AS last_correct,l.total AS last_total
  FROM base f JOIN base l ON f.student_id=l.student_id AND f.exercise_id=l.exercise_id AND l.last_rank=1
  WHERE f.first_rank=1 AND f.pair_count>1
 ), student_stats AS (
  SELECT c.*,count(a.id) AS analysed_attempts,coalesce(sum(a.correct),0) AS correct,coalesce(sum(a.total),0) AS total,
   round(100.0*sum(a.correct)/nullif(sum(a.total),0),1) AS accuracy,max(a.submitted_at) AS last_submitted
  FROM cohort c LEFT JOIN selected a ON a.student_id=c.id GROUP BY c.id,c.zh,c.en,c.class,c.no
 ), exercise_stats AS (
  SELECT exercise_id AS id,exercise_profile->>'zh' AS zh,exercise_profile->>'en' AS en,exercise_profile->>'level' AS level,
   exercise_profile->>'unitId' AS unit,exercise_profile->>'format' AS format,exercise_profile->>'kind' AS kind,
   count(*) AS attempts,count(DISTINCT student_id) AS learners,sum(correct) AS correct,sum(total) AS total,
   round(100.0*sum(correct)/nullif(sum(total),0),1) AS accuracy
  FROM selected GROUP BY exercise_id,exercise_profile->>'zh',exercise_profile->>'en',exercise_profile->>'level',exercise_profile->>'unitId',exercise_profile->>'format',exercise_profile->>'kind'
 ), flat AS MATERIALIZED (
  SELECT s.id AS attempt_id,s.student_id,s.exercise_id,s.exercise_profile,s.submitted_at,
   public.spark_analysis_question(s.exercise_profile,q.value,a.answers->(q.ordinality::integer-1)) AS detail
  FROM selected s JOIN public.spark_study_attempts a ON a.id=s.id CROSS JOIN LATERAL jsonb_array_elements(a.questions) WITH ORDINALITY q
 ), skill_rows AS (
  SELECT exercise_profile->>'level' AS level,detail->>'skill' AS skill,(detail->>'correct')::boolean AS correct FROM flat WHERE detail->>'skill'<>'tense'
  UNION ALL SELECT exercise_profile->>'level','verbs',(detail->>'verbCorrect')::boolean FROM flat WHERE detail->>'skill'='tense'
  UNION ALL SELECT exercise_profile->>'level','time-indicators',(detail->>'timeCorrect')::boolean FROM flat WHERE detail->>'skill'='tense'
 ), skill_stats AS (
  SELECT level,skill,count(*) AS total,count(*) FILTER(WHERE correct) AS correct,
   round(100.0*count(*) FILTER(WHERE correct)/nullif(count(*),0),1) AS accuracy FROM skill_rows GROUP BY level,skill
 ), keyed AS MATERIALIZED (
  SELECT f.*,md5(concat_ws('|',exercise_id,detail->>'prompt',detail->>'expected',detail->>'indicator')) AS question_key FROM flat f
 ), issues AS (
  SELECT k.question_key AS id,k.exercise_id AS "exerciseId",k.exercise_profile->>'zh' AS zh,k.exercise_profile->>'en' AS en,k.exercise_profile->>'level' AS level,
   k.exercise_profile->>'unitId' AS unit,k.exercise_profile->>'format' AS format,
   (array_agg(k.detail ORDER BY k.submitted_at DESC,k.attempt_id DESC))[1] AS question,
   count(*) AS total,count(*) FILTER(WHERE NOT (k.detail->>'correct')::boolean) AS wrong,
   count(DISTINCT k.student_id) FILTER(WHERE NOT (k.detail->>'correct')::boolean) AS "affectedStudents",
   count(*) FILTER(WHERE k.detail->>'verbCorrect'='false') AS "verbErrors",
   count(*) FILTER(WHERE k.detail->>'timeCorrect'='false') AS "timeErrors",
   to_jsonb((array_agg(jsonb_build_object('studentId',c.id,'zh',c.zh,'en',c.en,'given',k.detail->>'given','givenIndicator',k.detail->>'givenIndicator') ORDER BY k.submitted_at DESC,k.attempt_id DESC) FILTER(WHERE NOT(k.detail->>'correct')::boolean))[1:3]) AS examples
  FROM keyed k JOIN cohort c ON c.id=k.student_id
  GROUP BY k.question_key,k.exercise_id,k.exercise_profile->>'zh',k.exercise_profile->>'en',k.exercise_profile->>'level',k.exercise_profile->>'unitId',k.exercise_profile->>'format'
  HAVING count(*) FILTER(WHERE NOT(k.detail->>'correct')::boolean)>0
 )
 SELECT jsonb_build_object(
  'generatedAt',now(),'filters',jsonb_build_object('from',from_day,'to',to_day,'classId',class_filter,'studentId',student_filter,'unit',unit_filter,'mode',mode_filter),
  'summary',jsonb_build_object('rawAttempts',(SELECT count(*) FROM base),'analysedAttempts',(SELECT count(*) FROM selected),
   'correct',(SELECT coalesce(sum(correct),0) FROM selected),'total',(SELECT coalesce(sum(total),0) FROM selected),
   'accuracy',(SELECT round(100.0*sum(correct)/nullif(sum(total),0),1) FROM selected),
   'activeStudents',(SELECT count(DISTINCT student_id) FROM selected),'students',(SELECT count(*) FROM cohort),
   'zeroPointAttempts',(SELECT count(*) FROM base WHERE awarded_points=0),
   'repeatedExercises',(SELECT count(*) FROM progression),
   'firstAccuracy',(SELECT round(100.0*sum(first_correct)/nullif(sum(first_total),0),1) FROM progression),
   'latestAccuracy',(SELECT round(100.0*sum(last_correct)/nullif(sum(last_total),0),1) FROM progression)),
  'students',coalesce((SELECT jsonb_agg(to_jsonb(s)||jsonb_build_object('attempts',(SELECT count(*) FROM base b WHERE b.student_id=s.id),
    'firstAccuracy',(SELECT round(100.0*sum(first_correct)/nullif(sum(first_total),0),1) FROM progression p WHERE p.student_id=s.id),
    'latestAccuracy',(SELECT round(100.0*sum(last_correct)/nullif(sum(last_total),0),1) FROM progression p WHERE p.student_id=s.id)) ORDER BY s.class,s.no,s.id) FROM student_stats s),'[]'::jsonb),
  'exercises',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.level,e.accuracy,e.id) FROM exercise_stats e),'[]'::jsonb),
  'skills',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.level,s.accuracy,s.skill) FROM skill_stats s),'[]'::jsonb),
  'issues',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.wrong DESC,i."affectedStudents" DESC,i.id) FROM (SELECT * FROM issues ORDER BY wrong DESC,"affectedStudents" DESC,id LIMIT 30) i),'[]'::jsonb),
  'issueCount',(SELECT count(*) FROM issues),
  'recent',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."submittedAt" DESC,r.id DESC) FROM (
    SELECT b.id,b.student_id AS "studentId",c.zh AS "studentZh",c.en AS "studentEn",c.class,c.no,b.exercise_profile->>'zh' AS zh,b.exercise_profile->>'en' AS en,b.exercise_profile->>'level' AS level,b.correct,b.total,
    round(100.0*b.correct/nullif(b.total,0),1) AS accuracy,b.awarded_points AS "awardedPoints",b.submitted_at AS "submittedAt"
    FROM base b JOIN cohort c ON c.id=b.student_id ORDER BY b.submitted_at DESC,b.id DESC LIMIT 20) r),'[]'::jsonb),
  'units',coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY u.id) FROM (
    SELECT DISTINCT concat_ws(':',profile->>'level',coalesce(profile->>'unitId',CASE WHEN profile->>'family'='grammar' THEN profile->>'format' ELSE 'tenses' END)) AS id FROM public.spark_study_exercises) u),'[]'::jsonb)
 ) INTO result;
 RETURN jsonb_build_object('studyAnalytics',result);
END;
$$;
REVOKE ALL ON FUNCTION public.spark_teacher_analytics(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_teacher_analytics(text,jsonb) TO service_role;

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
 IF action='export' THEN result:=result||jsonb_build_object('schemaVersion',9,'privateMessages',CASE WHEN actor_id='teacher-01' THEN (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY created_at,id),'[]'::jsonb) FROM public.spark_messages m) ELSE '[]'::jsonb END,'hairItems',(SELECT coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) FROM public.spark_hair_items h),'studyAttempts',(SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) FROM public.spark_study_attempts a),'exportedAt',now(),'avatarItems',(SELECT coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) FROM public.spark_avatar_items i)); END IF;
 IF action='pin_reset' THEN result:=result||jsonb_build_object('issuedPin',p_body->>'newPin'); END IF;
 RETURN result||study_response;
END;
$function$;

DO $$ BEGIN ASSERT public.spark_teacher_analytics('teacher-01','{}'::jsonb) ? 'studyAnalytics', 'Analytics smoke check'; END $$;
