-- Remove the anonymous QR mutation before any further client changes.
-- Reuse the existing teacher login, role check, validation and audited points flow.
DO $migration$
DECLARE source text:=pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure);
 legacy_start integer; legacy_end integer;
 auth_anchor text:=$anchor$ teacher:=actor_profile->>'role'='teacher';$anchor$;
 old_session text:=$anchor$INSERT INTO public.spark_sessions(id,identity,expires_at) VALUES(p_session,actor_id,now()+interval '8 hours');$anchor$;
BEGIN
 legacy_start:=strpos(source,$anchor$ IF action='scan_points' THEN$anchor$);
 legacy_end:=strpos(source,$anchor$ IF action='login_options' THEN$anchor$);
 IF legacy_start=0 OR legacy_end<=legacy_start OR strpos(source,auth_anchor)=0 OR strpos(source,old_session)=0 THEN
  RAISE EXCEPTION 'Unexpected API definition; teacher-login patch not applied';
 END IF;
 source:=left(source,legacy_start-1)||substring(source from legacy_end);
 source:=replace(source,auth_anchor,auth_anchor||$patch$
 IF action='scan_points' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  SELECT id INTO student FROM public.spark_students WHERE token=p_body->>'qrToken';
  IF student IS NULL THEN RETURN jsonb_build_object('error','INVALID_QR','__http',404); END IF;
  action:='points';
 END IF;
$patch$);
 source:=replace(source,old_session,$patch$INSERT INTO public.spark_sessions(id,identity,expires_at) VALUES(p_session,actor_id,now()+CASE WHEN actor_profile->>'role'='teacher' AND p_body->'rememberMe'='true'::jsonb THEN interval '30 days' ELSE interval '8 hours' END);$patch$);
 EXECUTE source;
END;
$migration$;

REVOKE ALL ON FUNCTION public.spark_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_api(text,jsonb) TO service_role;
