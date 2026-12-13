import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Crown,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import verbs from "./verb-table.json";
import "./verb-match.css";

export type VerbPlace = {
  studentId: string;
  name: string;
  zh: string;
  no: string;
  place: number;
  level: number;
  mode: "past" | "participle";
  elapsedMs: number;
  prize: number;
};
export type VerbSummary = {
  weekStart: string;
  cutoff: string;
  nextWeekAt: string;
  serverNow: string;
  studentId: string;
  weeklyPoints: number;
  weeklyLimit: number;
  finalized: boolean;
  activeRunId: string | null;
  leaderboard: VerbPlace[];
  previous: {
    weekStart: string;
    finalizedAt: string;
    leaderboard: VerbPlace[];
  } | null;
};
type Tile = { id: string; word: string };
type Run = {
  id: string;
  challengeId: string;
  challengePoints: number;
  bestLevel: number;
  mode: "past" | "participle";
  level: number;
  round: number;
  total: number;
  matched: number;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  status: "active" | "completed" | "expired" | "abandoned";
  elapsedMs: number | null;
  awardedPoints: number;
  left: Tile[];
  right: Tile[];
};
type Match = { leftId: string; rightId: string };
const levels = [
  { seconds: 90, pairs: 20 },
  { seconds: 70, pairs: 30 },
  { seconds: 60, pairs: 35 },
  { seconds: 40, pairs: 40 },
];
const time = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.ceil(s % 60)).padStart(2, "0")}`;
const elapsed = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

function Board({
  rows,
  title,
  studentId,
  lang,
}: {
  rows: VerbPlace[];
  title: string;
  studentId: string;
  lang: "zh" | "en";
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return (
    <section className="vm-ranking" aria-label={title}>
      <div className="vm-section-head">
        <h3>
          <Trophy size={20} /> {title}
        </h3>
        <span>{t("兩款共用一榜", "One shared leaderboard")}</span>
      </div>
      {!rows.length ? (
        <p className="vm-empty">
          {t(
            "排行榜等待第一位挑戰者。完成一局，留下你的名字！",
            "Be the first challenger. Complete a level to join the leaderboard!",
          )}
        </p>
      ) : (
        <ol>
          {rows.map((row) => (
            <li
              key={row.studentId}
              className={row.studentId === studentId ? "vm-you" : ""}
            >
              <b className={"vm-place vm-place-" + row.place}>
                {row.place <= 3 ? <Crown size={18} /> : null}
                {row.place}
              </b>
              <span className="vm-player">
                <strong>
                  {row.name}
                  {row.studentId === studentId && (
                    <small> {t("你", "You")}</small>
                  )}
                </strong>
                <small>
                  {t("學號", "No.")} {row.no} ·{" "}
                  {row.mode === "past" ? "Past tense" : "Past participle"}
                </small>
              </span>
              <span className="vm-record">
                <strong>Lv.{row.level}</strong>
                <small>{elapsed(row.elapsedMs)}</small>
              </span>
              <b className="vm-prize">
                {row.prize ? `+${row.prize}` : "—"}
                <Star size={15} />
              </b>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function VerbMatch({
  initialSummary,
  lang,
  onBack,
  onRefresh,
}: {
  initialSummary: VerbSummary;
  lang: "zh" | "en";
  onBack: () => void;
  onRefresh: () => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [summary, setSummary] = useState(initialSummary);
  const [mode, setMode] = useState<"past" | "participle">("past");
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState<{ left?: Tile; right?: Tile }>({});
  const [matches, setMatches] = useState<Match[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [terminalMatched, setTerminalMatched] = useState(0);
  const [closed, setClosed] = useState(
    Date.parse(initialSummary.serverNow) >= Date.parse(initialSummary.cutoff),
  );
  const pending = useRef(false);
  const retry = useRef<Record<string, unknown> | null>(null);
  const deadline = useRef(0);
  const timeoutChecked = useRef(false);
  const mounted = useRef(true);
  const gamePanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (run?.status === "active") {
      const frame = requestAnimationFrame(() => {
        gamePanel.current?.scrollIntoView({ block: "start" });
        gamePanel.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [run?.id]);

  async function call(body: Record<string, unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    retry.current = body;
    try {
      const response = await apiFetch({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as {
        verbRun?: Run;
        verbSummary?: VerbSummary;
        error?: string;
      };
      if (!mounted.current) return;
      if (!response.ok) {
        retry.current = null;
        setError(
          response.status === 401
            ? t(
                "登入已過期，請重新登入。",
                "Your session expired. Please sign in again.",
              )
            : data.error === "VERB_WEEK_CLOSED"
              ? t(
                  "本週已結算，下週一 00:00 再挑戰！",
                  "This week is finalized. Try again on Monday at 00:00.",
                )
              : data.error === "VERB_CLASS_FORBIDDEN"
                ? t(
                    "此活動只供 5Blue 學生參加。",
                    "This activity is for 5Blue students.",
                  )
                : t(
                    "未能確認這次操作，請返回再試。",
                    "Unable to confirm this action. Please return and try again.",
                  ),
        );
        return;
      }
      retry.current = null;
      if (data.verbSummary) {
        setSummary(data.verbSummary);
        setClosed(
          Date.parse(data.verbSummary.serverNow) >=
            Date.parse(data.verbSummary.cutoff),
        );
      }
      if (data.verbRun) {
        const next = data.verbRun;
        deadline.current =
          performance.now() +
          Math.max(0, Date.parse(next.expiresAt) - Date.parse(next.serverNow));
        setRemaining(
          Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)),
        );
        setRun(next);
        setMode(next.mode);
        setTerminalMatched(
          next.status !== "active" && next.id === run?.id
            ? Math.max(next.matched, run.matched + matches.length)
            : next.matched,
        );
        setSelected({});
        setMatches([]);
        setWrong([]);
        setFeedback("");
        timeoutChecked.current = next.status !== "active";
        if (
          next.status !== "active" ||
          next.challengePoints > (run?.challengePoints ?? 0)
        )
          onRefresh();
      }
      return data;
    } catch {
      if (mounted.current)
        setError(
          t(
            "連線中斷，計時會繼續。按重試以確認同一操作。",
            "Connection lost. The timer keeps running. Retry to confirm the same action.",
          ),
        );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const callRef = useRef(call);
  useEffect(() => {
    callRef.current = call;
  });
  useEffect(() => {
    if (!run || run.status !== "active") return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil((deadline.current - performance.now()) / 1000),
      );
      setRemaining(seconds);
      if (
        seconds === 0 &&
        !pending.current &&
        !retry.current &&
        !timeoutChecked.current
      ) {
        timeoutChecked.current = true;
        void callRef.current({ action: "verb_state", runId: run.id });
      }
    }, 100);
    return () => clearInterval(timer);
  }, [run?.id, run?.status]);
  useEffect(() => {
    if (run?.status === "active") return;
    const timer = window.setInterval(() => {
      void callRef.current({ action: "verb_summary" });
    }, 15000);
    return () => clearInterval(timer);
  }, [run?.status]);
  useEffect(() => {
    if (!wrong.length) return;
    const timer = window.setTimeout(() => setWrong([]), 450);
    return () => clearTimeout(timer);
  }, [wrong]);

  function choose(side: "left" | "right", tile: Tile) {
    if (
      !run ||
      run.status !== "active" ||
      busy ||
      pending.current ||
      remaining <= 0 ||
      retry.current
    )
      return;
    const next = { ...selected, [side]: tile };
    if (!next.left || !next.right) {
      setSelected(next);
      return;
    }
    setSelected({});
    const entry = verbs.find((v) => v[0] === next.left!.word);
    if (!entry || entry[run.mode === "past" ? 1 : 2] !== next.right.word) {
      // Keep the timed game responsive. The server checks both tiles against this round.
      if (entry)
        void apiFetch({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verb_miss",
            runId: run.id,
            round: run.round,
            leftId: next.left.id,
            rightId: next.right.id,
          }),
        }).catch(() => undefined);
      setWrong([next.left.id, next.right.id]);
      setFeedback(
        t("再試一次，你可以的！", "Try another pair. You've got this!"),
      );
      return;
    }
    const updated = [
      ...matches,
      { leftId: next.left.id, rightId: next.right.id },
    ];
    setMatches(updated);
    setFeedback(t("配對正確！", "A perfect match!"));
    if (updated.length === 5)
      void call({
        action: "verb_round",
        runId: run.id,
        round: run.round,
        matches: updated,
      });
  }
  async function leave() {
    if (pending.current) return;
    if (run?.status === "active") {
      const result = await call({ action: "verb_abandon", runId: run.id });
      if (!result) return;
    }
    onBack();
  }
  const playing = run?.status === "active";
  const errorNotice = error && (
    <div className="vm-error" role="alert">
      <span>{error}</span>
      {retry.current && (
        <button
          disabled={busy}
          onClick={() => retry.current && void call(retry.current)}
        >
          <RefreshCw size={16} /> {t("重試", "Retry")}
        </button>
      )}
    </div>
  );
  const dateLabel = (value: string) =>
    new Date(value).toLocaleString(lang === "zh" ? "zh-HK" : "en-GB", {
      timeZone: "Asia/Hong_Kong",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  return (
    <section className="verb-match">
      <button className="vm-back" disabled={busy} onClick={() => void leave()}>
        <ArrowLeft size={17} /> {t("返回自學園地", "Back to English Garden")}
      </button>
      <header className="vm-header">
        <div>
          <span className="vm-kicker">
            <Sparkles size={15} /> 5BLUE EXCLUSIVE
          </span>
          <h2>{t("動詞對對碰", "Verb Match Madness")}</h2>
          <p>
            {t(
              "眼明手快，讓動詞變化成為你的強項。",
              "Think fast. Match smart. Make verbs your superpower.",
            )}
          </p>
        </div>
        <div className="vm-week-points">
          <Star />
          <strong>
            {summary.weeklyPoints}
            <small> / 5</small>
          </strong>
          <span>{t("本週完成獎勵", "Weekly completion points")}</span>
        </div>
      </header>
      {!playing && errorNotice}
      {run ? (
        playing ? (
          <div className="vm-game" ref={gamePanel} tabIndex={-1}>
            <div className="vm-game-head">
              <span>
                LEVEL {run.level} ·{" "}
                {run.mode === "past" ? "PAST TENSE" : "PAST PARTICIPLE"}
              </span>
              <strong className={remaining <= 10 ? "vm-urgent" : ""}>
                <Clock size={23} />
                {time(remaining)}
              </strong>
            </div>
            {errorNotice}
            {run.bestLevel > 0 && (
              <div className="vm-auto-pass" role="status">
                <Check size={18} />
                <span>
                  {t(
                    `已通過 Level ${run.bestLevel}，自動升上 Level ${run.level}。`,
                    `Level ${run.bestLevel} cleared. Automatically advanced to Level ${run.level}.`,
                  )}
                  {run.challengePoints > 0 && (
                    <strong>
                      {t(
                        "本次挑戰已獲 +1 分",
                        "+1 point earned in this challenge",
                      )}
                    </strong>
                  )}
                </span>
              </div>
            )}
            <div className="vm-progress-label">
              <b>
                {run.matched + matches.length} / {run.total} {t("對", "pairs")}
              </b>
              <span>
                {busy
                  ? t("正在確認配對…", "Checking matches…")
                  : t(
                      "點選兩欄相配的詞語",
                      "Tap a matching word in each column",
                    )}
              </span>
            </div>
            <progress
              value={run.matched + matches.length}
              max={run.total}
              aria-label={t("配對進度", "Matching progress")}
            />
            <div className="vm-columns">
              {(["left", "right"] as const).map((side) => (
                <div key={side}>
                  <h3>
                    {side === "left"
                      ? t("動詞原形", "Base form")
                      : run.mode === "past"
                        ? t("過去式", "Past tense")
                        : t("過去分詞", "Past participle")}
                  </h3>
                  {run[side].map((tile) => {
                    const done = matches.some(
                      (pair) =>
                        pair[side === "left" ? "leftId" : "rightId"] ===
                        tile.id,
                    );
                    return (
                      <button
                        key={tile.id}
                        className={
                          "vm-tile" +
                          (done ? " vm-matched" : "") +
                          (selected[side]?.id === tile.id
                            ? " vm-selected"
                            : "") +
                          (wrong.includes(tile.id) ? " vm-wrong" : "")
                        }
                        aria-pressed={selected[side]?.id === tile.id}
                        disabled={
                          done ||
                          busy ||
                          remaining <= 0 ||
                          Boolean(retry.current)
                        }
                        onClick={() => choose(side, tile)}
                      >
                        {tile.word}
                        {done && <Check size={19} />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="vm-feedback" role="status">
              {feedback ||
                t(
                  "選一個原形，再找它的好拍檔。",
                  "Choose a base form and find its partner.",
                )}
            </p>
            <p className="vm-note">
              {t(
                "每組 5 對，配對成功即補上新一組。計時期間不能暫停。",
                "Match all five pairs to reveal the next set. The timer cannot be paused.",
              )}
            </p>
            <button
              className="vm-quit"
              disabled={busy}
              onClick={() =>
                void call({ action: "verb_abandon", runId: run.id })
              }
            >
              <X size={15} />
              {t("結束這局", "End this attempt")}
            </button>
          </div>
        ) : (
          <div className="vm-result" role="status">
            <div className="vm-result-icon">
              {run.status === "completed" ? (
                <Trophy size={42} />
              ) : (
                <Clock size={42} />
              )}
            </div>
            <h3>
              {run.status === "completed"
                ? t("全數配對成功！", "Every pair matched!")
                : run.status === "expired"
                  ? t("時間到！再來挑戰吧。", "Time's up. Try again!")
                  : t("這局已結束", "Attempt ended")}
            </h3>
            <p>
              Level {run.level} ·{" "}
              {run.mode === "past" ? "Past tense" : "Past participle"} ·{" "}
              {Math.max(run.matched, terminalMatched)}/{run.total}
            </p>
            <p>
              {run.bestLevel > 0
                ? t(
                    `本次最高完成 Level ${run.bestLevel}`,
                    `Highest level completed in this challenge: ${run.bestLevel}`,
                  )
                : t("尚未完成 Level 1", "Level 1 has not been completed yet")}
            </p>
            {run.status === "completed" && (
              <>
                <strong className="vm-result-time">
                  {elapsed(run.elapsedMs!)}
                </strong>
              </>
            )}
            <p>
              {run.challengePoints > 0
                ? t(
                    "本次挑戰已獲 +1 分，最高完成 Level 已計入本週排名。",
                    "+1 point earned in this challenge. Your highest completed level counts toward this week's ranking.",
                  )
                : run.bestLevel < 2
                  ? t(
                      "至少完成 Level 2 才可獲得 1 分，再挑戰吧！",
                      "Complete at least Level 2 to earn 1 point. Try again!",
                    )
                  : t(
                      "本週完成獎勵已達 5 分；這次成績仍可刷新排名！",
                      "Your weekly 5-point cap is reached. This result can still improve your rank!",
                    )}
            </p>
            <div className="vm-result-actions">
              <button
                className="button"
                disabled={busy || closed}
                onClick={() =>
                  void call({
                    action: "verb_start",
                    mode: run.mode,
                    requestId: crypto.randomUUID(),
                  })
                }
              >
                <RefreshCw size={17} />{" "}
                {t("重新從 Level 1 挑戰", "Restart from Level 1")}
              </button>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setRun(null)}
              >
                {t("選擇模式及排行榜", "Modes & leaderboard")}
              </button>
            </div>
          </div>
        )
      ) : (
        <>
          <div
            className="vm-modes"
            role="group"
            aria-label={t("選擇配對模式", "Choose matching mode")}
          >
            {(["past", "participle"] as const).map((m, i) => (
              <button
                key={m}
                className={mode === m ? "active" : ""}
                aria-pressed={mode === m}
                disabled={busy}
                onClick={() => setMode(m)}
              >
                <span>0{i + 1}</span>
                <div>
                  <strong>{t(`對對碰 ${i + 1}`, `Match ${i + 1}`)}</strong>
                  <b>{m === "past" ? "Past tense" : "Past participle"}</b>
                  <small>{m === "past" ? "eat → ate" : "eat → eaten"}</small>
                </div>
                <Check size={20} />
              </button>
            ))}
          </div>
          <p className="vm-route-note">
            {t(
              "挑戰路線 · 通過後自動進級，無須選級",
              "Your route · Advance automatically after each level",
            )}
          </p>
          <div
            className="vm-levels"
            aria-label={t("自動進級路線", "Automatic level progression")}
          >
            {levels.map((l, i) => (
              <div key={i} className={i === 0 ? "active" : ""}>
                <span>LEVEL {i + 1}</span>
                <strong>{time(l.seconds)}</strong>
                <small>
                  {l.pairs} {t("對", "pairs")}
                </small>
                {i >= 2 && (
                  <b>
                    <Crown size={12} /> {t("冠亞軍資格", "Top-two eligible")}
                  </b>
                )}
              </div>
            ))}
          </div>
          <div className="vm-start-row">
            <p>
              {t(
                "每次從 Level 1 開始，通過後自動升級 · 可無限挑戰",
                "Always start at Level 1 and advance automatically · Unlimited attempts",
              )}
              <small>
                {t(
                  "每次挑戰至少完成 Level 2 才得 1 分；同次升級不重複加分。兩款共用每週 5 分上限。",
                  "Complete at least Level 2 for 1 point per challenge. Higher levels earn no extra completion points. Both modes share a weekly cap of 5.",
                )}
              </small>
            </p>
            <button
              className="button"
              disabled={busy || closed}
              onClick={() =>
                void call({
                  action: "verb_start",
                  mode,
                  requestId: crypto.randomUUID(),
                })
              }
            >
              {busy
                ? t("準備中…", "Preparing…")
                : closed
                  ? t("本週已結算", "Week finalized")
                  : t("開始挑戰", "Start challenge")}
              <ArrowRight size={18} />
            </button>
          </div>
          {summary.activeRunId && (
            <button
              className="vm-resume"
              disabled={busy}
              onClick={() =>
                void call({ action: "verb_state", runId: summary.activeRunId })
              }
            >
              {t(
                "繼續尚未結束的一局（計時持續）",
                "Resume your active attempt (timer continues)",
              )}
            </button>
          )}
        </>
      )}
      {!playing && (
        <>
          <section className="vm-championship">
            <div>
              <span className="vm-kicker">WEEKLY CHAMPIONSHIP</span>
              <h3>{t("每週爭霸戰", "Race for the weekly crown")}</h3>
              <p>
                <Clock size={15} />
                {t(
                  "星期日 23:59 結算 · 香港時間",
                  "Finalized Sunday 23:59 · Hong Kong time",
                )}
              </p>
              <small>
                {dateLabel(summary.cutoff)}{" "}
                {t(
                  "截止；下週一 00:00 開始新一週。",
                  "cutoff. A new week starts Monday 00:00.",
                )}
              </small>
            </div>
            <div className="vm-awards">
              {[40, 30, 20, 10].map((p, i) => (
                <div key={p}>
                  <Crown size={18} />
                  <span>{["1st", "2nd", "3rd", "4th"][i]}</span>
                  <strong>+{p}</strong>
                </div>
              ))}
            </div>
            <p className="vm-rules">
              {t(
                "按最高完成 Level 排名，同 Level 比完成時間；再相同則較早達成者優先。每人只取兩款中的最佳成績，領一次名次獎勵。冠、亞軍最少達 Level 3，資格不足名次留空。未完成不計排名及加分。",
                "Ranked by highest completed level, then fastest time, then earliest achievement. Only your best result across both modes counts, with one prize per student. First and second require Level 3 or above; unqualified places stay vacant. Unfinished attempts earn no points or rank.",
              )}
            </p>
          </section>
          <Board
            studentId={summary.studentId}
            lang={lang}
            rows={summary.leaderboard}
            title={
              summary.finalized || closed
                ? t("本週最終排名", "Final weekly results")
                : t("本週即時排名", "This week's live leaderboard")
            }
          />
          {summary.previous && (
            <Board
              studentId={summary.studentId}
              lang={lang}
              rows={summary.previous.leaderboard}
              title={t(
                `上週結算 · ${summary.previous.weekStart}`,
                `Previous results · ${summary.previous.weekStart}`,
              )}
            />
          )}
          <details className="vm-wordbank">
            <summary>
              {t("溫習動詞表 · 45 個動詞", "Review the verb table · 45 verbs")}
            </summary>
            <div className="vm-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Base form</th>
                    <th>Past tense</th>
                    <th>Past participle</th>
                    <th>{t("意思", "Meaning")}</th>
                  </tr>
                </thead>
                <tbody>
                  {verbs.map((v) => (
                    <tr key={v[0]}>
                      {v.map((cell, i) => (
                        <td key={i}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {t(
                "be → was / were；read 的過去式和過去分詞讀音與 red 相同。",
                "be → was / were. The past and past participle of read are pronounced like red.",
              )}
            </p>
          </details>
        </>
      )}
    </section>
  );
}
