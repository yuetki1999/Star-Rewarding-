-- Preview needs a notification count only. Do not fetch any conversation text.
DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$'messageBox',public.spark_message_summary(actor_id),$f$,
  $f$'messageBox',CASE WHEN p_body->>'action'='student_preview' THEN
   jsonb_build_object('unreadCount',(SELECT count(*) FROM public.spark_messages m
    WHERE m.student_id=actor_id AND m.sender_id<>actor_id AND m.read_at IS NULL),'threads','[]'::jsonb)
   ELSE public.spark_message_summary(actor_id) END,$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Preview message summary changed'; END IF;
 EXECUTE updated;
END;
$install$;
