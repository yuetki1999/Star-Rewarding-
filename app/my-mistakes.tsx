import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  Volume2,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { StudyPicture } from "./daily-learning";
import { useLearning } from "./learning-context";

type Material = {
  prompt: string;
  cue?: string;
  photo?: number;
  visual?: string;
  gaps: number;
};
type Solution = Material & {
  given?: string;
  expected: string;
  indicator?: string;
  givenIndicator?: string;
  zh: string;
  en: string;
};
type Task = Material & { options?: string[]; parts?: string[]; audio?: string };
type Feedback = {
  solution: Solution;
  correct: boolean;
  stage: number;
  due: string | null;
  day: string;
};
type Item = {
  id: string;
  grade: string;
  topic: string;
  revision: number;
  titleZh: string;
  titleEn: string;
  misses: number;
  stage: number;
  origin: string;
  due: string | null;
  graduated: string | null;
  task?: Task;
  solution?: Solution;
  lastReview?: Feedback;
};
export type Book = { day: string; items: Item[] };
async function request<T>(body: Record<string, unknown>): Promise<T> {
  const r = await apiFetch({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}
function Recording({ id }: { id: string }) {
  const { t } = useLearning();
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    let mounted = true;
    const pack = Math.floor(parseInt(id.slice(0, 2), 16) / 4);
    fetch(import.meta.env.BASE_URL + "review-audio/" + pack + ".json")
      .then((r) => r.json())
      .then((index) => {
        if (!index[id]) throw new Error();
        if (mounted) setSrc("data:audio/mpeg;base64," + index[id]);
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, [id, retry]);
  const play = (speed: number) => {
    const a = audio.current;
    if (!a) return;
    a.currentTime = 0;
    a.playbackRate = speed;
    void a.play().catch(() => setFailed(true));
  };
  return (
    <div className="learn-options">
      <audio ref={audio} src={src || undefined} preload="auto" />
      {failed ? (
        <button
          onClick={() => {
            setFailed(false);
            setRetry(retry + 1);
          }}
        >
          {t("未能播放，重新載入", "Audio unavailable. Reload")}
        </button>
      ) : (
        <>
          <button disabled={!src} onClick={() => play(1)}>
            <Volume2 size={18} /> {t("聆聽句子", "Play sentence")}
          </button>
          <button disabled={!src} onClick={() => play(0.75)}>
            {t("慢速", "Slow")} 0.75×
          </button>
        </>
      )}
    </div>
  );
}
function Explain({ s, topic }: { s: Solution; topic: string }) {
  const { t } = useLearning();
  return (
    <div className="book-explain">
      <StudyPicture topic={topic} index={s.photo} visual={s.visual} />
      <div>
        <strong lang="en">{s.prompt}</strong>
        <p>
          {s.given && (
            <>
              {t("你的答案", "You wrote")} · {s.given} →{" "}
            </>
          )}
          <b>{s.expected}</b>
        </p>
        {s.indicator && (
          <p>
            {t("時間提示詞", "Time clue")} ·{" "}
            {s.givenIndicator &&
              s.givenIndicator !== s.indicator &&
              s.givenIndicator + " → "}
            <b>{s.indicator}</b>
          </p>
        )}
        <p>{t(s.zh, s.en)}</p>
      </div>
    </div>
  );
}
function Practice({
  item,
  onReturn,
  onNext,
  left,
}: {
  item: Item;
  onReturn: () => void;
  onNext: () => void;
  left: number;
}) {
  const { t, refresh } = useLearning();
  const q = item.task!;
  const [answer, setAnswer] = useState(""),
    [indicator, setIndicator] = useState(""),
    [response, setResponse] = useState<Feedback>(),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const locked = sending || !answer.trim() || !!(q.parts && !indicator);
  async function check() {
    if (locked) return;
    setSending(true);
    setError("");
    try {
      const result = await request<Feedback>({
        action: "mistake_review",
        id: item.id,
        revision: item.revision,
        answer,
        indicator,
      });
      setResponse(result);
      void refresh();
    } catch (e) {
      setError(
        (e as Error).message === "409"
          ? t(
              "進度已更新，請返回錯題簿。",
              "Progress changed. Reload your book.",
            )
          : t("未能確認答案，請重試。", "Connection failed. Please retry."),
      );
    } finally {
      setSending(false);
    }
  }
  const title = [
    t("配對正確答案", "Match the answer"),
    t("句子填空", "Fill the gap"),
    t("聆聽並拼寫", "Listen and spell"),
    t("新情境應用", "Apply in context"),
  ][item.stage];
  return (
    <section className="panel review-work">
      <div className="learn-line">
        <button disabled={sending} className="text-button" onClick={onReturn}>
          ← {t("錯題簿", "My mistakes")}
        </button>
        <small>
          {item.grade} · {t(item.titleZh, item.titleEn)}
        </small>
      </div>
      <h2>
        {item.stage + 1} / 4 · {title}
      </h2>
      {response ? (
        <div aria-live="polite">
          <h3>
            {response.stage === 4
              ? t(
                  "畢業了！你已在四個不同日子答對。",
                  "Graduated! Correct on four different days.",
                )
              : response.correct
                ? t("答對了！下一次重溫", "Well done! Next review")
                : t(
                    "看看解說，明天再試。",
                    "Read the explanation and try again tomorrow.",
                  )}{" "}
            {response.due}
          </h3>
          <Explain s={response.solution} topic={item.topic} />
          <button
            className="button primary"
            onClick={left > 1 ? onNext : onReturn}
          >
            {left > 1
              ? t("下一題", "Next")
              : t("返回錯題簿", "Back to my book")}{" "}
            <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <>
          {q.audio ? (
            <Recording id={q.audio} />
          ) : (
            <StudyPicture
              topic={item.topic}
              index={q.photo}
              visual={q.visual}
            />
          )}
          {q.cue && <b className="book-cue">{q.cue} →</b>}
          <p className="learn-prompt" lang="en">
            {q.prompt}
          </p>
          {q.gaps > 1 && (
            <p>
              {t(
                "依次填入兩個答案，中間留一個空格。",
                "Give both answers in order, separated by a space.",
              )}
            </p>
          )}
          {q.options ? (
            <div className="learn-options">
              {q.options.map((opt) => (
                <button
                  key={opt}
                  disabled={sending}
                  aria-pressed={opt === answer}
                  onClick={() => setAnswer(opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="book-input"
              disabled={sending}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing)
                  void check();
              }}
              maxLength={200}
              placeholder={t("輸入答案", "Type the missing words")}
              aria-label={t("輸入答案", "Your answer")}
            />
          )}
          {q.parts && (
            <>
              <h4>{t("選出時間提示詞", "Pick the time clue")}</h4>
              <div className="learn-options">
                {q.parts.map((p, n) =>
                  p.includes("___") ? null : (
                    <button
                      key={n}
                      disabled={sending}
                      aria-pressed={p === indicator}
                      onClick={() => setIndicator(p)}
                    >
                      {p}
                    </button>
                  ),
                )}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="learn-actions">
            <button
              className="button primary"
              disabled={locked}
              onClick={() => void check()}
            >
              {t("核對答案", "Check answer")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export default function MyMistakes({ previewBook }: { previewBook?: Book }) {
  const { summary, t, navigate, preview } = useLearning();
  const [tab, setTab] = useState(summary.mistakes?.due ? 0 : 1);
  const [book, setBook] = useState<Book | undefined>(previewBook),
    [selected, setSelected] = useState<Item>(),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(false);
  const version = summary.mistakes?.revision;
  useEffect(() => {
    if (preview || selected) return;
    let mounted = true;
    setError(false);
    request<Book>({ action: "mistakes_list" })
      .then((data) => {
        if (mounted) setBook(data);
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, [version, summary.day, retry, selected, preview]);
  if (error)
    return (
      <button className="button secondary" onClick={() => setRetry(retry + 1)}>
        {t("載入失敗，按此重試", "Could not load. Retry")}
      </button>
    );
  if (!book)
    return <p role="status">{t("正在整理錯題…", "Loading your book…")}</p>;
  const groups = [
    book.items.filter((i) => i.task),
    book.items.filter((i) => !i.task && !i.graduated),
    book.items.filter((i) => i.graduated),
  ];
  function back() {
    setSelected(undefined);
    setBook(undefined);
  }
  if (selected)
    return (
      <Practice
        key={selected.id}
        item={selected}
        left={groups[0].length}
        onReturn={back}
        onNext={() => {
          setBook({
            ...book,
            items: book.items.filter((i) => i.id !== selected.id),
          });
          setSelected(groups[0].find((i) => i.id !== selected.id));
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <div className="learning-book">
      <section className="panel">
        <div className="learn-line">
          <h2>{t("我的重溫計劃", "My review plan")}</h2>
          <strong>
            <GraduationCap size={18} /> {groups[2].length}{" "}
            {t("已畢業", "graduated")}
          </strong>
        </div>
        <div className="book-route">
          {[t("當日", "Today"), "+1", "+3", "+7", "+14"].map((day, n) => (
            <div key={day}>
              <b>
                {day}
                {n ? t(" 天", " days") : ""}
              </b>
              <small>
                {
                  [
                    t("看解說", "Learn"),
                    t("配對", "Match"),
                    t("填空", "Fill in"),
                    t("聆聽拼寫", "Dictation"),
                    t("新情境", "Apply"),
                  ][n]
                }
              </small>
            </div>
          ))}
        </div>
        <p>
          {t(
            "每次獨立答對才前進。答錯就明天再試，遲了重溫會順延。重溫不另加分。",
            "Advance on a correct answer. Retry tomorrow after a miss. Late reviews shift the dates. Reviews earn no extra points.",
          )}
        </p>
      </section>
      <div className="learn-options book-tabs">
        {[
          t("今日重溫", "Due"),
          t("學習中", "Learning"),
          t("已畢業", "Graduated"),
        ].map((name, n) => (
          <button key={n} aria-pressed={tab === n} onClick={() => setTab(n)}>
            {name} · {groups[n].length}
          </button>
        ))}
      </div>
      {!groups[tab].length && (
        <section className="panel">
          <h3>
            {
              [
                t("今天沒有待重溫的錯題。", "You’re all caught up."),
                t(
                  "新錯題會在這裏顯示答案和解說。",
                  "New mistakes and explanations will appear here.",
                ),
                t(
                  "在四個不同日子答對，就可以畢業了。",
                  "Answer correctly on four different days to graduate.",
                ),
              ][tab]
            }
          </h3>
          <button
            className="button secondary"
            onClick={() => navigate("study")}
          >
            {t("前往自學園地", "Go to self-study")}
          </button>
        </section>
      )}
      {groups[tab].map((item, n) => (
        <article key={item.id} className="panel book-card">
          <div className="learn-line">
            <small>
              {item.grade} · {t(item.titleZh, item.titleEn)} · {item.stage}/4
            </small>
            <small>
              <CalendarDays size={15} />
              {item.graduated
                ? t("已畢業", "Graduated")
                : t("重溫", "Review")}{" "}
              {item.graduated ?? item.due}
            </small>
          </div>
          {item.task ? (
            <button
              className="mission-row"
              disabled={preview}
              onClick={() => {
                setSelected(item);
                window.scrollTo(0, 0);
              }}
            >
              <b>{n + 1}</b>
              <span>
                <strong>
                  {
                    [
                      t("配對", "Match"),
                      t("填充", "Fill in"),
                      t("聆聽拼寫", "Dictation"),
                      t("新情境", "New context"),
                    ][item.stage]
                  }
                </strong>
                <small>
                  {item.task.audio
                    ? t("聆聽錄音再填寫", "Listen, then spell")
                    : item.task.prompt}
                </small>
              </span>
              <ArrowRight size={20} />
            </button>
          ) : (
            item.solution && (
              <>
                <div className="learn-line">
                  <h3>
                    {item.solution.cue && item.topic.startsWith("verb-")
                      ? item.solution.cue + " → "
                      : ""}
                    {item.solution.expected}
                  </h3>
                  {item.graduated ? (
                    <CheckCircle2 />
                  ) : (
                    <small>
                      {item.origin === book.day
                        ? t("今天新增", "New today")
                        : item.origin}
                    </small>
                  )}
                </div>
                <Explain s={item.solution} topic={item.topic} />
                {item.lastReview && !item.lastReview.correct && (
                  <details open>
                    <summary>{t("上次重溫", "Last review")}</summary>
                    <Explain topic={item.topic} s={item.lastReview.solution} />
                  </details>
                )}
              </>
            )
          )}
        </article>
      ))}
    </div>
  );
}
