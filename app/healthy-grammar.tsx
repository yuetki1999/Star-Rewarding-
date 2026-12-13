import { useEffect, useRef, useState } from "react";
import { readDraft, useSaveDraft } from "./study-draft";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  MessageCircle,
  Mic,
  Pencil,
  RotateCcw,
  Star,
} from "lucide-react";
import type { StudyResponse } from "./self-study";
import { SentenceAudio } from "./study-media";
import { adviceAnswerMatches } from "./should-answer";
import useSpeechRecorder from "./use-speech-recorder";
import "./healthy-grammar.css";

type Lang = "zh" | "en";
type ShouldQuestion = {
  scene: number;
  visual: string;
  verb: string;
  prompt: string;
  options?: string[];
  conversation?: { speaker: string; text: string }[];
  question?: string;
  audioIndex?: number;
  answerText?: string;
  acceptedAnswers?: string[];
  explanationZh?: string;
  explanationEn?: string;
};
export type ShouldAttempt = {
  id: string;
  exerciseId: string;
  family: "grammar";
  format: string;
  unitId: "healthy-grammar";
  level: string;
  zh: string;
  en: string;
  questions: ShouldQuestion[];
};
export type ShouldResult = ShouldAttempt & {
  answers: { text: string }[];
  correct: number;
  total: number;
  percent: number;
  targetPoints: number;
  awardedPoints: number;
};
type Action = (body: Record<string, unknown>) => Promise<StudyResponse | null>;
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

