import { useEffect, useRef, useState, type ReactNode } from "react";
import { readDraft, useSaveDraft } from "./study-draft";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChefHat,
  Flag,
  Headphones,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
} from "lucide-react";
import type { StudyResponse } from "./self-study";
import {
  EventPhoto,
  MonthCalendar,
  NumeralTile,
  SentenceAudio,
  answersMatch,
  audioFolder,
  type CalendarCue,
} from "./study-media";
import "./vocabulary.css";
import { AnimalPhoto } from "./animal-photo";

type Lang = "zh" | "en";

export type VocabularyQuestion = {
  photo: number;
  audioIndex: number;
  hintLength: number;
  prompt: string;
  numeral?: string;
  blanks?: number;
  options?: string[];
  calendar?: CalendarCue | null;
  answerText?: string;
  acceptedAnswers?: string[];
  transcript?: string;
  explanationZh?: string;
  explanationEn?: string;
};

export type VocabularyAttempt = {
  id: string;
  exerciseId: string;
  zh: string;
  en: string;
  level: string;
  family: "vocabulary" | "grammar";
  format: string;
  unit: string;
  unitId?: string;
  questions: VocabularyQuestion[];
  wordBank?: string[];
};

export type VocabularyResult = VocabularyAttempt & {
  answers: { text: string }[];
  correct: number;
  total: number;
  percent: number;
  targetPoints: number;
  awardedPoints: number;
  learningDay: string;
  submittedAt: string;
};

type ExerciseInfo = {
  id: string;
  zh: string;
  en: string;
  format?: string;
  unitId?: string;
  descriptionZh: string;
  descriptionEn: string;
  todayPoints: number;
  questionCount: number;
};

const cookingPhotos = [
  ["鍋內的雞蛋和沸騰的水", "Eggs in a pot of bubbling water"],
  ["平底鍋內的雞蛋和油", "An egg in a frying pan with oil"],
  ["蒸盤上的魚及水蒸氣", "A fish above water on a steaming rack"],
  ["砧板上的紅蘿蔔小塊", "A carrot cut into small pieces on a board"],
  ["薄薄的青瓜圓片", "Thin round cucumber pieces on a board"],
  ["薯仔、削皮器及薯皮", "A potato, a peeler and curls of skin"],
  ["拂蛋器和蛋液", "Eggs being stirred quickly with a whisk"],
  ["碗內的麵粉、奶和木匙", "Flour and milk combined with a wooden spoon"],
  ["水由水壺流入杯內", "Water flowing from a jug into a glass"],
  ["香草由手指間散落湯面", "Small amounts of herbs scattered over soup"],
];

export function CookingPhoto({
  index,
  label,
  lang = "en",
}: {
  index: number;
  label?: string;
  lang?: Lang;
}) {
  return (
    <div
      role="img"
      aria-label={
        label ??
        cookingPhotos[index]?.[lang === "zh" ? 0 : 1] ??
        "Cooking photo"
      }
      className="cooking-photo"
      data-photo={index}
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}cooking/photos.png")`,
        backgroundPosition: `${((index % 4) * 100) / 3}% ${Math.floor(index / 4) * 50}%`,
      }}
    />
  );
}

type UnitMeta = {
  id: string;
  className: string;
  eyebrow: string;
  titleZh: string;
  titleEn: string;
  blurbZh: string;
  blurbEn: string;
  sticker: string;
  icon: typeof BookOpen;
  preview: "cooking" | "events" | "numerals" | "calendar" | "animals";
};

