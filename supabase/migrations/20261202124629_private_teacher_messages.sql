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
 IF action NOT IN ('read','message_thread') THEN PERFORM pg_advisory_xact_lock(8301130); END IF;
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
 IF action IN ('message_thread','message_send','message_read') THEN
  study_response:=public.spark_message_api(actor_id,p_body);
  IF study_response ? 'error' THEN RETURN study_response; END IF;
 ELSIF action IN ('study_start','study_submit') THEN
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
$$;
REVOKE ALL ON FUNCTION public.spark_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_api(text,jsonb) TO service_role;
