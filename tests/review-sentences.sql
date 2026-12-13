with bank as (
select coalesce(public.spark_daily_skill(e.id,e.profile),public.spark_daily_skill(e.id,e.profile-'format')) topic,q from public.spark_study_exercises e cross join lateral jsonb_array_elements(questions) q where e.active and profile->>'kind'<>'daily'
union all
select profile->>'topic',q from public.spark_study_exercises e cross join lateral jsonb_array_elements(questions) g cross join lateral jsonb_array_elements(g->'questions') q where e.active and profile->>'kind'='daily'
union all
select 'verb-'||mode,jsonb_build_object('answerText',split_part(to_jsonb(s)->>mode,' / ',1),'base',s.base,'prompt',public.spark_verb_context(s.base,mode,false),'options',jsonb_build_array(s.base,'x')) from public.spark_verbs s cross join unnest(array['past','participle']) mode)
select distinct md5(sentence) as id, sentence from (select public.spark_review_material(topic,q)->>'spoken' sentence from bank) clips order by 1;