const UNIT_META: Record<string, UnitMeta> = {
  "animal-world": {
    id: "animal-world",
    className: "unit-animals",
    eyebrow: "P3 · BK 3A · CHAPTER 6",
    titleZh: "Animal World 動物世界",
    titleEn: "Animal World",
    blurbZh:
      "13 個動物朋友，4 種學習冒險。每次抽選 10 題，認識牠們、捕捉牠們，再聽聽牠們的故事。",
    blurbEn:
      "13 animal friends. Four learning adventures. Meet, match, catch and spell — ten questions each time.",
    sticker: "WILD\nFRIENDS ✦",
    icon: Sparkles,
    preview: "animals",
  },
  "bk5a-ch5": {
    id: "bk5a-ch5",
    className: "",
    eyebrow: "P5 · BK 5A · CHAPTER 5",
    titleZh: "Cooking Lab 烹飪詞彙小廚房",
    titleEn: "Cooking Lab",
    blurbZh: "10 個 cooking verbs，4 種方式，學會再用。",
    blurbEn: "10 cooking verbs. Four ways to learn and use them.",
    sticker: "VOCAB\nKITCHEN ✦",
    icon: ChefHat,
    preview: "cooking",
  },
  "school-events": {
    id: "school-events",
    className: "unit-school-events",
    eyebrow: "SCHOOL EVENTS",
    titleZh: "校園活動詞彙 School Events",
    titleEn: "School Events",
    blurbZh: "8 個校園活動，5 種練習：配對、串字、填空、聆聽及讀提示。",
    blurbEn:
      "Eight school events. Five ways to match, spell, complete, listen and use clues.",
    sticker: "SCHOOL\nEVENTS ✦",
    icon: Flag,
    preview: "events",
  },
  "ordinal-numbers": {
    id: "ordinal-numbers",
    className: "unit-ordinals",
    eyebrow: "ORDINAL NUMBERS · 1ST–31ST",
    titleZh: "序數詞 1st–31st",
    titleEn: "Ordinal Numbers",
    blurbZh:
      "學習 first 到 thirty-first。看日曆、聽句子，練習特別容易錯的拼法。",
    blurbEn:
      "Learn first to thirty-first. Use calendars and listening, and watch the tricky spellings.",
    sticker: "1st–31st\nORDINALS ✦",
    icon: CalendarDays,
    preview: "numerals",
  },
  prepositions: {
    id: "prepositions",
    className: "unit-prepositions",
    eyebrow: "DATES & PREPOSITIONS",
    titleZh: "日期介詞 on / from / to / of",
    titleEn: "Date prepositions",
    blurbZh:
      "用 on、of、from、to 說出日期和時間，例如 Fun Day 和 English Camp。",
    blurbEn:
      "Use on, of, from and to with dates and times, including Fun Day and English Camp.",
    sticker: "ON FROM\nTO OF ✦",
    icon: Sparkles,
    preview: "calendar",
  },
};

function unitOf(exercises: ExerciseInfo[]) {
  return (
    UNIT_META[exercises[0]?.unitId ?? ""] ??
    UNIT_META[exercises[0]?.id?.includes("bk5a-ch5") ? "bk5a-ch5" : ""] ??
    UNIT_META["school-events"]
  );
}

