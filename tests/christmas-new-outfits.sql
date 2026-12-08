-- Every purchase, outfit change, identity and sale-month change rolls back.
BEGIN;
SELECT pg_advisory_xact_lock(8301130);
DO $$
DECLARE learner text:=repeat(md5(gen_random_uuid()::text),2); peer text:=repeat(md5(gen_random_uuid()::text),2);
 fixture_student text:='__festive_test'; fixture_peer text:='__festive_peer'; costume_id text; req text;
 response jsonb; qr jsonb; avatar jsonb; balance_before integer; version_before integer; server_cost integer;
 current_month integer:=extract(month FROM now() AT TIME ZONE 'Asia/Hong_Kong');
BEGIN
 ASSERT (SELECT count(*)=6 FROM public.spark_outfits WHERE sale_month=12 AND collection IS DISTINCT FROM 'demon-slayer' AND cost=50),'Six Christmas outfits have server price 50';
 ASSERT (SELECT count(*)=5 FROM public.spark_outfits WHERE collection='demon-slayer' AND sale_month=12 AND cost=70),'Five anime outfits have server price 70';
 ASSERT NOT public.spark_outfit_on_sale(12,'2026-11-30 15:59:59+00') AND public.spark_outfit_on_sale(12,'2026-11-30 16:00:00+00'),'Hong Kong December opening boundary';
 ASSERT public.spark_outfit_on_sale(12,'2026-12-31 15:59:59+00') AND NOT public.spark_outfit_on_sale(12,'2026-12-31 16:00:00+00'),'Hong Kong December closing boundary';
 INSERT INTO public.spark_identities(id,profile) VALUES
 (fixture_student,jsonb_build_object('id',fixture_student,'zh','Fixture','en','Fixture','role','student')),
 (fixture_peer,jsonb_build_object('id',fixture_peer,'zh','Peer','en','Peer','role','student'));
 INSERT INTO public.spark_students(id,zh,en,class,no,token,color,balance) VALUES
 (fixture_student,'Fixture','Fixture','7A','98',gen_random_uuid()::text,'mint',600),
 (fixture_peer,'Peer','Peer','7A','99',gen_random_uuid()::text,'mint',600);
 INSERT INTO public.spark_sessions VALUES(learner,fixture_student,now()+interval '5 minutes'),(peer,fixture_peer,now()+interval '5 minutes');
 FOREACH costume_id IN ARRAY ARRAY['snowman','christmas-elf','christmas-fairy','ds-nezuko','ds-tanjiro','ds-zenitsu','ds-rengoku','ds-shinobu'] LOOP
  SELECT balance,avatar_version INTO balance_before,version_before FROM public.spark_students WHERE id=fixture_student;
  SELECT cost INTO server_cost FROM public.spark_outfits WHERE id=costume_id;
  req:=gen_random_uuid()::text;
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_save','style','boy','outfitId',costume_id));
  ASSERT response->>'error'='OUTFIT_LOCKED','Unowned outfit cannot be equipped: '||costume_id;
  UPDATE public.spark_outfits SET sale_month=1+current_month%12 WHERE id=costume_id;
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_buy','style','boy','outfitId',costume_id,'requestId',req,'sale_month',current_month,'availableToBuy',true,'date','2026-12-01'));
  ASSERT response->>'error'='OUTFIT_NOT_IN_SEASON','Forged date cannot buy off-season: '||costume_id;
  ASSERT (SELECT balance=balance_before AND avatar_version=version_before FROM public.spark_students WHERE id=fixture_student),'Failed seasonal purchase has no point or avatar side effects';
  UPDATE public.spark_outfits SET sale_month=current_month WHERE id=costume_id;
  UPDATE public.spark_students SET balance=server_cost-1 WHERE id=fixture_student;
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_buy','style','boy','outfitId',costume_id,'requestId',req));
  ASSERT response->>'error'='INSUFFICIENT_POINTS','One point below server price cannot purchase: '||costume_id;
  ASSERT NOT EXISTS(SELECT 1 FROM public.spark_avatar_items WHERE student_id=fixture_student AND outfit_id=costume_id),'No ownership on failed purchase';
  UPDATE public.spark_students SET balance=balance_before WHERE id=fixture_student;
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_buy','style','boy','outfitId',costume_id,'requestId',req,'cost',0,'studentId',fixture_peer,'hairId','original','hairColor','#7543ad'));
  ASSERT NOT(response ? 'error'),'Boy avatar can buy and wear: '||costume_id;
  ASSERT (SELECT balance=balance_before-server_cost AND avatar_outfit=costume_id AND avatar_style='boy' AND avatar_hair_color='#7543ad' FROM public.spark_students WHERE id=fixture_student),'Server deducts catalog price and preserves chosen colour';
  ASSERT (SELECT cost_paid=server_cost FROM public.spark_avatar_items WHERE student_id=fixture_student AND outfit_id=costume_id),'Ownership recorded at server price';
  ASSERT (SELECT count(*)=1 AND sum(delta)=-server_cost FROM public.spark_ledger WHERE student_id=fixture_student AND reason=costume_id),'One ledger purchase per outfit';
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_buy','style','girl','outfitId',costume_id,'requestId',req));
  ASSERT NOT(response ? 'error'),'Same-request retry accepted';
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_buy','style','girl','outfitId',costume_id,'requestId',gen_random_uuid()::text));
  ASSERT NOT(response ? 'error') AND (SELECT balance=balance_before-server_cost FROM public.spark_students WHERE id=fixture_student),'Different-request retry cannot charge twice';
  UPDATE public.spark_outfits SET sale_month=1+current_month%12 WHERE id=costume_id;
  response:=public.spark_api(learner,jsonb_build_object('action','avatar_save','style','girl','outfitId',costume_id,'hairId','ponytail','hairColor','#2467aa'));
  ASSERT NOT(response ? 'error'),'Owned outfit can be worn as girl outside its sale month';
  qr:=public.spark_api('',jsonb_build_object('action','login_options','qrToken',(SELECT token FROM public.spark_students WHERE id=fixture_student)));
  avatar:=qr->'students'->0;
  ASSERT avatar->>'avatar_outfit'=costume_id AND avatar->>'avatar_style'='girl' AND avatar->>'avatar_hair'='ponytail' AND avatar->>'avatar_hair_color'='#2467aa','QR scan returns latest outfit, hair and colour';
  ASSERT NOT(avatar ? 'balance') AND NOT(avatar ? 'pin') AND NOT(avatar ? 'token'),'QR preview excludes account secrets and balance';
  response:=public.spark_api(peer,'{"action":"read"}');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(response->'classmates') c WHERE c->>'id'=fixture_student AND c->>'avatar_outfit'=costume_id AND c->>'avatar_hair_color'='#2467aa'),'Classmates receive latest costume';
  response:=public.spark_api(peer,jsonb_build_object('action','avatar_save','style','boy','outfitId',costume_id,'studentId',fixture_student));
  ASSERT response->>'error'='OUTFIT_LOCKED','Another learner cannot use this ownership';
  UPDATE public.spark_outfits SET sale_month=12 WHERE id=costume_id;
 END LOOP;
 ASSERT (SELECT balance=100 FROM public.spark_students WHERE id=fixture_student),'Three Christmas and five anime outfits cost exactly 500 in total';
 ASSERT (SELECT balance=600 AND avatar_outfit='uniform' FROM public.spark_students WHERE id=fixture_peer),'Other account remains unchanged';
 ASSERT (SELECT count(*)=8 FROM public.spark_avatar_items WHERE student_id=fixture_student),'Exactly eight permanent items';
 ASSERT (SELECT count(*)=8 FROM public.spark_ledger WHERE student_id=fixture_student),'Exactly eight deductions';
 ASSERT NOT has_table_privilege('anon','public.spark_outfits','UPDATE') AND NOT has_table_privilege('authenticated','public.spark_outfits','UPDATE'),'Client cannot change catalogue prices or sale months';
END;
$$;
ROLLBACK;
SELECT 'New December costumes verified: server price, month boundaries, insufficient points, both styles, hair colours, ownership/retries, QR/classmate updates and identity isolation. All fixture changes rolled back.' AS verification;
