-- The old dashboard showed a chick even for pupils with no companion row.
-- Only previously selected pets migrate. Start the clock on the first authenticated visit.
CREATE OR REPLACE FUNCTION public.spark_pet_goals() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT '{"chick":10,"bunny":20,"fox":40,"panda":60}'::jsonb;
$$;

ALTER TABLE public.spark_companions ADD COLUMN conflict text[], ADD COLUMN next_conflict timestamptz;
CREATE TABLE public.spark_garden_pets (
 student_id text REFERENCES public.spark_students(id) ON DELETE CASCADE,
 species text NOT NULL CHECK (species IN ('chick','bunny','fox','panda')),
 nickname text NOT NULL DEFAULT '' CHECK (char_length(nickname)<=16),
 food timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 water timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 play timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 joy int NOT NULL DEFAULT 80 CHECK(joy BETWEEN 0 AND 100),
 angry_until timestamptz, devices jsonb NOT NULL DEFAULT '{}',
 sick boolean NOT NULL DEFAULT false, treated_at timestamptz,
 escapes int NOT NULL DEFAULT 0 CHECK (escapes BETWEEN 0 AND 3),
 left_at timestamptz, returned_at timestamptz,
 PRIMARY KEY(student_id,species)
);
CREATE TABLE public.spark_garden_receipts (
 student_id text REFERENCES public.spark_students(id) ON DELETE CASCADE,
 request_id uuid NOT NULL, product text NOT NULL, species text NOT NULL, price int NOT NULL CHECK(price>0),
 purchased_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(student_id,request_id)
);
ALTER TABLE public.spark_garden_pets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spark_garden_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_garden_pets,public.spark_garden_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.spark_garden_pets TO service_role;
GRANT SELECT,INSERT ON public.spark_garden_receipts TO service_role;

CREATE FUNCTION public.spark_garden_shop() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_agg(to_jsonb(goods)) FROM (VALUES
  ('medicine','health',0,0,3,false),
  ('kibble','food',12,0,1,false),('chicken','food',24,20,3,false),('steak','food',72,100,8,false),
  ('ball','play',12,15,2,false),('rope','play',24,35,4,false),('tunnel','play',72,75,9,false),
  ('feeder','food',72,10,8,true),('fountain','water',72,10,5,true),('launcher','play',72,10,7,true),
  ('feeder7','food',168,30,16,true),('fountain7','water',168,30,10,true),('launcher7','play',168,30,14,true),
  ('feeder14','food',336,65,28,true),('fountain14','water',336,65,18,true),('launcher14','play',336,65,24,true)
 ) goods(id,need,hours,joy,cost,automatic);
$$;

CREATE FUNCTION public.spark_garden_progress(s text, since_at timestamptz) RETURNS int
LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT count(*)::int FROM (
   SELECT 1 FROM public.spark_study_attempts WHERE student_id=s AND submitted_at>since_at AND submitted_at<=now()
   UNION ALL
   SELECT 1 FROM public.spark_verb_runs WHERE student_id=s AND status='completed' AND completed_at>since_at AND completed_at<=now()
   LIMIT 10
 ) completed;
$$;

