import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  Lightbulb,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  improvement,
  exerciseContext,
  sameAnalysisFilter,
  isAcademicEvidence,
  learningAdvice,
  skillNames,
  unitLabel,
  type AnalyticsFilter,
  type AnalyticsReport,
  type AnalysisIssue,
} from "./analytics-model";
import "./teacher-analytics.css";

type Member = { id: string; zh: string; en: string; class: string; no: string };
type Lang = "zh" | "en";
const percent = (value: number | null) => (value === null ? "—" : `${value}%`);
const points = (value: number | null) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${value}`;
function initialFilter(now: string): AnalyticsFilter {
  const to = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
  const from = new Date(to + "T00:00:00Z");
  from.setUTCDate(from.getUTCDate() - 29);
  return {
    from: from.toISOString().slice(0, 10),
    to,
    classId: "",
    studentId: "",
    unit: "",
    mode: "latest",
  };
}
function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="analysis-bar"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
function exportStudents(report: AnalyticsReport, lang: Lang) {
  const rows = [
    lang === "zh"
      ? [
          "班別",
          "學號",
          "學生",
          "已交份數",
          "分析份數",
          "答對",
          "總題數",
          "答對率%",
          "期內首份%",
          "期內最新%",
        ]
      : [
          "Class",
          "Number",
          "Student",
          "Submitted attempts",
          "Analysed attempts",
          "Correct",
          "Questions",
          "Accuracy %",
          "First %",
          "Latest %",
        ],
    ...report.students.map((s) => [
      s.class,
      s.no,
      lang === "zh" ? s.zh : s.en,
      s.attempts,
      s.analysed_attempts,
      s.correct,
      s.total,
      s.accuracy ?? "",
      s.firstAccuracy ?? "",
      s.latestAccuracy ?? "",
    ]),
  ];
  const csv =
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((v) => {
            let value = String(v);
            if (/^[=+\-@\t\r]/.test(value)) value = "'" + value;
            return '"' + value.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `practice-analysis-${report.generatedAt.slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TeacherAnalytics({
  students,
  classes,
  viewerId,
  lang,
  serverTime,
  onExpired,
}: {
  students: Member[];
  classes: string[];
  viewerId: string;
  lang: Lang;
  serverTime?: string;
  onExpired: () => Promise<void>;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const name = (s: { zh: string; en: string }) => (lang === "zh" ? s.zh : s.en);
  const [draft, setDraft] = useState<AnalyticsFilter>(() =>
    initialFilter(serverTime ?? new Date().toISOString()),
  );
  const [report, setReport] = useState<AnalyticsReport | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const [search, setSearch] = useState(""),
    [showAllIssues, setShowAllIssues] = useState(false);
  const request = useRef<AbortController | null>(null);
  const applied = useRef(draft);
  function updateFilter<K extends keyof AnalyticsFilter>(
    key: K,
    value: AnalyticsFilter[K],
  ) {
    setDraft((old) => ({ ...old, [key]: value }));
  }
  const load = useCallback(
    async (filters: AnalyticsFilter) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      applied.current = filters;
      setLoading(true);
      setError("");
      setShowAllIssues(false);
      try {
        const response = await apiFetch({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "study_analytics", ...filters }),
          signal: controller.signal,
        });
        const body = (await response.json()) as {
          studyAnalytics?: AnalyticsReport;
          error?: string;
        };
        if (controller.signal.aborted || request.current !== controller) return;
        if (response.status === 401) {
          await onExpired();
          return;
        }
        if (!response.ok || !body.studyAnalytics) {
          setError(body.error ?? "LOAD_FAILED");
          return;
        }
        setReport(body.studyAnalytics);
      } catch {
        if (!controller.signal.aborted) setError("LOAD_FAILED");
      } finally {
        if (!controller.signal.aborted && request.current === controller)
          setLoading(false);
      }
    },
    [viewerId, onExpired],
  );
  useEffect(() => {
    void load(applied.current);
    return () => request.current?.abort();
  }, [load]);
  const members = students.filter((s) =>
    draft.classId ? s.class === draft.classId : s.class !== "7A",
  );
  const filteredStudents =
    report?.students.filter((s) =>
      `${s.zh} ${s.en} ${s.class} ${s.no}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) ?? [];
  const academic = report?.exercises.filter(isAcademicEvidence) ?? [];
  const strong = [...academic]
    .filter((e) => e.accuracy >= 80)
    .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total)
    .slice(0, 3);
  const weak = [...academic]
    .filter((e) => e.accuracy < 80)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)
    .slice(0, 3);
  const dirty = report && !sameAnalysisFilter(draft, report.filters);
  const date = (value: string) =>
    new Intl.DateTimeFormat(lang === "zh" ? "zh-HK" : "en-GB", {
      timeZone: "Asia/Hong_Kong",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  const change = report
    ? improvement(report.summary.firstAccuracy, report.summary.latestAccuracy)
    : null;
  function selectStudent(id: string) {
    const next = { ...applied.current, studentId: id };
    setDraft(next);
    setSearch("");
    void load(next);
    document.getElementById("analysis-top")?.scrollIntoView({ block: "start" });
  }
  function preset(days: number | null) {
    if (days === null) {
      setDraft((old) => ({ ...old, from: "", to: "" }));
      return;
    }
    const range = initialFilter(serverTime ?? new Date().toISOString());
    const start = new Date(range.to + "T00:00:00Z");
    start.setUTCDate(start.getUTCDate() - days + 1);
    setDraft((old) => ({
      ...old,
      from: start.toISOString().slice(0, 10),
      to: range.to,
    }));
  }
  return (
    <section className="teacher-analysis" id="analysis-top">
      <div className="analysis-intro">
        <div>
          <span className="study-eyebrow">LEARNING INSIGHTS</span>
          <h2>
            <BarChart3 size={26} />
            {t(
              "把作答紀錄，變成下一步教學。",
              "Turn practice into the next teaching step.",
            )}
          </h2>
          <p>
            {t(
              "看清答對率、找出學習線索，為每位學生安排適合的下一步。",
              "See accuracy, find learning patterns and plan a useful next step for each student.",
            )}
          </p>
        </div>
        <span className="analysis-sticker">
          GROW
          <br />
          TOGETHER ✦
        </span>
      </div>
      <form
        className="panel analysis-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.from && draft.to && draft.from > draft.to) {
            setError("INVALID_ANALYSIS_FILTER");
            return;
          }
          void load({ ...draft });
        }}
      >
        <div className="analysis-filter-grid">
          <label>
            {t("班別／組別", "Class / group")}
            <select
              value={draft.classId}
              onChange={(e) => {
                const classId = e.currentTarget.value;
                setDraft((old) => ({
                  ...old,
                  classId,
                  studentId: "",
                }));
              }}
            >
              <option value="">{t("全部正式班別", "All real classes")}</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                  {c === "7A" ? t("（測試班）", " (test)") : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("學生", "Student")}
            <select
              value={draft.studentId}
              onChange={(e) => updateFilter("studentId", e.currentTarget.value)}
            >
              <option value="">{t("全部學生", "All students")}</option>
              {members.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.class} · {s.no} · {name(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("練習單元", "Practice unit")}
            <select
              value={draft.unit}
              onChange={(e) => updateFilter("unit", e.currentTarget.value)}
            >
              <option value="">{t("全部單元", "All units")}</option>
              {report?.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {unitLabel(u.id, lang)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("分析方式", "Analysis basis")}
            <select
              value={draft.mode}
              onChange={(e) =>
                updateFilter(
                  "mode",
                  e.currentTarget.value as AnalyticsFilter["mode"],
                )
              }
            >
              <option value="latest">
                {t("每人每組最新一份", "Latest per student / exercise")}
              </option>
              <option value="all">
                {t("全部已交練習（含重做）", "All submitted attempts")}
              </option>
            </select>
          </label>
          <label>
            {t("開始日期（香港時間）", "From (Hong Kong time)")}
            <input
              type="date"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(e) => updateFilter("from", e.currentTarget.value)}
            />
          </label>
          <label>
            {t("結束日期（包括當日）", "To (inclusive)")}
            <input
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => updateFilter("to", e.currentTarget.value)}
            />
          </label>
        </div>
        <div className="analysis-filter-actions">
          <div className="analysis-presets">
            <button type="button" onClick={() => preset(7)}>
              {t("最近 7 日", "Last 7 days")}
            </button>
            <button type="button" onClick={() => preset(30)}>
              {t("最近 30 日", "Last 30 days")}
            </button>
            <button type="button" onClick={() => preset(null)}>
              {t("全部時間", "All time")}
            </button>
          </div>
          {dirty && (
            <span className="analysis-small">
              {t("篩選尚未套用", "Filters not applied yet")}
            </span>
          )}
          <button className="button primary" type="submit" disabled={loading}>
            <Search size={16} />
            {t("套用分析", "Apply analysis")}
          </button>
          <button
            className="button"
            type="button"
            disabled={loading}
            onClick={() => void load(applied.current)}
            aria-label={t("更新分析", "Refresh analysis")}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <p className="analysis-small">
          {t(
            "預設不包含 7A 測試班。日期以交卷時間計算；答對率＝答對題數 ÷ 總題數，包含沒有加分的已交練習。",
            "The default excludes the 7A test class. Dates use submission time. Accuracy = correct answers ÷ questions, including completed attempts that earned no points.",
          )}
        </p>
      </form>
      {loading && (
        <div className="panel analysis-loading" role="status">
          <RefreshCw className="spin" size={25} />
          {t("正在分析作答紀錄…", "Analysing practice records…")}
        </div>
      )}
      {error && !loading && (
        <div className="panel analysis-error" role="alert">
          <p>
            {error === "INVALID_ANALYSIS_FILTER"
              ? t("請檢查日期及篩選條件。", "Check the dates and filters.")
              : t(
                  "未能載入分析，請重試。",
                  "Unable to load analysis. Please retry.",
                )}
          </p>
          <button className="button" onClick={() => void load(applied.current)}>
            {t("重試", "Retry")}
          </button>
        </div>
      )}
      {report && !loading && !error && (
        <>
          <div className="analysis-report-caption">
            <strong>
              {report.filters.studentId
                ? name(
                    students.find((s) => s.id === report.filters.studentId) ?? {
                      zh: "學生分析",
                      en: "Student analysis",
                    },
                  )
                : report.filters.classId ||
                  t("全部正式班別", "All real classes")}
              {report.filters.unit
                ? ` · ${unitLabel(report.filters.unit, lang)}`
                : ""}
            </strong>
            <span>
              {t("更新於 ", "Updated ")}
              {date(report.generatedAt)} ·{" "}
              {report.filters.mode === "latest"
                ? t("最新成績", "Latest results")
                : t("全部作答", "All attempts")}
            </span>
          </div>
          <div className="analysis-kpis">
            <article className="analysis-kpi lavender">
              <CheckCircle2 />
              <span>{t("整體答對率", "Answer accuracy")}</span>
              <strong>{percent(report.summary.accuracy)}</strong>
              <small>
                {report.summary.correct} / {report.summary.total}{" "}
                {t("題正確", "correct answers")}
              </small>
            </article>
            <article className="analysis-kpi mint">
              <Users />
              <span>{t("參與學生", "Students practising")}</span>
              <strong>
                {report.summary.activeStudents}
                <small> / {report.summary.students}</small>
              </strong>
              <small>
                {report.summary.students - report.summary.activeStudents}{" "}
                {t("人期內未交練習", "with no submission in this period")}
              </small>
            </article>
            <article className="analysis-kpi peach">
              <BarChart3 />
              <span>{t("納入分析", "Attempts analysed")}</span>
              <strong>{report.summary.analysedAttempts}</strong>
              <small>
                {t(
                  `期內共 ${report.summary.rawAttempts} 份已交練習`,
                  `From ${report.summary.rawAttempts} submitted attempts`,
                )}
              </small>
            </article>
            <article className="analysis-kpi lemon">
              <TrendingUp />
              <span>{t("同練習期內變化", "Change on repeated exercises")}</span>
              <strong>
                {points(change)}
                {change !== null && <small> pp</small>}
              </strong>
              <small>
                {change === null
                  ? t("尚無期內重做比較", "No repeated exercise to compare")
                  : t(
                      `${percent(report.summary.firstAccuracy)} 首份 → ${percent(report.summary.latestAccuracy)} 最新`,
                      `${percent(report.summary.firstAccuracy)} first → ${percent(report.summary.latestAccuracy)} latest`,
                    )}
              </small>
            </article>
          </div>
          {!report.summary.analysedAttempts ? (
            <div className="panel analysis-empty">
              <BookEmpty />
              <h3>
                {t(
                  "這個範圍暫未有已交練習",
                  "No submitted practice in this selection",
                )}
              </h3>
              <p>
                {t(
                  "可放寬日期、改選班別或查看全部時間。未交練習不會當作零分，也不會列作弱項。",
                  "Try a wider date range, another class or all time. Unsubmitted work is not treated as zero accuracy or a weakness.",
                )}
              </p>
            </div>
          ) : (
            <>
              <div className="analysis-two-columns">
                <section className="panel analysis-card">
                  <h3>
                    <CheckCircle2 />
                    {t("目前強項", "Current strengths")}
                  </h3>
                  <p className="analysis-small">
                    {t(
                      "非遊戲／朗讀練習中，答對率達 80% 的項目。",
                      "Academic exercises with at least 80% accuracy; game and speaking gates are separate.",
                    )}
                  </p>
                  {strong.length ? (
                    strong.map((e) => (
                      <div className="analysis-strength" key={e.id}>
                        <div>
                          <strong>{name(e)}</strong>
                          <small>{exerciseContext(e, lang)}</small>
                          <small>
                            {e.correct}/{e.total} · {e.learners}{" "}
                            {t("位學生", "students")}
                            {e.total < 10
                              ? ` · ${t("樣本較少，先作初步觀察", "small sample; initial observation")}`
                              : ""}
                          </small>
                        </div>
                        <b>{percent(e.accuracy)}</b>
                      </div>
                    ))
                  ) : (
                    <p>
                      {t(
                        academic.length === 0
                          ? "暫只有遊戲或朗讀紀錄；先完成學科練習，再評估強項。"
                          : "暫未有達 80% 的學科項目；先按下方錯題安排短練習。",
                        academic.length === 0
                          ? "Only game or speaking records are available. Complete an academic exercise before assessing strengths."
                          : "No academic item has reached 80% yet. Start with short practice based on the missed questions below.",
                      )}
                    </p>
                  )}
                </section>
                <section className="panel analysis-card">
                  <h3>
                    <Target />
                    {t("優先改善項目", "Priority practice areas")}
                  </h3>
                  {weak.length ? (
                    weak.map((e) => (
                      <article className="analysis-advice" key={e.id}>
                        <div>
                          <strong>{name(e)}</strong>
                          <b>{percent(e.accuracy)}</b>
                        </div>
                        <small>{exerciseContext(e, lang)}</small>
                        <p>{learningAdvice(e, lang)}</p>
                        <small>
                          {e.correct}/{e.total} {t("題正確", "correct")}
                          {e.total < 10
                            ? ` · ${t("樣本較少，宜再確認", "small sample; confirm with more work")}`
                            : ""}
                        </small>
                      </article>
                    ))
                  ) : (
                    <p>
                      {t(
                        academic.length === 0
                          ? "暫未有學科作答證據。可先做圖片配詞、句子填空或時態練習，了解需要改善的地方。"
                          : "已作答的學科項目目前均達 80%。可用新情境短測驗檢查能否靈活運用；未練習的單元仍未有證據。",
                        academic.length === 0
                          ? "No academic answer evidence yet. Try picture matching, sentence gaps or tense practice to identify learning needs."
                          : "The attempted academic items are at least 80%. Use a short task in a new context to check transfer; unattempted units have no evidence yet.",
                      )}
                    </p>
                  )}
                </section>
              </div>
              <section className="panel analysis-card">
                <div className="analysis-section-heading">
                  <div>
                    <h3>
                      <BarChart3 />
                      {t("能力線索", "Skill patterns")}
                    </h3>
                    <p className="analysis-small">
                      {t(
                        "時態每題分開檢查動詞與時間詞；整題須兩者均正確才計入總答對率。",
                        "Tense items split verb and time-clue accuracy. Both must be correct for the whole question.",
                      )}
                    </p>
                  </div>
                </div>
                <div className="analysis-skill-grid">
                  {report.skills.map((s) => (
                    <div className="analysis-skill" key={s.level + s.skill}>
                      <div>
                        <strong>
                          {s.level} ·{" "}
                          {skillNames[s.skill]?.[lang === "zh" ? 0 : 1] ??
                            s.skill}
                        </strong>
                        <b>{percent(s.accuracy)}</b>
                      </div>
                      <Bar
                        value={s.accuracy}
                        label={
                          skillNames[s.skill]?.[lang === "zh" ? 0 : 1] ??
                          s.skill
                        }
                      />
                      <small>
                        {s.correct}/{s.total} {t("次正確", "correct")}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
              <div className="analysis-method-note">
                <Lightbulb size={20} />
                <p>
                  {t(
                    "建議根據已儲存答案與題型規則整理。遊戲成績同時受操作及辨認影響；朗讀關卡答對才可前進，100% 只代表完成，不代表首次朗讀正確率。強弱項只描述已作答內容，樣本少時請先個別提問確認。",
                    "Suggestions use saved answers and exercise rules. Games reflect both movement and recognition. Speaking gates require a correct response to advance, so 100% indicates completion, not first-try pronunciation accuracy. Strengths and weaknesses describe attempted content only; confirm small samples with individual questions.",
                  )}
                </p>
              </div>
              <section className="panel analysis-card">
                <div className="analysis-section-heading">
                  <div>
                    <h3>
                      <Target />
                      {t("老師要跟進的問題", "Questions for teacher follow-up")}
                    </h3>
                    <p className="analysis-small">
                      {t(
                        `共 ${report.issueCount} 個錯題項目；按錯誤次數排列，最多列出 30 項。`,
                        `There are ${report.issueCount} missed question items, ordered by errors; up to 30 are listed.`,
                      )}
                    </p>
                  </div>
                </div>
                {!report.issues.length ? (
                  <p>
                    {t(
                      "所選作答沒有錯題。可用新題目確認學生是否能遷移所學。",
                      "No missed questions in the selected work. Use fresh questions to check transfer.",
                    )}
                  </p>
                ) : (
                  <div className="analysis-issues">
                    {report.issues
                      .slice(0, showAllIssues ? 30 : 6)
                      .map((issue) => (
                        <IssueCard key={issue.id} issue={issue} lang={lang} />
                      ))}
                  </div>
                )}
                {report.issues.length > 6 && !showAllIssues && (
                  <button
                    className="button"
                    onClick={() => setShowAllIssues(true)}
                  >
                    {t(
                      `顯示全部 ${report.issues.length} 項`,
                      `Show all ${report.issues.length} items`,
                    )}
                  </button>
                )}
              </section>
              <section className="panel analysis-card">
                <h3>{t("各練習答對率", "Accuracy by exercise")}</h3>
                <div className="analysis-table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("練習", "Exercise")}</th>
                        <th>{t("學生／份數", "Students / attempts")}</th>
                        <th>{t("正確／總題數", "Correct / questions")}</th>
                        <th>{t("答對率", "Accuracy")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.exercises.map((e) => (
                        <tr key={e.id}>
                          <td>
                            <strong>{name(e)}</strong>
                            <small>{exerciseContext(e, lang)}</small>
                            {!isAcademicEvidence(e) && (
                              <small>
                                {t(
                                  "操作／完成指標",
                                  "Movement / completion measure",
                                )}
                              </small>
                            )}
                          </td>
                          <td>
                            {e.learners} / {e.attempts}
                          </td>
                          <td>
                            {e.correct}/{e.total}
                          </td>
                          <td>
                            <strong>{percent(e.accuracy)}</strong>
                            <Bar value={e.accuracy} label={name(e)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
          <section className="panel analysis-card">
            <div className="analysis-section-heading">
              <div>
                <h3>
                  <Users />
                  {t("學生分析", "Student analysis")}
                </h3>
                <p className="analysis-small">
                  {t(
                    "按「查看分析」閱讀該學生的強弱項、改善建議及錯題。",
                    "Choose View analysis for a student's strengths, next steps and missed questions.",
                  )}
                </p>
              </div>
              <button
                className="button"
                onClick={() => exportStudents(report, lang)}
              >
                <Download size={16} />
                {t("匯出 CSV", "Export CSV")}
              </button>
            </div>
            <label className="analysis-search">
              <Search size={16} />
              <input
                value={search}
                placeholder={t(
                  "搜尋姓名、班別或學號",
                  "Search name, class or number",
                )}
                aria-label={t("搜尋學生分析", "Search student analysis")}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="analysis-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("學生", "Student")}</th>
                    <th>{t("已交／分析份數", "Submitted / analysed")}</th>
                    <th>{t("答對率", "Accuracy")}</th>
                    <th>{t("首份 → 最新", "First → latest")}</th>
                    <th>{t("跟進", "Follow-up")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{name(s)}</strong>
                        <small>
                          {s.class} · {s.no}
                        </small>
                      </td>
                      <td>
                        {s.attempts} / {s.analysed_attempts}
                      </td>
                      <td>
                        <strong>{percent(s.accuracy)}</strong>
                        <small>
                          {s.total
                            ? `${s.correct}/${s.total}`
                            : t("期內未交練習", "No submission in period")}
                        </small>
                      </td>
                      <td>
                        {s.firstAccuracy === null
                          ? "—"
                          : `${percent(s.firstAccuracy)} → ${percent(s.latestAccuracy)}`}
                      </td>
                      <td>
                        <button
                          className="button"
                          onClick={() => selectStudent(s.id)}
                        >
                          {t("查看分析", "View analysis")}
                          <ArrowRight size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filteredStudents.length && (
              <p>
                {t("沒有符合搜尋的學生。", "No students match this search.")}
              </p>
            )}
            {report.filters.studentId && (
              <button className="button" onClick={() => selectStudent("")}>
                {t("返回班級分析", "Back to class analysis")}
              </button>
            )}
          </section>
          <section className="panel analysis-card">
            <h3>
              {t(
                "最近已交練習（含重做，最多 20 份）",
                "Recent submitted work (including retries; up to 20)",
              )}
            </h3>
            <div className="analysis-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("學生／時間", "Student / time")}</th>
                    <th>{t("練習", "Exercise")}</th>
                    <th>{t("答對率", "Accuracy")}</th>
                    <th>{t("該次積分", "Points earned")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.recent.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {lang === "zh" ? r.studentZh : r.studentEn}
                        </strong>
                        <small>
                          {r.class} · {date(r.submittedAt)}
                        </small>
                      </td>
                      <td>
                        {r.level} · {name(r)}
                      </td>
                      <td>
                        {r.correct}/{r.total} · {percent(r.accuracy)}
                      </td>
                      <td>+{r.awardedPoints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="analysis-small">
              {t(
                `期內有 ${report.summary.zeroPointAttempts} 份已交練習沒有加分，仍計入作答紀錄。積分受每日上限及重做補差額影響，不能代替答對率。`,
                `${report.summary.zeroPointAttempts} submitted attempts earned no points and remain in the practice history. Daily caps and improvement top-ups affect points, so points are not a substitute for accuracy.`,
              )}
            </p>
          </section>
        </>
      )}
    </section>
  );
}
function BookEmpty() {
  return <BarChart3 size={36} />;
}
function IssueCard({ issue, lang }: { issue: AnalysisIssue; lang: Lang }) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const movement = issue.format === "catch";
  const exercise = {
    id: issue.exerciseId,
    unit: issue.unit,
    format: issue.format,
  };
  return (
    <article className="analysis-issue">
      <div className="analysis-issue-heading">
        <span>
          {exerciseContext(issue, lang)} · {lang === "zh" ? issue.zh : issue.en}
        </span>
        <b>
          {issue.wrong}/{issue.total} {t("次錯誤", "incorrect")} ·{" "}
          {issue.affectedStudents} {t("位學生", "students")}
        </b>
      </div>
      <p className="analysis-question">{issue.question.prompt}</p>
      <p>
        <strong>{t("正確答案：", "Expected: ")}</strong>
        {issue.question.expected}
        {issue.question.indicator && (
          <>
            <br />
            <strong>{t("時間提示詞：", "Time clue: ")}</strong>
            {issue.question.indicator}
          </>
        )}
      </p>
      {issue.question.indicator && (
        <small>
          {t(
            `動詞錯誤 ${issue.verbErrors} 次 · 時間詞錯誤 ${issue.timeErrors} 次（可重疊）`,
            `${issue.verbErrors} verb errors · ${issue.timeErrors} time-clue errors (may overlap)`,
          )}
        </small>
      )}
      <details>
        <summary>
          {t("查看錯答例子及解說", "See answer examples and explanation")}
        </summary>
        {issue.examples?.map((e, i) => (
          <p className="analysis-answer-example" key={e.studentId + i}>
            {lang === "zh" ? e.zh : e.en}：
            {e.given === "__miss__"
              ? t(
                  "未接到／選錯動物或食物",
                  "Missed / caught a different picture",
                )
              : (e.given ?? "—")}
            {e.givenIndicator
              ? ` · ${t("時間詞", "time clue")}: ${e.givenIndicator}`
              : ""}
          </p>
        ))}
        <p>
          {lang === "zh"
            ? issue.question.explanationZh
            : issue.question.explanationEn}
        </p>
      </details>
      <div className="analysis-teacher-action">
        <Lightbulb size={17} />
        <p>
          <strong>
            {issue.affectedStudents >= 3
              ? t("小組重教建議：", "Small-group focus: ")
              : t("個別跟進建議：", "Individual check: ")}
          </strong>
          {movement
            ? t(
                "先讓學生停下圖片並讀出目標詞，再用靜態圖片確認辨認能力；分開觀察操作與詞彙問題。",
                "Pause the pictures and ask the student to read the target word. Check recognition with static pictures before separating movement and vocabulary difficulties.",
              )
            : issue.timeErrors > issue.verbErrors && issue.question.indicator
              ? t(
                  "先不選動詞，讓學生圈出時間詞、解釋時間，再回到動詞選擇。",
                  "First ask the student to identify and explain the time clue without choosing a verb; then return to verb choice.",
                )
              : learningAdvice(exercise, lang)}
        </p>
      </div>
    </article>
  );
}
