export type AnalyticsFilter = {
  from: string;
  to: string;
  classId: string;
  studentId: string;
  unit: string;
  mode: "latest" | "all";
};
export type AnalysedExercise = {
  id: string;
  zh: string;
  en: string;
  level: string;
  unit: string | null;
  format: string | null;
  kind: string | null;
  attempts: number;
  learners: number;
  correct: number;
  total: number;
  accuracy: number;
};
export type AnalysedStudent = {
  id: string;
  zh: string;
  en: string;
  class: string;
  no: string;
  attempts: number;
  analysed_attempts: number;
  correct: number;
  total: number;
  accuracy: number | null;
  firstAccuracy: number | null;
  latestAccuracy: number | null;
  last_submitted: string | null;
};
export type AnalysisIssue = {
  id: string;
  exerciseId: string;
  zh: string;
  en: string;
  level: string;
  unit: string | null;
  format: string | null;
  total: number;
  wrong: number;
  affectedStudents: number;
  verbErrors: number;
  timeErrors: number;
  question: {
    prompt: string;
    expected: string;
    indicator: string | null;
    explanationZh: string | null;
    explanationEn: string | null;
  };
  examples: {
    studentId: string;
    zh: string;
    en: string;
    given: string | null;
    givenIndicator: string | null;
  }[];
};
export type AnalyticsReport = {
  generatedAt: string;
  filters: {
    from: string | null;
    to: string | null;
    classId: string;
    studentId: string;
    unit: string;
    mode: "latest" | "all";
  };
  summary: {
    rawAttempts: number;
    analysedAttempts: number;
    correct: number;
    total: number;
    accuracy: number | null;
    activeStudents: number;
    students: number;
    zeroPointAttempts: number;
    repeatedExercises: number;
    firstAccuracy: number | null;
    latestAccuracy: number | null;
  };
  students: AnalysedStudent[];
  exercises: AnalysedExercise[];
  skills: {
    level: string;
    skill: string;
    correct: number;
    total: number;
    accuracy: number;
  }[];
  issues: AnalysisIssue[];
  issueCount: number;
  units: { id: string }[];
  recent: {
    id: string;
    studentId: string;
    studentZh: string;
    studentEn: string;
    class: string;
    no: string;
    zh: string;
    en: string;
    level: string;
    correct: number;
    total: number;
    accuracy: number;
    awardedPoints: number;
    submittedAt: string;
  }[];
};