export function AdviceScene({
  index,
  label = "Healthy eating situation",
}: {
  index: number;
  label?: string;
}) {
  return (
    <div
      className="advice-scene"
      role="img"
      aria-label={label}
      data-scene={index}
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}healthy-grammar/scenes.png")`,
        backgroundPosition: `${((index % 4) * 100) / 3}% ${Math.floor(index / 4) * 50}%`,
      }}
    />
  );
}
export function ShouldUnit({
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
    <section className="should-unit" aria-labelledby="should-unit-title">
      <div className="should-unit-heading">
        <div>
          <span className="study-eyebrow">
            P5 · BK 5A · CHAPTER 6 · GRAMMAR
          </span>
          <h3 id="should-unit-title">
            {t("健康建議小夥伴", "Healthy advice buddies")}
          </h3>
          <p>
            {t(
              "用 should / shouldn’t，說出你的健康飲食建議。",
              "Give healthy eating advice with should / shouldn’t.",
            )}
          </p>
          <div className="should-patterns">
            <span>should + {t("動詞原形", "base verb")}</span>
            <span>shouldn’t + {t("動詞原形", "base verb")}</span>
          </div>
        </div>
        <AdviceScene index={11} />
      </div>
      <div className="should-cards">
        {exercises.map((e, i) => {
          const Icon = [CheckCircle2, Pencil, MessageCircle][i] ?? BookOpen;
          return (
            <article className={"should-card should-card-" + i} key={e.id}>
              <span className="should-card-number">
                0{i + 1}
                <Icon size={24} />
              </span>
              <h4>{lang === "zh" ? e.zh : e.en}</h4>
              <p>{lang === "zh" ? e.descriptionZh : e.descriptionEn}</p>
              <div className="should-card-bottom">
                <small>
                  <Star size={14} />
                  {e.todayPoints}/2 · {e.questionCount} {t("題", "questions")}
                  {e.todayBest !== null ? ` · ${e.todayBest}%` : ""}
                </small>
                <button
                  className="button primary"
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

function GrammarTip({ lang }: { lang: Lang }) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return (
    <details className="should-reminder">
      <summary>
        <BookOpen size={17} />
        {t("文法小提示", "Grammar reminder")}
      </summary>
      <p>
        <b>should / shouldn’t + {t("動詞原形", "base verb")}</b>
      </p>
      <p>
        {t(
          "主語是 he、she 或人名，後面的動詞也不加 -s；不要加 to、-ing 或改成過去式。",
          "The verb stays in its base form, even after he, she or a name. Do not add -s, to or -ing, or use the past form.",
        )}
      </p>
      <div className="should-examples">
        <span>should eat ✓</span>
        <span>should eats ✗</span>
        <span>should to eat ✗</span>
      </div>
      <p>
        {t(
          "shouldn’t = should not。對話可回答「You should…／You shouldn’t…」，也可用適當的「Yes, you should.／No, you shouldn’t.」。",
          "Shouldn’t means should not. In conversations, give advice with “You should…” or “You shouldn’t…”, or use a suitable “Yes, you should.” / “No, you shouldn’t.”",
        )}
      </p>
    </details>
  );
}

function ConversationAnswer({
  q,
  value,
  lang,
  locked,
  onChange,
  onRecordingChange,
}: {
  q: ShouldQuestion;
  value: string;
  lang: Lang;
  locked: boolean;
  onChange: (text: string) => void;
  onRecordingChange: (recording: boolean) => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const speech = useSpeechRecorder({
    lang,
    disabled: locked,
    seconds: 15,
    onTranscript: async (text) => {
      if (text.length > 80)
        return t(
          "語音太長，請用一句簡短建議回答。",
          "That recording was too long. Give one short sentence of advice.",
        );
      onChange(text);
      return t(
        "已填入語音文字。可檢查或修改，交卷後會核對答案。",
        "Your spoken answer is in the box. Check or edit it; answers are marked after submission.",
      );
    },
  });
  useEffect(() => {
    onRecordingChange(speech.listening || speech.checking);
    return () => onRecordingChange(false);
  }, [speech.listening, speech.checking, onRecordingChange]);
  return (
    <div className="should-conversation-answer">
      <label htmlFor="should-reply">
        {t("你的回答（可輸入或錄音）", "Your answer (type or record)")}
      </label>
      <textarea
        id="should-reply"
        rows={3}
        maxLength={80}
        autoComplete="off"
        spellCheck={false}
        value={value}
        disabled={locked || speech.listening || speech.checking}
        onChange={(e) => onChange(e.target.value)}
        placeholder="You should… / You shouldn’t…"
      />
      <div className="should-voice-row">
        <button
          type="button"
          className={
            "button " + (speech.listening ? "healthy-recording" : "secondary")
          }
          disabled={locked || !speech.supported || speech.checking}
          onClick={() =>
            speech.listening ? speech.stop() : void speech.record()
          }
        >
          <Mic size={18} />
          {speech.listening
            ? t("錄音中…按此停止", "Recording… tap to stop")
            : t("用語音回答", "Speak your answer")}
        </button>
        <small>
          {t(
            "語音轉成文字，與打字使用相同批改規則。",
            "Spoken answers become text and use the same marking rules.",
          )}
        </small>
      </div>
      {!speech.supported && (
        <p className="should-speech-note" role="status">
          {t(
            "目前瀏覽器不支援語音辨識，仍可直接輸入答案。",
            "Speech recognition is unavailable in this browser. You can still type your answer.",
          )}
        </p>
      )}
      <div className="should-speech-status" aria-live="polite">
        {speech.checking
          ? t("正在處理語音…", "Processing speech…")
          : speech.notice}
      </div>
      {speech.clip && (
        <label className="should-recording-playback">
          {t("重聽自己的錄音", "Replay your recording")}
          <audio src={speech.clip} controls />
        </label>
      )}
      <p className="should-speech-note">
        {t(
          "首次使用需允許麥克風。語音可能由瀏覽器的網上服務處理；錄音只暫存本頁，系統只儲存交卷文字及成績。",
          "Allow microphone access when asked. Your browser may use an online speech service. Audio stays temporarily on this page; the app saves submitted text and results.",
        )}
      </p>
    </div>
  );
}

export default function ShouldPractice({
  initialAttempt: a,
  lang,
  busy,
  action,
  onBack,
  onRetry,
}: {
  initialAttempt: ShouldAttempt;
  lang: Lang;
  busy: boolean;
  action: Action;
  onBack: () => void;
  onRetry: (id: string) => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [draft] = useState(() =>
    readDraft(
      a.id,
      a.questions.map(() => ""),
    ),
  );
  const [answers, setAnswers] = useState(draft.answers),
    [index, setIndex] = useState(draft.index),
    [result, setResult] = useState<ShouldResult | null>(null),
    [notice, setNotice] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [voiceBusy, setVoiceBusy] = useState(false);
  useSaveDraft(a.id, index, answers, !!result);
  const pending = useRef(false),
    submission = useRef<Record<string, unknown> | null>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const locked = busy || submitting || Boolean(submission.current),
    navigationLocked = locked || voiceBusy,
    completed = answers.filter((s) => s.trim()).length,
    q = a.questions[index],
    conversation = a.format === "should-conversation",
    choice = a.format === "should-choice";
  useEffect(() => {
    heading.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [index, Boolean(result)]);
  function change(text: string) {
    if (locked) return;
    setAnswers((old) => old.map((v, i) => (i === index ? text : v)));
  }
  async function submit() {
    if (pending.current || voiceBusy || completed !== a.questions.length)
      return;
    pending.current = true;
    setSubmitting(true);
    setNotice("");
    submission.current ??= {
      action: "study_submit",
      attemptId: a.id,
      answers: answers.map((text) => ({ text })),
    };
    try {
      const response = await action(submission.current);
      if (response?.studyResult?.family === "grammar")
        setResult(response.studyResult as ShouldResult);
      else
        setNotice(
          t(
            "未收到結果，請再次取得。重試不會重複加分。",
            "No result received. Retrieve it again; retries will not award points twice.",
          ),
        );
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  return (
    <section className="study-space should-practice">
      <div className="should-practice-top">
        <button
          className="study-back"
          disabled={submitting || voiceBusy}
          onClick={onBack}
        >
          <ArrowLeft size={17} />
          {t("返回練習小徑", "Back to exercises")}
        </button>
        <span className="should-chapter">P5 · CH.6 · SHOULD / SHOULDN’T</span>
      </div>
      <h2 ref={heading} tabIndex={-1}>
        {lang === "zh" ? a.zh : a.en}
      </h2>
      <GrammarTip lang={lang} />
      {!result ? (
        <section className="panel should-quiz">
          <div className="should-progress-heading">
            <strong>
              {t(`第 ${index + 1} / 10 題`, `Question ${index + 1} / 10`)}
            </strong>
            <span>
              {completed} / 10 {t("已作答", "answered")}
            </span>
          </div>
          <div
            className="should-question-dots"
            role="group"
            aria-label={t("選擇題目", "Choose a question")}
          >
            {a.questions.map((_, i) => (
              <button
                key={i}
                disabled={navigationLocked}
                aria-current={i === index ? "step" : undefined}
                aria-label={t(`第 ${i + 1} 題`, `Question ${i + 1}`)}
                className={
                  (i === index ? "current " : "") +
                  (answers[i].trim() ? "done" : "")
                }
                onClick={() => setIndex(i)}
              >
                {answers[i].trim() ? <Check size={15} /> : i + 1}
              </button>
            ))}
          </div>
          <div
            className={
              "should-question-layout" + (conversation ? " conversation" : "")
            }
          >
            <AdviceScene
              index={q.scene}
              label={t(
                `第 ${index + 1} 題健康飲食情境`,
                `Healthy eating situation for question ${index + 1}`,
              )}
            />
            <div className="should-question-body">
              {conversation ? (
                <>
                  <div
                    className="should-dialogue"
                    aria-label={t("閱讀對話", "Read the conversation")}
                  >
                    {q.conversation?.map((line, i) => (
                      <div
                        key={i}
                        className={
                          "should-bubble " + (i === 2 ? "question" : "")
                        }
                      >
                        <strong>{line.speaker}</strong>
                        <p>{line.text}</p>
                      </div>
                    ))}
                  </div>
                  <details className="should-listen-dialogue">
                    <summary>
                      {t("聽一聽對話", "Listen to the conversation")}
                    </summary>
                    <SentenceAudio
                      key={q.audioIndex}
                      folder="healthy-grammar"
                      index={q.audioIndex ?? q.scene}
                      lang={lang}
                    />
                  </details>
                  <ConversationAnswer
                    key={index}
                    q={q}
                    lang={lang}
                    value={answers[index]}
                    locked={locked}
                    onChange={change}
                    onRecordingChange={setVoiceBusy}
                  />
                </>
              ) : (
                <>
                  <p className="should-sentence">{q.prompt}</p>
                  {choice ? (
                    <fieldset className="should-choices" disabled={locked}>
                      <legend>
                        {t(
                          "選擇 should 或 shouldn’t",
                          "Choose should or shouldn’t",
                        )}
                      </legend>
                      {q.options?.map((option) => (
                        <label
                          key={option}
                          className={
                            answers[index] === option ? "selected" : ""
                          }
                        >
                          <input
                            type="radio"
                            name={`${a.id}-${index}`}
                            checked={answers[index] === option}
                            onChange={() => change(option)}
                          />
                          <span>{option}</span>
                          {answers[index] === option && (
                            <CheckCircle2 size={19} />
                          )}
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <div className="should-verb-answer">
                      <span className="should-verb-cue">
                        {t("括號內動詞", "Verb in brackets")}: <b>({q.verb})</b>
                      </span>
                      <label htmlFor="should-verb">
                        {t(
                          "輸入 should / shouldn’t ＋動詞原形",
                          "Type should / shouldn’t + the base verb",
                        )}
                      </label>
                      <input
                        id="should-verb"
                        key={index}
                        value={answers[index]}
                        disabled={locked}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={80}
                        placeholder="should + verb / shouldn’t + verb"
                        onChange={(e) => change(e.target.value)}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="study-quiz-footer">
            <button
              className="button secondary"
              disabled={navigationLocked || index === 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ArrowLeft size={17} />
              {t("上一題", "Previous")}
            </button>
            {index < 9 ? (
              <button
                className="button primary"
                disabled={navigationLocked || !answers[index].trim()}
                onClick={() => setIndex((i) => i + 1)}
              >
                {t("下一題", "Next")}
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                className="button primary"
                disabled={busy || submitting || voiceBusy || completed !== 10}
                onClick={() => void submit()}
              >
                {submitting
                  ? t("正在核對…", "Checking…")
                  : submission.current
                    ? t("再次取得結果", "Retrieve results")
                    : t("交卷並查看結果", "Submit & see results")}
                <CheckCircle2 size={17} />
              </button>
            )}
          </div>
          {index === 9 && completed < 10 && (
            <p className="study-form-note">
              {t(
                "請完成全部十題後再交卷。",
                "Answer all ten questions before submitting.",
              )}
            </p>
          )}
        </section>
      ) : (
        <section className="should-results">
          <div className="panel study-result-summary">
            <span className="study-result-trophy">
              <MessageCircle size={38} />
            </span>
            <div>
              <span className="study-eyebrow">
                HEALTHY ADVICE · SHOULD / SHOULDN’T
              </span>
              <h3>
                {t(
                  `答對 ${result.correct} / ${result.total} 題`,
                  `${result.correct} / ${result.total} correct`,
                )}{" "}
                · {result.percent}%
              </h3>
              <p>
                {result.targetPoints === 0
                  ? t(
                      "未達 60%，看一看解說再試一次。",
                      "Below 60%. Read the feedback and try again.",
                    )
                  : t(
                      "成績已儲存，繼續累積每一點進步。",
                      "Your results are saved. Keep building your skills.",
                    )}
              </p>
            </div>
            <div className="study-result-points">
              <strong>+{result.awardedPoints}</strong>
              <span>{t("本次獲得積分", "Points earned")}</span>
            </div>
          </div>
          <div className="should-review">
            {result.questions.map((question, i) => {
              const correct = adviceAnswerMatches(
                result.answers[i].text,
                question.answerText ?? "",
                question.acceptedAnswers,
              );
              return (
                <article
                  key={i}
                  className={
                    "panel should-review-card " +
                    (correct ? "correct" : "retry")
                  }
                >
                  <AdviceScene index={question.scene} label={question.visual} />
                  <div>
                    <span>
                      {t(`第 ${i + 1} 題`, `Question ${i + 1}`)} ·{" "}
                      {correct
                        ? t("答對了 ✓", "Correct ✓")
                        : t("再學一點 ↻", "Keep learning ↻")}
                    </span>
                    <p className="should-review-prompt">
                      {question.question ?? question.prompt}
                    </p>
                    <strong>{question.answerText}</strong>
                    <p>
                      {t("你的答案：", "Your answer: ")}
                      {result.answers[i].text}
                    </p>
                    <small>
                      {lang === "zh"
                        ? question.explanationZh
                        : question.explanationEn}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="study-result-actions">
            <button className="button secondary" onClick={onBack}>
              <ArrowLeft size={17} />
              {t("返回練習小徑", "Back to exercises")}
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => onRetry(a.exerciseId)}
            >
              <RotateCcw size={17} />
              {t("再練習一次", "Practise again")}
            </button>
          </div>
        </section>
      )}
      {notice && (
        <p role="alert" className="study-form-note">
          {notice}
        </p>
      )}
      <p className="study-rules">
        <Star size={16} />
        {t(
          "全對 +2 分；答對 6–9 題 +1 分；少於 6 題 0 分。同一練習每日最多 2 分，只補進步差額；全園地共用每日 10 分上限。",
          "All ten correct: +2; six to nine: +1; fewer than six: 0. Each exercise earns up to 2 daily through improvement only. The entire garden shares a daily ten-point limit.",
        )}
      </p>
    </section>
  );
}
