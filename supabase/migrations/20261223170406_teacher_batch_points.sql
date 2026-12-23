-- A request covers one exact roster, reason and amount. Lock in stable order.
CREATE TABLE public.spark_point_batches(
 request_id uuid PRIMARY KEY, teacher_id text NOT NULL REFERENCES public.spark_identities(id),
 details jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.spark_point_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.spark_point_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT ON public.spark_point_batches TO service_role;

CREATE FUNCTION public.spark_batch_points(t text,b jsonb) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE ids text[]; n int; amount int; rid uuid; payload jsonb; memo text:=btrim(coalesce(b->>'note',''));
BEGIN
 IF NOT EXISTS(SELECT FROM public.spark_identities WHERE id=t AND profile->>'role'='teacher') THEN RETURN 'FORBIDDEN'; END IF;
 IF coalesce(b->>'requestId','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   OR jsonb_typeof(b->'studentIds') IS DISTINCT FROM 'array' THEN RETURN 'INVALID_GROUP'; END IF;
 rid:=(b->>'requestId')::uuid;
 SELECT array_agg(DISTINCT value ORDER BY value) INTO ids FROM jsonb_array_elements_text(b->'studentIds');
 IF coalesce(cardinality(ids),0)=0 OR cardinality(ids)<>jsonb_array_length(b->'studentIds') THEN RETURN 'INVALID_GROUP'; END IF;
 IF jsonb_typeof(b->'delta') IS DISTINCT FROM 'number' OR (b->>'delta') !~ '^-?[0-9]{1,4}$' THEN RETURN 'INVALID_AMOUNT'; END IF;
 amount:=(b->>'delta')::int;
 IF abs(amount) NOT BETWEEN 1 AND 1000 OR length(memo)>200 THEN RETURN 'INVALID_AMOUNT'; END IF;
 IF NOT EXISTS(SELECT FROM public.spark_reasons WHERE id=b->>'reason' AND category=b->>'category' AND sign=sign(amount)) THEN RETURN 'INVALID_REASON'; END IF;
 payload:=jsonb_build_object('ids',ids,'delta',amount,'reason',b->>'reason','category',b->>'category','note',memo);
 PERFORM 1 FROM public.spark_students WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(ids) THEN RETURN 'INVALID_GROUP'; END IF;
 INSERT INTO public.spark_point_batches(request_id,teacher_id,details) VALUES(rid,t,payload)
 ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN
   IF EXISTS(SELECT FROM public.spark_point_batches WHERE request_id=rid AND teacher_id=t AND details=payload) THEN RETURN NULL; END IF;
   RETURN 'REQUEST_CONFLICT';
 END IF;
 INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor)
 SELECT 'group-'||rid||'-'||x.n,x.id,amount,b->>'category',b->>'reason',memo,t FROM unnest(ids) WITH ORDINALITY x(id,n);
 UPDATE public.spark_students SET balance=balance+amount WHERE id=ANY(ids);
 RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.spark_batch_points(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.spark_batch_points(text,jsonb) TO service_role;

DO $install$
DECLARE ddl text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.spark_api(text,jsonb)'::regprocedure) INTO ddl;
 updated:=replace(ddl,$f$ ELSIF action='points' THEN$f$,
  $f$ ELSIF action='points_batch' THEN
  IF NOT teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;
  SELECT public.spark_batch_points(actor_id,p_body) INTO student;
  IF student IS NOT NULL THEN RETURN jsonb_build_object('error',student,'__http',409); END IF;
 ELSIF action='points' THEN$f$);
 IF updated=ddl THEN RAISE EXCEPTION 'Point gateway changed'; END IF;
 EXECUTE updated;
END;
$install$;
