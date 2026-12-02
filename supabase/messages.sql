-- Message contents stay behind the opaque-session API, never the public Data API.
CREATE TABLE public.spark_messages (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9-]{36}$'),
 student_id text NOT NULL REFERENCES public.spark_students(id),
 sender_id text NOT NULL REFERENCES public.spark_identities(id),
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 2000 AND body ~ '[^[:space:]]'),
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 CHECK(sender_id=student_id OR sender_id='teacher-01')
);
CREATE INDEX spark_messages_thread ON public.spark_messages(student_id,created_at DESC,id DESC);
CREATE INDEX spark_messages_unread ON public.spark_messages(student_id,sender_id) WHERE read_at IS NULL;
ALTER TABLE public.spark_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_messages FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.spark_messages TO service_role;

CREATE OR REPLACE FUNCTION public.spark_message_summary(p_actor text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH threads AS (
  SELECT s.id AS "studentId",s.zh,s.en,s.class,s.no,
   last_message.body AS preview,last_message.created_at AS "lastSentAt",last_message.sender_id AS "lastSenderId",
   (SELECT count(*) FROM public.spark_messages m WHERE m.student_id=s.id AND m.sender_id!=p_actor AND m.read_at IS NULL) AS "unreadCount"
  FROM public.spark_students s
  LEFT JOIN LATERAL (SELECT body,created_at,sender_id FROM public.spark_messages m WHERE m.student_id=s.id ORDER BY created_at DESC,id DESC LIMIT 1)last_message ON true
  WHERE (p_actor='teacher-01' AND last_message.created_at IS NOT NULL) OR s.id=p_actor
 ) SELECT jsonb_build_object('unreadCount',coalesce(sum("unreadCount"),0),'threads',coalesce(jsonb_agg(to_jsonb(threads) ORDER BY ("unreadCount">0) DESC,"lastSentAt" DESC NULLS LAST,"studentId"),'[]'::jsonb)) FROM threads;
$$;

CREATE OR REPLACE FUNCTION public.spark_message_api(p_actor text,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 action text:=p_body->>'action'; target text; key text:=p_body->>'requestId'; content text;
 old public.spark_messages%ROWTYPE; boundary public.spark_messages%ROWTYPE;
 items jsonb; more boolean; receipt jsonb:='{}'::jsonb;
BEGIN
 IF p_actor='teacher-01' AND EXISTS(SELECT 1 FROM public.spark_identities WHERE id=p_actor AND profile->>'role'='teacher') THEN
  target:=p_body->>'studentId';
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.spark_students WHERE id=p_actor) THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  IF p_body ? 'studentId' AND p_body->>'studentId' IS DISTINCT FROM p_actor THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  target:=p_actor;
 END IF;
 IF target IS NULL OR NOT EXISTS(SELECT 1 FROM public.spark_students WHERE id=target) THEN RETURN jsonb_build_object('error','INVALID_CONVERSATION','__http',404); END IF;
 IF action='message_send' THEN
  IF key IS NULL OR key !~ '^[a-f0-9-]{36}$' THEN RETURN jsonb_build_object('error','INVALID_REQUEST','__http',400); END IF;
  IF jsonb_typeof(p_body->'text') IS DISTINCT FROM 'string' THEN RETURN jsonb_build_object('error','INVALID_MESSAGE','__http',400); END IF;
  content:=regexp_replace(p_body->>'text','^[[:space:]]+|[[:space:]]+$','','g');
  IF char_length(content) NOT BETWEEN 1 AND 2000 THEN RETURN jsonb_build_object('error','INVALID_MESSAGE','__http',400); END IF;
  SELECT * INTO old FROM public.spark_messages WHERE id=key;
  IF old.id IS NOT NULL THEN
   IF old.student_id!=target OR old.sender_id!=p_actor OR old.body!=content THEN RETURN jsonb_build_object('error','REQUEST_CONFLICT','__http',409); END IF;
  ELSE
   INSERT INTO public.spark_messages(id,student_id,sender_id,body) VALUES(key,target,p_actor,content);
  END IF;
  receipt:=jsonb_build_object('messageReceipt',jsonb_build_object('id',key));
 ELSIF action='message_read' THEN
  SELECT * INTO boundary FROM public.spark_messages WHERE id=p_body->>'throughId' AND student_id=target AND sender_id!=p_actor;
  IF boundary.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_CONVERSATION','__http',404); END IF;
  UPDATE public.spark_messages SET read_at=coalesce(read_at,now()) WHERE student_id=target AND sender_id!=p_actor AND (created_at,id)<=(boundary.created_at,boundary.id) AND read_at IS NULL;
 ELSIF action!='message_thread' THEN
  RETURN jsonb_build_object('error','INVALID_ACTION','__http',400);
 END IF;
 boundary:=NULL;
 IF coalesce(p_body->>'beforeId','')!='' THEN
  SELECT * INTO boundary FROM public.spark_messages WHERE id=p_body->>'beforeId' AND student_id=target;
  IF boundary.id IS NULL THEN RETURN jsonb_build_object('error','INVALID_CONVERSATION','__http',404); END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'studentId',m.student_id,'senderId',m.sender_id,'text',m.body,'sentAt',m.created_at,'readAt',m.read_at) ORDER BY m.created_at,m.id),'[]'::jsonb) INTO items
 FROM (SELECT * FROM public.spark_messages WHERE student_id=target AND (boundary.id IS NULL OR (created_at,id)<(boundary.created_at,boundary.id)) ORDER BY created_at DESC,id DESC LIMIT 50)m;
 SELECT EXISTS(SELECT 1 FROM public.spark_messages WHERE student_id=target AND (boundary.id IS NULL OR (created_at,id)<(boundary.created_at,boundary.id)) ORDER BY created_at DESC,id DESC OFFSET 50 LIMIT 1) INTO more;
 RETURN jsonb_build_object('messageThread',jsonb_build_object('studentId',target,'messages',items,'hasMore',more))||receipt;
END;
$$;
REVOKE ALL ON FUNCTION public.spark_message_summary(text),public.spark_message_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_message_summary(text),public.spark_message_api(text,jsonb) TO service_role;
