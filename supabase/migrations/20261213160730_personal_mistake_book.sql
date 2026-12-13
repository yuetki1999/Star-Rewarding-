-- Private, student-owned review queue. All writes use the authenticated gateway
-- or the grading transaction. A review never changes the points ledger.
CREATE TABLE public.spark_mistakes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id text NOT NULL REFERENCES public.spark_students(id) ON DELETE CASCADE,
 grade text NOT NULL, topic text NOT NULL, fingerprint text NOT NULL,
 card jsonb NOT NULL, misses integer NOT NULL DEFAULT 1,
 origin_day date NOT NULL, due_day date, stage integer NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 4),
 graduated_on date, revision integer NOT NULL DEFAULT 1, last_review jsonb,
 UNIQUE(student_id, fingerprint),
 CHECK ((stage=4)=(graduated_on IS NOT NULL) AND (stage=4)=(due_day IS NULL))
);
ALTER TABLE public.spark_mistakes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_mistakes FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.spark_mistakes TO service_role;

CREATE FUNCTION public.spark_review_norm(s text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT public.spark_should_normalize(replace(s,'-',' '));
$$;

-- Use a second setting for the same word on the last recall.
CREATE FUNCTION public.spark_new_context(word text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT value FROM (VALUES
 ('turtle','At the beach, a baby _____ crawls out of its egg with a little shell on its back.'),
 ('shark','From our boat, we saw a _____ with a pointed fin and rows of sharp teeth.'),
 ('giraffe','The zoo keeper puts leaves high up for the long neck of the _____.'),
 ('dolphin','A grey _____ jumps beside our boat and makes clicking sounds.'),
 ('flamingo','In my drawing a pink _____ stands in the lake on one long leg.'),
 ('gorilla','The big black _____ walks on its knuckles in the forest.'),
 ('rhino','We saw a grey _____ with a big horn on its nose at the water hole.'),
 ('giant panda','Our black and white _____ is eating bamboo at the zoo.'),
 ('peacock','A _____ opens its colourful tail like a fan in the garden.'),
 ('camel','A rider sits between the two humps of a _____ in the desert.'),
 ('woodpecker','I hear a _____ tapping on the tree to find insects.'),
 ('llama','A woolly _____ with long ears carries our bags in the Andes.'),
 ('whale','A huge blue _____ blows a spray of water into the air.'),
 ('sports day','I won a medal in the school relay race on _____.'),
 ('open day','On _____, visitors can tour our classrooms before they join our school.'),
 ('the school picnic','Our whole class took lunch boxes to the park for _____.'),
 ('parents'' day','Mum will meet my class teacher to discuss my progress on _____.'),
 ('exam week','We sit our final exams in different subjects during _____.'),
 ('test week','We have a short class test each day during _____.'),
 ('english week','We tell stories in English every morning during _____.'),
 ('summer camp','We spend three nights in tents during the school holidays at _____.'),
 ('boil','Wait for big bubbles in the water, then _____ the potatoes in it.'),
 ('fry','Heat a little oil in a pan and _____ the onions until golden.'),
 ('steam','Put the buns in a basket above boiling water to _____ them.'),
 ('chop','Use a knife to _____ the nuts into small rough pieces.'),
 ('slice','Please _____ the tomato into thin rounds for our sandwiches.'),
 ('peel','Can you _____ the orange to remove its skin?'),
 ('beat','Use a fork to _____ the eggs until they are fluffy.'),
 ('mix','Use a spoon to _____ the flour and sugar together.'),
 ('pour','Tip the jug slowly to _____ the juice into my glass.'),
 ('sprinkle','Use your fingers to _____ a few seeds over the salad.'),
 ('papaya','I scoop the small black seeds out of the orange _____ before eating it.'),
 ('melon','The sweet round _____ has pale green flesh and seeds in the middle.'),
 ('rice','We use these small white grains of _____ to make sushi.'),
 ('cereal','I add cold milk to a bowl of crunchy breakfast _____.'),
 ('pasta','We cooked some bow-shaped _____ with tomato sauce.'),
 ('cheese','This yellow _____ melts on our pizza.'),
 ('yoghurt','I stir berries into a pot of creamy _____.'),
 ('corn','We eat yellow _____ straight off the cob.'),
 ('pumpkin','In October we carve a face in a large orange _____.'),
 ('lettuce','I put a crisp green leaf of _____ in my sandwich.'),
 ('beef','The meat in this burger comes from a cow. It is _____.'),
 ('pork','The meat in our dumplings comes from a pig. It is _____.'),
 ('banana','I take the yellow skin off a long curved _____.'),
 ('grapes','We pick a bunch of purple _____ from the vine.'),
 ('dragon fruit','The _____ has bright pink skin and white flesh with tiny black seeds.'),
 ('biscuits','We bake small crunchy _____ to eat with tea.'),
 ('bread','I toast two slices of _____ for breakfast.'),
 ('milk','Dad adds a little white _____ from a cow to his tea.'),
 ('carrot','The rabbit digs up a long orange _____ in the garden.'),
 ('mushrooms','I put these small umbrella-shaped _____ on my pizza.'),
 ('chicken','The farmer keeps hens. We sometimes eat roast _____ for dinner.'),
 ('fish','We caught a _____ with fins and scales in the river.'),
 ('lamb','Meat from a young sheep is called _____.'),
 ('spinach','Popeye loves eating this dark green leafy vegetable. It is _____.')
 ) pairs(k,value) WHERE k=lower(word);
$$;

CREATE FUNCTION public.spark_verb_context(base text,mode text,transfer boolean) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN mode='participle' AND base IN ('know','like','live') THEN CASE WHEN transfer THEN 'Amy has _____ ' ELSE 'I have _____ ' END WHEN mode='past' THEN CASE WHEN transfer THEN 'Last week, Amy _____ ' ELSE 'Yesterday, I _____ ' END
   ELSE CASE WHEN transfer THEN 'Amy has already _____ ' ELSE 'I have just _____ ' END END
 || CASE WHEN transfer THEN b ELSE a END || CASE WHEN mode='participle' AND base IN ('know','like','live') THEN ' for years.' ELSE '.' END
 FROM (VALUES
 ('be','at the zoo','at the library'), ('become','a class monitor','a team leader'),
 ('begin','my homework','a new project'),('break','a cup','a toy car'),
 ('bring','a book to school','a ball to the park'),('buy','a pen','a new bike'),
 ('come','home','back from a trip'),('do','my homework','the washing-up'),
 ('drink','some milk','a glass of juice'),('eat','an apple','a sandwich at the park'),
 ('find','my keys','a shell on the beach'),('get','a letter','a new school bag'),
 ('give','Tom a book','her mum a flower'),('go','to the market','to the cinema'),
 ('have','breakfast','a piano lesson'),('know','the answer','the secret'),
 ('leave','the house','her bag on the bus'),('make','a cake','a paper boat'),
 ('meet','my friend','her new teacher'),('read','a comic','a story about space'),
 ('run','a race','two kilometres'),('say','hello','thank you to the driver'),
 ('see','a bird','a rainbow'),('sit','on a bench','by the window'),
 ('speak','to my teacher','to the head teacher'),('swim','in the pool','in the sea'),
 ('take','a photo','a bus to town'),('think','about my trip','of a good idea'),
 ('wear','a blue shirt','her new dress'),('write','a letter','a poem about snow'),
 ('ask','a question','her father for help'),('carry','a box','the books upstairs'),
 ('clean','my room','the classroom'),('enjoy','the show','the concert'),
 ('finish','my lunch','the puzzle'),('help','a friend','her neighbour'),
 ('like','the music','the story'),('live','in a small flat','in a village'),
 ('plan','a party','a class trip'),('play','tennis','a new game'),
 ('practise','the piano','her dance steps'),('stop','at a shop','at the red light'),
 ('study','English','the map'),('visit','a museum','her grandparents'),('watch','a film','a football match')
 ) pairs(k,a,b) WHERE k=base;
$$;

-- The same conversion is used for past attempts, new answers and transfer items.
CREATE FUNCTION public.spark_review_material(topic text,q jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
 expected text:=coalesce(q->>'answerText',q->'options'->>(q->>'answer')::int);
 prompt text:=q->>'prompt'; cue text:=''; opts jsonb:=q->'options'; other jsonb;
 gaps integer; spoken text; base text; photo int;
BEGIN
 IF q ? 'answer' THEN
   SELECT string_agg(v,' ' ORDER BY i) INTO prompt FROM jsonb_array_elements_text(q->'parts') WITH ORDINALITY x(v,i);
   IF topic LIKE '%-simple-past' THEN SELECT s.base INTO base FROM public.spark_verbs s WHERE s.past=expected LIMIT 1; END IF;
   cue:=coalesce(base,'');
 ELSIF topic IN ('cooking','animals','events','food') THEN
   SELECT v INTO other FROM public.spark_study_exercises e CROSS JOIN LATERAL jsonb_array_elements(e.questions) v
    WHERE e.id=CASE topic WHEN 'cooking' THEN 'p5-bk5a-ch5-cloze' WHEN 'animals' THEN 'p3-bk3a-ch6-animal-cloze'
     WHEN 'events' THEN 'p3-school-events-cloze' ELSE 'p5-bk5a-ch6-cloze' END
    AND lower(v->>'answerText')=lower(expected) LIMIT 1;
   photo:=coalesce((other->>'photo')::int,(q->>'photo')::int);
   IF position('___' in coalesce(prompt,''))=0 THEN prompt:=other->>'prompt'; END IF;
   IF coalesce(jsonb_array_length(opts),0)<2 THEN
     SELECT jsonb_agg(w) INTO opts FROM (SELECT v->>'answerText' w FROM public.spark_study_exercises e
       CROSS JOIN LATERAL jsonb_array_elements(e.questions) v WHERE e.profile->>'format'='cloze'
       AND public.spark_daily_skill(e.id,e.profile)=topic AND lower(v->>'answerText')<>lower(expected)
       ORDER BY md5((v->>'answerText')||expected) LIMIT 3) d;
   END IF;
 ELSIF topic='ordinals' AND q->>'numeral'<>'' THEN
   cue:=q->>'numeral';
   IF position('___' in coalesce(prompt,''))=0 THEN prompt:='Today is the _____ day of the month.'; END IF;
   IF coalesce(jsonb_array_length(opts),0)<2 THEN opts:='["first","second","third","twelfth"]'; END IF;
 ELSIF topic='sequence' AND q ? 'step' THEN
   cue:=concat(q->>'recipeTitle',' · ',q->>'step',' / ',jsonb_array_length(q->'steps'));
 ELSIF topic='should' AND q ? 'question' THEN
   prompt:=concat(q#>>'{conversation,0,text}',' ',q->>'question',' _____');
   opts:=jsonb_build_array(expected,CASE WHEN expected LIKE '%shouldn''t%' THEN replace(expected,'shouldn''t','should')
    WHEN expected LIKE '%should not%' THEN replace(expected,'should not','should') ELSE replace(expected,'should','shouldn''t') END);
 ELSIF topic='should' AND q ? 'verb' THEN
   cue:=q->>'verb';
   IF coalesce(jsonb_array_length(opts),0)<2 THEN opts:=jsonb_build_array('should '||cue,'shouldn''t '||cue,'should to '||cue); END IF;
 ELSIF topic IN ('verb-past','verb-participle') THEN
   cue:=q->>'base';
 END IF;
 IF coalesce(prompt,'')='' THEN prompt:='_____'; END IF;
 gaps:=regexp_count(prompt,'_{2,}');
 IF gaps>1 THEN
   spoken:=regexp_replace(regexp_replace(prompt,'_{2,}',split_part(expected,' ',1)),'_{2,}',split_part(expected,' ',2));
   opts:='["on of","from to","of on","to from"]';
 ELSE spoken:=regexp_replace(prompt,'_{2,}',expected); END IF;
 IF coalesce(jsonb_array_length(opts),0)<2 THEN
    SELECT jsonb_agg(w) INTO opts FROM (SELECT DISTINCT x->>'answerText' w FROM public.spark_study_exercises e
      CROSS JOIN LATERAL jsonb_array_elements(e.questions) x WHERE e.active AND e.profile->>'kind'<>'daily'
       AND public.spark_daily_skill(e.id,e.profile)=topic AND x ? 'answerText' ORDER BY 1 LIMIT 4) t;
 END IF;
 RETURN jsonb_strip_nulls(jsonb_build_object('prompt',prompt,'expected',expected,'options',opts,
   'accepted',coalesce(q->'acceptedAnswers', '[]'::jsonb),'indicator',q->'parts'->>(q->>'indicator')::int,
   'parts',CASE WHEN q ? 'answer' THEN q->'parts' END,'photo',photo,'cue',cue,'gaps',gaps,
   'visual',CASE WHEN topic IN ('quantifiers','ordinals') THEN q->>'visual' END,
   'spoken',btrim(regexp_replace(replace(spoken,'’',''''),'[^ -~]','','g')),
   'zh',coalesce(q->>'explanationZh',other->>'explanationZh'),'en',coalesce(q->>'explanationEn',other->>'explanationEn')));
END;
$$;

CREATE FUNCTION public.spark_review_transfer(grade text,topic text,card jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE stem text; next_q jsonb; e text:=card->>'expected'; cue text:=card->>'cue';
BEGIN
 IF topic LIKE 'verb-%' THEN
   stem:=public.spark_verb_context(cue,split_part(topic,'-',2),true);
 ELSIF topic IN ('cooking','animals','events','food') THEN
   stem:=public.spark_new_context(e);
 ELSIF topic='ordinals' AND cue<>'' THEN
   stem:='Our train leaves on the _____ of August.';
 END IF;
 IF stem IS NOT NULL AND stem<>card->>'prompt' THEN
   RETURN card||jsonb_build_object('prompt',stem,'spoken',replace(stem,'_____',e),
     'zh',concat('新句子：',replace(stem,'_____',e)),'en',replace(stem,'_____',e));
 END IF;
 -- A new application of the same skill. Prefer the same target whenever possible.
 SELECT v INTO next_q FROM public.spark_study_exercises x
  CROSS JOIN LATERAL jsonb_array_elements(x.questions) b
  CROSS JOIN LATERAL jsonb_array_elements(b->'questions') v
  WHERE x.active AND x.profile->>'kind'='daily' AND x.profile->>'level'=grade AND x.profile->>'topic'=topic
    AND b->>'band' IN ('apply','challenge')
    AND coalesce(v->>'prompt',(SELECT string_agg(t,' ' ORDER BY i) FROM jsonb_array_elements_text(v->'parts') WITH ORDINALITY n(t,i)))<>card->>'prompt'
  ORDER BY (coalesce(v->>'answerText',v->'options'->>(v->>'answer')::int)=e) DESC,
   b->>'band',md5(v::text||(card->>'prompt')) LIMIT 1;
 IF next_q IS NOT NULL THEN RETURN public.spark_review_material(topic,next_q); END IF;
 RETURN card;
END;
$$;

CREATE FUNCTION public.spark_note_miss(student text,day_seen date,profile jsonb,q jsonb,analysis jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 level_id text:=profile->>'level';
 skill text:=coalesce(public.spark_daily_skill(profile->>'id',profile-'format'),profile->>'id');
 content jsonb; item_key text;
BEGIN
 IF profile->>'format' IS DISTINCT FROM 'catch' AND profile->>'format' IS DISTINCT FROM 'speak' THEN
   skill:=public.spark_daily_skill(profile->>'id',profile);
 END IF;
 content:=public.spark_review_material(skill,q);
 IF content->>'expected' IS NULL OR skill IS NULL OR level_id IS NULL THEN RETURN; END IF;
 item_key:=concat_ws(':',level_id,skill,lower(content->>'expected'),
   CASE WHEN skill NOT IN ('animals','events','food','cooking','ordinals') THEN content->>'prompt' END);
 content:=content||jsonb_strip_nulls(jsonb_build_object(
   'titleZh',coalesce(profile->>'titleZh',profile->>'zh'),'titleEn',coalesce(profile->>'titleEn',profile->>'en'),
   'given',analysis->>'given','givenIndicator',analysis->>'givenIndicator'));
 INSERT INTO public.spark_mistakes(student_id,grade,topic,fingerprint,card,origin_day,due_day)
 VALUES(student,level_id,skill,md5(item_key),content,day_seen,day_seen+1)
 ON CONFLICT(student_id,fingerprint) DO UPDATE SET card=excluded.card, misses=spark_mistakes.misses+1,
   origin_day=excluded.origin_day, due_day=excluded.due_day,stage=0,graduated_on=NULL,
   revision=spark_mistakes.revision+1,last_review=NULL;
END;
$$;

CREATE FUNCTION public.spark_collect_mistakes(a public.spark_study_attempts)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item record; result jsonb; picked int; choice text; p jsonb:=a.exercise_profile||jsonb_build_object('id',a.exercise_id);
BEGIN
 IF a.submitted_at IS NULL OR a.correct=jsonb_array_length(a.questions) THEN RETURN; END IF;
 FOR item IN SELECT v,i-1 AS n FROM jsonb_array_elements(a.questions) WITH ORDINALITY x(v,i) LOOP
   result:=public.spark_analysis_question(p,item.v,a.answers->(item.n::int));
   IF result->>'correct'='true' THEN CONTINUE; END IF;
   IF p->>'format'='catch' THEN
     picked:=(a.progress->'rounds'->>(item.n::text))::int;
     IF picked IS NULL OR picked<0 THEN CONTINUE; END IF; -- missed timer / skipped
     SELECT q->>'answerText' INTO choice FROM public.spark_study_exercises x
       CROSS JOIN LATERAL jsonb_array_elements(x.questions) q
       WHERE x.id=a.exercise_id AND (q->>'photo')::int=picked LIMIT 1;
     IF choice IS NULL THEN CONTINUE; END IF;
     result:=result||jsonb_build_object('given',choice);
   END IF;
   PERFORM public.spark_note_miss(a.student_id,coalesce(a.learning_day,(a.submitted_at AT TIME ZONE 'Asia/Hong_Kong')::date),p,item.v,result);
 END LOOP;
END;
$$;

CREATE FUNCTION public.spark_mistakes_on_submit() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.submitted_at IS NULL THEN PERFORM public.spark_collect_mistakes(NEW); END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER spark_mistakes_on_submit AFTER INSERT OR UPDATE OF submitted_at ON public.spark_study_attempts
 FOR EACH ROW WHEN (NEW.submitted_at IS NOT NULL) EXECUTE FUNCTION public.spark_mistakes_on_submit();

DO $backfill$
DECLARE a public.spark_study_attempts;
BEGIN
 FOR a IN SELECT * FROM public.spark_study_attempts WHERE submitted_at IS NOT NULL AND correct<jsonb_array_length(questions)
          ORDER BY submitted_at,id LOOP
   PERFORM public.spark_collect_mistakes(a);
 END LOOP;
END;
$backfill$;

CREATE FUNCTION public.spark_mistake_counts(student text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('due',count(*) FILTER(WHERE due_day<=today),
   'new',count(*) FILTER(WHERE origin_day=today),'active',count(due_day),
   'graduated',count(graduated_on),'revision',coalesce(sum(revision),0))
 FROM public.spark_mistakes CROSS JOIN (SELECT (now() AT TIME ZONE 'Asia/Hong_Kong')::date AS today) d
 WHERE student_id=student AND grade=ANY(public.spark_study_levels(student));
$$;

-- The next task and its answer are chosen on the server. Only send the solution
-- after a reply. Listening uses a recording of the completed sentence.
CREATE FUNCTION public.spark_review_task(m public.spark_mistakes) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE c jsonb:=m.card; opts jsonb;
BEGIN
 IF m.stage=3 THEN c:=public.spark_review_transfer(m.grade,m.topic,m.card); END IF;
 IF m.stage=2 THEN
   RETURN jsonb_build_object('audio',md5(c->>'spoken'),'prompt',c->>'prompt','gaps',c->'gaps');
 END IF;
 IF m.stage=0 OR (m.stage=1 AND (c ? 'indicator' AND c->>'cue'='' OR m.topic IN ('sequence','should') AND c->>'cue'='' AND (c->>'prompt') NOT LIKE '%Should %'))
   OR (m.stage=3 AND m.topic NOT IN ('animals','food','cooking','events','verb-past','verb-participle')) THEN
   SELECT jsonb_agg(v ORDER BY md5(v||m.id::text||m.revision::text)) INTO opts FROM (
      SELECT DISTINCT v FROM jsonb_array_elements_text(coalesce(c->'options','[]')) v
      UNION SELECT c->>'expected') choices;
 END IF;
 RETURN jsonb_strip_nulls(jsonb_build_object('prompt',c->>'prompt','options',opts,'parts',c->'parts',
   'cue',c->>'cue','photo',c->'photo','visual',c->>'visual','gaps',c->'gaps'));
END;
$$;

CREATE FUNCTION public.spark_review_solution(c jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT c-'options'-'accepted'-'parts'-'spoken';
$$;

CREATE FUNCTION public.spark_mistake_api(p_student text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 today date:=(now() AT TIME ZONE 'Asia/Hong_Kong')::date; action text:=p_body->>'action';
 m public.spark_mistakes; c jsonb; response jsonb; ok boolean; answer text:=btrim(p_body->>'answer');
 r public.spark_verb_runs; l jsonb; picked jsonb; base_form text; target text; verb_topic text;
BEGIN
 IF action='verb_miss' THEN
   SELECT * INTO r FROM public.spark_verb_runs WHERE student_id=p_student AND id=p_body->>'runId'
     AND status='active' AND round_no::text=p_body->>'round' AND expires_at>clock_timestamp()
     AND EXISTS(SELECT FROM public.spark_students s WHERE s.id=p_student AND s.class='5Blue');
   IF r.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_ATTEMPT','__http',404); END IF;
   SELECT v INTO l FROM jsonb_array_elements(r.deck) WITH ORDINALITY t(v,i)
     WHERE (i-1)/5=r.round_no AND v->>'leftId'=p_body->>'leftId';
   SELECT v INTO picked FROM jsonb_array_elements(r.deck) WITH ORDINALITY t(v,i)
     WHERE (i-1)/5=r.round_no AND v->>'rightId'=p_body->>'rightId';
   IF l IS NULL OR picked IS NULL OR l->>r.mode=picked->>r.mode THEN
     RETURN jsonb_build_object('error','INVALID_PAIR','__http',400);
   END IF;
   base_form:=l->>'base'; target:=split_part(l->>r.mode,' / ',1); verb_topic:='verb-'||r.mode;
   PERFORM public.spark_note_miss(p_student,today,jsonb_build_object(
     'id',verb_topic,'level','P5','zh',CASE r.mode WHEN 'past' THEN '動詞過去式' ELSE '過去分詞' END,
     'en',CASE r.mode WHEN 'past' THEN 'Simple past' ELSE 'Past participles' END),
     jsonb_build_object('base',base_form,'answerText',target,
       'prompt',public.spark_verb_context(base_form,r.mode,false),'options',jsonb_build_array(base_form,picked->>r.mode,target),
       'explanationZh',concat(base_form,' → ',l->>r.mode,'。',CASE r.mode WHEN 'past' THEN 'Yesterday 表示過去，主語 I 配 was 或動詞過去式。' ELSE 'have / has 後面要用過去分詞。' END),
       'explanationEn',concat(base_form,' → ',l->>r.mode,'. ',CASE r.mode WHEN 'past' THEN 'Use the past form for yesterday. Use was with I.' ELSE 'Use the past participle after have or has.' END)),
     jsonb_build_object('given',picked->>r.mode));
   RETURN jsonb_build_object('recorded',true);
 END IF;
 IF action='mistakes_list' THEN
   RETURN jsonb_build_object('day',today,'items',coalesce((
     SELECT jsonb_agg(jsonb_build_object('id',x.id,'revision',x.revision,'grade',x.grade,'topic',x.topic,
       'titleZh',x.card->>'titleZh','titleEn',x.card->>'titleEn','stage',x.stage,'misses',x.misses,
       'origin',x.origin_day,'due',x.due_day,'graduated',x.graduated_on)||
       CASE WHEN x.due_day<=today THEN jsonb_build_object('task',public.spark_review_task(x))
        ELSE jsonb_build_object('solution',public.spark_review_solution(x.card),'lastReview',x.last_review) END
       ORDER BY x.due_day<=today DESC NULLS LAST, x.origin_day=today DESC, x.due_day, x.origin_day DESC,x.id)
     FROM public.spark_mistakes x WHERE x.student_id=p_student AND x.grade=ANY(public.spark_study_levels(p_student))
    ),'[]'::jsonb));
 END IF;
 IF action IS DISTINCT FROM 'mistake_review' THEN RETURN jsonb_build_object('error','INVALID_ACTION','__http',400); END IF;
 SELECT * INTO m FROM public.spark_mistakes WHERE id::text=p_body->>'id' AND student_id=p_student
   AND grade=ANY(public.spark_study_levels(p_student)) FOR UPDATE;
 IF m.id IS NULL THEN RETURN jsonb_build_object('error','NOT_FOUND','__http',404); END IF;
 IF m.last_review->>'revision'=p_body->>'revision' AND m.last_review->>'day'=today::text THEN RETURN m.last_review; END IF;
 IF m.due_day IS NULL OR m.due_day>today OR m.revision::text IS DISTINCT FROM p_body->>'revision' THEN
   RETURN jsonb_build_object('error','REVIEW_CHANGED','__http',409);
 END IF;
 c:=CASE WHEN m.stage=3 THEN public.spark_review_transfer(m.grade,m.topic,m.card) ELSE m.card END;
 IF coalesce(length(answer),0) NOT BETWEEN 1 AND 200 OR (m.stage<>2 AND c ? 'indicator' AND coalesce(p_body->>'indicator','')='') THEN
   RETURN jsonb_build_object('error','INCOMPLETE_EXERCISE','__http',400);
 END IF;
 ok:=(public.spark_review_norm(answer)=public.spark_review_norm(c->>'expected')
   OR EXISTS(SELECT FROM jsonb_array_elements_text(c->'accepted') v WHERE public.spark_review_norm(v)=public.spark_review_norm(answer)))
   AND (m.stage=2 OR NOT(c ? 'indicator') OR p_body->>'indicator'=c->>'indicator');
 -- Intervals are measured from actual successful recalls, so missed days
 -- cannot be made up by four consecutive clicks in the same session.
 response:=jsonb_build_object('revision',m.revision,'day',today,'correct',ok,
   'due',today+CASE WHEN ok THEN (ARRAY[2,4,7,NULL])[m.stage+1] ELSE 1 END,
   'stage',m.stage+ok::int,'solution',public.spark_review_solution(c)||
    jsonb_build_object('given',answer,'givenIndicator',left(p_body->>'indicator',120)));
 UPDATE public.spark_mistakes SET stage=m.stage+ok::int,due_day=(response->>'due')::date,
   graduated_on=CASE WHEN m.stage=3 AND ok THEN today END, last_review=response,revision=m.revision+1 WHERE id=m.id;
 RETURN response;
END;
$$;

DO $install$
DECLARE ddl text; updated text; func regprocedure;
BEGIN
 FOREACH func IN ARRAY ARRAY[
   'public.spark_review_norm(text)'::regprocedure,'public.spark_new_context(text)'::regprocedure,
   'public.spark_verb_context(text,text,boolean)'::regprocedure,'public.spark_review_material(text,jsonb)'::regprocedure,
   'public.spark_review_transfer(text,text,jsonb)'::regprocedure,
   'public.spark_note_miss(text,date,jsonb,jsonb,jsonb)'::regprocedure,
   'public.spark_collect_mistakes(public.spark_study_attempts)'::regprocedure,
   'public.spark_mistakes_on_submit()'::regprocedure,'public.spark_mistake_counts(text)'::regprocedure,
   'public.spark_review_task(public.spark_mistakes)'::regprocedure,'public.spark_review_solution(jsonb)'::regprocedure,
   'public.spark_mistake_api(text,jsonb)'::regprocedure
 ] LOOP
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',func);
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',func);
 END LOOP;

 SELECT pg_get_functiondef('public.spark_daily_plan(text,date)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$'titleZh',p->>'titleZh','titleEn',p->>'titleEn'$f$,
   $f$'accuracy',trunc(score)::int,'lastDay',last_day,'titleZh',p->>'titleZh','titleEn',p->>'titleEn'$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Daily plan definition changed'; END IF;
 EXECUTE updated;

 SELECT pg_get_functiondef('public.spark_study_summary(text)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$'dailyLimit',10,$f$,$f$'dailyLimit',10,'mistakes',public.spark_mistake_counts(p_student),$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Study summary definition changed'; END IF;
 EXECUTE updated;

 -- Store the word to practise, never a recording or raw speech transcript.
 SELECT pg_get_functiondef('public.spark_study_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$  IF is_correct AND speech_index=jsonb_array_length(spoken) THEN$f$,
 $f$  IF NOT is_correct AND speech_index=jsonb_array_length(spoken) AND speech_text<>'' THEN
    PERFORM public.spark_note_miss(p_student,today,a.exercise_profile||jsonb_build_object('id',a.exercise_id),q,'{}'::jsonb);
  END IF;
  IF is_correct AND speech_index=jsonb_array_length(spoken) THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Study API definition changed'; END IF;
 EXECUTE updated;

 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$ IF action LIKE 'verb_%' THEN$f$,
 $f$ IF action IN ('mistakes_list','mistake_review','verb_miss') THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  RETURN public.spark_mistake_api(actor_id,p_body);
 END IF;
 IF action LIKE 'verb_%' THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Authentication gateway changed'; END IF;
 updated:=replace(updated,$f$'read','message_thread','study_analytics'$f$,$f$'read','message_thread','study_analytics','mistakes_list'$f$);
 EXECUTE updated;
END;
$install$;
