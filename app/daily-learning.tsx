import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Headphones,
  NotebookPen,
  Play,
  RotateCcw,
  Target,
  X,
} from "lucide-react";
import { AnimalPhoto } from "./animal-photo";
import { FoodPhoto } from "./healthy-eating";
import { AdviceScene } from "./healthy-grammar";
import { CookingPhoto } from "./vocabulary-practice";
import { EventPhoto } from "./study-media";
import { useLearning, type Mission, type Translator } from "./learning-context";

export function StudyPicture({
  topic,
  index,
  visual,
}: {
  topic: string;
  index?: number;
  visual?: string;
}) {
  const Photo = (
    {
      food: FoodPhoto,
      cooking: CookingPhoto,
      events: EventPhoto,
      animals: AnimalPhoto,
      should: AdviceScene,
    } as Record<string, typeof FoodPhoto | undefined>
  )[topic];
  return Photo && index !== undefined && index !== null ? (
    <div className="learning-picture">
      <Photo index={index} label="Picture clue" />
    </div>
  ) : visual ? (
    <div className="learning-symbol">{visual}</div>
  ) : null;
}
function bandTitle(d: Mission, t: Translator) {
  return {
    start: t("初次探索", "First steps"),
    reteach: t("看圖學一學", "Learn with pictures"),
    guided: t("二選一", "Choose from two"),
    practise: t("鞏固練習", "Practise"),
    apply: t("新情境應用", "New context"),
    challenge: t("進階挑戰", "Challenge"),
  }[d.band];
}
type Question = {
  prompt?: string;
  visual?: string;
  photo?: number;
  cue?: string;
  parts?: string[];
  options: string[];
  answer?: number;
  answerText?: string;
  acceptedAnswers?: string[];
  indicator?: number;
  explanationZh: string;
  explanationEn: string;
};
type Quiz = {
  id: string;
  family: string;
  daily: Mission;
  questions: Question[];
};
type Choice = { option?: number; indicator?: number };
type Result = Quiz & {
  correct: number;
  total: number;
  awardedPoints: number;
  answers: (Choice & { text?: string })[];
};
type Draft = { selections: Choice[]; index: number };
function DailyQuiz({ quiz, close }: { quiz: Quiz; close: () => void }) {
  const { t, busy, action, navigate } = useLearning();
  const dialog = useRef<HTMLDialogElement>(null);
  const key = "spark-daily-" + quiz.id;
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        data?.selections?.length === quiz.questions.length &&
        quiz.questions[data.index]
      )
        return data;
    } catch {}
    return { index: 0, selections: quiz.questions.map(() => ({})) };
  });
  const { selections, index } = draft;
  const [result, setResult] = useState<Result | null>(null);
  const [retry, setRetry] = useState(false);
  const d = quiz.daily,
    q = quiz.questions[index],
    choice = selections[index],
    tense = quiz.family === "tense";
  const ready =
    choice.option !== undefined && (!tense || choice.indicator !== undefined);
  function update(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDraft(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  function choose(value: Choice) {
    update({
      selections: selections.map((s, n) =>
        n === index ? { ...s, ...value } : s,
      ),
    });
  }
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit() {
    const answers = selections.map((a, i) =>
      tense ? a : { text: quiz.questions[i].options[a.option!] },
    );
    const response = await action({
      action: "study_submit",
      attemptId: quiz.id,
      dailyUI: 1,
      answers,
    });
    if (!response?.studyResult) {
      setRetry(true);
      return;
    }
    setResult(response.studyResult as unknown as Result);
    dialog.current?.scrollTo(0, 0);
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
  return (
    <dialog
      className="learn-modal"
      ref={dialog}
      aria-label={t(d.titleZh, d.titleEn)}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="learn-line">
        <small>
          {bandTitle(d, t)} · {t(d.titleZh, d.titleEn)}
        </small>
        <button
          disabled={busy}
          className="learn-close"
          aria-label={t("關閉", "Close")}
          onClick={close}
        >
          <X size={21} />
        </button>
      </div>
      {result ? (
        <>
          <h2>
            {result.correct === result.total
              ? t("全部答對！", "All correct!")
              : t("完成任務！", "Mission complete!")}{" "}
            {result.correct}/{result.total}
          </h2>
          <p>
            ⭐ +{result.awardedPoints} {t("積分", "points")} ·{" "}
            {t(
              "答對 3 題得 1 分，全對得 2 分。每日上限 10 分。",
              "Earn 1 point for 3 correct or 2 for all 5. Daily cap of 10.",
            )}
          </p>
          {result.questions.map((item, n) => {
            const a = result.answers[n],
              answer = item.answerText ?? item.options[item.answer!],
              given = a.text ?? item.options[a.option!];
            const ok = tense
              ? a.option === item.answer && a.indicator === item.indicator
              : [answer, ...(item.acceptedAnswers ?? [])].some(
                  (v) => v.toLowerCase() === given.toLowerCase(),
                );
            return (
              <div
                key={n}
                className={"learn-response " + (ok ? "good" : "again")}
              >
                <strong>
                  {ok ? "✓" : "↻"}{" "}
                  {(item.prompt ?? item.parts?.join(" ") ?? "").replace(
                    /_+/g,
                    answer,
                  )}
                </strong>
                {!ok && (
                  <p>
                    {t("你的答案", "Your answer")} · {given}
                    {tense && " / " + item.parts?.[a.indicator!]} →{" "}
                    <b>
                      {answer}
                      {tense && " / " + item.parts?.[item.indicator!]}
                    </b>
                  </p>
                )}
                <p>{t(item.explanationZh, item.explanationEn)}</p>
              </div>
            );
          })}
          <div className="learn-actions">
            {result.correct < result.total && (
              <button
                className="button secondary"
                onClick={() => {
                  close();
                  navigate("mistakes");
                }}
              >
                {t("查看錯題簿", "My mistakes")}
              </button>
            )}
            <button onClick={close} className="button primary">
              {t("返回今日任務", "Back to missions")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="learn-line">
            <h2>{t("第 " + (index + 1) + " 題", "Question " + (index + 1))}</h2>
            <b>
              {index + 1} / {quiz.questions.length}
            </b>
          </div>
          {(d.band === "reteach" || d.band === "guided") && (
            <aside className="learn-tip">
              {t(d.guideZh, d.guideEn)} <b>{d.example}</b>
            </aside>
          )}
          <StudyPicture
            topic={d.topic}
            index={q.photo}
            visual={q.visual ?? (d.band === "reteach" ? d.visual : undefined)}
          />
          <p className="learn-prompt" lang="en">
            {q.prompt ?? q.parts?.join(" ")}
          </p>
          {q.cue && d.band === "reteach" && (
            <p className="learn-tip">{q.cue}</p>
          )}
          <div className="learn-options">
            {q.options.map((opt, n) => (
              <button
                disabled={busy || retry}
                aria-pressed={choice.option === n}
                key={n}
                onClick={() => choose({ option: n })}
              >
                {opt}
              </button>
            ))}
          </div>
          {tense && (
            <>
              <h4>{t("再選出時間提示詞", "Now pick the time clue")}</h4>
              <div className="learn-options">
                {q.parts?.map((p, n) =>
                  p.includes("___") ? null : (
                    <button
                      key={n}
                      disabled={busy || retry}
                      aria-pressed={choice.indicator === n}
                      onClick={() => choose({ indicator: n })}
                    >
                      {p}
                    </button>
                  ),
                )}
              </div>
            </>
          )}
          {retry && (
            <p role="alert">
              {t(
                "未能確認交卷，請重試。",
                "Could not confirm submission. Try again.",
              )}
            </p>
          )}
          <div className="learn-actions">
            <button
              className="button secondary"
              disabled={busy || retry || index === 0}
              onClick={() => update({ index: index - 1 })}
            >
              {t("上一題", "Back")}
            </button>
            <button
              className="button primary"
              disabled={!ready || busy}
              onClick={() =>
                index + 1 === quiz.questions.length
                  ? void submit()
                  : update({ index: index + 1 })
              }
            >
              {index + 1 === quiz.questions.length
                ? t("交卷", "Submit")
                : t("下一題", "Next")}
              <ArrowRight size={17} />
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
type Row = {
  id: string;
  title: string;
  info: string;
  done: boolean;
  open: () => void;
  icon?: React.ReactNode;
  tag?: string;
  tip?: string;
};
export function DailyPanel({
  level,
  onExercise,
}: {
  level?: string;
  onExercise?: (id: string) => void;
}) {
  const state = useLearning();
  return state ? <DailyPlan level={level} onExercise={onExercise} /> : null;
}
function DailyPlan({
  level,
  onExercise,
}: {
  level?: string;
  onExercise?: (id: string) => void;
}) {
  const { summary, home, t, busy, action, navigate, launch } = useLearning();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [expanded, setExpanded] = useState(!level);
  const [selected, setSelected] = useState("");
  const levels = summary.allowedLevels ?? [];
  const resume = summary.exercises.find((e) => e.id === summary.resumeId);
  const previous =
    resume ??
    summary.recent
      .map((recent) =>
        summary.exercises.find((e) => e.id === recent.exerciseId),
      )
      .find(Boolean);
  const grade = level ?? (selected || resume?.level || levels[0]);
  const bank = summary.exercises.filter((e) => e.level === grade);
  const listening = bank.filter((e) =>
    ["listen", "listen-choose"].includes(e.format ?? ""),
  );
  const listen =
    listening[
      Math.floor(Date.parse(summary.day) / 86400000) % listening.length
    ];
  const open = async (id: string) => {
    const response = await action({
      action: "study_start",
      exerciseId: id,
      dailyUI: 1,
    });
    if (response?.studyAttempt)
      setQuiz(response.studyAttempt as unknown as Quiz);
  };
  const rows: Row[] = bank
    .filter((e) => e.daily)
    .map((e) => {
      const d = e.daily!;
      return {
        id: e.id,
        title: t(d.titleZh, d.titleEn),
        info: [
          bandTitle(d, t),
          d.accuracy != null ? t("近期 ", "Recent ") + d.accuracy + "%" : null,
        ]
          .filter(Boolean)
          .join(" · "),
        tip: t(d.reasonZh, d.reasonEn),
        done: d.done,
        open: () => void open(e.id),
        tag: d.done
          ? e.todayBest + "%"
          : d.started
            ? t("繼續", "Resume")
            : t("5 題", "5 Qs"),
      };
    });
  const due = summary.mistakes?.due ?? 0;
  if (due || home.reviewed)
    rows.splice(1, 0, {
      id: "book",
      title: t("重溫錯題", "Review mistakes"),
      info: due
        ? t("今天還有 " + due + " 題", "Still due today · " + due)
        : t("今天已完成重溫", "All caught up"),
      done: !due,
      open: () => navigate("mistakes"),
      icon: <NotebookPen size={19} />,
      tag: home.reviewed + "/" + (due + home.reviewed),
    });
  if (listen)
    rows.push({
      id: listen.id,
      title: t("聆聽練習", "Listening"),
      info: listen.unit ?? t(listen.zh, listen.en),
      done: listen.todayBest != null,
      open: () => (onExercise ?? launch)(listen.id),
      icon: <Headphones size={19} />,
      tag:
        listen.todayBest != null ? listen.todayBest + "%" : t("1 次", "1 set"),
    });
  const done = rows.filter((r) => r.done).length,
    pct = rows.length ? Math.round((done * 100) / rows.length) : 0;
  const next =
    rows.find((r) => r.id === resume?.id && !r.done) ??
    rows.find((r) => !r.done);
  if (!rows.length) return null;
  return (
    <section className="panel learning-plan">
      <div className="learn-line">
        <h2>
          <Target size={24} /> {t("今日學習任務", "Today’s Missions")}
        </h2>
        <b>
          {done} / {rows.length} · {pct}%
        </b>
        {level && (
          <button
            className="text-button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? t("收起", "Hide") : t("查看任務", "Show missions")}
          </button>
        )}
      </div>
      <div className="learn-meter">
        {rows.map((r) => (
          <i key={r.id} className={r.done ? "filled" : ""} />
        ))}
      </div>
      {expanded && (
        <>
          {!level && levels.length > 1 && (
            <div className="learn-options">
              {levels.map((g) => (
                <button
                  key={g}
                  aria-pressed={grade === g}
                  onClick={() => setSelected(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          {rows.map((r) => (
            <button
              key={r.id}
              className={"mission-row" + (r.done ? " done" : "")}
              disabled={busy}
              onClick={r.open}
              title={r.tip}
            >
              {r.done ? (
                <CheckCircle2 size={21} />
              ) : (
                (r.icon ?? <Circle size={21} />)
              )}
              <span>
                <strong>{r.title}</strong>
                <small>{r.info}</small>
              </span>
              <b>{r.tag}</b>
              <ArrowRight size={16} />
            </button>
          ))}
          {next ? (
            <button
              className="button primary mission-go"
              disabled={busy}
              onClick={next.open}
            >
              <Play size={17} fill="currentColor" />
              {t("繼續今天的學習", "Continue today’s learning")}
            </button>
          ) : (
            <p className="mission-finished">
              <Check />
              {t(
                "今日任務全部完成，明天再來挑戰！",
                "All done! Come back tomorrow for new missions.",
              )}
            </p>
          )}
        </>
      )}
      {previous && (
        <button
          className="resume-link"
          disabled={busy}
          onClick={() =>
            previous.daily
              ? void open(previous.id)
              : (onExercise ?? launch)(previous.id)
          }
        >
          <RotateCcw size={16} />
          {resume
            ? t("繼續上次學習", "Resume last exercise")
            : t("再做上次練習", "Repeat last exercise")}{" "}
          ·{" "}
          {previous.daily
            ? t(previous.daily.titleZh, previous.daily.titleEn)
            : t(previous.zh, previous.en)}
        </button>
      )}
      {expanded && (
        <details className="learn-help">
          <summary>
            {t("為甚麼安排這些任務？", "How were these chosen?")}
          </summary>
          <p>
            {t(
              "每個課題按最近三個學習日的首次成績安排。連續兩個學習日全對，就會解鎖進階挑戰。",
              "We use the first score on each of the last three study days per topic. Two perfect days unlock a challenge.",
            )}
          </p>
          {rows
            .filter((r) => r.tip)
            .map((r) => (
              <p key={r.id}>
                <b>{r.title}</b> · {r.tip}
              </p>
            ))}
        </details>
      )}
      {quiz && <DailyQuiz quiz={quiz} close={() => setQuiz(null)} />}
    </section>
  );
}
