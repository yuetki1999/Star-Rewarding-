import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  allowsRestaurant,
  restaurantId,
  competitionId,
} from "./student-events";
const Restaurant = lazy(() => import("./restaurant"));
import type { Mission } from "./learning-context";
import { DailyPanel } from "./daily-learning";
import { readDraft, useSaveDraft } from "./study-draft";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChefHat,
  Circle,
  Clock,
  Flower2,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import "./self-study.css";
import AnimalCatch, { type AnimalAttempt } from "./animal-catch";
import VerbMatch, { type VerbSummary } from "./verb-match";
import ShouldPractice, {
  ShouldUnit,
  type ShouldAttempt,
  type ShouldResult,
} from "./healthy-grammar";
import HealthyPractice, {
  HealthyUnit,
  type HealthyAttempt,
  type HealthyState,
} from "./healthy-eating";
import GrammarPractice, {
  GrammarUnit,
  type GrammarAttempt,
  type GrammarResult,
} from "./grammar-practice";
import VocabularyPractice, {
  VocabularyUnit,
  type VocabularyAttempt,
  type VocabularyResult,
} from "./vocabulary-practice";

type Exercise = {
  daily?: Mission;
  id: string;
  zh: string;
  en: string;
  kind: string;
  family?: string;
  format?: string;
  unit?: string;
  unitId?: string;
  level: string;
  descriptionZh: string;
  descriptionEn: string;
  questionCount: number;
  todayPoints: number;
  todayBest: number | null;
};
type Question = {
  parts: string[];
  options: string[];
  answer?: number;
  indicator?: number;
  explanationZh?: string;
  explanationEn?: string;
};
type Choice = { option: number | null; indicator: number | null };
type Attempt = {
  family?: "tense";
  id: string;
  exerciseId: string;
  zh: string;
  en: string;
  questions: Question[];
  level: string;
};
type Result = Attempt & {
  answers: { option: number; indicator: number }[];
  correct: number;
  total: number;
  percent: number;
  targetPoints: number;
  awardedPoints: number;
  learningDay: string;
  submittedAt: string;
};
export type StudySummary = {
  mistakes?: {
    due: number;
    new: number;
    active: number;
    graduated: number;
    revision: number;
  };
  resumeId?: string | null;
  verbMatch?: VerbSummary | null;
  allowedLevels?: string[];
  day: string;
  nextResetAt: string;
  dailyLimit: number;
  dailyPoints: number;
  exercises: Exercise[];
  recent: {
    id: string;
    exerciseId: string;
    zh: string;
    en: string;
    level: string;
    correct: number;
    total: number;
    awardedPoints: number;
    submittedAt: string;
  }[];
};
export type StudyResponse = {
  studyAttempt?: Attempt | VocabularyAttempt | GrammarAttempt | ShouldAttempt;
  studyResult?: Result | VocabularyResult | GrammarResult | ShouldResult;
  healthyState?: HealthyState;
  studySpeech?: { correct: boolean; heard: string };
};
type Props = {
  studentId: string;
  initialExercise?: string;
  onLaunched?: () => void;
  summary: StudySummary;
  lang: "zh" | "en";
  busy: boolean;
  action: (body: Record<string, unknown>) => Promise<StudyResponse | null>;
};

