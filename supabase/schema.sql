CREATE TABLE public.spark_identities(id text PRIMARY KEY,profile jsonb NOT NULL);
CREATE TABLE public.spark_students(id text PRIMARY KEY REFERENCES public.spark_identities(id),zh text NOT NULL,en text NOT NULL,class text NOT NULL,no text NOT NULL,token text UNIQUE NOT NULL,color text NOT NULL,balance integer NOT NULL DEFAULT 0);
CREATE TABLE public.spark_gifts(id text PRIMARY KEY,profile jsonb NOT NULL,cost integer NOT NULL CHECK(cost>0),stock integer CHECK(stock>=0),active boolean NOT NULL DEFAULT true,sort_order integer NOT NULL DEFAULT 0,friend_cost integer NOT NULL DEFAULT 0 CHECK(friend_cost>=0));
CREATE TABLE public.spark_reasons(id text PRIMARY KEY,category text NOT NULL,sign integer NOT NULL CHECK(sign IN (-1,1)));
CREATE TABLE public.spark_ledger(id text PRIMARY KEY,student_id text NOT NULL REFERENCES public.spark_students(id),delta integer NOT NULL CHECK(delta!=0),category text NOT NULL,reason text NOT NULL,note text NOT NULL DEFAULT '',actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX spark_ledger_student_time ON public.spark_ledger(student_id,created_at DESC);
CREATE TABLE public.spark_redemptions(id text PRIMARY KEY,student_id text NOT NULL REFERENCES public.spark_students(id),gift_id text NOT NULL REFERENCES public.spark_gifts(id),cost integer NOT NULL,slot text NOT NULL,status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','cancelled','collected')),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),friend_count integer NOT NULL DEFAULT 0 CHECK(friend_count BETWEEN 0 AND 1));
CREATE INDEX spark_redemption_student ON public.spark_redemptions(student_id);
CREATE INDEX spark_redemption_gift ON public.spark_redemptions(gift_id);
CREATE INDEX spark_redemption_slot ON public.spark_redemptions(slot,status);
CREATE TABLE public.spark_sessions(id text PRIMARY KEY,identity text NOT NULL REFERENCES public.spark_identities(id),expires_at timestamptz NOT NULL);
ALTER TABLE public.spark_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_identities,public.spark_students,public.spark_gifts,public.spark_reasons,public.spark_ledger,public.spark_redemptions,public.spark_sessions FROM anon,authenticated;
GRANT ALL ON public.spark_identities,public.spark_students,public.spark_gifts,public.spark_reasons,public.spark_ledger,public.spark_redemptions,public.spark_sessions TO service_role;

CREATE TABLE public.spark_classes(id text PRIMARY KEY,sort_order integer NOT NULL UNIQUE);
ALTER TABLE public.spark_classes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_classes FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_classes TO service_role;
INSERT INTO public.spark_classes(id,sort_order) VALUES ('1A',1),('1B',2),('2A',3),('3B',4),('5A',5),('5B',6),('5C',7),('5Blue',8),('7A',9);
ALTER TABLE public.spark_students ADD CONSTRAINT spark_students_class_fkey FOREIGN KEY (class) REFERENCES public.spark_classes(id);

CREATE TABLE public.spark_credentials(identity text PRIMARY KEY REFERENCES public.spark_identities(id),pin_hash text NOT NULL,failed_attempts integer NOT NULL DEFAULT 0 CHECK(failed_attempts>=0),locked_until timestamptz);
ALTER TABLE public.spark_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_credentials FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_credentials TO service_role;

CREATE TABLE public.spark_outfits(id text PRIMARY KEY,zh text NOT NULL,en text NOT NULL,cost integer NOT NULL CHECK(cost>=0));
INSERT INTO public.spark_outfits VALUES ('uniform','學校校服','School uniform',0),('sport','體育服','PE kit',0),('galaxy','星際探險裝','Galaxy explorer',50),('rainbow','彩虹休閒裝','Rainbow weekend',50),('artist','小小藝術家','Little artist',50);
ALTER TABLE public.spark_students ADD COLUMN avatar_style text NOT NULL DEFAULT 'neutral' CHECK(avatar_style IN ('neutral','boy','girl')),ADD COLUMN avatar_outfit text NOT NULL DEFAULT 'uniform' REFERENCES public.spark_outfits(id),ADD COLUMN avatar_version integer NOT NULL DEFAULT 1,ADD COLUMN avatar_updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE public.spark_avatar_items(student_id text NOT NULL REFERENCES public.spark_students(id),outfit_id text NOT NULL REFERENCES public.spark_outfits(id),purchase_id text NOT NULL UNIQUE,cost_paid integer NOT NULL CHECK(cost_paid>0),purchased_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(student_id,outfit_id));
ALTER TABLE public.spark_outfits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_avatar_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_outfits,public.spark_avatar_items FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_outfits,public.spark_avatar_items TO service_role;

-- Private question bank and permanent practice history. Only the server role can access these.
CREATE TABLE public.spark_study_exercises (
 id text PRIMARY KEY, profile jsonb NOT NULL, questions jsonb NOT NULL CHECK(jsonb_array_length(questions) IN (5,10)),
 sort_order integer NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.spark_study_attempts (
 id text PRIMARY KEY, student_id text NOT NULL REFERENCES public.spark_students(id),
 exercise_id text NOT NULL REFERENCES public.spark_study_exercises(id), exercise_profile jsonb NOT NULL,
 questions jsonb NOT NULL, answers jsonb, correct integer CHECK(correct BETWEEN 0 AND jsonb_array_length(questions)),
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

CREATE OR REPLACE FUNCTION public.spark_study_summary(p_student text) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
  'day',(now() AT TIME ZONE 'Asia/Hong_Kong')::date,
  'nextResetAt',(((now() AT TIME ZONE 'Asia/Hong_Kong')::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong'),
  'allowedLevels',to_jsonb(public.spark_study_levels(p_student)),
  'dailyLimit',10,
  'dailyPoints',coalesce((SELECT sum(awarded_points) FROM public.spark_study_attempts WHERE student_id=p_student AND learning_day=(now() AT TIME ZONE 'Asia/Hong_Kong')::date),0),
  'exercises',coalesce((SELECT jsonb_agg(e.profile||jsonb_build_object(
    'id',e.id,'questionCount',jsonb_array_length(e.questions),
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

CREATE OR REPLACE FUNCTION public.spark_study_api(p_student text,p_body jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 action text:=p_body->>'action'; ex public.spark_study_exercises%ROWTYPE; a public.spark_study_attempts%ROWTYPE;
 q jsonb; options jsonb; snapshot jsonb:='[]'::jsonb; chosen jsonb; n integer; answer_index integer; question_total integer; response_text text;
 correct_count integer:=0; target integer; earned integer; previous integer; award integer;
 today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date;
BEGIN
 -- The parent API authenticates p_student and holds the shared write lock.
 IF action='study_start' THEN
  SELECT * INTO ex FROM public.spark_study_exercises WHERE id=p_body->>'exerciseId' AND active;
  IF ex.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_EXERCISE','__http',404); END IF;
  IF NOT coalesce((ex.profile->>'level')=ANY(public.spark_study_levels(p_student)),false) THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;
  SELECT * INTO a FROM public.spark_study_attempts WHERE student_id=p_student AND exercise_id=ex.id AND submitted_at IS NULL;
  IF a.id IS NULL THEN
   IF ex.profile->>'family'='grammar' THEN
    snapshot:=ex.questions; -- Preserve the numbered recipe order.
   ELSIF ex.profile->>'family'='vocabulary' THEN
    SELECT jsonb_agg(value ORDER BY random()) INTO snapshot FROM jsonb_array_elements(ex.questions);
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
   'questions',(SELECT jsonb_agg(value-'answer'-'indicator'-'acceptedAnswers'-'answerText'-'transcript'-'explanationZh'-'explanationEn' ORDER BY ordinality) FROM jsonb_array_elements(a.questions) WITH ORDINALITY))||CASE WHEN a.exercise_profile->>'format' IN ('match','cloze') THEN jsonb_build_object('wordBank',(SELECT jsonb_agg(qv->'answerText' ORDER BY qv->>'answerText') FROM jsonb_array_elements(a.questions) qv)) ELSE '{}'::jsonb END);
 ELSIF action='study_submit' THEN
  SELECT * INTO a FROM public.spark_study_attempts WHERE id=p_body->>'attemptId' AND student_id=p_student FOR UPDATE;
  IF a.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_ATTEMPT','__http',404); END IF;
  IF NOT coalesce((a.exercise_profile->>'level')=ANY(public.spark_study_levels(p_student)),false) THEN RETURN jsonb_build_object('error','STUDY_LEVEL_FORBIDDEN','__http',403); END IF;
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
     IF char_length(response_text)=0 OR char_length(response_text)>40 THEN RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400); END IF;
     IF response_text=q->>'answerText' OR (a.exercise_profile->>'family'='grammar' AND (q->'acceptedAnswers') ? response_text) THEN correct_count:=correct_count+1; END IF;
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
('p5-simple-present','{"id":"p5-simple-present","zh":"一般現在式","en":"Simple present","kind":"simple-present","level":"P5","descriptionZh":"描述習慣與日常，圈出頻率或時間提示詞。","descriptionEn":"Describe habits and routines. Circle the time indicator."}'::jsonb,'[{"parts":["Tom","_____","his","teeth","every morning."],"options":["brush","brushes","is brushing","brushed"],"answer":1,"indicator":4,"explanationZh":"Every morning 表示每天的習慣；Tom 是第三人稱單數，用 brushes。","explanationEn":"Every morning signals a routine. Tom is singular, so use brushes."},{"parts":["My","sister","usually","_____","to","school","by","bus."],"options":["go","went","goes","is going"],"answer":2,"indicator":2,"explanationZh":"Usually 表示通常；my sister 是第三人稱單數，用 goes。","explanationEn":"Usually describes a habit. Use goes with my sister."},{"parts":["We","_____","football","on Sundays."],"options":["play","played","are playing","will play"],"answer":0,"indicator":3,"explanationZh":"On Sundays 表示每逢星期日的習慣；we 用原形 play。","explanationEn":"On Sundays describes a regular activity. Use play with we."},{"parts":["Ben","often","_____","his","mother","in","the","kitchen."],"options":["help","helped","is helping","helps"],"answer":3,"indicator":1,"explanationZh":"Often 表示經常；Ben 是第三人稱單數，用 helps。","explanationEn":"Often signals a habit. Use helps with Ben."},{"parts":["The","children","sometimes","_____","comics","after","school."],"options":["reads","read","are reading","have read"],"answer":1,"indicator":2,"explanationZh":"Sometimes 表示有時；the children 是複數，用 read。","explanationEn":"Sometimes describes a routine. The children is plural, so use read."}]'::jsonb,1),
('p5-present-continuous','{"id":"p5-present-continuous","zh":"現在進行式","en":"Present continuous","kind":"present-continuous","level":"P5","descriptionZh":"描述正在發生的事，圈出 now、Look! 等提示詞。","descriptionEn":"Describe actions happening now and spot their time clues."}'::jsonb,'[{"parts":["The","girls","_____","in","the","hall","now."],"options":["dance","danced","are dancing","have danced"],"answer":2,"indicator":6,"explanationZh":"Now 表示正在發生；the girls 是複數，用 are dancing。","explanationEn":"Now signals an action in progress. Use are dancing with the girls."},{"parts":["Look!","The","dog","_____","in","the","garden."],"options":["is running","runs","ran","has run"],"answer":0,"indicator":0,"explanationZh":"Look! 提醒我們觀察正在發生的動作；the dog 用 is running。","explanationEn":"Look! draws attention to an action happening now. Use is running."},{"parts":["I","_____","my","homework","at the moment."],"options":["do","did","have done","am doing"],"answer":3,"indicator":4,"explanationZh":"At the moment 表示此刻；I 用 am doing。","explanationEn":"At the moment means now. Use am doing with I."},{"parts":["Listen!","Someone","_____","at","the","door."],"options":["knocks","is knocking","knocked","will knock"],"answer":1,"indicator":0,"explanationZh":"Listen! 表示留意現在聽到的動作；someone 用 is knocking。","explanationEn":"Listen! points to a sound happening now. Use is knocking."},{"parts":["Dad","_____","dinner","right now."],"options":["cooks","cooked","is cooking","has cooked"],"answer":2,"indicator":3,"explanationZh":"Right now 表示現在正在發生；Dad 用 is cooking。","explanationEn":"Right now signals an action in progress. Use is cooking."}]'::jsonb,2),
('p5-simple-past','{"id":"p5-simple-past","zh":"一般過去式","en":"Simple past","kind":"simple-past","level":"P5","descriptionZh":"描述已完成的往事，圈出過去時間提示詞。","descriptionEn":"Talk about finished past events and circle the time indicator."}'::jsonb,'[{"parts":["Amy","_____","her","grandma","yesterday."],"options":["visited","visits","is visiting","has visited"],"answer":0,"indicator":4,"explanationZh":"Yesterday 表示昨天，事情已發生，用 visited。","explanationEn":"Yesterday is a finished past time. Use visited."},{"parts":["We","_____","a","film","last night."],"options":["watch","are watching","have watched","watched"],"answer":3,"indicator":4,"explanationZh":"Last night 是昨晚，用 watch 的過去式 watched。","explanationEn":"Last night is in the past. Use watched."},{"parts":["Jack","_____","his","bag","two days ago."],"options":["loses","lost","is losing","has lost"],"answer":1,"indicator":4,"explanationZh":"Two days ago 表示兩天前；lose 的過去式是 lost。","explanationEn":"Two days ago is a finished past time. The past form of lose is lost."},{"parts":["The","children","_____","to","the","beach","last Sunday."],"options":["go","are going","went","have gone"],"answer":2,"indicator":6,"explanationZh":"Last Sunday 表示上星期日；go 的過去式是 went。","explanationEn":"Last Sunday is a past time. Use went."},{"parts":["In 2023,","my","family","_____","to","a","new","flat."],"options":["moved","moves","is moving","has moved"],"answer":0,"indicator":0,"explanationZh":"In 2023 是已過去的指定年份，用 moved。","explanationEn":"In 2023 is a specified finished past time. Use moved."}]'::jsonb,3),
('p5-future','{"id":"p5-future","zh":"未來式","en":"Future tense","kind":"future","level":"P5","descriptionZh":"用 will 描述未來，圈出未來時間提示詞。","descriptionEn":"Use will to talk about the future and find the time indicator."}'::jsonb,'[{"parts":["We","_____","the","museum","tomorrow."],"options":["visit","visited","have visited","will visit"],"answer":3,"indicator":4,"explanationZh":"Tomorrow 表示明天，這題用 will + 原形動詞。","explanationEn":"Tomorrow is a future time. Use will visit."},{"parts":["Mum","_____","a","new","job","next week."],"options":["started","will start","has started","was starting"],"answer":1,"indicator":5,"explanationZh":"Next week 表示下星期，用 will start。","explanationEn":"Next week is a future time. Use will start."},{"parts":["The","bus","_____","soon."],"options":["arrived","has arrived","will arrive","was arriving"],"answer":2,"indicator":3,"explanationZh":"Soon 表示快將發生，用 will arrive。","explanationEn":"Soon points to an upcoming event. Use will arrive."},{"parts":["I","_____","you","this evening."],"options":["will call","called","have called","was calling"],"answer":0,"indicator":3,"explanationZh":"This evening 在這題表示稍後的晚上，用 will call。","explanationEn":"This evening refers to later in this sentence. Use will call."},{"parts":["Our","team","_____","a","match","next Saturday."],"options":["played","was playing","has played","will play"],"answer":3,"indicator":5,"explanationZh":"Next Saturday 表示下星期六，用 will play。","explanationEn":"Next Saturday is a future time. Use will play."}]'::jsonb,4),
('p5-present-perfect','{"id":"p5-present-perfect","zh":"現在完成式","en":"Present perfect","kind":"present-perfect","level":"P5","descriptionZh":"練習 have / has + 過去分詞，圈出提示詞。","descriptionEn":"Practise have / has + past participle and circle the clue."}'::jsonb,'[{"parts":["Lily","_____","her","homework","already."],"options":["finishes","has finished","is finishing","will finish"],"answer":1,"indicator":4,"explanationZh":"Already 表示已經完成；Lily 用 has finished。","explanationEn":"Already shows completion before now. Use has finished with Lily."},{"parts":["Mr","Lee","_____","at","this","school","since 2022."],"options":["taught","teaches","has taught","is teaching"],"answer":2,"indicator":6,"explanationZh":"Since 2022 表示從 2022 年持續至今，用 has taught。","explanationEn":"Since 2022 links a starting point to now. Use has taught."},{"parts":["We","_____","in","Hong","Kong","for three years."],"options":["have lived","live","are living","will live"],"answer":0,"indicator":5,"explanationZh":"For three years 表示持續三年至今；we 用 have lived。","explanationEn":"For three years describes a duration continuing to now. Use have lived."},{"parts":["I","_____","my","lunch","yet."],"options":["do not eat","am not eating","will not eat","have not eaten"],"answer":3,"indicator":4,"explanationZh":"Yet 在這題表示到現在仍未完成，用 have not eaten。","explanationEn":"Yet means up to now in this negative sentence. Use have not eaten."},{"parts":["She","has","never","_____","a","horse."],"options":["ride","ridden","rides","riding"],"answer":1,"indicator":2,"explanationZh":"Never 表示從未有這經驗；has 後接 ride 的過去分詞 ridden。","explanationEn":"Never describes an experience up to now. After has, use the past participle ridden."}]'::jsonb,5),
('p5-mixed-tenses','{"id":"p5-mixed-tenses","zh":"混合時態挑戰","en":"Mixed tenses","kind":"mixed","level":"P5","descriptionZh":"綜合五種時態，先找提示詞，再選動詞。","descriptionEn":"Use the time clue to choose between all five tenses."}'::jsonb,'[{"parts":["My","brother","_____","swimming","every Friday."],"options":["went","is going","will go","goes"],"answer":3,"indicator":4,"explanationZh":"Every Friday 表示習慣，用一般現在式 goes。","explanationEn":"Every Friday signals a habit. Use the present simple goes."},{"parts":["Listen!","The","birds","_____","in","the","tree."],"options":["sang","are singing","sing","have sung"],"answer":1,"indicator":0,"explanationZh":"Listen! 提醒留意正在發生的聲音，用 are singing。","explanationEn":"Listen! points to a sound happening now. Use are singing."},{"parts":["We","_____","a","sandcastle","last weekend."],"options":["build","have built","built","will build"],"answer":2,"indicator":4,"explanationZh":"Last weekend 是已過去的時間；build 的過去式是 built。","explanationEn":"Last weekend is finished. Use the past form built."},{"parts":["Ella","_____","her","cousin","next month."],"options":["will visit","visited","has visited","was visiting"],"answer":0,"indicator":4,"explanationZh":"Next month 表示下個月，用未來式 will visit。","explanationEn":"Next month is in the future. Use will visit."},{"parts":["They","_____","friends","since 2020."],"options":["are","were","will be","have been"],"answer":3,"indicator":3,"explanationZh":"Since 2020 表示由 2020 年持續至今，用 have been。","explanationEn":"Since 2020 connects a starting point to now. Use have been."}]'::jsonb,6);

INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES
('p3-simple-present','{"id":"p3-simple-present","zh":"一般現在式","en":"Simple present","kind":"simple-present","level":"P3","descriptionZh":"用簡單句子說說每天的習慣，圈出時間提示詞。","descriptionEn":"Talk about daily habits in short sentences. Circle the time clue."}'::jsonb,'[{"parts":["I","_____","milk","every day."],"options":["drink","drinks","drank","am drinking"],"answer":0,"indicator":3,"explanationZh":"Every day 是每天，表示習慣。主語是 I，用 drink。","explanationEn":"Every day tells us it is a habit. Use drink with I."},{"parts":["She","_____","to","school","every morning."],"options":["walk","walked","walks","is walking"],"answer":2,"indicator":4,"explanationZh":"Every morning 是每天早上。主語是 she，walk 要加 s。","explanationEn":"Every morning shows a routine. Add s to walk with she: walks."},{"parts":["We","usually","_____","in","the","park."],"options":["plays","played","are playing","play"],"answer":3,"indicator":1,"explanationZh":"Usually 是通常，表示習慣。主語是 we，用 play。","explanationEn":"Usually tells us it is a habit. Use play with we."},{"parts":["Ben","_____","his","mum","on Saturdays."],"options":["help","helps","helped","is helping"],"answer":1,"indicator":4,"explanationZh":"On Saturdays 是每逢星期六。Ben 是一個人，用 helps。","explanationEn":"On Saturdays means every Saturday. Ben is one person, so use helps."},{"parts":["The","cats","often","_____","on","the","sofa."],"options":["sleep","sleeps","slept","are sleeping"],"answer":0,"indicator":2,"explanationZh":"Often 是經常。The cats 是複數，用 sleep。","explanationEn":"Often tells us it happens regularly. The cats is plural, so use sleep."}]'::jsonb,7),
('p3-present-continuous','{"id":"p3-present-continuous","zh":"現在進行式","en":"Present continuous","kind":"present-continuous","level":"P3","descriptionZh":"用 am / is / are + ing 說說現在正在做的事。","descriptionEn":"Use am / is / are + ing for things happening now."}'::jsonb,'[{"parts":["I","_____","a","book","now."],"options":["read","reads","am reading","was reading"],"answer":2,"indicator":4,"explanationZh":"Now 是現在。I 要配 am，正在閱讀是 am reading。","explanationEn":"Now means it is happening at this moment. Use am reading with I."},{"parts":["Look!","The","boy","_____","in","the","park."],"options":["jumps","is jumping","jumped","are jumping"],"answer":1,"indicator":0,"explanationZh":"Look! 提醒我們看正在發生的事。The boy 是一個人，用 is jumping。","explanationEn":"Look! points to an action happening now. Use is jumping with the boy."},{"parts":["The","girls","_____","now."],"options":["sings","sang","is singing","are singing"],"answer":3,"indicator":3,"explanationZh":"Now 表示現在。The girls 是複數，用 are singing。","explanationEn":"Now tells us the action is happening now. Use are singing with the girls."},{"parts":["Mum","_____","dinner","at the moment."],"options":["is cooking","cooks","cooked","are cooking"],"answer":0,"indicator":3,"explanationZh":"At the moment 是此刻。Mum 是一個人，用 is cooking。","explanationEn":"At the moment means now. Use is cooking with Mum."},{"parts":["Listen!","The","dog","_____","at","the","door."],"options":["barks","barked","is barking","are barking"],"answer":2,"indicator":0,"explanationZh":"Listen! 提醒我們聽正在發生的聲音。The dog 用 is barking。","explanationEn":"Listen! points to a sound happening now. Use is barking with the dog."}]'::jsonb,8),
('p3-simple-past','{"id":"p3-simple-past","zh":"一般過去式","en":"Simple past","kind":"simple-past","level":"P3","descriptionZh":"學習常用過去式，圈出 yesterday、last night 等提示詞。","descriptionEn":"Try common past forms. Circle clues like yesterday and last night."}'::jsonb,'[{"parts":["I","_____","TV","yesterday."],"options":["watch","watched","watches","am watching"],"answer":1,"indicator":3,"explanationZh":"Yesterday 是昨天，事情已發生。Watch 的過去式是 watched。","explanationEn":"Yesterday is a past time. The past form of watch is watched."},{"parts":["Sam","_____","football","last Sunday."],"options":["plays","play","is playing","played"],"answer":3,"indicator":3,"explanationZh":"Last Sunday 是上星期日。Play 的過去式是 played。","explanationEn":"Last Sunday is a past time. Use played."},{"parts":["We","_____","to","the","park","yesterday."],"options":["went","go","goes","are going"],"answer":0,"indicator":5,"explanationZh":"Yesterday 表示過去。Go 的過去式是不規則的 went。","explanationEn":"Yesterday points to the past. The past form of go is went."},{"parts":["Mum","_____","a","cake","last night."],"options":["make","makes","made","is making"],"answer":2,"indicator":4,"explanationZh":"Last night 是昨晚。Make 的過去式是 made。","explanationEn":"Last night is a past time. The past form of make is made."},{"parts":["The","children","_____","their","room","two days ago."],"options":["clean","cleaned","cleans","are cleaning"],"answer":1,"indicator":5,"explanationZh":"Two days ago 是兩天前。Clean 的過去式是 cleaned。","explanationEn":"Two days ago is in the past. Use cleaned."}]'::jsonb,9);

INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES
('p5-bk5a-ch5-match','{"id":"p5-bk5a-ch5-match","zh":"圖片配對","en":"Read and match","kind":"vocabulary","family":"vocabulary","format":"match","level":"P5","unit":"BK 5A · Ch.5","unitId":"bk5a-ch5","descriptionZh":"讀單字，再配對相片。每張圖片使用一個單字。","descriptionEn":"Read the words and match each one to a photo."}'::jsonb,'[{"parts":[],"options":[],"photo":0,"audioIndex":0,"hintLength":4,"prompt":"","answerText":"boil","transcript":"Please boil the eggs in a pot.","explanationZh":"boil：煮沸。","explanationEn":"Boil means to cook something in bubbling hot water."},{"parts":[],"options":[],"photo":1,"audioIndex":1,"hintLength":3,"prompt":"","answerText":"fry","transcript":"Fry an egg in the frying pan.","explanationZh":"fry：煎／炒。","explanationEn":"Fry means to cook food in hot oil."},{"parts":[],"options":[],"photo":2,"audioIndex":2,"hintLength":5,"prompt":"","answerText":"steam","transcript":"We steam the fish above boiling water.","explanationZh":"steam：蒸。","explanationEn":"Steam means to cook food with hot steam, above the water."},{"parts":[],"options":[],"photo":3,"audioIndex":3,"hintLength":4,"prompt":"","answerText":"chop","transcript":"Chop the carrot into small pieces.","explanationZh":"chop：切碎。","explanationEn":"Chop means to cut food into small pieces."},{"parts":[],"options":[],"photo":4,"audioIndex":4,"hintLength":5,"prompt":"","answerText":"slice","transcript":"Slice the cucumber into thin rounds.","explanationZh":"slice：切片。","explanationEn":"Slice means to cut food into thin, flat pieces."},{"parts":[],"options":[],"photo":5,"audioIndex":5,"hintLength":4,"prompt":"","answerText":"peel","transcript":"Peel the potato before cooking it.","explanationZh":"peel：去皮。","explanationEn":"Peel means to remove the skin from a fruit or vegetable."},{"parts":[],"options":[],"photo":6,"audioIndex":6,"hintLength":4,"prompt":"","answerText":"beat","transcript":"Beat the eggs with a whisk.","explanationZh":"beat：拂打。","explanationEn":"Beat means to stir eggs quickly with a whisk or fork."},{"parts":[],"options":[],"photo":7,"audioIndex":7,"hintLength":3,"prompt":"","answerText":"mix","transcript":"Mix the flour and milk in a bowl.","explanationZh":"mix：混合。","explanationEn":"Mix means to combine ingredients together."},{"parts":[],"options":[],"photo":8,"audioIndex":8,"hintLength":4,"prompt":"","answerText":"pour","transcript":"Pour the water into the glass.","explanationZh":"pour：倒入。","explanationEn":"Pour means to make a liquid flow from one container into another."},{"parts":[],"options":[],"photo":9,"audioIndex":9,"hintLength":8,"prompt":"","answerText":"sprinkle","transcript":"Sprinkle some herbs over the soup.","explanationZh":"sprinkle：撒上。","explanationEn":"Sprinkle means to scatter small amounts over food."}]'::jsonb,10),
('p5-bk5a-ch5-spell','{"id":"p5-bk5a-ch5-spell","zh":"看圖串字","en":"Photo and spelling","kind":"vocabulary","family":"vocabulary","format":"spell","level":"P5","unit":"BK 5A · Ch.5","unitId":"bk5a-ch5","descriptionZh":"看相片，拼出正確的 cooking verb。","descriptionEn":"Look at each photo and spell the cooking verb."}'::jsonb,'[{"parts":[],"options":[],"photo":0,"audioIndex":0,"hintLength":4,"prompt":"","answerText":"boil","transcript":"Please boil the eggs in a pot.","explanationZh":"boil：煮沸。","explanationEn":"Boil means to cook something in bubbling hot water."},{"parts":[],"options":[],"photo":1,"audioIndex":1,"hintLength":3,"prompt":"","answerText":"fry","transcript":"Fry an egg in the frying pan.","explanationZh":"fry：煎／炒。","explanationEn":"Fry means to cook food in hot oil."},{"parts":[],"options":[],"photo":2,"audioIndex":2,"hintLength":5,"prompt":"","answerText":"steam","transcript":"We steam the fish above boiling water.","explanationZh":"steam：蒸。","explanationEn":"Steam means to cook food with hot steam, above the water."},{"parts":[],"options":[],"photo":3,"audioIndex":3,"hintLength":4,"prompt":"","answerText":"chop","transcript":"Chop the carrot into small pieces.","explanationZh":"chop：切碎。","explanationEn":"Chop means to cut food into small pieces."},{"parts":[],"options":[],"photo":4,"audioIndex":4,"hintLength":5,"prompt":"","answerText":"slice","transcript":"Slice the cucumber into thin rounds.","explanationZh":"slice：切片。","explanationEn":"Slice means to cut food into thin, flat pieces."},{"parts":[],"options":[],"photo":5,"audioIndex":5,"hintLength":4,"prompt":"","answerText":"peel","transcript":"Peel the potato before cooking it.","explanationZh":"peel：去皮。","explanationEn":"Peel means to remove the skin from a fruit or vegetable."},{"parts":[],"options":[],"photo":6,"audioIndex":6,"hintLength":4,"prompt":"","answerText":"beat","transcript":"Beat the eggs with a whisk.","explanationZh":"beat：拂打。","explanationEn":"Beat means to stir eggs quickly with a whisk or fork."},{"parts":[],"options":[],"photo":7,"audioIndex":7,"hintLength":3,"prompt":"","answerText":"mix","transcript":"Mix the flour and milk in a bowl.","explanationZh":"mix：混合。","explanationEn":"Mix means to combine ingredients together."},{"parts":[],"options":[],"photo":8,"audioIndex":8,"hintLength":4,"prompt":"","answerText":"pour","transcript":"Pour the water into the glass.","explanationZh":"pour：倒入。","explanationEn":"Pour means to make a liquid flow from one container into another."},{"parts":[],"options":[],"photo":9,"audioIndex":9,"hintLength":8,"prompt":"","answerText":"sprinkle","transcript":"Sprinkle some herbs over the soup.","explanationZh":"sprinkle：撒上。","explanationEn":"Sprinkle means to scatter small amounts over food."}]'::jsonb,11),
('p5-bk5a-ch5-cloze','{"id":"p5-bk5a-ch5-cloze","zh":"圖片提示填空","en":"Picture-aided blanks","kind":"vocabulary","family":"vocabulary","format":"cloze","level":"P5","unit":"BK 5A · Ch.5","unitId":"bk5a-ch5","descriptionZh":"看相片、讀句子，再填入合適的 cooking verb。","descriptionEn":"Use the picture and sentence to fill in the cooking verb."}'::jsonb,'[{"parts":[],"options":[],"photo":0,"audioIndex":0,"hintLength":4,"prompt":"Please _____ the eggs in hot water.","answerText":"boil","transcript":"Please boil the eggs in a pot.","explanationZh":"boil：煮沸。","explanationEn":"Boil means to cook something in bubbling hot water."},{"parts":[],"options":[],"photo":1,"audioIndex":1,"hintLength":3,"prompt":"_____ the egg in a little oil.","answerText":"fry","transcript":"Fry an egg in the frying pan.","explanationZh":"fry：煎／炒。","explanationEn":"Fry means to cook food in hot oil."},{"parts":[],"options":[],"photo":2,"audioIndex":2,"hintLength":5,"prompt":"We _____ the fish above boiling water.","answerText":"steam","transcript":"We steam the fish above boiling water.","explanationZh":"steam：蒸。","explanationEn":"Steam means to cook food with hot steam, above the water."},{"parts":[],"options":[],"photo":3,"audioIndex":3,"hintLength":4,"prompt":"_____ the carrot into small pieces.","answerText":"chop","transcript":"Chop the carrot into small pieces.","explanationZh":"chop：切碎。","explanationEn":"Chop means to cut food into small pieces."},{"parts":[],"options":[],"photo":4,"audioIndex":4,"hintLength":5,"prompt":"_____ the cucumber into thin rounds.","answerText":"slice","transcript":"Slice the cucumber into thin rounds.","explanationZh":"slice：切片。","explanationEn":"Slice means to cut food into thin, flat pieces."},{"parts":[],"options":[],"photo":5,"audioIndex":5,"hintLength":4,"prompt":"_____ the potato to remove its skin.","answerText":"peel","transcript":"Peel the potato before cooking it.","explanationZh":"peel：去皮。","explanationEn":"Peel means to remove the skin from a fruit or vegetable."},{"parts":[],"options":[],"photo":6,"audioIndex":6,"hintLength":4,"prompt":"_____ the eggs with a whisk.","answerText":"beat","transcript":"Beat the eggs with a whisk.","explanationZh":"beat：拂打。","explanationEn":"Beat means to stir eggs quickly with a whisk or fork."},{"parts":[],"options":[],"photo":7,"audioIndex":7,"hintLength":3,"prompt":"_____ the flour and milk with a wooden spoon.","answerText":"mix","transcript":"Mix the flour and milk in a bowl.","explanationZh":"mix：混合。","explanationEn":"Mix means to combine ingredients together."},{"parts":[],"options":[],"photo":8,"audioIndex":8,"hintLength":4,"prompt":"_____ the water from the jug into the glass.","answerText":"pour","transcript":"Pour the water into the glass.","explanationZh":"pour：倒入。","explanationEn":"Pour means to make a liquid flow from one container into another."},{"parts":[],"options":[],"photo":9,"audioIndex":9,"hintLength":8,"prompt":"_____ a few herbs over the soup.","answerText":"sprinkle","transcript":"Sprinkle some herbs over the soup.","explanationZh":"sprinkle：撒上。","explanationEn":"Sprinkle means to scatter small amounts over food."}]'::jsonb,12),
('p5-bk5a-ch5-listen','{"id":"p5-bk5a-ch5-listen","zh":"聆聽句子填詞","en":"Listen and fill","kind":"vocabulary","family":"vocabulary","format":"listen","level":"P5","unit":"BK 5A · Ch.5","unitId":"bk5a-ch5","descriptionZh":"聽完整句子，輸入聽到的 cooking verb，可重播或慢速播放。","descriptionEn":"Listen to the sentence and type the cooking verb. Replay or slow it down."}'::jsonb,'[{"parts":[],"options":[],"photo":0,"audioIndex":0,"hintLength":4,"prompt":"","answerText":"boil","transcript":"Please boil the eggs in a pot.","explanationZh":"boil：煮沸。","explanationEn":"Boil means to cook something in bubbling hot water."},{"parts":[],"options":[],"photo":1,"audioIndex":1,"hintLength":3,"prompt":"","answerText":"fry","transcript":"Fry an egg in the frying pan.","explanationZh":"fry：煎／炒。","explanationEn":"Fry means to cook food in hot oil."},{"parts":[],"options":[],"photo":2,"audioIndex":2,"hintLength":5,"prompt":"","answerText":"steam","transcript":"We steam the fish above boiling water.","explanationZh":"steam：蒸。","explanationEn":"Steam means to cook food with hot steam, above the water."},{"parts":[],"options":[],"photo":3,"audioIndex":3,"hintLength":4,"prompt":"","answerText":"chop","transcript":"Chop the carrot into small pieces.","explanationZh":"chop：切碎。","explanationEn":"Chop means to cut food into small pieces."},{"parts":[],"options":[],"photo":4,"audioIndex":4,"hintLength":5,"prompt":"","answerText":"slice","transcript":"Slice the cucumber into thin rounds.","explanationZh":"slice：切片。","explanationEn":"Slice means to cut food into thin, flat pieces."},{"parts":[],"options":[],"photo":5,"audioIndex":5,"hintLength":4,"prompt":"","answerText":"peel","transcript":"Peel the potato before cooking it.","explanationZh":"peel：去皮。","explanationEn":"Peel means to remove the skin from a fruit or vegetable."},{"parts":[],"options":[],"photo":6,"audioIndex":6,"hintLength":4,"prompt":"","answerText":"beat","transcript":"Beat the eggs with a whisk.","explanationZh":"beat：拂打。","explanationEn":"Beat means to stir eggs quickly with a whisk or fork."},{"parts":[],"options":[],"photo":7,"audioIndex":7,"hintLength":3,"prompt":"","answerText":"mix","transcript":"Mix the flour and milk in a bowl.","explanationZh":"mix：混合。","explanationEn":"Mix means to combine ingredients together."},{"parts":[],"options":[],"photo":8,"audioIndex":8,"hintLength":4,"prompt":"","answerText":"pour","transcript":"Pour the water into the glass.","explanationZh":"pour：倒入。","explanationEn":"Pour means to make a liquid flow from one container into another."},{"parts":[],"options":[],"photo":9,"audioIndex":9,"hintLength":8,"prompt":"","answerText":"sprinkle","transcript":"Sprinkle some herbs over the soup.","explanationZh":"sprinkle：撒上。","explanationEn":"Sprinkle means to scatter small amounts over food."}]'::jsonb,13);

INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES
('p5-bk5a-grammar-quantifiers','{"id":"p5-bk5a-grammar-quantifiers","zh":"Set 1：數量詞","en":"Set 1: Quantifiers","kind":"grammar","family":"grammar","format":"quantifiers","level":"P5","unit":"BK 5A · Grammar","descriptionZh":"看數量提示，選擇 a few、a little 或 a lot of。","descriptionEn":"Use quantity clues to choose a few, a little or a lot of."}'::jsonb,'[{"prompt":"There are only three beans on the plate. There are _____ beans.","visual":"🫘 🫘 🫘","cue":"Only three · 少量","options":["a few","a little","a lot of"],"answerText":"a few","explanationZh":"beans 是可數名詞複數，only three 表示少量，用 a few。","explanationEn":"Beans are countable. Only three is a small number, so use a few."},{"prompt":"There is only a small spoonful of milk in the cup. There is _____ milk.","visual":"🥄 🥛","cue":"One small spoonful · 少量","options":["a few","a little","a lot of"],"answerText":"a little","explanationZh":"milk 是不可數名詞，一小匙是少量，用 a little。","explanationEn":"Milk is uncountable. A small spoonful is a small amount, so use a little."},{"prompt":"The bowl is full of beans. There are _____ beans, enough for twenty people.","visual":"🫘 🫘 🫘 🫘 🫘 🫘 🫘 🫘","cue":"A full bowl for twenty people · 大量","options":["a few","a little","a lot of"],"answerText":"a lot of","explanationZh":"beans 是可數名詞，但題目描述大量，用 a lot of。","explanationEn":"A full bowl for twenty people is a large number of beans. Use a lot of."},{"prompt":"We have three full bottles of milk, enough for the whole class. We have _____ milk.","visual":"🥛 🥛 🥛","cue":"Three full bottles for the class · 大量","options":["a few","a little","a lot of"],"answerText":"a lot of","explanationZh":"milk 是不可數名詞，大量亦可用 a lot of。","explanationEn":"Three full bottles for a class is a large amount of milk. A lot of works with uncountable nouns too."},{"prompt":"I need only two eggs for this cake. I need _____ eggs.","visual":"🥚 🥚","cue":"Only two · 少量","options":["a few","a little","a lot of"],"answerText":"a few","explanationZh":"eggs 是可數名詞複數，兩隻是少量，用 a few。","explanationEn":"Eggs are countable. Only two is a small number, so use a few."},{"prompt":"Add just half a teaspoon of salt. Add _____ salt.","visual":"🥄 🧂","cue":"Half a teaspoon · 少量","options":["a few","a little","a lot of"],"answerText":"a little","explanationZh":"salt 是不可數名詞，半茶匙是少量，用 a little。","explanationEn":"Salt is uncountable. Half a teaspoon is a small amount, so use a little."},{"prompt":"We made fifty sandwiches for the party. We made _____ sandwiches.","visual":"🥪 🥪 🥪 🥪 🥪 🥪","cue":"Fifty sandwiches · 大量","options":["a few","a little","a lot of"],"answerText":"a lot of","explanationZh":"五十份三文治是大量，用 a lot of。","explanationEn":"Fifty sandwiches is a large number, so use a lot of."},{"prompt":"Put just three apple slices on top. Put _____ apple slices on top.","visual":"🍎 🍎 🍎","cue":"Only three slices · 少量","options":["a few","a little","a lot of"],"answerText":"a few","explanationZh":"apple slices 是可數名詞複數，三片是少量，用 a few。","explanationEn":"Apple slices are countable. Just three is a small number, so use a few."},{"prompt":"Pour only one teaspoon of oil into the pan. Pour _____ oil into the pan.","visual":"🥄 🫗","cue":"Only one teaspoon · 少量","options":["a few","a little","a lot of"],"answerText":"a little","explanationZh":"oil 是不可數名詞，一茶匙是少量，用 a little。","explanationEn":"Oil is uncountable. Only one teaspoon is a small amount, so use a little."},{"prompt":"The huge pot is full of soup, enough for thirty people. There is _____ soup.","visual":"🍲 🍲 🍲","cue":"A huge pot for thirty people · 大量","options":["a few","a little","a lot of"],"answerText":"a lot of","explanationZh":"soup 是不可數名詞，足夠三十人喝是大量，用 a lot of。","explanationEn":"A huge pot for thirty people is a large amount of soup. Use a lot of."}]'::jsonb,14),
('p5-bk5a-grammar-sequence','{"id":"p5-bk5a-grammar-sequence","zh":"Set 2：步驟連接詞","en":"Set 2: Adverbs of sequence","kind":"grammar","family":"grammar","format":"sequence","level":"P5","unit":"BK 5A · Grammar","descriptionZh":"跟著兩份食譜，練習 First、Then、Next、After that、Finally。","descriptionEn":"Follow two recipes with First, Then, Next, After that and Finally."}'::jsonb,'[{"prompt":"_____, wash the fruit.","visual":"🥗","recipeTitle":"Make a fruit salad","recipeTitleZh":"製作水果沙律","steps":["wash the fruit.","peel the banana.","slice the banana and apples.","mix the fruit in a bowl.","serve the fruit salad."],"step":1,"options":["First","Then","Next","After that","Finally"],"answerText":"first","acceptedAnswers":["first"],"explanationZh":"這是第一個步驟，用 First。","explanationEn":"This is the first step. Use First."},{"prompt":"_____, peel the banana.","visual":"🥗","recipeTitle":"Make a fruit salad","recipeTitleZh":"製作水果沙律","steps":["wash the fruit.","peel the banana.","slice the banana and apples.","mix the fruit in a bowl.","serve the fruit salad."],"step":2,"options":["First","Then","Next","After that","Finally"],"answerText":"then","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, slice the banana and apples.","visual":"🥗","recipeTitle":"Make a fruit salad","recipeTitleZh":"製作水果沙律","steps":["wash the fruit.","peel the banana.","slice the banana and apples.","mix the fruit in a bowl.","serve the fruit salad."],"step":3,"options":["First","Then","Next","After that","Finally"],"answerText":"next","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, mix the fruit in a bowl.","visual":"🥗","recipeTitle":"Make a fruit salad","recipeTitleZh":"製作水果沙律","steps":["wash the fruit.","peel the banana.","slice the banana and apples.","mix the fruit in a bowl.","serve the fruit salad."],"step":4,"options":["First","Then","Next","After that","Finally"],"answerText":"after that","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, serve the fruit salad.","visual":"🥗","recipeTitle":"Make a fruit salad","recipeTitleZh":"製作水果沙律","steps":["wash the fruit.","peel the banana.","slice the banana and apples.","mix the fruit in a bowl.","serve the fruit salad."],"step":5,"options":["First","Then","Next","After that","Finally"],"answerText":"finally","acceptedAnswers":["finally"],"explanationZh":"這是最後一個步驟，用 Finally。","explanationEn":"This is the last step. Use Finally."},{"prompt":"_____, put two slices of bread on a plate.","visual":"🥪","recipeTitle":"Make a cheese sandwich","recipeTitleZh":"製作芝士三文治","steps":["put two slices of bread on a plate.","spread a little butter on the bread.","put a slice of cheese on one slice of bread.","put the other slice of bread on top.","cut the sandwich in half and serve it."],"step":1,"options":["First","Then","Next","After that","Finally"],"answerText":"first","acceptedAnswers":["first"],"explanationZh":"這是第一個步驟，用 First。","explanationEn":"This is the first step. Use First."},{"prompt":"_____, spread a little butter on the bread.","visual":"🥪","recipeTitle":"Make a cheese sandwich","recipeTitleZh":"製作芝士三文治","steps":["put two slices of bread on a plate.","spread a little butter on the bread.","put a slice of cheese on one slice of bread.","put the other slice of bread on top.","cut the sandwich in half and serve it."],"step":2,"options":["First","Then","Next","After that","Finally"],"answerText":"then","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, put a slice of cheese on one slice of bread.","visual":"🥪","recipeTitle":"Make a cheese sandwich","recipeTitleZh":"製作芝士三文治","steps":["put two slices of bread on a plate.","spread a little butter on the bread.","put a slice of cheese on one slice of bread.","put the other slice of bread on top.","cut the sandwich in half and serve it."],"step":3,"options":["First","Then","Next","After that","Finally"],"answerText":"next","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, put the other slice of bread on top.","visual":"🥪","recipeTitle":"Make a cheese sandwich","recipeTitleZh":"製作芝士三文治","steps":["put two slices of bread on a plate.","spread a little butter on the bread.","put a slice of cheese on one slice of bread.","put the other slice of bread on top.","cut the sandwich in half and serve it."],"step":4,"options":["First","Then","Next","After that","Finally"],"answerText":"after that","acceptedAnswers":["then","next","after that"],"explanationZh":"這是中間步驟，Then、Next、After that 均可，意思是「接著」。不需要每個詞只用一次。","explanationEn":"Then, Next and After that can all introduce a following middle step. Each can be used more than once."},{"prompt":"_____, cut the sandwich in half and serve it.","visual":"🥪","recipeTitle":"Make a cheese sandwich","recipeTitleZh":"製作芝士三文治","steps":["put two slices of bread on a plate.","spread a little butter on the bread.","put a slice of cheese on one slice of bread.","put the other slice of bread on top.","cut the sandwich in half and serve it."],"step":5,"options":["First","Then","Next","After that","Finally"],"answerText":"finally","acceptedAnswers":["finally"],"explanationZh":"這是最後一個步驟，用 Finally。","explanationEn":"This is the last step. Use Finally."}]'::jsonb,15);

ALTER TABLE public.spark_outfits ADD COLUMN sale_month integer CHECK(sale_month BETWEEN 1 AND 12);
INSERT INTO public.spark_outfits(id,zh,en,cost,sale_month) VALUES
 ('christmas-dress','聖誕格紋裙','Christmas dress',50,12),
 ('santa','聖誕老人裝','Santa costume',50,12),
 ('reindeer','馴鹿裝','Reindeer costume',50,12);
CREATE OR REPLACE FUNCTION public.spark_outfit_on_sale(p_month integer,p_at timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT p_month IS NULL OR extract(month FROM p_at AT TIME ZONE 'Asia/Hong_Kong')=p_month;
$$;
REVOKE ALL ON FUNCTION public.spark_outfit_on_sale(integer,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_outfit_on_sale(integer,timestamptz) TO service_role;

CREATE TABLE public.spark_hairstyles(id text PRIMARY KEY,zh text NOT NULL,en text NOT NULL,style text NOT NULL CHECK(style IN ('any','girl','boy')),cost integer NOT NULL CHECK(cost IN (0,10)),sort_order integer NOT NULL UNIQUE);
INSERT INTO public.spark_hairstyles VALUES
 ('original','原有髮型','Original hairstyle','any',0,0),
 ('braid','辮子','Braids','girl',0,1),('ponytail','馬尾','Ponytail','girl',0,2),('pigtails','雙馬尾','Pigtails','girl',0,3),
 ('wavy','波浪長髮','Wavy hair','girl',10,4),('bob','波波頭','Bob hair','girl',10,5),('two-buns','雙丸子頭','Two buns','girl',10,6),('bangs-bun','齊蔭丸子頭','Bangs with bun','girl',10,7),
 ('shaved','剃短髮','Shaved hair','boy',0,8),('buzz','平頭','Buzz cut','boy',0,9),('short-spike','短刺髮','Short spike','boy',0,10),
 ('two-side-fade','兩側漸層','Two side fade','boy',10,11),('spiky','刺蝟頭','Spiky hair','boy',10,12),('afro','蓬鬆 Afro','Afro','boy',10,13),('top-knot','頂髻','Top knot','boy',10,14),('curls','鬈髮','Curls','boy',10,15),('dreadlocks','髒辮','Dreadlocks','boy',10,16);
ALTER TABLE public.spark_students ADD COLUMN avatar_hair text NOT NULL DEFAULT 'original' REFERENCES public.spark_hairstyles(id),ADD COLUMN avatar_hair_color text NOT NULL DEFAULT '#423238' CHECK(avatar_hair_color ~ '^#[0-9a-f]{6}$');
CREATE TABLE public.spark_hair_items(student_id text NOT NULL REFERENCES public.spark_students(id),hair_id text NOT NULL REFERENCES public.spark_hairstyles(id),purchase_id text NOT NULL UNIQUE,cost_paid integer NOT NULL CHECK(cost_paid>0),purchased_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(student_id,hair_id));
ALTER TABLE public.spark_hairstyles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_hair_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_hairstyles,public.spark_hair_items FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_hairstyles,public.spark_hair_items TO service_role;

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
 IF action!='read' THEN PERFORM pg_advisory_xact_lock(8301130); END IF;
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
 IF action IN ('study_start','study_submit') THEN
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
 IF action='export' THEN result:=result||jsonb_build_object('schemaVersion',8,'hairItems',(SELECT coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) FROM public.spark_hair_items h),'studyAttempts',(SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) FROM public.spark_study_attempts a),'exportedAt',now(),'avatarItems',(SELECT coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) FROM public.spark_avatar_items i)); END IF;
 IF action='pin_reset' THEN result:=result||jsonb_build_object('issuedPin',p_body->>'newPin'); END IF;
 RETURN result||study_response;
END;
$$;
REVOKE ALL ON FUNCTION public.spark_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_api(text,jsonb) TO service_role;
