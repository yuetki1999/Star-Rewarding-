import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Star,
} from "lucide-react";
import { AnimalPhoto } from "./animal-photo";
import type { HealthyState } from "./healthy-eating";
import type { StudyResponse } from "./self-study";
import type {
  VocabularyAttempt,
  VocabularyResult,
} from "./vocabulary-practice";

export type AnimalAttempt = VocabularyAttempt & {
  healthyState?: HealthyState;
  questions: (VocabularyAttempt["questions"][number] & { choices: number[] })[];
};

export default function AnimalCatch({
  initialAttempt: attempt,
  lang,
  busy,
  dailyPoints,
  action,
  onBack,
  onRetry,
}: {
  initialAttempt: AnimalAttempt;
  lang: "zh" | "en";
  busy: boolean;
  dailyPoints: number;
  action: (body: Record<string, unknown>) => Promise<StudyResponse | null>;
  onBack: () => void;
  onRetry: (id: string) => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [state, setState] = useState(attempt.healthyState);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<VocabularyResult | null>(null);
  const pending = useRef(false),
    alive = useRef(true);
  const retryBody = useRef<Record<string, unknown> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    alive.current = true;
    heading.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
    return () => {
      alive.current = false;
    };
  }, []);
  const round = Object.keys(state?.rounds ?? {}).length;
  const total = attempt.questions.length;
  const current = attempt.questions[round];
  const locked = loading || busy || !!retryBody.current;
  async function send(body: Record<string, unknown>) {
    if (pending.current) return;
    pending.current = true;
    retryBody.current = body;
    setLoading(true);
    setNotice("");
    try {
      const response = await action(body);
      if (!alive.current) return;
      if (response?.healthyState) setState(response.healthyState);
      if (response?.studyResult)
        setResult(response.studyResult as VocabularyResult);
      if (response?.healthyState || response?.studyResult)
        retryBody.current = null;
      else
        setNotice(
          t(
            "未收到確認，請重試剛才的操作；不會重複計算。",
            "No confirmation yet. Retry the same action; it will not count twice.",
          ),
        );
    } catch {
      if (alive.current)
        setNotice(
          t(
            "網絡未能確認，請重試剛才的操作。",
            "Connection lost. Retry the last action.",
          ),
        );
    } finally {
      pending.current = false;
      if (alive.current) setLoading(false);
    }
  }
  const rules = (
    <p className="cooking-rules">
      {t(
        "每次從 13 個動物抽選 10 題。0–5 題正確：0 分 · 6–9 題：1 分 · 10 題全對：2 分。同一練習每日最多 2 分，全部自學練習共用每日 10 分上限。",
        "Ten questions sampled from 13 animals. 0–5 correct: 0 points · 6–9: 1 point · all 10: 2 points. Each exercise earns up to 2 daily; all self-study shares the daily 10-point cap.",
      )}
    </p>
  );
  return (
    <section className="animal-game">
      <div className="animal-game-title">
        <button
          className="study-back"
          onClick={onBack}
          disabled={loading || busy}
        >
          <ArrowLeft size={16} />
          {t("返回練習小徑", "Back to exercises")}
        </button>
        <span className="study-badge">P3 · BK 3A · Ch.6</span>
      </div>
      <span className="study-eyebrow">ANIMAL WORLD · CATCH & LEARN</span>
      <div className="animal-game-title">
        <h2 ref={heading} tabIndex={-1}>
          {t("動物捕捉大冒險", "Animal Catch")}
        </h2>
        <span className="cooking-daily">
          <Star size={16} />
          {dailyPoints}/10 {t("今日", "today")}
        </span>
      </div>
      {result ? (
        <>
          <div className="animal-results-heading" role="status">
            <div>
              <h3>
                {result.percent === 100
                  ? t("全部捕捉成功！", "A perfect animal adventure!")
                  : result.percent >= 60
                    ? t("合格了，繼續加油！", "Passed! Keep exploring!")
                    : t(
                        "再認識動物，下次更進步。",
                        "Meet the animals and try again.",
                      )}
              </h3>
              <span>
                {result.correct}/{result.total} · {result.percent}%
              </span>
            </div>
            <strong>
              +{result.awardedPoints} {t("分", "points")}
            </strong>
          </div>
          <div className="animal-results">
            {result.questions.map((q, i) => {
              const chosen = state?.rounds[String(i)] ?? -1;
              return (
                <article className="animal-result-card" key={i}>
                  <AnimalPhoto index={q.photo} label={q.answerText} />
                  <strong>
                    {chosen === q.photo ? "✓" : "○"} {q.answerText}
                  </strong>
                  <small>
                    {lang === "zh" ? q.explanationZh : q.explanationEn}
                  </small>
                  {chosen !== q.photo && chosen >= 0 && (
                    <>
                      <p>{t("你捕捉的是：", "You caught:")}</p>
                      <AnimalPhoto index={chosen} />
                    </>
                  )}
                </article>
              );
            })}
          </div>
          <button
            className="button primary"
            disabled={locked}
            onClick={() => onRetry(attempt.exerciseId)}
          >
            <RotateCcw size={16} />
            {t("再練習一次", "Practise again")}
          </button>
        </>
      ) : !state?.started ? (
        <div className="panel">
          <p>
            {t(
              "先讀目標單字，再從移動的動物中點選正確的一隻。每題只可選一次，完成後才公布答案。",
              "Read the target word, then tap the matching animal as the animals move across the screen. One choice per question; answers appear after submission.",
            )}
          </p>
          <p>
            {t(
              "沒有時間限制。可暫停移動、用 Tab 選擇及 Enter 捕捉，或略過不懂的題目。離開後可繼續原來的練習。",
              "There is no time limit. Pause motion, use Tab and Enter, or skip a question. Your progress is saved so you can return later.",
            )}
          </p>
          <div className="cooking-unit-photos" aria-hidden="true">
            {[2, 7, 10].map((photo) => (
              <AnimalPhoto key={photo} index={photo} />
            ))}
          </div>
          <button
            className="button primary"
            disabled={locked}
            onClick={() =>
              void send({ action: "study_game_begin", attemptId: attempt.id })
            }
          >
            <Play size={17} />
            {t("開始捕捉", "Start catching")}
          </button>
        </div>
      ) : round < total && current ? (
        <>
          <div className="animal-target">
            <div>
              <small>{t("請捕捉", "Catch the")}</small>
              <strong aria-live="polite">{current.prompt}</strong>
            </div>
            <span className="study-badge">
              {round + 1} / {total}
            </span>
            <button
              className="button"
              disabled={loading}
              aria-pressed={paused}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
              {paused
                ? t("繼續移動", "Resume motion")
                : t("暫停移動", "Pause motion")}
            </button>
          </div>
          <div
            className={
              "animal-arena" +
              (paused ? " paused" : "") +
              (locked ? " saving" : "")
            }
            role="group"
            aria-label={t("點選動物捕捉", "Tap an animal to catch it")}
            key={round}
          >
            {current.choices.map((photo, lane) => (
              <button
                key={photo}
                type="button"
                className="animal-runner"
                data-catch-photo={photo}
                aria-label={t(
                  `捕捉動物圖片 ${lane + 1}`,
                  `Catch animal picture ${lane + 1}`,
                )}
                disabled={locked}
                onClick={() =>
                  void send({
                    action: "study_game_round",
                    attemptId: attempt.id,
                    round,
                    photo,
                  })
                }
                style={
                  {
                    top: `${14 + lane * 86}px`,
                    "--travel": `${11 + lane * 1.4}s`,
                    "--delay": `${-lane * 2.3}s`,
                    "--rest": `${3 + (lane % 3) * 28}%`,
                  } as CSSProperties
                }
              >
                <AnimalPhoto index={photo} />
              </button>
            ))}
          </div>
          <div className="animal-game-tools">
            <p role="status">
              {loading
                ? t("正在儲存捕捉結果…", "Saving your catch…")
                : t(
                    "每題只可捕捉一次。想看清楚？按「暫停移動」。",
                    "One catch per question. Need a closer look? Pause motion.",
                  )}
            </p>
            <button
              className="button"
              disabled={locked}
              onClick={() =>
                void send({
                  action: "study_game_round",
                  attemptId: attempt.id,
                  round,
                  photo: -1,
                })
              }
            >
              {t("略過這題", "Skip this question")}
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      ) : (
        <div className="panel">
          <h3>{t("已完成所有捕捉！", "All catches recorded!")}</h3>
          <p>
            {t(
              "交卷後查看分數和正確的動物。",
              "Submit to see your score and meet the correct animals.",
            )}
          </p>
          <button
            className="button primary"
            disabled={locked}
            onClick={() =>
              void send({ action: "study_submit", attemptId: attempt.id })
            }
          >
            {t("交卷並查看結果", "Submit & see results")}
          </button>
        </div>
      )}
      {notice && (
        <div className="animal-game-notice" role="alert">
          {notice}
          <button
            className="button"
            disabled={loading || busy}
            onClick={() => {
              if (retryBody.current) void send(retryBody.current);
            }}
          >
            {t("重試剛才的操作", "Retry last action")}
          </button>
        </div>
      )}
      {rules}
    </section>
  );
}
