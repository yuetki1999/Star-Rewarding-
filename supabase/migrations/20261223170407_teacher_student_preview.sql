-- Use the ordinary student read projection without issuing a student session.
DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$ IF action='scan_points' THEN$f$,
  $f$ IF action='student_preview' THEN
   IF teacher IS NOT TRUE THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
   SELECT i.id,i.profile INTO actor_id,actor_profile
   FROM public.spark_identities i JOIN public.spark_students s ON s.id=i.id
   WHERE i.id=p_body->>'studentId' AND i.profile->>'role'='student';
   IF actor_id IS NULL THEN RETURN jsonb_build_object('error','INVALID_STUDENT','__http',404); END IF;
   teacher:=false;
   action:='read';
 END IF;
 IF action='scan_points' THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Preview entry changed'; END IF;
 ddl:=updated;
 updated:=replace(ddl,'IF NOT teacher THEN PERFORM public.spark_garden_tick(actor_id);',
  'IF NOT teacher AND p_body->>''action'' IS DISTINCT FROM ''student_preview'' THEN PERFORM public.spark_garden_tick(actor_id);');
 IF updated=ddl THEN RAISE EXCEPTION 'Preview tick changed'; END IF;
 ddl:=updated;
 updated:=replace(ddl,' RETURN result||study_response;',$f$ IF p_body->>'action'='student_preview' THEN
   result:=result||jsonb_build_object('preview',true,'previewBook',public.spark_mistake_api(actor_id,'{"action":"mistakes_list"}'::jsonb));
 END IF;
 IF action='export' AND teacher THEN
   result:=result||jsonb_build_object('schemaVersion',11,
    'companions',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM public.spark_companions x),
    'gardenPets',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM public.spark_garden_pets x),
    'gardenReceipts',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM public.spark_garden_receipts x),
    'pointBatches',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM public.spark_point_batches x));
 END IF;
 RETURN result||study_response;$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Preview response changed'; END IF;
 EXECUTE updated;
END;
$install$;