CREATE FUNCTION public.spark_garden_tick(s text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE c public.spark_companions; owned text[]; present text[];
BEGIN
 IF NOT EXISTS(SELECT FROM public.spark_companions WHERE student_id=s) THEN RETURN; END IF;
 PERFORM 1 FROM public.spark_students WHERE id=s FOR UPDATE;
 SELECT * INTO c FROM public.spark_companions WHERE student_id=s FOR UPDATE;
 INSERT INTO public.spark_garden_pets(student_id,species)
 SELECT s,v FROM unnest(c.pets) v WHERE (v<>'chick' OR c.current_pet='chick')
   AND NOT EXISTS(SELECT FROM public.spark_garden_pets WHERE student_id=s AND species=v)
 ON CONFLICT DO NOTHING;
 -- Backdate the departure to the first unmet need, including offline time.
 UPDATE public.spark_garden_pets SET sick=true
 WHERE student_id=s AND left_at IS NULL AND NOT sick AND
    greatest(least(food,water),treated_at)<=now()-interval '24 hours';
 UPDATE public.spark_garden_pets SET left_at=least(food,water,play)+interval '72 hours',
   escapes=escapes+1,returned_at=NULL,joy=0,angry_until=NULL
 WHERE student_id=s AND left_at IS NULL AND escapes<3 AND least(food,water,play)<now()-interval '72 hours';
 UPDATE public.spark_garden_pets SET left_at=NULL,returned_at=now(),joy=80,
   food=greatest(food,now()+interval '24 hours'),water=greatest(water,now()+interval '24 hours'),play=greatest(play,now()+interval '24 hours')
 WHERE student_id=s AND left_at IS NOT NULL AND escapes<3 AND public.spark_garden_progress(s,left_at)>=10;
 SELECT coalesce(array_agg(species ORDER BY species),ARRAY[]::text[]),
   coalesce(array_agg(species ORDER BY species) FILTER(WHERE left_at IS NULL),ARRAY[]::text[]) INTO owned,present
   FROM public.spark_garden_pets WHERE student_id=s AND escapes<3;
 IF cardinality(present)<2 OR NOT (c.conflict <@ present) THEN
   IF c.next_conflict IS NOT NULL OR c.conflict IS NOT NULL THEN
     UPDATE public.spark_companions SET conflict=NULL,next_conflict=NULL WHERE student_id=s;
   END IF;
 ELSIF c.conflict IS NULL AND c.next_conflict IS NULL THEN
   UPDATE public.spark_companions SET next_conflict=now()+interval '90 seconds' WHERE student_id=s;
 ELSIF c.conflict IS NULL AND c.next_conflict<=now() THEN
   UPDATE public.spark_companions SET conflict=ARRAY(SELECT unnest FROM unnest(present) ORDER BY random() LIMIT 2),
     next_conflict=NULL WHERE student_id=s;
 END IF;
 IF c.pets IS DISTINCT FROM owned OR (c.current_pet<>'' AND NOT c.current_pet=ANY(owned)) THEN
   UPDATE public.spark_companions SET pets=owned,current_pet=CASE WHEN current_pet=ANY(owned) THEN current_pet ELSE coalesce(owned[1],'') END
    WHERE student_id=s;
 END IF;
END;
$$;

CREATE FUNCTION public.spark_garden_home(s text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('pet',coalesce(c.current_pet,''),'ownedPets',coalesce(c.pets,ARRAY[]::text[]),
  'garden',jsonb_build_object('now',now(),'fight',coalesce(c.conflict,ARRAY[]::text[]),'shop',public.spark_garden_shop(),'pets',
   coalesce((SELECT jsonb_agg((to_jsonb(g)-'student_id')||jsonb_build_object('progress',
    CASE WHEN g.left_at IS NOT NULL AND g.escapes<3 THEN public.spark_garden_progress(s,g.left_at) ELSE 0 END)
    ORDER BY g.species) FROM public.spark_garden_pets g WHERE g.student_id=s),'[]'::jsonb)))
 FROM (SELECT 1) singleton LEFT JOIN public.spark_companions c ON c.student_id=s;
$$;

CREATE FUNCTION public.spark_garden_action(s text, b jsonb) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE op text:=b->>'op'; k text:=b->>'species'; item text:=b->>'itemId'; g public.spark_garden_pets;
 v jsonb; price int; available int; rid uuid; receipt public.spark_garden_receipts;
 n text; duration interval; device_end timestamptz; now_at timestamptz:=now();
BEGIN
 SELECT balance INTO available FROM public.spark_students WHERE id=s FOR UPDATE;
 IF NOT FOUND OR NOT coalesce(public.spark_pet_goals() ? k,false) THEN RETURN 'INVALID_PET'; END IF;
 PERFORM public.spark_garden_tick(s);
 SELECT * INTO g FROM public.spark_garden_pets WHERE student_id=s AND species=k;
 IF op IN ('adopt','buy') THEN
   IF coalesce(b->>'requestId','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN RETURN 'INVALID_PET'; END IF;
   rid:=(b->>'requestId')::uuid;
   IF op='adopt' THEN item:='adopt-'||k; price:=(public.spark_pet_goals()->>k)::int;
   ELSE
     SELECT value INTO v FROM jsonb_array_elements(public.spark_garden_shop()) WHERE value->>'id'=item;
     price:=(v->>'cost')::int;
   END IF;
   IF price IS NULL OR b->'cost' IS DISTINCT FROM to_jsonb(price) THEN RETURN 'INVALID_PET'; END IF;
   SELECT * INTO receipt FROM public.spark_garden_receipts WHERE student_id=s AND request_id=rid;
   IF FOUND THEN
    IF receipt.product<>item OR receipt.species<>k OR receipt.price<>price THEN RETURN 'REQUEST_CONFLICT'; END IF;
    RETURN NULL;
   END IF;
   IF available<price THEN RETURN 'INSUFFICIENT_POINTS'; END IF;
 END IF;
 IF op='adopt' THEN
   IF g.species IS NOT NULL AND g.escapes<3 THEN RETURN 'INVALID_PET'; END IF;
   INSERT INTO public.spark_garden_pets(student_id,species) VALUES(s,k)
   ON CONFLICT(student_id,species) DO UPDATE SET nickname='',food=excluded.food,water=excluded.water,play=excluded.play,
     joy=excluded.joy,angry_until=NULL,devices='{}',escapes=0,left_at=NULL,returned_at=NULL,sick=false,treated_at=NULL;
   INSERT INTO public.spark_companions(student_id,current_pet,pets) VALUES(s,k,ARRAY[k])
   ON CONFLICT(student_id) DO UPDATE SET current_pet=k,pets=array_append(public.spark_companions.pets,k);
   DELETE FROM public.spark_wishes WHERE student_id=s AND kind='pet' AND item_id=k;
 ELSIF op='peace' THEN
   UPDATE public.spark_companions SET conflict=NULL,next_conflict=now()+interval '5 minutes'
     WHERE student_id=s AND conflict IS NOT NULL;
   IF NOT FOUND THEN RETURN 'INVALID_PET'; END IF;
 ELSIF op='together' THEN
   IF EXISTS(SELECT FROM public.spark_companions WHERE student_id=s AND conflict IS NOT NULL) THEN RETURN 'PET_FIGHT'; END IF;
   IF (SELECT count(*) FROM public.spark_garden_pets WHERE student_id=s AND left_at IS NULL)<2 THEN RETURN 'INVALID_PET'; END IF;
   UPDATE public.spark_garden_pets SET joy=least(100,joy+10),play=greatest(play,now_at+interval '12 hours'),returned_at=NULL
     WHERE student_id=s AND left_at IS NULL;
 ELSIF g.species IS NULL OR g.escapes>=3 THEN RETURN 'INVALID_PET';
 ELSIF op='select' THEN
   UPDATE public.spark_companions SET current_pet=k WHERE student_id=s;
 ELSIF g.left_at IS NOT NULL THEN RETURN 'PET_AWAY';
 ELSIF op='name' THEN
   n:=btrim(b->>'name');
   IF jsonb_typeof(b->'name') IS DISTINCT FROM 'string' OR char_length(n) NOT BETWEEN 1 AND 16 OR n ~ '[[:cntrl:]]' THEN RETURN 'INVALID_PET_NAME'; END IF;
   UPDATE public.spark_garden_pets SET nickname=n WHERE student_id=s AND species=k;
 ELSIF op='buy' AND item='medicine' THEN
   IF NOT g.sick THEN RETURN 'PET_HEALTHY'; END IF;
   UPDATE public.spark_garden_pets SET sick=false,treated_at=now_at WHERE student_id=s AND species=k;
 ELSIF op='buy' THEN
   duration:=make_interval(hours=>(v->>'hours')::int);
   IF (v->>'automatic')::boolean THEN
     device_end:=greatest(now_at,(g.devices->>(v->>'need'))::timestamptz)+duration;
     g.devices:=jsonb_set(g.devices,ARRAY[v->>'need'],to_jsonb(device_end));
   END IF;
   UPDATE public.spark_garden_pets SET
    food=CASE WHEN v->>'need'='food' THEN greatest(now_at,food)+duration ELSE food END,
    water=CASE WHEN v->>'need'='water' THEN greatest(now_at,water)+duration ELSE water END,
    play=CASE WHEN v->>'need'='play' THEN greatest(now_at,play)+duration ELSE play END,
    joy=least(100,joy+(v->>'joy')::int),devices=g.devices
    WHERE student_id=s AND species=k;
 ELSIF op IN ('pat','talk','jump','run','water','hit','sorry') THEN
   UPDATE public.spark_garden_pets SET
    water=CASE WHEN op='water' THEN greatest(water,now_at+interval '24 hours') ELSE water END,
    play=CASE WHEN op IN ('jump','run') THEN greatest(play,now_at+interval '12 hours') ELSE play END,
    joy=greatest(0,least(100,joy+CASE op WHEN 'hit' THEN -30 WHEN 'water' THEN 0 WHEN 'sorry' THEN 0 WHEN 'pat' THEN 5 WHEN 'talk' THEN 8 ELSE 10 END)),
    angry_until=CASE op WHEN 'hit' THEN now_at+interval '1 hour' WHEN 'sorry' THEN NULL ELSE angry_until END,
    returned_at=NULL WHERE student_id=s AND species=k;
 ELSE RETURN 'INVALID_PET'; END IF;
 IF price IS NOT NULL THEN
   INSERT INTO public.spark_garden_receipts(student_id,request_id,product,species,price) VALUES(s,rid,item,k,price);
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor)
   VALUES('pet-'||s||'-'||rid,s,-price,'pet',item,'',s);
   UPDATE public.spark_students SET balance=balance-price WHERE id=s;
 END IF;
 RETURN NULL;
END;
$$;

-- Old clients may switch an owned pet, but cannot silently spend or unlock a new one.
DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_save_goal(text,jsonb)'::regprocedure) INTO ddl;
 updated:=overlay(ddl placing $f$ IF body->>'action'='pet_select' THEN
   UPDATE public.spark_companions SET current_pet=item WHERE student_id=student AND item=ANY(pets);
   RETURN FOUND;
 END IF;
$f$ from position(' IF body->>''action''=''pet_select''' in ddl)
  for position(' IF body->''save''' in ddl)-position(' IF body->>''action''=''pet_select''' in ddl));
 updated:=replace(updated,' AND item<>''chick''','');
 IF updated=ddl OR updated LIKE '%array_append%' THEN RAISE EXCEPTION 'Pet selection changed'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$ IF action IN ('wishlist_set','pet_select') THEN$f$,
 $f$ IF action='garden' THEN
  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  SELECT public.spark_garden_action(actor_id,p_body) INTO student;
  IF student IS NOT NULL THEN RETURN jsonb_build_object('error',student,'__http',409); END IF;
  action:='read';
 END IF;
 IF action IN ('wishlist_set','pet_select') THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Garden gateway changed'; END IF;
 ddl:=updated;
 updated:=replace(ddl,$f$ SELECT jsonb_build_object('user',actor_profile,$f$,
  $f$ IF NOT teacher THEN PERFORM public.spark_garden_tick(actor_id); END IF;
 SELECT jsonb_build_object('user',actor_profile,$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Garden tick changed'; END IF;
 ddl:=updated;
 updated:=replace(ddl,'ELSE public.spark_learning_home(actor_id) END','ELSE public.spark_learning_home(actor_id) || public.spark_garden_home(actor_id) END');
 IF updated=ddl THEN RAISE EXCEPTION 'Garden summary changed'; END IF;
 EXECUTE updated;
END;
$install$;
REVOKE ALL ON FUNCTION public.spark_garden_shop(),public.spark_garden_progress(text,timestamptz),public.spark_garden_tick(text),
 public.spark_garden_home(text),public.spark_garden_action(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_garden_shop(),public.spark_garden_progress(text,timestamptz),public.spark_garden_tick(text),
 public.spark_garden_home(text),public.spark_garden_action(text,jsonb) TO service_role;