export default function SelfStudy({
  studentId,
  summary,
  lang,
  busy,
  action,
  initialExercise,
  onLaunched,
}: Props) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [vocabulary, setVocabulary] = useState<VocabularyAttempt | null>(null);
  const [healthy, setHealthy] = useState<HealthyAttempt | null>(null);
  const [animal, setAnimal] = useState<AnimalAttempt | null>(null);
  const [shouldPractice, setShouldPractice] = useState<ShouldAttempt | null>(
    null,
  );
  const [grammar, setGrammar] = useState<GrammarAttempt | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Choice[]>([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  useSaveDraft(attempt?.id ?? result?.id, index, answers, !!result);
  const [level, setLevel] = useState("P3");
  const [notice, setNotice] = useState("");
  const [verbMatch, setVerbMatch] = useState(false);
  const [restaurant, setRestaurant] = useState(false);
  const hasRestaurant = allowsRestaurant(summary);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  // A retry after a lost response must send exactly the same answers.
  const submission = useRef<{
    action: string;
    attemptId: string;
    answers: Choice[];
  } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const locked = busy || submitting;
  const remaining = Math.max(0, summary.dailyLimit - summary.dailyPoints);
  const levels = [...new Set(summary.exercises.map((e) => e.level))].sort();
  const selectedLevel = levels.includes(level) ? level : levels[0];
  const activeLevel = attempt?.level ?? result?.level ?? selectedLevel;
  const [mode, setMode] = useState<"chapter" | "skill">("chapter");
  const [category, setCategory] = useState("");
  const catalogue = summary.exercises.filter(
    (e) =>
      !e.daily &&
      e.level === selectedLevel &&
      (!["school-events", "ordinal-numbers", "prepositions"].includes(
        e.unitId ?? "",
      ) ||
        e.level === "P3"),
  );
  const chapters: Record<string, string> = {
    tenses: t("時態", "Tenses"),
    "animal-world": t("第 6 課 · 動物世界", "Ch.6 · Animals"),
    "ordinal-numbers": t("序數和日曆", "Dates"),
    "school-events": t("校園活動", "School events"),
    prepositions: t("介詞", "Prepositions"),
    "bk5a-ch5": t("第 5 課 · 烹飪", "Ch.5 · Cooking"),
    "healthy-eating": t("第 6 課 · 健康飲食", "Ch.6 · Healthy eating"),
  };
  const skills: Record<string, string> = {
    grammar: t("文法", "Grammar"),
    vocabulary: t("詞彙", "Vocabulary"),
    listening: t("聆聽", "Listening"),
    spelling: t("拼寫", "Spelling"),
    speaking: t("朗讀", "Speaking"),
    games: t("遊戲", "Games"),
  };
  const matches = (e: Exercise, k: string) => {
    if (mode === "chapter")
      return (
        (e.unitId === "healthy-grammar"
          ? "healthy-eating"
          : (e.unitId ?? (e.family ? "bk5a-ch5" : "tenses"))) === k
      );
    if (k === "grammar") return !e.family || e.family === "grammar";
    if (k === "vocabulary") return e.family === "vocabulary";
    if (k === "listening") return e.format?.startsWith("listen");
    if (k === "spelling")
      return ["spell", "calendar-spell", "listen"].includes(e.format ?? "");
    return e.format === (k === "speaking" ? "speak" : "catch");
  };
  const groups = Object.entries(mode === "chapter" ? chapters : skills).filter(
    ([k]) => catalogue.some((e) => matches(e, k)),
  );
  const group = groups.some(([k]) => k === category)
    ? category
    : groups[0]?.[0];
  const visibleExercises = catalogue.filter((e) => matches(e, group));
  function openRestaurant() {
    setLevel("P5");
    setRestaurant(true);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (initialExercise === restaurantId && hasRestaurant) {
      onLaunched?.();
      openRestaurant();
      return;
    }
    if (initialExercise === competitionId && summary.verbMatch) {
      onLaunched?.();
      setVerbMatch(true);
      return;
    }
    if (
      initialExercise &&
      summary.exercises.some((e) => !e.daily && e.id === initialExercise)
    ) {
      onLaunched?.();
      void start(initialExercise);
    }
  }, [initialExercise]);
  const current = attempt?.questions[index];
  const answered = answers.filter(
    (a) => a.option !== null && a.indicator !== null,
  ).length;
  const focusHeading = () =>
    requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: "center" });
      heading.current?.focus({ preventScroll: true });
    });
  async function start(exerciseId: string) {
    if (pending.current) return;
    pending.current = true;
    setSubmitting(true);
    setNotice("");
    try {
      const r = await action({ action: "study_start", exerciseId });
      if (r?.studyAttempt) {
        const a = r.studyAttempt;
        setLevel(a.level);
        if (
          a.family === "grammar" &&
          "unitId" in a &&
          a.unitId === "healthy-grammar"
        ) {
          setShouldPractice(a as ShouldAttempt);
          setAttempt(null);
          setResult(null);
          return;
        }
        if (
          a.family === "grammar" &&
          "format" in a &&
          a.format === "prepositions"
        ) {
          setVocabulary(a as unknown as VocabularyAttempt);
          setAttempt(null);
          setResult(null);
          return;
        }
        if (a.family === "grammar") {
          setGrammar(a as GrammarAttempt);
          setAttempt(null);
          setResult(null);
          return;
        }
        if (a.family === "vocabulary") {
          if (a.unitId === "animal-world" && a.format === "catch") {
            setAnimal(a as AnimalAttempt);
            setAttempt(null);
            setResult(null);
            return;
          }
          if (a.unitId === "healthy-eating") {
            setHealthy(a as HealthyAttempt);
            setAttempt(null);
            setResult(null);
            return;
          }
          setVocabulary(a as VocabularyAttempt);
          setAttempt(null);
          setResult(null);
          return;
        }
        setAttempt(a as Attempt);
        const draft = readDraft<Choice>(
          a.id,
          a.questions.map(() => ({ option: null, indicator: null })),
        );
        setAnswers(draft.answers);
        setIndex(draft.index);
        setResult(null);
        submission.current = null;
        focusHeading();
      }
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  async function submit() {
    if (!attempt || pending.current || answered !== attempt.questions.length)
      return;
    pending.current = true;
    setSubmitting(true);
    setNotice("");
    submission.current ??= {
      action: "study_submit",
      attemptId: attempt.id,
      answers: answers.map((a) => ({ ...a })),
    };
    try {
      const r = await action(submission.current);
      if (
        r?.studyResult &&
        r.studyResult.family !== "vocabulary" &&
        r.studyResult.family !== "grammar"
      ) {
        setResult(r.studyResult as Result);
        setAttempt(null);
        submission.current = null;
        focusHeading();
      } else
        setNotice(
          t(
            "如未收到結果，請按「再次取得結果」。這不會重複加分。",
            "If no result arrives, select ‘Retrieve result again’. This will not add points twice.",
          ),
        );
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  function choose(field: keyof Choice, value: number) {
    if (locked || submission.current) return;
    setAnswers((prev) =>
      prev.map((a, i) => (i === index ? { ...a, [field]: value } : a)),
    );
    setNotice("");
  }
  function back() {
    setAttempt(null);
    setResult(null);
    setNotice("");
    submission.current = null;
    focusHeading();
  }
  const rewardRules = (
    <p className="study-rules">
      {t(
        "時態練習：每題的動詞和時間提示詞均答對才計分。0–2 題正確：0 分 · 3–4 題：1 分 · 5 題全對：2 分。",
        "Tense exercises: a question counts when both the verb and time indicator are correct. 0–2 correct: 0 points · 3–4: 1 point · all 5: 2 points.",
      )}
    </p>
  );
  if (restaurant && hasRestaurant)
    return (
      <Suspense fallback={<p>{t("餐廳準備中…", "Opening the restaurant…")}</p>}>
        <Restaurant
          lang={lang}
          studentId={studentId}
          onBack={() => {
            setRestaurant(false);
            window.scrollTo(0, 0);
          }}
        />
      </Suspense>
    );
  if (verbMatch && summary.verbMatch)
    return (
      <VerbMatch
        initialSummary={summary.verbMatch}
        lang={lang}
        onBack={() => {
          setVerbMatch(false);
          focusHeading();
        }}
        onRefresh={() => {
          void action({ action: "read" });
        }}
      />
    );
  if (animal)
    return (
      <AnimalCatch
        key={animal.id}
        initialAttempt={animal}
        lang={lang}
        busy={busy}
        dailyPoints={summary.dailyPoints}
        action={action}
        onBack={() => {
          setAnimal(null);
          focusHeading();
        }}
        onRetry={(id) => void start(id)}
      />
    );
  if (shouldPractice)
    return (
      <ShouldPractice
        key={shouldPractice.id}
        initialAttempt={shouldPractice}
        lang={lang}
        busy={busy}
        action={action}
        onBack={() => {
          setShouldPractice(null);
          focusHeading();
        }}
        onRetry={(id) => void start(id)}
      />
    );
  if (grammar)
    return (
      <GrammarPractice
        key={grammar.id}
        initialAttempt={grammar}
        lang={lang}
        busy={busy}
        action={action}
        onBack={() => {
          setGrammar(null);
          focusHeading();
        }}
      />
    );
  if (healthy)
    return (
      <HealthyPractice
        key={healthy.id}
        initialAttempt={healthy}
        lang={lang}
        busy={busy}
        action={action}
        onBack={() => {
          setHealthy(null);
          focusHeading();
        }}
        onRetry={(id) => void start(id)}
      />
    );
  if (vocabulary)
    return (
      <VocabularyPractice
        key={vocabulary.id}
        initialAttempt={vocabulary}
        lang={lang}
        busy={busy}
        dailyPoints={summary.dailyPoints}
        action={action}
        onBack={() => {
          setVocabulary(null);
          focusHeading();
        }}
      />
    );
  return (
    <section className="study-space">
      <div className="study-welcome">
        <div>
          <span className="study-eyebrow">
            <Flower2 size={17} /> ENGLISH GARDEN ·{" "}
            {activeLevel ?? t("準備中", "Coming soon")}
          </span>
          <h2>
            {t(
              "每天一小步，英文更進步。",
              "A little practice. A brighter English journey.",
            )}
          </h2>
          <p>
            {t(
              "練習時態、詞彙和文法，讓英文每天進步。",
              "Explore tenses, vocabulary and grammar, a little each day.",
            )}
          </p>
        </div>
        <div className="study-daily">
          <span>
            <Star size={18} /> {t("今日自學積分", "Today's study points")}
          </span>
          <strong>
            {summary.dailyPoints}
            <small> / {summary.dailyLimit}</small>
          </strong>
          <progress
            max={summary.dailyLimit}
            value={summary.dailyPoints}
            aria-label={t("今日自學積分進度", "Today's study points progress")}
          />
          <small>
            <Clock size={13} /> {summary.day} ·{" "}
            {t("香港時間午夜重設", "Resets at midnight, Hong Kong time")}
          </small>
        </div>
      </div>
      {remaining === 0 && (
        <div className="study-limit" role="status">
          <Trophy size={21} />
          <span>
            {t(
              "今天已取得 10 分，做得好！仍可繼續練習，明天再來賺分。",
              "You earned all 10 points today. Well done! Keep practising, and earn more tomorrow.",
            )}
          </span>
        </div>
      )}

      {!attempt && !result && (
        <>
          {summary.verbMatch && (
            <article className="vm-feature-card">
              <Trophy size={28} />
              <div>
                <h3>{t("5Blue · 動詞對對碰", "5Blue · Verb Match Madness")}</h3>
                <p>
                  {t(
                    "過去式 × 過去分詞 · Level 1 起步，自動進級 · 完成 Level 2 起加分",
                    "Past tense × Past participle · Start at Level 1, advance automatically · Points from Level 2",
                  )}
                </p>
                <p>
                  {t(
                    `本週完成獎勵 ${summary.verbMatch.weeklyPoints}/5 分 · 冠軍 +40 分`,
                    `Weekly completion points ${summary.verbMatch.weeklyPoints}/5 · First prize +40`,
                  )}
                </p>
              </div>
              <button
                className="button"
                disabled={locked}
                onClick={() => {
                  setVerbMatch(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                {t("開始配對", "Let's match")}
                <ArrowRight size={17} />
              </button>
            </article>
          )}
          <div className="study-level-picker">
            {levels.length > 1 ? (
              <div
                className="study-level-buttons"
                role="group"
                aria-label={t("選擇練習級別", "Choose practice level")}
              >
                {levels.map((l) => (
                  <button
                    key={l}
                    className={selectedLevel === l ? "active" : ""}
                    aria-pressed={selectedLevel === l}
                    disabled={locked}
                    onClick={() => setLevel(l)}
                  >
                    <span>{l}</span>
                    <small>
                      {l === "P3"
                        ? t("基礎小徑", "Foundations")
                        : t("進階小徑", "Next steps")}
                    </small>
                  </button>
                ))}
              </div>
            ) : levels.length === 1 ? (
              <div className="study-level-current">
                <span>{selectedLevel}</span>
                <strong>
                  {selectedLevel === "P3"
                    ? t("基礎小徑", "Foundations")
                    : t("進階小徑", "Next steps")}
                </strong>
              </div>
            ) : null}
            <p>
              {levels.length > 1
                ? t(
                    "7A 測試班可試做兩級練習，共用每日 10 分上限。",
                    "The 7A test class can try both levels, sharing a daily limit of 10 points.",
                  )
                : levels.length === 1
                  ? t(
                      `已按你的班級開放 ${selectedLevel} 練習，每天最多加 10 分。`,
                      `${selectedLevel} practice is open for your year group. Earn up to 10 points daily.`,
                    )
                  : t(
                      "你所屬的年級暫未開放練習，請稍後再來。",
                      "Practice is not available for your year group yet. Please check back later.",
                    )}
            </p>
          </div>
          {hasRestaurant && selectedLevel === "P5" && (
            <button
              className="restaurant-entry"
              onClick={openRestaurant}
              disabled={locked}
            >
              <ChefHat size={40} />
              <span>
                <strong>My Restaurant</strong>
                <span>
                  {t(
                    "餐具英語 · 4 個情境遊戲",
                    "Tableware · 4 restaurant games",
                  )}
                </span>
              </span>
              <b>
                {t("進入餐廳", "Enter")} <ArrowRight size={17} />
              </b>
            </button>
          )}
          <DailyPanel
            level={selectedLevel}
            onExercise={(id) => void start(id)}
          />
          {levels.length > 0 && (
            <div className="study-intro">
              <div>
                <h3 ref={heading} tabIndex={-1}>
                  {t("英文練習小徑", "Choose your English practice")}
                </h3>
                <p>
                  {t(
                    `${selectedLevel} · 共 ${catalogue.length} 組練習，現顯示 ${visibleExercises.length} 組`,
                    `${selectedLevel} · Showing ${visibleExercises.length} of ${catalogue.length} exercises`,
                  )}
                </p>
              </div>
              <span className="study-badge">
                <Sparkles size={15} /> {t("每日最多 +10", "Up to +10 daily")}
              </span>
            </div>
          )}
          <div className="garden-filters">
            <div className="learn-options">
              {(["chapter", "skill"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => {
                    setMode(k);
                    setCategory("");
                  }}
                >
                  {k === "chapter"
                    ? t("按章節", "By chapter")
                    : t("按學習能力", "By skill")}
                </button>
              ))}
            </div>
            <div className="learn-options">
              {groups.map(([k, label]) => (
                <button
                  key={k}
                  aria-pressed={group === k}
                  onClick={() => setCategory(k)}
                >
                  {label} · {catalogue.filter((e) => matches(e, k)).length}
                </button>
              ))}
            </div>
          </div>
          <div className="study-grid">
            {visibleExercises
              .filter((e) => !e.family || e.family === "tense")
              .map((e, i) => (
                <article key={e.id} className={"study-card trail-" + i}>
                  <div className="study-card-top">
                    <span className="study-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="study-badge">
                      {e.level} · {e.questionCount} {t("題", "questions")}
                    </span>
                  </div>
                  <h3>{lang === "zh" ? e.zh : e.en}</h3>
                  <span className="study-card-english">
                    {lang === "zh" ? e.en : "TENSE + TIME INDICATOR"}
                  </span>
                  <p>{lang === "zh" ? e.descriptionZh : e.descriptionEn}</p>
                  <div className="study-card-status">
                    <span>
                      {e.todayBest === null
                        ? t("準備好來挑戰嗎？", "Ready to give it a try?")
                        : t(
                            `今日最佳 ${e.todayBest}%`,
                            `Today's best ${e.todayBest}%`,
                          )}
                    </span>
                    <strong>
                      <Star size={14} /> {e.todayPoints}/2
                    </strong>
                  </div>
                  <button
                    className="button study-start"
                    disabled={locked}
                    onClick={() => void start(e.id)}
                  >
                    {e.todayBest === null
                      ? t("開始練習", "Start practice")
                      : t("再練習一次", "Practise again")}
                    <ArrowRight size={17} />
                  </button>
                </article>
              ))}
          </div>
          <VocabularyUnit
            exercises={visibleExercises.filter(
              (e) =>
                e.family === "vocabulary" &&
                (e.unitId === "bk5a-ch5" ||
                  (!e.unitId && e.unit === "BK 5A · Ch.5")),
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <VocabularyUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "animal-world",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <VocabularyUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "school-events",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <VocabularyUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "ordinal-numbers",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <VocabularyUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "prepositions" || e.format === "prepositions",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <HealthyUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "healthy-eating",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <ShouldUnit
            exercises={visibleExercises.filter(
              (e) => e.unitId === "healthy-grammar",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <GrammarUnit
            exercises={visibleExercises.filter(
              (e) =>
                e.family === "grammar" &&
                e.format !== "prepositions" &&
                e.unitId !== "healthy-grammar",
            )}
            lang={lang}
            busy={locked}
            onStart={(id) => void start(id)}
          />
          <div className="panel study-how">
            <BookOpen />
            <div>
              <h3>
                {t(
                  "用練習，累積每一點進步",
                  "Let each little improvement count",
                )}
              </h3>
              {rewardRules}
              <p>
                {t(
                  selectedLevel === "P3"
                    ? "校園活動每組 8 題：5–7 題正確得 1 分，全對得 2 分，少於 5 題得 0 分。序數／日曆及日期介詞每組 10 題：6–9 題得 1 分，全對得 2 分，少於 6 題得 0 分。"
                    : "烹飪詞彙、Healthy Eating 及 BK5A 文法每組 10 題：6–9 題正確得 1 分，全對得 2 分，少於 6 題得 0 分。",
                  selectedLevel === "P3"
                    ? "School Events: 8 questions, 5–7 correct earns 1 point, all 8 earn 2, fewer than 5 earn 0. Ordinals/calendars and prepositions: 10 questions, 6–9 earn 1, all 10 earn 2, fewer than 6 earn 0."
                    : "Cooking vocabulary, Healthy Eating and BK5A grammar: 10 questions, 6–9 correct earns 1 point, all 10 earn 2, fewer than 6 earn 0.",
                )}
              </p>
              <p>
                {t(
                  "同一練習每日最多 2 分；重做只補進步差額。一般練習每日最多 10 分，達上限仍可練習。",
                  "Each regular exercise can earn up to 2 points a day. Retries earn only the improvement difference. Regular exercises share a daily limit of 10 points; practice stays open.",
                )}
              </p>
            </div>
          </div>
          {summary.recent.length > 0 && (
            <section className="panel study-recent">
              <h3>{t("我的最近練習", "My recent practice")}</h3>
              <div>
                {summary.recent.map((a) => (
                  <div className="study-recent-row" key={a.id}>
                    <span className="study-history-icon">
                      <CheckCircle2 size={19} />
                    </span>
                    <span>
                      <strong>
                        {a.level} · {lang === "zh" ? a.zh : a.en}
                      </strong>
                      <small>
                        {new Intl.DateTimeFormat(
                          lang === "zh" ? "zh-HK" : "en-GB",
                          {
                            timeZone: "Asia/Hong_Kong",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        ).format(new Date(a.submittedAt))}
                      </small>
                    </span>
                    <span>
                      {a.correct}/{a.total}
                    </span>
                    <strong className="study-earned">+{a.awardedPoints}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {attempt && current && (
        <section className="panel study-quiz">
          <div className="study-quiz-top">
            <button
              className="study-back"
              disabled={locked || Boolean(submission.current)}
              onClick={back}
            >
              <ArrowLeft size={16} />
              {t("返回練習小徑", "Back to exercises")}
            </button>
            <span className="study-badge">
              {attempt.level} · {lang === "zh" ? attempt.zh : attempt.en}
            </span>
          </div>
          <div className="study-question-heading">
            <h3 ref={heading} tabIndex={-1}>
              {t(`第 ${index + 1} 題`, `Question ${index + 1}`)}
              <span> / {attempt.questions.length}</span>
            </h3>
            <span>{t(`已完成 ${answered} 題`, `${answered} completed`)}</span>
          </div>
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
                  (answers[i].option !== null && answers[i].indicator !== null
                    ? "done"
                    : "")
                }
                onClick={() => setIndex(i)}
              >
                {answers[i].option !== null && answers[i].indicator !== null ? (
                  <Check size={17} />
                ) : (
                  i + 1
                )}
              </button>
            ))}
          </div>
          <p className="study-instruction">
            <Circle size={18} />
            {t(
              "1. 點選並圈出句中的時間提示詞",
              "1. Tap to circle the time indicator",
            )}
          </p>
          <div
            className="study-sentence"
            role="group"
            aria-label={t("圈出時間提示詞", "Circle the time indicator")}
          >
            {current.parts.map((part, i) =>
              part === "_____" ? (
                <span key={i} className="study-blank">
                  {answers[index].option === null
                    ? "_____"
                    : current.options[answers[index].option!]}
                </span>
              ) : (
                <button
                  key={i}
                  aria-pressed={answers[index].indicator === i}
                  disabled={locked || Boolean(submission.current)}
                  className={
                    "study-token " +
                    (answers[index].indicator === i ? "circled" : "")
                  }
                  onClick={() => choose("indicator", i)}
                >
                  {part}
                </button>
              ),
            )}
          </div>
          <fieldset
            className="study-options"
            disabled={locked || Boolean(submission.current)}
          >
            <legend>
              {t("2. 選擇正確的動詞形式", "2. Choose the correct verb form")}
            </legend>
            {current.options.map((option, i) => (
              <label
                key={i}
                className={answers[index].option === i ? "selected" : ""}
              >
                <input
                  type="radio"
                  name={attempt.id + "-" + index}
                  checked={answers[index].option === i}
                  onChange={() => choose("option", i)}
                />
                <span className="study-option-letter">
                  {String.fromCharCode(65 + i)}
                </span>
                <span>{option}</span>
                {answers[index].option === i && <CheckCircle2 size={18} />}
              </label>
            ))}
          </fieldset>
          <div className="study-answer-state" aria-live="polite">
            {answers[index].indicator === null
              ? t("尚未圈選時間提示詞", "Circle a time indicator")
              : t("已圈選時間提示詞", "Time indicator selected")}{" "}
            ·{" "}
            {answers[index].option === null
              ? t("尚未選擇動詞", "Choose a verb")
              : t("已選擇動詞", "Verb selected")}
          </div>
          <div className="study-quiz-footer">
            <button
              className="button secondary"
              disabled={locked || index === 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ArrowLeft size={16} />
              {t("上一題", "Previous")}
            </button>
            {index < attempt.questions.length - 1 ? (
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
                disabled={locked || answered !== attempt.questions.length}
                onClick={() => void submit()}
              >
                {locked
                  ? t("正在核算…", "Checking…")
                  : submission.current
                    ? t("再次取得結果", "Retrieve result again")
                    : t("交卷並查看結果", "Submit & see results")}
                <CheckCircle2 size={17} />
              </button>
            )}
          </div>
          {index === attempt.questions.length - 1 &&
            answered !== attempt.questions.length && (
              <p className="study-form-note">
                {t(
                  "請先完成全部 5 題的動詞及時間提示詞，才可交卷。",
                  "Complete the verb and time indicator for all five questions before submitting.",
                )}
              </p>
            )}
          {notice && (
            <p role="alert" className="study-form-note">
              {notice}
            </p>
          )}
          {rewardRules}
        </section>
      )}

      {result && (
        <section className="study-results">
          <div className="panel study-result-summary" role="status">
            <span className="study-result-trophy">
              {result.correct === 5 ? (
                <Trophy size={38} />
              ) : (
                <Flower2 size={38} />
              )}
            </span>
            <div>
              <span className="study-eyebrow">
                {result.level} · {lang === "zh" ? result.zh : result.en}
              </span>
              <h3 ref={heading} tabIndex={-1}>
                {result.correct === 5
                  ? t(
                      "全對！你是時態小高手。",
                      "Perfect! You're a tense superstar.",
                    )
                  : result.correct >= 3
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
                {t(
                  `答對 ${result.correct} / ${result.total} 題`,
                  `${result.correct} / ${result.total} correct`,
                )}{" "}
                · <strong>{result.percent}%</strong>
              </p>
            </div>
            <div className="study-result-points">
              <strong>+{result.awardedPoints}</strong>
              <span>{t("本次獲得積分", "Points earned this time")}</span>
            </div>
          </div>
          <p className="study-result-note">
            {result.targetPoints === 0
              ? t(
                  "未達 60%，本次不加分。看一看解說，再挑戰一次吧！",
                  "Below 60%, so no points this time. Read the feedback and try again!",
                )
              : result.awardedPoints < result.targetPoints
                ? t(
                    "本次已按今日進步差額及每日剩餘額度計分，重做不會重複加分。",
                    "Points reflect today's improvement difference and remaining daily allowance. Retrying does not earn the same points again.",
                  )
                : t(
                    "積分已存入帳戶，亦可在「積分紀錄」查看。",
                    "Your points are saved to your account and listed in Points history.",
                  )}
          </p>
          <div className="study-review">
            {result.questions.map((q, i) => {
              const choice = result.answers[i],
                verbRight = choice.option === q.answer,
                timeRight = choice.indicator === q.indicator;
              return (
                <article
                  className={
                    "panel study-review-card " +
                    (verbRight && timeRight ? "correct" : "retry")
                  }
                  key={i}
                >
                  <div className="study-review-title">
                    <strong>{t(`第 ${i + 1} 題`, `Question ${i + 1}`)}</strong>
                    <span>
                      {verbRight && timeRight
                        ? t("答對了", "Correct")
                        : t("再學一點", "Keep learning")}
                    </span>
                  </div>
                  <p className="study-correct-sentence">
                    {q.parts.map((p, n) => (
                      <span
                        key={n}
                        className={
                          n === q.indicator
                            ? "correct-indicator"
                            : p === "_____"
                              ? "correct-verb"
                              : ""
                        }
                      >
                        {p === "_____" ? q.options[q.answer!] : p}{" "}
                      </span>
                    ))}
                  </p>
                  <p className="study-your-answer">
                    {t("你的動詞：", "Your verb: ")}
                    {q.options[choice.option]} {verbRight ? "✓" : "✗"} ·{" "}
                    {t("你的時間提示詞：", "Your time clue: ")}
                    {q.parts[choice.indicator]} {timeRight ? "✓" : "✗"}
                  </p>
                  <p className="study-explanation">
                    <BookOpen size={16} />
                    {lang === "zh" ? q.explanationZh : q.explanationEn}
                  </p>
                </article>
              );
            })}
          </div>
          <div className="study-result-actions">
            <button
              className="button secondary"
              disabled={locked}
              onClick={back}
            >
              <ArrowLeft size={17} />
              {t("返回練習小徑", "Back to exercises")}
            </button>
            <button
              className="button primary"
              disabled={locked}
              onClick={() => void start(result.exerciseId)}
            >
              <RotateCcw size={17} />
              {t("再練習一次", "Practise again")}
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
