import { readFile, writeFile } from "node:fs/promises";
const load = (path) => readFile(new URL(path, import.meta.url), "utf8");
const words = JSON.parse(await load("../app/verb-table.json"));
if (words.length !== 45 || new Set(words.map((v) => v[0])).size !== 45)
  throw new Error("Expected all 45 source verbs");
const quote = (x) => "'" + x.replaceAll("'", "''") + "'";
const moduleSql = await load("../supabase/verb-match.sql");
const seed =
  "\nINSERT INTO public.spark_verbs(base,past,participle,meaning) VALUES\n" +
  words.map((v) => "(" + v.map(quote).join(",") + ")").join(",\n") +
  ";\n";
let schema = await load("../supabase/schema.sql");
let study = await load("../supabase/self-study.sql");
if (!study.includes("'verbMatch',"))
  study = study.replace(
    "'dailyLimit',10,",
    "'dailyLimit',10,\n  'verbMatch',public.spark_verb_summary(p_student),",
  );
if (!schema.includes("'verbMatch',"))
  schema = schema.replace(
    "'dailyLimit',10,",
    "'dailyLimit',10,\n  'verbMatch',public.spark_verb_summary(p_student),",
  );
if (!schema.includes("IF action LIKE 'verb_%'"))
  schema = schema.replace(
    " IF action='study_analytics' THEN",
    " IF action LIKE 'verb_%' THEN\n  IF teacher THEN RETURN jsonb_build_object('error','FORBIDDEN','__http',403); END IF;\n  RETURN public.spark_verb_api(actor_id,p_body);\n END IF;\n IF action='study_analytics' THEN",
  );
schema = schema.replace(
  "'schemaVersion',9,'privateMessages'",
  "'schemaVersion',10,'verbRuns',(SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) FROM public.spark_verb_runs v),'verbWeeks',(SELECT coalesce(jsonb_agg(to_jsonb(w)),'[]'::jsonb) FROM public.spark_verb_weeks w),'privateMessages'",
);
const startMarker = "-- 5Blue Match Madness.";
const endMarker = "-- Private question bank and permanent practice history.";
if (schema.includes(startMarker))
  schema =
    schema.slice(0, schema.indexOf(startMarker)) +
    moduleSql +
    seed +
    "\n" +
    schema.slice(schema.indexOf(endMarker));
else
  schema = schema.replace(endMarker, () => moduleSql + seed + "\n" + endMarker);
const summary = schema.match(
  /CREATE OR REPLACE FUNCTION public\.spark_study_summary\(p_student text\)[\s\S]+?\n\$\$;/,
)?.[0];
const api = schema.match(
  /CREATE OR REPLACE FUNCTION public\.spark_api\(p_session text, p_body jsonb\)[\s\S]+?\n\$function\$;/,
)?.[0];
if (!summary || !api) throw new Error("Missing API definitions");
const cron = `\n-- Check once a minute: Sunday 23:59 HKT settles immediately; other runs are a cheap catch-up check.\nCREATE EXTENSION IF NOT EXISTS pg_cron;\nSELECT cron.schedule('spark-verb-weekly-settlement','* * * * *','SELECT public.spark_verb_settle();');\n`;
await writeFile(new URL("../supabase/self-study.sql", import.meta.url), study);
await writeFile(
  new URL("../supabase/schema.sql", import.meta.url),
  schema.replace(/\n-- Check once a minute:[\s\S]*$/, "") + cron,
);
const migration = process.argv[2];
if (migration) {
  if (
    !/supabase[\\/]migrations[\\/]\d+_verb_match_weekly_championship\.sql$/.test(
      migration,
    )
  )
    throw new Error("Pass the CLI-created migration path");
  await writeFile(
    migration,
    moduleSql + seed + "\n" + summary + "\n" + api + "\n" + cron,
  );
}
console.log(
  "Updated verb matching schema: 45 source verbs, secured API, weekly scheduler",
);
