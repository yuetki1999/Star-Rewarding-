CREATE OR REPLACE FUNCTION public.spark_verb_settle() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.spark_verb_weeks%ROWTYPE; standings jsonb; item jsonb; awarded integer; n integer:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(8301130);
 FOR w IN SELECT * FROM public.spark_verb_weeks WHERE finalized_at IS NULL AND cutoff<=clock_timestamp() ORDER BY week_start FOR UPDATE LOOP
  UPDATE public.spark_verb_runs SET status='expired' WHERE week_start=w.week_start AND status='active';
  standings:=public.spark_verb_ranking(w.week_start);
  FOR item IN SELECT value FROM jsonb_array_elements(standings) WHERE (value->>'prize')::integer>0 LOOP
   INSERT INTO public.spark_ledger(id,student_id,delta,category,reason,note,actor,created_at)
   VALUES('verb-prize-'||w.week_start||'-'||(item->>'studentId'),item->>'studentId',(item->>'prize')::integer,
    'self_study','verb-match-prize',jsonb_build_object('weekStart',w.week_start,'place',item->'place','level',item->'level','elapsedMs',item->'elapsedMs')::text,'system:verb-championship',clock_timestamp())
   ON CONFLICT(id) DO NOTHING;
   GET DIAGNOSTICS awarded=ROW_COUNT;
   IF awarded=1 THEN UPDATE public.spark_students SET balance=balance+(item->>'prize')::integer WHERE id=item->>'studentId'; END IF;
  END LOOP;
  UPDATE public.spark_verb_weeks SET finalized_at=clock_timestamp(),winners=standings WHERE week_start=w.week_start;
  n:=n+1;
 END LOOP;
 RETURN n;
END;
$$;