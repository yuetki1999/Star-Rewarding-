-- Real accounts, credentials and balances remain unchanged: every fixture rolls back.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE
 teacher_id text:='__auth_teacher'; pupil_id text:='__auth_pupil'; peer_id text:='__auth_peer';
 normal text:=repeat(md5(gen_random_uuid()::text),2); remembered text:=repeat(md5(gen_random_uuid()::text),2);
 pupil text:=repeat(md5(gen_random_uuid()::text),2); expired text:=repeat(md5(gen_random_uuid()::text),2);
 malformed text:=repeat(md5(gen_random_uuid()::text),2); result jsonb; payload jsonb;
 qr text:=gen_random_uuid()::text; award_id text:=gen_random_uuid()::text;
BEGIN
 INSERT INTO public.spark_identities(id,profile) VALUES
 (teacher_id,jsonb_build_object('id',teacher_id,'role','teacher','zh','Fixture teacher','en','Fixture teacher')),
 (pupil_id,jsonb_build_object('id',pupil_id,'role','student','zh','Fixture pupil','en','Fixture pupil')),
 (peer_id,jsonb_build_object('id',peer_id,'role','student','zh','Fixture peer','en','Fixture peer'));
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES
 (pupil_id,'Fixture pupil','Fixture pupil','7A','98',qr,'mint',100),
 (peer_id,'Fixture peer','Fixture peer','7A','99',gen_random_uuid()::text,'mint',100);
 INSERT INTO public.spark_credentials(identity,pin_hash) VALUES
 (teacher_id,extensions.crypt('83425716',extensions.gen_salt('bf',10))),
 (pupil_id,extensions.crypt('834257',extensions.gen_salt('bf',10)));
 result:=public.spark_api(normal,jsonb_build_object('action','login','identity',teacher_id,'pin','83425716','rememberMe',false));
 ASSERT NOT(result ? 'error'),'Existing teacher PIN login succeeds';
 ASSERT (SELECT expires_at=now()+interval '8 hours' FROM public.spark_sessions WHERE id=normal),'Unchecked remember option expires in eight hours';
 result:=public.spark_api(remembered,jsonb_build_object('action','login','identity',teacher_id,'pin','83425716','rememberMe',true));
 ASSERT NOT(result ? 'error') AND (SELECT expires_at=now()+interval '30 days' FROM public.spark_sessions WHERE id=remembered),'Opted-in teacher session expires in 30 days';
 result:=public.spark_api(malformed,jsonb_build_object('action','login','identity',teacher_id,'pin','83425716','rememberMe','true'));
 ASSERT (SELECT expires_at=now()+interval '8 hours' FROM public.spark_sessions WHERE id=malformed),'String flag cannot enable a long session';
 result:=public.spark_api(pupil,jsonb_build_object('action','login','identity',pupil_id,'pin','834257','classId','7A','rememberMe',true));
 ASSERT NOT(result ? 'error') AND (SELECT expires_at=now()+interval '8 hours' FROM public.spark_sessions WHERE id=pupil),'Student cannot request a 30-day teacher session';
 payload:=jsonb_build_object('action','scan_points','qrToken',qr,'studentId',peer_id,'delta',35,'category','academic','reason','participation','requestId',award_id,'identity',teacher_id,'role','teacher');
 ASSERT public.spark_api('',payload)->>'error'='UNAUTHORIZED','Anonymous QR addition denied';
 ASSERT public.spark_api('',jsonb_set(payload,'{action}','"points"'))->>'error'='UNAUTHORIZED','Anonymous direct addition denied';
 ASSERT public.spark_api(pupil,payload)->>'error'='FORBIDDEN','Student QR addition denied despite forged teacher fields';
 ASSERT public.spark_api(pupil,jsonb_set(payload,'{action}','"points"'))->>'error'='FORBIDDEN','Student direct addition denied';
 ASSERT public.spark_api(pupil,payload||'{"delta":-35,"reason":"late-homework"}'::jsonb)->>'error'='FORBIDDEN','Student deduction denied';
 INSERT INTO public.spark_sessions VALUES(expired,teacher_id,now()-interval '1 second');
 ASSERT public.spark_api(expired,payload)->>'error'='UNAUTHORIZED','Expired teacher cannot award';
 ASSERT (SELECT balance=100 FROM public.spark_students WHERE id=pupil_id) AND NOT EXISTS(SELECT 1 FROM public.spark_ledger WHERE student_id=pupil_id),'Rejected calls have no financial side effects';
 result:=public.spark_api(normal,payload);
 ASSERT NOT(result ? 'error') AND result->'user'->>'id'=teacher_id,'Signed-in teacher may award via QR';
 ASSERT (SELECT balance=135 FROM public.spark_students WHERE id=pupil_id) AND (SELECT balance=100 FROM public.spark_students WHERE id=peer_id),'QR target overrides forged student ID';
 ASSERT (SELECT actor=teacher_id AND delta=35 FROM public.spark_ledger WHERE id=award_id),'Ledger attributes award to authenticated teacher';
 result:=public.spark_api(normal,payload);
 ASSERT NOT(result ? 'error') AND (SELECT balance=135 FROM public.spark_students WHERE id=pupil_id),'Teacher retry charges only once';
 ASSERT public.spark_api(normal,payload||'{"delta":36}'::jsonb)->>'error'='REQUEST_CONFLICT','Changed retry rejected';
 ASSERT public.spark_api(normal,payload||'{"qrToken":"invalid"}'::jsonb)->>'error'='INVALID_QR','Teacher must use a valid QR';
 result:=public.spark_api(normal,payload||jsonb_build_object('delta',-35,'reason','late-homework','requestId',gen_random_uuid()::text));
 ASSERT NOT(result ? 'error') AND (SELECT balance=100 FROM public.spark_students WHERE id=pupil_id),'Signed-in teacher can deduct points';
 result:=public.spark_api(remembered,'{"action":"logout"}');
 ASSERT result->>'ok'='true' AND public.spark_api(remembered,payload)->>'error'='UNAUTHORIZED','Logout revokes remembered session immediately';
 ASSERT NOT has_function_privilege('anon','public.spark_api(text,jsonb)','EXECUTE') AND NOT has_function_privilege('authenticated','public.spark_api(text,jsonb)','EXECUTE'),'RPC remains private to server';
END;
$$;
ROLLBACK;
SELECT 'Teacher-only points, PIN authentication, 8-hour/30-day expiry, forged roles, expired/revoked sessions, correct QR target, audited writes and retry protection verified; all fixture changes rolled back.' AS verification;
