import { useRef, useState } from "react";
import { readDraft, useSaveDraft } from "./study-draft";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CookingPot,
  Star,
} from "lucide-react";
import type { StudyResponse } from "./self-study";
import "./grammar.css";

type Lang = "zh" | "en";
type GrammarQuestion = {
  prompt: string;
  visual: string;
  cue?: string;
  options: string[];
  recipeTitle?: string;
  recipeTitleZh?: string;
  steps?: string[];
  step?: number;
  answerText?: string;
  acceptedAnswers?: string[];
  explanationZh?: string;
  explanationEn?: string;
};
export type GrammarAttempt = {
  id: string;
  exerciseId: string;
  family: "grammar";
  format: string;
  level: string;
  zh: string;
  en: string;
  questions: GrammarQuestion[];
};
export type GrammarResult = GrammarAttempt & {
  answers: { text: string }[];
  correct: number;
  total: number;
  percent: number;
  targetPoints: number;
  awardedPoints: number;
};
type ExerciseInfo = {
  id: string;
  zh: string;
  en: string;
  descriptionZh: string;
  descriptionEn: string;
  questionCount: number;
  todayPoints: number;
  todayBest: number | null;
};
export function GrammarUnit({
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
  return (
    <section className="grammar-unit" aria-labelledby="grammar-unit-title">
      <span className="study-eyebrow">P5 · BK 5A · GRAMMAR</span>
      <h3 id="grammar-unit-title">
        <CookingPot />
        {t("Grammar Kitchen 文法小廚房", "Grammar Kitchen")}
      </h3>
      <p>
        {t(
          "用對數量，說清步驟。兩組練習，慢慢掌握。",
          "Choose the right amount. Put your steps into words.",
        )}
      </p>
      <div className="grammar-cards">
        {exercises.map((e, i) => (
          <article key={e.id}>
            <span className="grammar-card-icon" aria-hidden="true">
              {i === 0 ? "🥛" : "🥗"}
            </span>
            <small>
              {e.questionCount} {t("題", "questions")}
            </small>
            <h4>{lang === "zh" ? e.zh : e.en}</h4>
            <div className="grammar-tags">
              {(i === 0
                ? ["a few", "a little", "a lot of"]
                : ["First", "Then", "Next", "After that", "Finally"]
              ).map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <p>{lang === "zh" ? e.descriptionZh : e.descriptionEn}</p>
            <div className="grammar-card-bottom">
              <span>
                <Star size={15} /> {e.todayPoints}/2 {t("今日", "today")}
                {e.todayBest !== null ? ` · ${e.todayBest}%` : ""}
              </span>
              <button
                className="button"
                disabled={busy}
                onClick={() => onStart(e.id)}
              >
                {t("開始練習", "Start practice")}
                <ArrowRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
function LearningNote({ sequence, lang }: { sequence: boolean; lang: Lang }) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return (
    <details className="grammar-note">
      <summary>
        <BookOpen size={17} />
        {t("文法小提示", "Grammar reminder")}
      </summary>
      {sequence ? (
        <>
          <p>
            <b>First</b> → <b>Then / Next / After that</b> → <b>Finally</b>
          </p>
          <p>
            {t(
              "First：第一步；Finally：最後一步。Then、Next、After that 都可用於中間步驟，可重複使用。",
              "First starts the instructions. Finally introduces the last step. Then, Next and After that introduce following middle steps and may be repeated.",
            )}
          </p>
        </>
      ) : (
        <ul>
          <li>
            <b>a few</b> —{" "}
            {t(
              "少量＋可數名詞複數，例如 a few eggs",
              "a small number + plural countable nouns, e.g. a few eggs",
            )}
          </li>
          <li>
            <b>a little</b> —{" "}
            {t(
              "少量＋不可數名詞，例如 a little milk",
              "a small amount + uncountable nouns, e.g. a little milk",
            )}
          </li>
          <li>
            <b>a lot of</b> —{" "}
            {t(
              "大量＋可數或不可數名詞，例如 a lot of beans / milk",
              "a large number or amount + countable or uncountable nouns, e.g. a lot of beans / milk",
            )}
          </li>
        </ul>
      )}
    </details>
  );
}
function isCorrect(q: GrammarQuestion, answer: string) {
  return (q.acceptedAnswers ?? [q.answerText]).includes(
    answer.trim().toLowerCase(),
  );
}
export default function GrammarPractice({
  initialAttempt: a,
  lang,
  busy,
  action,
  onBack,
}: {
  initialAttempt: GrammarAttempt;
  lang: Lang;
  busy: boolean;
  action: (body: Record<string, unknown>) => Promise<StudyResponse | null>;
  onBack: () => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [draft] = useState(() =>
    readDraft(
      a.id,
      a.questions.map(() => ""),
    ),
  );
  const [answers, setAnswers] = useState(draft.answers);
  const [index, setIndex] = useState(draft.index),
    [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<GrammarResult | null>(null),
    [notice, setNotice] = useState("");
  useSaveDraft(a.id, index, answers, !!result);
  const pending = useRef(false),
    submission = useRef<Record<string, unknown> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const locked = busy || submitting,
    completed = answers.filter(Boolean).length,
    q = a.questions[index];
  const focus = () =>
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "center" });
    });
  async function submit() {
    if (pending.current || completed !== a.questions.length) return;
    pending.current = true;
    setSubmitting(true);
    setNotice("");
    submission.current ??= {
      action: "study_submit",
      attemptId: a.id,
      answers: answers.map((text) => ({ text })),
    };
    try {
      const r = await action(submission.current);
      if (r?.studyResult?.family === "grammar") {
        setResult(r.studyResult as GrammarResult);
        focus();
      } else
        setNotice(
          t(
            "未收到結果，請再次取得結果；不會重複加分。",
            "No result received. Retrieve it again; points will not be added twice.",
          ),
        );
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  return (
    <section className="study-space grammar-practice">
      <button className="button secondary" disabled={locked} onClick={onBack}>
        <ArrowLeft size={17} />
        {t("返回自學園地", "Back to garden")}
      </button>
      <header className="grammar-practice-heading">
        <span className="study-eyebrow">P5 · BK 5A · GRAMMAR</span>
        <h2 ref={heading} tabIndex={-1}>
          {lang === "zh" ? a.zh : a.en}
        </h2>
      </header>
      {result ? (
        <>
          <div className="grammar-score" role="status">
            <CheckCircle2 size={32} />
            <h3>
              {result.correct}/{result.total} · {result.percent}%
            </h3>
            <strong>
              +{result.awardedPoints} {t("積分", "points")}
            </strong>
            <p>
              {result.correct === result.total
                ? t(
                    "全對！文法小廚神，做得好！",
                    "Perfect! Great work, grammar chef!",
                  )
                : t(
                    "看看解說，下次再進步。",
                    "Read the feedback and keep improving.",
                  )}
            </p>
            {result.awardedPoints < result.targetPoints && (
              <p>
                {t(
                  "本次已按今日進步差額及每日 10 分上限計分。",
                  "Points reflect today's improvement and the shared daily cap of 10.",
                )}
              </p>
            )}
          </div>
          <div className="grammar-feedback">
            {result.questions.map((r, i) => (
              <article
                key={i}
                className={
                  isCorrect(r, result.answers[i].text) ? "correct" : "incorrect"
                }
              >
                <small>
                  {t("第", "Question ")}
                  {i + 1}
                  {lang === "zh" ? " 題" : ""} ·{" "}
                  {isCorrect(r, result.answers[i].text)
                    ? t("正確", "Correct")
                    : t("再試一試", "Keep practising")}
                  {r.step ? ` · ${r.recipeTitle} · ${r.step}/5` : ""}
                </small>
                <h4>{r.prompt}</h4>
                <p>
                  {t("你的答案", "Your answer")}:{" "}
                  <b>{result.answers[i].text}</b>
                </p>
                <p>
                  {t("正確答案", "Accepted answer(s)")}:{" "}
                  <b>{(r.acceptedAnswers ?? [r.answerText]).join(" / ")}</b>
                </p>
                <p>{lang === "zh" ? r.explanationZh : r.explanationEn}</p>
              </article>
            ))}
          </div>
          <button className="button" onClick={onBack}>
            {t("完成，返回園地", "Done, back to garden")}
            <ArrowRight size={17} />
          </button>
        </>
      ) : (
        <>
          <LearningNote sequence={a.format === "sequence"} lang={lang} />
          <div className="grammar-progress">
            <span>
              {t("已完成", "Answered")} {completed}/{a.questions.length}
            </span>
            <progress
              max={a.questions.length}
              value={completed}
              aria-label={t("文法練習完成進度", "Grammar completion progress")}
            />
          </div>
          <div className="grammar-question">
            <div className="grammar-question-top">
              <b>
                {t("第", "Question ")}
                {index + 1}
                {lang === "zh" ? " 題" : ""} / {a.questions.length}
              </b>
              {q.step && (
                <span>
                  {t("步驟", "Step")} {q.step}/5
                </span>
              )}
            </div>
            {q.steps ? (
              <div className="grammar-recipe">
                <h3>
                  <span aria-hidden="true">{q.visual}</span>{" "}
                  {lang === "zh" ? q.recipeTitleZh : q.recipeTitle}
                </h3>
                <ol>
                  {q.steps.map((s, i) => (
                    <li
                      key={s}
                      className={q.step === i + 1 ? "current" : ""}
                      aria-current={q.step === i + 1 ? "step" : undefined}
                    >
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="grammar-quantity">
                <span aria-hidden="true">{q.visual}</span>
                <b>{q.cue?.split(" · ")[lang === "zh" ? 1 : 0]}</b>
              </div>
            )}
            <h3 className="grammar-sentence">
              {q.prompt.split("_____").map((p, i) => (
                <span key={i}>
                  {i > 0 && (
                    <strong className="grammar-blank">
                      {answers[index] || "_____"}
                    </strong>
                  )}
                  {p}
                </span>
              ))}
            </h3>
            <div
              className="grammar-options"
              role="group"
              aria-label={t("選擇填空答案", "Choose the missing phrase")}
            >
              {q.options.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={answers[index] === w}
                  className={answers[index] === w ? "selected" : ""}
                  disabled={locked || !!submission.current}
                  onClick={() =>
                    setAnswers((prev) =>
                      prev.map((old, i) => (i === index ? w : old)),
                    )
                  }
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
          <div className="grammar-navigation">
            <button
              className="button secondary"
              disabled={locked || index === 0}
              onClick={() => {
                setIndex(index - 1);
                focus();
              }}
            >
              <ArrowLeft size={16} />
              {t("上一題", "Previous")}
            </button>
            <span>
              {index + 1} / {a.questions.length}
            </span>
            <button
              className="button"
              disabled={locked || index === a.questions.length - 1}
              onClick={() => {
                setIndex(index + 1);
                focus();
              }}
            >
              {t("下一題", "Next question")}
              <ArrowRight size={16} />
            </button>
          </div>
          <div className="grammar-submit">
            <p>
              {t(
                "10 題：0–5 題正確加 0 分；6–9 題加 1 分；全對加 2 分。",
                "10 questions: 0–5 correct earns 0 points; 6–9 earns 1; all correct earns 2.",
              )}
            </p>
            <p>
              {t(
                "每組每日最多 2 分；重做只補進步差額。與其他自學練習共用每日 10 分上限。",
                "Up to 2 per set daily; retries earn only improvement. All study shares the daily cap of 10.",
              )}
            </p>
            <button
              className="button"
              disabled={locked || completed !== a.questions.length}
              onClick={() => void submit()}
            >
              {submitting
                ? t("批改中…", "Marking…")
                : submission.current
                  ? t("再次取得結果", "Retrieve result again")
                  : t("提交全部答案", "Submit all answers")}
            </button>
            <p role="status">{notice}</p>
          </div>
        </>
      )}
    </section>
  );
}
