BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE viewer text:=repeat(md5(gen_random_uuid()::text),2); result jsonb; home text; peer jsonb;
BEGIN
 SELECT class INTO home FROM public.spark_students WHERE id='student-01';
 INSERT INTO public.spark_sessions VALUES(viewer,'student-01',now()+interval '5 minutes');
 result:=public.spark_api(viewer,'{"action":"read","classId":"3B","studentId":"student-3b-01"}');
 ASSERT jsonb_array_length(result->'classmates')=(SELECT count(*) FROM public.spark_students WHERE class=home),'Class list uses authenticated stored class';
 ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'classmates')m WHERE m->>'class'!=home),'No cross-class member is returned';
 ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'classmates')m WHERE m ?| ARRAY['token','balance','pin','credentials','ledger','redemptions']),'No QR tokens, balance or credentials on peer cards';
 UPDATE public.spark_students SET class='3B' WHERE id='student-01';
 result:=public.spark_api(viewer,'{"action":"read","classId":"7A"}');
 ASSERT jsonb_array_length(result->'classmates')=26,'Class transfer immediately returns the new class';
 ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'classmates')m WHERE m->>'class'!='3B'),'Old class is no longer exposed after transfer';
 ASSERT jsonb_array_length(result->'students')=1 AND result->'students'->0->>'id'='student-01','Private student projection is unchanged';
 UPDATE public.spark_students SET class=home WHERE id='student-01';
 UPDATE public.spark_students SET avatar_style='girl',avatar_outfit='sport',avatar_hair='braid',avatar_hair_color='#12ab34',avatar_version=avatar_version+1,avatar_updated_at=now() WHERE id='student-02';
 result:=public.spark_api(viewer,'{"action":"read"}');
 SELECT m INTO peer FROM jsonb_array_elements(result->'classmates')m WHERE m->>'id'='student-02';
 ASSERT peer->>'avatar_hair'='braid' AND peer->>'avatar_hair_color'='#12ab34' AND peer->>'avatar_outfit'='sport','Next read returns latest peer avatar';
 ASSERT (peer->>'avatar_version')::integer=(SELECT avatar_version FROM public.spark_students WHERE id='student-02'),'Peer avatar version agrees with database';
 result:=public.spark_api(repeat('0',64),'{"action":"read"}');
 ASSERT result->'user'='null'::jsonb AND NOT(result ? 'classmates'),'Expired or invalid session cannot read gallery';
END;
$$;
ROLLBACK;
SELECT '9 class scope, transfer, privacy and avatar freshness assertions passed; all changes rolled back.' AS verification;