export function VocabularyUnit({
  exercises,
  lang,
  busy,
  onStart,
}: {
  exercises: ExerciseInfo[];
  lang: Lang;
  busy: boolean;
  onStart: (id: string) => void;
}) {
  if (!exercises.length) return null;
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const unit = unitOf(exercises);
  const Icon = unit.icon;
  const icons: Record<string, typeof BookOpen> = {
    match: BookOpen,
    catch: Sparkles,
    spell: Camera,
    cloze: Pencil,
    listen: Headphones,
    "listen-choose": Headphones,
    clues: Sparkles,
    "calendar-choose": CalendarDays,
    "calendar-spell": Pencil,
    prepositions: Flag,
  };
  return (
    <section
      className={"cooking-unit " + unit.className}
      aria-labelledby={unit.id + "-title"}
    >
      <div className="cooking-unit-heading">
        <div>
          <span className="study-eyebrow">{unit.eyebrow}</span>
          <h3 id={unit.id + "-title"}>
            <Icon size={30} />
            {t(unit.titleZh, unit.titleEn)}
          </h3>
          <p>{t(unit.blurbZh, unit.blurbEn)}</p>
        </div>
        <span className="cooking-sticker">{unit.sticker}</span>
      </div>
      <div className="cooking-unit-photos" aria-hidden="true">
        {unit.preview === "animals" &&
          [2, 7, 10].map((i) => <AnimalPhoto key={i} index={i} />)}
        {unit.preview === "cooking" &&
          [0, 1, 4].map((i) => <CookingPhoto key={i} index={i} />)}
        {unit.preview === "events" &&
          [0, 1, 4].map((i) => <EventPhoto key={i} index={i} />)}
        {unit.preview === "numerals" &&
          ["1st", "21st", "31st"].map((n) => <NumeralTile key={n} value={n} />)}
        {unit.preview === "calendar" && (
          <MonthCalendar
            lang={lang}
            calendar={{ year: 2026, month: 11, day: 21, label: "Fun Day" }}
          />
        )}
      </div>
      <div className="cooking-mode-grid">
        {exercises.map((e, i) => {
          const ModeIcon = icons[e.format ?? "match"] ?? BookOpen;
          return (
            <article className={"cooking-mode mode-" + i} key={e.id}>
              <div className="cooking-mode-top">
                <span>
                  <ModeIcon size={22} />
                </span>
                <small>
                  {e.questionCount} {t("題", "questions")}
                </small>
              </div>
              <h4>{lang === "zh" ? e.zh : e.en}</h4>
              <p>{lang === "zh" ? e.descriptionZh : e.descriptionEn}</p>
              <div className="cooking-mode-bottom">
                <span>
                  <Star size={14} />
                  {e.todayPoints}/2 {t("今日", "today")}
                </span>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => onStart(e.id)}
                >
                  {t("開始", "Start")}
                  <ArrowRight size={16} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function QuestionVisual({
  attempt,
  question,
  lang,
  hidePicture,
}: {
  attempt: VocabularyAttempt;
  question: VocabularyQuestion;
  lang: Lang;
  hidePicture?: boolean;
}) {
  const unitId = attempt.unitId;
  const format = attempt.format;
  if (format === "listen" || format === "listen-choose") {
    return (
      <SentenceAudio
        folder={audioFolder(unitId)}
        index={question.audioIndex}
        lang={lang}
      />
    );
  }
  if (hidePicture) return null;
  if (unitId === "animal-world")
    return <AnimalPhoto index={question.photo} label={question.answerText} />;
  if (
    question.calendar &&
    (format.startsWith("calendar") || unitId === "prepositions")
  ) {
    return <MonthCalendar calendar={question.calendar} lang={lang} />;
  }
  if (unitId === "ordinal-numbers" || question.numeral) {
    return <NumeralTile value={question.numeral || ""} />;
  }
  if (unitId === "school-events") {
    return <EventPhoto index={question.photo} label={question.answerText} />;
  }
  return <CookingPhoto index={question.photo} lang={lang} />;
}

function PromptBlanks({
  prompt,
  values,
}: {
  prompt: string;
  values: string[];
}) {
  const parts = prompt.split("_____");
  return (
    <p className="prep-sentence">
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <span className={"prep-blank" + (values[i] ? " filled" : "")}>
              {values[i] || "_____"}
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

function scoreRuleText(total: number, lang: Lang) {
  const pass = Math.ceil((60 * total) / 100);
  if (lang === "zh") {
    return `${total} 題中答對 0–${pass - 1} 題：0 分 · ${pass}–${total - 1} 題：1 分 · ${total} 題全對：2 分。同一練習每日最多 2 分，重做只補進步差額；全部自學練習共用每日 10 分上限。`;
  }
  return `0–${pass - 1} of ${total} correct: 0 points · ${pass}–${total - 1}: 1 point · all ${total}: 2 points. Each exercise earns up to 2 daily; retries only top up improvement. All self-study exercises share the daily 10-point cap.`;
}

export default function VocabularyPractice({
  initialAttempt,
  lang,
  busy,
  dailyPoints,
  action,
  onBack,
}: {
  initialAttempt: VocabularyAttempt;
  lang: Lang;
  busy: boolean;
  dailyPoints: number;
  action: (body: Record<string, unknown>) => Promise<StudyResponse | null>;
  onBack: () => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [draft] = useState(() =>
    readDraft(
      initialAttempt.id,
      initialAttempt.questions.map(() => ""),
    ),
  );
  const [attempt, setAttempt] = useState(initialAttempt),
    [answers, setAnswers] = useState(draft.answers),
    [index, setIndex] = useState(draft.index),
    [selected, setSelected] = useState(""),
    [result, setResult] = useState<VocabularyResult | null>(null),
    [loading, setLoading] = useState(false),
    [notice, setNotice] = useState("");
  useSaveDraft(attempt.id, index, answers, !!result);
  const pending = useRef(false),
    submission = useRef<Record<string, unknown> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [initialAttempt.id]);
  const locked = busy || loading,
    frozen = locked || !!submission.current,
    matching = attempt.format === "match",
    listening =
      attempt.format === "listen" || attempt.format === "listen-choose",
    choosing =
      attempt.format === "listen-choose" ||
      attempt.format === "calendar-choose" ||
      attempt.format === "prepositions",
    prepositions = attempt.format === "prepositions",
    answered = answers.filter((v) => v.trim()).length;
  const current = attempt.questions[index];
  const total = attempt.questions.length;
  const unit = UNIT_META[attempt.unitId ?? ""] ?? UNIT_META["bk5a-ch5"];
  const focus = () =>
    requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: "center" });
      heading.current?.focus({ preventScroll: true });
    });
  function change(i: number, value: string) {
    if (frozen) return;
    setAnswers((prev) => prev.map((v, j) => (j === i ? value : v)));
    setNotice("");
  }
  function match(i: number) {
    if (frozen) return;
    if (!selected) {
      setNotice(
        t(
          "請先選擇一個答案，再點配對目標。",
          "Choose a word first, then tap a picture or number.",
        ),
      );
      return;
    }
    setAnswers((prev) =>
      prev.map((v, j) => (j === i ? selected : v === selected ? "" : v)),
    );
    setSelected("");
  }
  function prepositionValues(answer: string, blanks: number) {
    const parts = answer.trim() ? answer.split(" ") : [];
    return Array.from({ length: blanks }, (_, i) => parts[i] || "");
  }

  function pickPreposition(blankIndex: number, word: string) {
    if (frozen) return;
    const blanks = current.blanks ?? 1;
    const next = prepositionValues(answers[index], blanks);
    next[blankIndex] = word;
    change(index, next.every(Boolean) ? next.join(" ") : next.join(" "));
  }

  // Fix answered count for prepositions: require all blanks
  const fullyAnswered = answers.filter((v, i) => {
    const needed = attempt.questions[i].blanks ?? 1;
    const parts = v.trim().split(/\s+/).filter(Boolean);
    return needed > 1 ? parts.length === needed : v.trim().length > 0;
  }).length;

  async function submit() {
    if (pending.current || fullyAnswered !== attempt.questions.length) return;
    pending.current = true;
    setLoading(true);
    setNotice("");
    submission.current ??= {
      action: "study_submit",
      attemptId: attempt.id,
      answers: answers.map((text) => ({ text: text.trim() })),
    };
    try {
      const r = await action(submission.current);
      if (
        r?.studyResult &&
        (r.studyResult.family === "vocabulary" ||
          ("format" in r.studyResult &&
            r.studyResult.format === "prepositions"))
      ) {
        setResult(r.studyResult as VocabularyResult);
        submission.current = null;
        focus();
      } else
        setNotice(
          t(
            "未收到結果，請再次取得結果。這不會重複加分。",
            "No result yet. Retrieve it again; points will not be added twice.",
          ),
        );
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }
  async function retry() {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      const r = await action({
        action: "study_start",
        exerciseId: attempt.exerciseId,
      });
      if (
        r?.studyAttempt &&
        (r.studyAttempt.family === "vocabulary" ||
          ("format" in r.studyAttempt &&
            r.studyAttempt.format === "prepositions"))
      ) {
        const next = r.studyAttempt as VocabularyAttempt;
        setAttempt(next);
        setAnswers(next.questions.map(() => ""));
        setIndex(0);
        setSelected("");
        setResult(null);
        setNotice("");
        submission.current = null;
        focus();
      }
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }
  const rules = <p className="cooking-rules">{scoreRuleText(total, lang)}</p>;
  const choiceBank =
    current.options && current.options.length
      ? current.options
      : (attempt.wordBank ?? []);

  function headingForFormat() {
    if (prepositions)
      return t("選出正確的介詞。", "Choose the correct preposition.");
    if (attempt.format === "listen-choose")
      return t("聽到哪個詞？請選出來。", "Which word did you hear? Choose it.");
    if (attempt.format === "calendar-choose")
      return t(
        "看日曆，選出正確的序數詞。",
        "Read the calendar and choose the ordinal number.",
      );
    if (attempt.format === "calendar-spell")
      return t(
        "看日曆，拼出正確的序數詞。",
        "Read the calendar and spell the ordinal number.",
      );
    if (attempt.format === "clues")
      return t(
        "讀提示，拼出校園活動名稱。",
        "Read the clue and spell the school event.",
      );
    if (listening)
      return attempt.unitId === "animal-world"
        ? t("聽句子，拼出動物名稱。", "Listen and spell the animal name.")
        : t("聽到哪個 cooking verb？", "Which cooking verb did you hear?");
    if (attempt.format === "spell")
      return t("看圖，拼出單字。", "Look and spell the word.");
    return t("讀句子，填入單字。", "Read and complete the sentence.");
  }

  return (
    <section className="cooking-practice">
      <div className="cooking-practice-heading">
        <button
          className="study-back"
          disabled={locked || !!submission.current}
          onClick={onBack}
        >
          <ArrowLeft size={16} />
          {t("返回練習小徑", "Back to exercises")}
        </button>
        <span className="study-badge">
          {attempt.level} · {attempt.unit}
        </span>
      </div>
      <div className="cooking-practice-title">
        <div>
          <span className="study-eyebrow">{unit.eyebrow}</span>
          <h2 ref={heading} tabIndex={-1}>
            {lang === "zh" ? attempt.zh : attempt.en}
          </h2>
        </div>
        <span className="cooking-daily">
          <Star size={17} />
          {dailyPoints}/10 {t("今日", "today")}
        </span>
      </div>
      {result ? (
        <>
          <div className="panel cooking-result" role="status">
            <span>✦</span>
            <div>
              <h3>
                {result.correct === result.total
                  ? t("全對！做得非常好。", "Perfect! Well done.")
                  : result.percent >= 60
                    ? t(
                        "合格了，繼續向滿分前進！",
                        "Passed! Keep growing towards full marks.",
                      )
                    : t(
                        "每次練習，都是進步的開始。",
                        "Every try is a step forward.",
                      )}
              </h3>
              <p>
                {result.correct}/{result.total} · {result.percent}%
              </p>
            </div>
            <strong>
              +{result.awardedPoints}
              <small>{t("本次積分", "points earned")}</small>
            </strong>
          </div>
          <p className="study-result-note">
            {result.targetPoints === 0
              ? t(
                  "未達 60%，本次不加分。看看解說，再挑戰一次。",
                  "Below 60%, so no points this time. Review the feedback and try again.",
                )
              : result.awardedPoints < result.targetPoints
                ? t(
                    "已按今日進步差額及每日剩餘額度計分。",
                    "Points reflect today’s improvement and remaining daily allowance.",
                  )
                : t(
                    "積分已儲存，亦可在積分紀錄查看。",
                    "Points are saved in your account and points history.",
                  )}
          </p>
          <div className="cooking-review">
            {result.questions.map((q, i) => {
              const right = answersMatch(
                result.answers[i].text,
                q.answerText,
                q.acceptedAnswers,
              );
              return (
                <article
                  className={
                    "panel cooking-review-card " +
                    (right ? "correct" : "incorrect")
                  }
                  key={i}
                >
                  <QuestionVisual
                    attempt={attempt}
                    question={q}
                    lang={lang}
                    hidePicture={false}
                  />
                  <div>
                    <small>
                      {i + 1}.{" "}
                      {right
                        ? t("答對", "Correct")
                        : t("再試一次", "Try again")}
                    </small>
                    <h4>{q.answerText}</h4>
                    <p>
                      {t("你的答案：", "Your answer: ")}
                      <strong>{result.answers[i].text}</strong>
                    </p>
                    {q.transcript && (
                      <p className="cooking-transcript">{q.transcript}</p>
                    )}
                    {q.prompt && (
                      <p>
                        {q.prompt.includes("_____")
                          ? q.prompt
                              .split("_____")
                              .reduce((acc, part, n, arr) => {
                                const bits = (q.answerText ?? "").split(" ");
                                return (
                                  acc +
                                  part +
                                  (n < arr.length - 1
                                    ? (q.blanks ?? 1) > 1
                                      ? (bits[n] ?? "")
                                      : (q.answerText ?? "")
                                    : "")
                                );
                              }, "")
                          : q.prompt}
                      </p>
                    )}
                    <p>{lang === "zh" ? q.explanationZh : q.explanationEn}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <button
            className="button primary"
            disabled={locked}
            onClick={() => void retry()}
          >
            <RotateCcw size={17} />
            {t("再練習一次", "Practise again")}
          </button>
          {rules}
        </>
      ) : (
        <>
          <div className="cooking-progress" role="status">
            {t(
              `已完成 ${fullyAnswered} / ${total} 題`,
              `${fullyAnswered} / ${total} completed`,
            )}
          </div>
          {matching ? (
            <>
              <p className="cooking-instruction">
                {t(
                  "先點一個答案，再點圖片或數字配對。可重新選擇；同一答案只會用一次。",
                  "Choose a word, then tap its picture or number. Change a match at any time; each word is used once.",
                )}
              </p>
              <div
                className="cooking-word-bank"
                role="group"
                aria-label={t("配對答案", "Words to match")}
              >
                {attempt.wordBank?.map((w) => (
                  <button
                    disabled={frozen}
                    aria-pressed={selected === w}
                    className={
                      (selected === w ? "selected " : "") +
                      (answers.includes(w) ? "used" : "")
                    }
                    key={w}
                    onClick={() => setSelected(w)}
                  >
                    {answers.includes(w) && <Check size={14} />} {w}
                  </button>
                ))}
              </div>
              <p className="cooking-match-selection" aria-live="polite">
                {selected
                  ? t(
                      `已選「${selected}」，請點配對目標。`,
                      `Selected “${selected}”. Tap a picture or number.`,
                    )
                  : t(
                      "選擇上方答案，開始配對。",
                      "Choose a word above to begin.",
                    )}
              </p>
              <div className="cooking-match-grid">
                {attempt.questions.map((q, i) => (
                  <button
                    key={i}
                    className={
                      "cooking-match-card " + (answers[i] ? "matched" : "")
                    }
                    disabled={frozen}
                    onClick={() => match(i)}
                    aria-label={t(
                      `第 ${i + 1} 項，${answers[i] || "未配對"}`,
                      `Item ${i + 1}, ${answers[i] || "not matched"}`,
                    )}
                  >
                    <QuestionVisual
                      attempt={attempt}
                      question={q}
                      lang={lang}
                    />
                    <span>
                      <small>{String(i + 1).padStart(2, "0")}</small>
                      <strong>
                        {answers[i] || t("配對到這裡", "Match here")}
                      </strong>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div
                className="study-question-dots"
                role="group"
                aria-label={t("跳到題目", "Go to question")}
              >
                {attempt.questions.map((_, i) => (
                  <button
                    key={i}
                    disabled={locked}
                    aria-label={t(`第 ${i + 1} 題`, `Question ${i + 1}`)}
                    aria-current={i === index ? "step" : undefined}
                    className={
                      (i === index ? "current " : "") +
                      (i < answers.length &&
                      (attempt.questions[i].blanks ?? 1) > 1
                        ? answers[i].trim().split(/\s+/).filter(Boolean)
                            .length === (attempt.questions[i].blanks ?? 1)
                          ? "done"
                          : ""
                        : answers[i].trim()
                          ? "done"
                          : "")
                    }
                    onClick={() => setIndex(i)}
                  >
                    {answers[i].trim() ? <Check size={15} /> : i + 1}
                  </button>
                ))}
              </div>
              <div className="panel cooking-question">
                <div className="cooking-question-media">
                  {attempt.format !== "clues" && (
                    <QuestionVisual
                      attempt={attempt}
                      question={current}
                      lang={lang}
                    />
                  )}
                </div>
                <div className="cooking-question-answer">
                  <small>
                    {t(`第 ${index + 1} 題`, `Question ${index + 1}`)} / {total}
                  </small>
                  <h3>{headingForFormat()}</h3>
                  {current.prompt && prepositions ? (
                    <PromptBlanks
                      prompt={current.prompt}
                      values={prepositionValues(
                        answers[index],
                        current.blanks ?? 1,
                      )}
                    />
                  ) : current.prompt ? (
                    <p className="cooking-cloze-sentence">{current.prompt}</p>
                  ) : null}
                  {prepositions ? (
                    <>
                      {prepositionValues(
                        answers[index],
                        current.blanks ?? 1,
                      ).map((value, blankIndex) => (
                        <div key={blankIndex}>
                          {(current.blanks ?? 1) > 1 && (
                            <p className="prep-blank-label">
                              {t(
                                `第 ${blankIndex + 1} 個空格`,
                                `Blank ${blankIndex + 1}`,
                              )}
                            </p>
                          )}
                          <div className="prep-options" role="group">
                            {(
                              current.options ?? ["on", "from", "to", "of"]
                            ).map((w) => (
                              <button
                                key={w}
                                type="button"
                                disabled={frozen}
                                className={value === w ? "selected" : ""}
                                onClick={() => pickPreposition(blankIndex, w)}
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  ) : choosing ? (
                    <div className="choice-grid" role="group">
                      {choiceBank.map((w) => (
                        <button
                          key={w}
                          type="button"
                          disabled={frozen}
                          className={answers[index] === w ? "selected" : ""}
                          onClick={() => change(index, w)}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <>
                      <label htmlFor="cooking-answer">
                        {attempt.unitId === "animal-world"
                          ? t("輸入動物名稱", "Type the animal name")
                          : attempt.unitId === "school-events"
                            ? t("輸入校園活動名稱", "Type the school event")
                            : attempt.unitId === "ordinal-numbers"
                              ? t("輸入英文序數詞", "Type the ordinal number")
                              : t("輸入 cooking verb", "Type the cooking verb")}
                      </label>
                      <input
                        id="cooking-answer"
                        value={answers[index]}
                        disabled={frozen}
                        onChange={(e) => change(index, e.target.value)}
                        maxLength={80}
                        spellCheck={false}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        placeholder={
                          attempt.format === "spell" ||
                          attempt.format === "calendar-spell" ||
                          attempt.format === "clues"
                            ? "_ ".repeat(current.hintLength).trim()
                            : t("在這裡輸入", "Type here")
                        }
                        aria-describedby="cooking-answer-hint"
                      />
                      <p id="cooking-answer-hint">
                        {attempt.format === "spell" ||
                        attempt.format === "calendar-spell" ||
                        attempt.format === "clues"
                          ? t(
                              `${current.hintLength} 個字母或符號，大小寫皆可。`,
                              `${current.hintLength} letters or marks. Upper or lower case is fine.`,
                            )
                          : t(
                              "大小寫皆可。交卷後查看解說。",
                              "Upper or lower case is fine. Feedback appears after submission.",
                            )}
                      </p>
                      {attempt.format === "cloze" && (
                        <div
                          className="cooking-word-bank compact"
                          role="group"
                          aria-label={t("單字提示", "Word hints")}
                        >
                          {attempt.wordBank?.map((w) => (
                            <button
                              key={w}
                              disabled={frozen}
                              onClick={() => change(index, w)}
                            >
                              {w}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
          <div className="cooking-actions">
            {!matching && (
              <button
                className="button secondary"
                disabled={locked || index === 0}
                onClick={() => setIndex((i) => i - 1)}
              >
                <ArrowLeft size={16} />
                {t("上一題", "Previous")}
              </button>
            )}
            {!matching && index < attempt.questions.length - 1 ? (
              <button
                className="button primary"
                disabled={locked}
                onClick={() => setIndex((i) => i + 1)}
              >
                {t("下一題", "Next")}
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="button primary"
                disabled={locked || fullyAnswered !== attempt.questions.length}
                onClick={() => void submit()}
              >
                {loading
                  ? t("正在核算…", "Checking…")
                  : submission.current
                    ? t("再次取得結果", "Retrieve result again")
                    : t("交卷並查看結果", "Submit & see results")}
              </button>
            )}
          </div>
          {fullyAnswered !== attempt.questions.length && (
            <p className="study-form-note">
              {t(
                `請完成全部 ${total} 題後交卷。`,
                `Complete all ${total} questions before submitting.`,
              )}
            </p>
          )}
          {notice && (
            <p role="alert" className="study-form-note">
              {notice}
            </p>
          )}
          {rules}
        </>
      )}
    </section>
  );
}