export const skillNames: Record<string, [string, string]> = {
  daily: ["今日學習任務", "Daily missions"],
  verbs: ["動詞形式", "Verb forms"],
  "time-indicators": ["時間提示詞", "Time indicators"],
  match: ["圖片／詞彙配對", "Picture / word matching"],
  spell: ["看圖串字", "Picture spelling"],
  cloze: ["語境填詞", "Words in context"],
  listen: ["聆聽及拼寫", "Listening & spelling"],
  "listen-choose": ["聆聽辨詞", "Listening recognition"],
  clues: ["閱讀提示", "Reading clues"],
  "calendar-choose": ["日曆辨詞", "Calendar recognition"],
  "calendar-spell": ["日曆串字", "Calendar spelling"],
  prepositions: ["日期介詞", "Date prepositions"],
  quantifiers: ["數量詞", "Quantifiers"],
  sequence: ["步驟連接詞", "Sequence words"],
  "should-choice": ["健康建議的肯定／否定", "Positive / negative advice"],
  "should-verbs": ["Should + 動詞原形", "Should + base verb"],
  "should-conversation": ["回應 Should…? 問句", "Answering Should…?"],
  catch: ["遊戲接取／辨認", "Game catching / recognition"],
  speak: ["完成朗讀關卡", "Completed speaking gates"],
};
export const unitNames: Record<string, [string, string]> = {
  daily: ["今日學習任務", "Daily missions"],
  tenses: ["時態及時間提示詞", "Tenses & time clues"],
  "animal-world": ["Ch.6 動物世界", "Ch.6 Animal World"],
  "school-events": ["校園活動", "School Events"],
  "ordinal-numbers": ["序數詞及日曆", "Ordinals & Calendars"],
  prepositions: ["日期介詞", "Date Prepositions"],
  "bk5a-ch5": ["Ch.5 烹飪詞彙", "Ch.5 Cooking Vocabulary"],
  "healthy-eating": ["Ch.6 健康飲食詞彙", "Ch.6 Healthy Eating Vocabulary"],
  "healthy-grammar": ["Ch.6 Should / shouldn’t", "Ch.6 Should / shouldn’t"],
  quantifiers: ["a few / a little / a lot of", "a few / a little / a lot of"],
  sequence: ["步驟連接詞", "Adverbs of Sequence"],
};
export function unitLabel(key: string, lang: "zh" | "en") {
  const [level, unit] = key.split(":");
  return `${level} · ${unitNames[unit]?.[lang === "zh" ? 0 : 1] ?? unit}`;
}
export function exerciseContext(
  exercise: { level: string; unit: string | null; format: string | null },
  lang: "zh" | "en",
) {
  const unit =
    exercise.unit ??
    (["quantifiers", "sequence"].includes(exercise.format ?? "")
      ? exercise.format
      : "tenses");
  return unitLabel(`${exercise.level}:${unit}`, lang);
}
export function sameAnalysisFilter(
  a: AnalyticsFilter,
  b: AnalyticsReport["filters"],
) {
  return (Object.keys(a) as (keyof AnalyticsFilter)[]).every(
    (key) => a[key] === (b[key] ?? ""),
  );
}
export function improvement(first: number | null, last: number | null) {
  return first === null || last === null
    ? null
    : Math.round((last - first) * 10) / 10;
}
export function isAcademicEvidence(exercise: AnalysedExercise) {
  return !["catch", "speak"].includes(exercise.format ?? "");
}
export function learningAdvice(
  exercise: Pick<AnalysedExercise, "id" | "format" | "unit">,
  lang: "zh" | "en",
) {
  const id = exercise.id;
  let advice: [string, string];
  if (exercise.format === "should-verbs")
    advice = [
      "先判斷 should / shouldn’t，再只用動詞原形；特別檢查 -s、-ing 和 to。",
      "Choose should / shouldn’t, then use the base verb. Check for extra -s, -ing or to.",
    ];
  else if (exercise.format === "should-conversation")
    advice = [
      "先聽清 Should…? 問句，再說一次完整建議及一次相符的簡短回答。",
      "Listen to the Should…? question, then give full advice and a matching short answer.",
    ];
  else if (exercise.format === "should-choice")
    advice = [
      "看圖判斷這個習慣是否合適，再決定 should 或 shouldn’t。",
      "Decide whether the pictured habit is suitable before choosing should or shouldn’t.",
    ];
  else if (exercise.format === "quantifiers")
    advice = [
      "先分可數／不可數，再看份量多少，對比 a few、a little、a lot of。",
      "Sort countable and uncountable nouns, then compare small and large amounts.",
    ];
  else if (exercise.format === "sequence")
    advice = [
      "用五張食譜圖重排步驟，先找 First 和 Finally，再練習中間的連接詞。",
      "Order five recipe pictures. Find First and Finally, then practise the middle connectors.",
    ];
  else if (exercise.unit === "prepositions")
    advice = [
      "用時間線分清單一日期 on、月份前 of、一段時間 from…to…。",
      "Use a timeline to contrast on a date, of a month, and from…to… for a period.",
    ];
  else if (id.includes("present-perfect"))
    advice = [
      "圈起 already / yet / since / for，對比 have / has + 過去分詞。",
      "Circle already / yet / since / for and practise have / has + past participle.",
    ];
  else if (id.includes("continuous"))
    advice = [
      "先找 now / Look! / Listen!，再檢查 am / is / are + 動詞-ing。",
      "Find now / Look! / Listen!, then check am / is / are + verb-ing.",
    ];
  else if (id.includes("simple-present"))
    advice = [
      "先圈每天／經常的時間詞，再按主語檢查動詞及第三身單數 -s。",
      "Circle habitual time clues, then match the subject and the third-person singular -s.",
    ];
  else if (id.includes("past"))
    advice = [
      "先找 yesterday / last…，整理規則 -ed 和常用不規則過去式，再改寫句子。",
      "Find yesterday / last…, sort regular -ed and common irregular verbs, then rewrite sentences.",
    ];
  else if (id.includes("future"))
    advice = [
      "圈 tomorrow / next…，用 will + 動詞原形描述下一步。",
      "Circle tomorrow / next… and describe the next action with will + base verb.",
    ];
  else if (id.includes("mixed"))
    advice = [
      "每句先找時間線索、說出時態，再選動詞；將相同動詞放進不同時間比較。",
      "Name the time clue and tense before choosing the verb. Compare one verb across time frames.",
    ];
  else if (["listen", "listen-choose"].includes(exercise.format ?? ""))
    advice = [
      "先慢速聽一次，按詞組重播，說出目標詞，再拼寫；最後回到正常速度。",
      "Listen slowly, replay short chunks, say the target word, then spell it. Finish at normal speed.",
    ];
  else if (["spell", "calendar-spell"].includes(exercise.format ?? ""))
    advice = [
      "選三個錯詞做「看、讀、遮、寫、查」，特別留意雙字詞及序數詞拼法。",
      "Choose three missed words for look–say–cover–write–check, including two-word names and ordinal spellings.",
    ];
  else if (exercise.format === "match")
    advice = [
      "先用少量圖片與單字配對，讀出每個詞，再加入容易混淆的選項。",
      "Match a small set of pictures and words, say each word, then add similar distractors.",
    ];
  else
    advice = [
      "先重溫錯題的圖片和句子，指出關鍵線索，再用新句子練習同一個詞或句式。",
      "Review the missed picture and sentence, explain the key clue, then practise it in a new sentence.",
    ];
  return advice[lang === "zh" ? 0 : 1];
}
