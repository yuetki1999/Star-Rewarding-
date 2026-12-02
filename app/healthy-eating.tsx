import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Apple,
  CheckCircle2,
  Gamepad2,
  Headphones,
  Mic,
  Pencil,
  RotateCcw,
  Star,
  Volume2,
} from "lucide-react";
import type { StudyResponse } from "./self-study";
import type {
  VocabularyAttempt,
  VocabularyResult,
} from "./vocabulary-practice";
import { SentenceAudio, answersMatch } from "./study-media";
import {
  basketPosition,
  caughtFood,
  gameClock,
  CATCH_MS,
  GAME_MS,
  LANES,
} from "./healthy-game";
import "./healthy-eating.css";

type Lang = "zh" | "en";
export type HealthyState = {
  started: boolean;
  remainingMs: number;
  rounds: Record<string, number>;
  spoken: string[];
};
export type HealthyAttempt = VocabularyAttempt & {
  healthyState: HealthyState;
  questions: (VocabularyAttempt["questions"][number] & {
    choices?: number[];
  })[];
};
type Action = (body: Record<string, unknown>) => Promise<StudyResponse | null>;
const modes = {
  catch: Gamepad2,
  speak: Mic,
  cloze: Pencil,
  listen: Headphones,
};

export function FoodPhoto({
  index,
  label = "Food picture",
}: {
  index: number;
  label?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="healthy-food"
      data-food={index}
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}healthy-eating/foods.png")`,
        backgroundPosition: `${(index % 6) * 20}% ${(Math.floor(index / 6) * 100) / 3}%`,
      }}
    />
  );
}

export function HealthyUnit({
  exercises,
  lang,
  busy,
  onStart,
}: {
  exercises: {
    id: string;
    zh: string;
    en: string;
    format?: string;
    descriptionZh: string;
    descriptionEn: string;
    todayPoints: number;
  }[];
  lang: Lang;
  busy: boolean;
  onStart: (id: string) => void;
}) {
  if (!exercises.length) return null;
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return (
    <section className="healthy-unit" aria-label="P5 Ch.6 Healthy Eating">
      <div className="healthy-unit-hero">
        <div>
          <span className="study-eyebrow">P5 · BK 5A · CHAPTER 6</span>
          <h3>
            <Apple /> Healthy Eating
          </h3>
          <p>
            {t(
              "食物探索樂園 · 24 個食物詞彙，每次抽選 10 題。",
              "A tasty word adventure · 24 food words, ten per attempt.",
            )}
          </p>
          <span className="healthy-pill">
            {t(
              "接一接 · 說一說 · 寫一寫 · 聽一聽",
              "Catch · Say · Write · Listen",
            )}
          </span>
        </div>
        <div className="healthy-hero-foods" aria-hidden="true">
          <FoodPhoto index={14} />
          <FoodPhoto index={7} />
          <FoodPhoto index={17} />
        </div>
      </div>
      <div className="healthy-cards">
        {exercises.map((e, i) => {
          const Icon = modes[e.format as keyof typeof modes] ?? Apple;
          return (
            <article key={e.id} className={`healthy-card healthy-card-${i}`}>
              <div className="healthy-card-icon">
                <Icon size={25} />
                <small>0{i + 1}</small>
              </div>
              <h4>{lang === "zh" ? e.zh : e.en}</h4>
              <p>{lang === "zh" ? e.descriptionZh : e.descriptionEn}</p>
              <div className="healthy-card-bottom">
                <small>
                  {e.format === "catch" ? "60 SEC · 10 ROUNDS" : "10 QUESTIONS"}{" "}
                  · +{e.todayPoints}/2
                </small>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => onStart(e.id)}
                >
                  {t("開始", "Start")}
                  <ArrowRight size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Basket() {
  return (
    <svg viewBox="0 0 110 85" aria-hidden="true">
      <path
        d="M22 35Q28-4 55 2Q82-4 88 35"
        fill="none"
        stroke="#a55a35"
        strokeWidth="8"
      />
      <path
        d="M9 31H101L89 78Q55 87 21 78Z"
        fill="#ffcf66"
        stroke="#c47d36"
        strokeWidth="4"
      />
      <path
        d="M13 45H97M17 60H94M33 33L38 80M55 33V82M77 33L72 80"
        stroke="#e8a545"
        strokeWidth="4"
      />
      <ellipse
        cx="55"
        cy="32"
        rx="48"
        ry="7"
        fill="#ffe6a1"
        stroke="#c47d36"
        strokeWidth="4"
      />
      <path
        d="M45 67Q55 75 65 67"
        fill="none"
        stroke="#9c582f"
        strokeWidth="3"
      />
      <circle cx="39" cy="59" r="3" fill="#9c582f" />
      <circle cx="71" cy="59" r="3" fill="#9c582f" />
    </svg>
  );
}

function CatchGame({
  attempt,
  lang,
  action,
  onFinish,
}: {
  attempt: HealthyAttempt;
  lang: Lang;
  action: Action;
  onFinish: () => Promise<void>;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const initial = attempt.healthyState;
  const [state, setState] = useState(initial),
    [starting, setStarting] = useState(false),
    [frame, setFrame] = useState({
      x: 50,
      elapsed: initial.started ? GAME_MS - initial.remainingMs : 0,
    }),
    [knob, setKnob] = useState(0),
    [notice, setNotice] = useState(""),
    [finishing, setFinishing] = useState(false);
  const direction = useRef(0),
    keys = useRef(new Set<string>()),
    position = useRef(50),
    clock = useRef({
      at: performance.now(),
      elapsed: initial.started ? GAME_MS - initial.remainingMs : 0,
    }),
    marked = useRef(new Set(Object.keys(initial.rounds).map(Number))),
    catches = useRef<Record<string, number>>({ ...initial.rounds }),
    queue = useRef(Promise.resolve()),
    live = useRef(true),
    finishLock = useRef(false),
    stick = useRef<HTMLDivElement>(null);
  const game = gameClock(frame.elapsed),
    q = attempt.questions[game.round],
    choices = q.choices ?? [];
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      direction.current = 0;
      keys.current.clear();
    };
  }, []);
  useEffect(() => {
    if (!state.started) return;
    let request = 0,
      previous = performance.now();
    const record = (round: number, photo: number) => {
      catches.current[round] = photo;
      queue.current = queue.current
        .then(async () => {
          if (!live.current) return;
          const body = {
            action: "study_game_round",
            attemptId: attempt.id,
            round,
            photo,
          };
          let r = await action(body);
          if (!r && live.current) r = await action(body);
          if (!r && live.current)
            setNotice(
              t(
                "部分接取未能儲存，會按雲端已收到的記錄計分。",
                "Some catches could not be saved. Only saved catches will count.",
              ),
            );
        })
        .catch(() => {
          if (live.current)
            setNotice(
              t(
                "連線中斷，未儲存的接取不會計分。",
                "Connection lost. Unsaved catches will not count.",
              ),
            );
        });
    };
    const tick = (now: number) => {
      const elapsed = Math.min(
          GAME_MS,
          clock.current.elapsed + now - clock.current.at,
        ),
        g = gameClock(elapsed);
      const keyboard =
        Number(keys.current.has("ArrowRight")) -
        Number(keys.current.has("ArrowLeft"));
      position.current = basketPosition(
        position.current,
        direction.current || keyboard,
        now - previous,
      );
      previous = now;
      if (!g.done && g.phase >= CATCH_MS && !marked.current.has(g.round)) {
        marked.current.add(g.round);
        record(
          g.round,
          caughtFood(
            position.current,
            attempt.questions[g.round].choices ?? [],
          ),
        );
      }
      setFrame({ x: position.current, elapsed });
      if (!g.done) request = requestAnimationFrame(tick);
      else {
        direction.current = 0;
        keys.current.clear();
        setKnob(0);
      }
    };
    request = requestAnimationFrame(tick);
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        if (!keys.current.has(e.key)) {
          position.current = basketPosition(
            position.current,
            e.key === "ArrowRight" ? 1 : -1,
            70,
          );
        }
        keys.current.add(e.key);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key);
    const blur = () => {
      keys.current.clear();
      direction.current = 0;
      setKnob(0);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
    // The shuffled attempt is immutable. A new render never restarts its clock.
  }, [state.started, attempt.id]);
  async function begin() {
    if (starting) return;
    setStarting(true);
    const r = await action({
      action: "study_game_begin",
      attemptId: attempt.id,
    });
    if (live.current) {
      if (r?.healthyState) {
        clock.current = {
          at: performance.now(),
          elapsed: GAME_MS - r.healthyState.remainingMs,
        };
        setState(r.healthyState);
      }
      setStarting(false);
    }
  }
  async function finish() {
    if (finishLock.current) return;
    finishLock.current = true;
    setFinishing(true);
    await queue.current;
    await onFinish();
    if (live.current) {
      setFinishing(false);
      finishLock.current = false;
    }
  }
  const move = (clientX: number) => {
    const rect = stick.current?.getBoundingClientRect();
    if (!rect) return;
    const v = Math.max(
      -1,
      Math.min(
        1,
        (clientX - rect.left - rect.width / 2) / (rect.width / 2 - 20),
      ),
    );
    direction.current = v;
    setKnob(v);
  };
  const release = () => {
    direction.current = 0;
    setKnob(0);
  };
  return (
    <div className="healthy-game-wrap">
      <div className="healthy-game-score">
        <span>
          {t("要接住", "CATCH")}
          <strong>{q.prompt}</strong>
        </span>
        <span
          className={
            game.seconds <= 10 ? "healthy-timer hurry" : "healthy-timer"
          }
        >
          <strong>{state.started ? game.seconds : 60}</strong> SEC
        </span>
        <span>
          {t("第", "ROUND")}
          <strong>{game.round + 1} / 10</strong>
        </span>
      </div>
      <div
        className="healthy-sky"
        role="region"
        aria-label={t("接食物遊戲區", "Falling food game")}
      >
        <span className="healthy-cloud cloud-a">☁</span>
        <span className="healthy-cloud cloud-b">☁</span>
        <span className="healthy-cloud cloud-c">☁</span>
        {state.started &&
          !game.done &&
          choices.map((food, i) => (
            <div
              key={`${game.round}-${food}`}
              className={
                "healthy-drop" +
                (game.phase >= CATCH_MS ? " caught-or-missed" : "")
              }
              style={{
                left: `${LANES[i]}%`,
                top: `${-12 + Math.min(1, game.phase / CATCH_MS) * 83}%`,
              }}
            >
              <FoodPhoto index={food} />
            </div>
          ))}
        <div className="healthy-ground" />
        <div className="healthy-basket" style={{ left: `${frame.x}%` }}>
          <Basket />
        </div>
        {state.started &&
          !game.done &&
          game.phase >= CATCH_MS &&
          catches.current[game.round] !== undefined && (
            <div className="healthy-catch-feedback" role="status">
              {catches.current[game.round] === q.photo
                ? t("✦ 接對了！", "✦ Correct catch!")
                : t("下輪再加油！", "Try the next one!")}
            </div>
          )}
        {(!state.started || game.done) && (
          <div className="healthy-game-overlay">
            <span className="healthy-game-medal">{game.done ? "✦" : "🍎"}</span>
            <h3>
              {game.done
                ? t("時間到！做得好。", "Time's up! Well done.")
                : t("準備接住美味單字！", "Ready for a tasty word catch?")}
            </h3>
            <p>
              {game.done
                ? t(
                    "按下方按鈕核對成績及儲存積分。",
                    "Check your results and save your points below.",
                  )
                : t(
                    "看上方英文，每輪接一個食物。左右移動籃子，避開錯誤食物。",
                    "Read the word above. Move the basket left or right to catch one food each round.",
                  )}
            </p>
            {!state.started && (
              <button
                className="button primary"
                onClick={() => void begin()}
                disabled={starting}
              >
                {starting
                  ? t("準備中…", "Preparing…")
                  : t("開始 60 秒遊戲", "Start 60-second game")}
                <Gamepad2 size={18} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="healthy-controls">
        <p>
          {t(
            "拖動搖桿左右移動，或使用鍵盤 ← →。每輪 6 秒，只可接取一次。",
            "Drag the joystick left or right, or use ← → keys. Each six-second round allows one catch.",
          )}
        </p>
        <div
          ref={stick}
          className="healthy-joystick"
          role="slider"
          tabIndex={0}
          aria-label={t("左右移動籃子", "Move basket left or right")}
          aria-valuemin={12}
          aria-valuemax={88}
          aria-valuenow={Math.round(frame.x)}
          onPointerDown={(e) => {
            if (!state.started || game.done) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.clientX);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onBlur={release}
        >
          <span className="healthy-stick-track">
            ←<i style={{ transform: `translateX(${knob * 47}px)` }} />→
          </span>
        </div>
      </div>
      {game.done && (
        <button
          className="button primary healthy-finish"
          disabled={finishing}
          onClick={() => void finish()}
        >
          {finishing
            ? t("正在核算…", "Checking…")
            : t("查看成績／再次取得結果", "Check / retrieve results")}
          <CheckCircle2 size={18} />
        </button>
      )}
      {notice && (
        <p role="alert" className="study-form-note">
          {notice}
        </p>
      )}
    </div>
  );
}

// The browser recognition engine checks vocabulary, not a phonetic pronunciation score.
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
function SpokenFood({
  q,
  index,
  passed,
  lang,
  onRecognized,
}: {
  q: HealthyAttempt["questions"][number];
  index: number;
  passed: boolean;
  lang: Lang;
  onRecognized: (text: string) => Promise<boolean>;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const supported = Boolean(
    (window as RecognitionWindow).SpeechRecognition ||
    (window as RecognitionWindow).webkitSpeechRecognition,
  );
  const [listening, setListening] = useState(false),
    [checking, setChecking] = useState(false),
    [heard, setHeard] = useState(""),
    [notice, setNotice] = useState(""),
    [clip, setClip] = useState("");
  const recognition = useRef<Recognition | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    timeout = useRef<ReturnType<typeof setTimeout> | null>(null),
    clipRef = useRef(""),
    live = useRef(true),
    active = useRef(false);
  function stopRecorder() {
    if (recorder.current?.state === "recording") recorder.current.stop();
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      active.current = false;
      recognition.current?.abort();
      stopRecorder();
      if (timeout.current) clearTimeout(timeout.current);
      if (clipRef.current) URL.revokeObjectURL(clipRef.current);
    };
  }, []);
  async function record() {
    if (active.current || passed || !supported) return;
    active.current = true;
    setListening(true);
    setNotice("");
    setHeard("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error("unsupported");
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (!live.current) {
        micStream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = micStream;
      const chunks: BlobPart[] = [],
        rec = new MediaRecorder(micStream);
      recorder.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        if (!live.current || !chunks.length) return;
        if (clipRef.current) URL.revokeObjectURL(clipRef.current);
        const url = URL.createObjectURL(
          new Blob(chunks, { type: rec.mimeType }),
        );
        clipRef.current = url;
        setClip(url);
      };
      const Constructor =
        (window as RecognitionWindow).SpeechRecognition ||
        (window as RecognitionWindow).webkitSpeechRecognition!;
      const speech = new Constructor();
      recognition.current = speech;
      speech.lang = "en-GB";
      speech.continuous = false;
      speech.interimResults = false;
      speech.maxAlternatives = 1;
      let received = false;
      speech.onresult = (e) => {
        if (!live.current) return;
        received = true;
        const text = e.results[0]?.[0]?.transcript ?? "";
        setHeard(text);
        setChecking(true);
        stopRecorder();
        void onRecognized(text)
          .then((correct) => {
            if (live.current) {
              setNotice(
                correct
                  ? t(
                      "答對了！可以前往下一題。",
                      "Correct! The next question is unlocked.",
                    )
                  : t(
                      "未配對到這個詞彙，聽一聽示範後再試一次。",
                      "That did not match this word. Listen to the model and try again.",
                    ),
              );
              setChecking(false);
            }
          })
          .catch(() => {
            if (live.current) {
              setNotice(
                t(
                  "未能核對，請再錄一次。",
                  "Could not check. Please record again.",
                ),
              );
              setChecking(false);
            }
          });
      };
      speech.onerror = (e) => {
        if (!live.current) return;
        received = true;
        setNotice(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? t(
                "麥克風或語音服務未獲允許。請在瀏覽器設定中允許後再試。",
                "Microphone or speech service permission was denied. Allow it in browser settings and try again.",
              )
            : e.error === "network"
              ? t(
                  "語音服務未能連線，請檢查網絡或改用支援的 Chrome／Edge。",
                  "The speech service could not connect. Check your network or use a supported Chrome / Edge browser.",
                )
              : t(
                  "未能辨識清晰語音，請再錄一次。",
                  "Speech was not clear enough to recognise. Please record again.",
                ),
        );
      };
      speech.onend = () => {
        stopRecorder();
        if (timeout.current) clearTimeout(timeout.current);
        active.current = false;
        if (live.current) {
          setListening(false);
          if (!received)
            setNotice(
              t(
                "未辨識到詞彙，請再試一次。",
                "No word was recognised. Please try again.",
              ),
            );
        }
      };
      rec.start();
      speech.start();
      timeout.current = setTimeout(() => speech.stop(), 8000);
    } catch (error) {
      stopRecorder();
      active.current = false;
      if (live.current) {
        setListening(false);
        setNotice(
          error instanceof Error && error.message === "unsupported"
            ? t(
                "這個瀏覽器不支援錄音，請改用支援的 Chrome／Edge。",
                "Recording is not supported in this browser. Try a supported Chrome / Edge browser.",
              )
            : t(
                "無法使用麥克風。請連接麥克風及允許瀏覽器錄音。",
                "The microphone is unavailable. Connect a microphone and allow recording.",
              ),
        );
      }
    }
  }
  return (
    <div className="healthy-speaking">
      <FoodPhoto
        index={q.photo}
        label={t(
          `第 ${index + 1} 題食物圖片`,
          `Food picture for question ${index + 1}`,
        )}
      />
      <p>
        {t(
          "看圖，說出食物的英文名稱。可先聽示範。",
          "Look at the picture and say the English food word. You can listen to the model first.",
        )}
      </p>
      <label className="healthy-word-audio">
        <Volume2 size={18} />
        {t("詞彙示範錄音", "Model word recording")}
        <audio
          controls
          preload="none"
          src={`${import.meta.env.BASE_URL}healthy-eating/word-${String(q.audioIndex + 1).padStart(2, "0")}.wav`}
          aria-label={t("詞彙示範錄音", "Model word recording")}
        />
      </label>
      {!supported && (
        <p role="alert" className="healthy-mic-note">
          {t(
            "目前瀏覽器未提供語音辨識。請用支援此功能的 Chrome／Edge 及麥克風完成此練習。不能以文字輸入解鎖。",
            "This browser does not provide speech recognition. Use a supported Chrome / Edge browser and microphone. Typed answers cannot unlock this exercise.",
          )}
        </p>
      )}
      <button
        className={"button " + (listening ? "healthy-recording" : "primary")}
        disabled={!supported || passed || checking}
        onClick={() =>
          listening ? recognition.current?.stop() : void record()
        }
      >
        <Mic size={20} />
        {checking
          ? t("正在核對…", "Checking…")
          : passed
            ? t("已答對 ✓", "Correct ✓")
            : listening
              ? t("錄音中…按下停止", "Recording… tap to stop")
              : t("按此錄音朗讀", "Record & say the word")}
      </button>
      <div className="healthy-speech-feedback" aria-live="polite">
        {heard && (
          <p>
            {t("辨識到：", "Recognised: ")}
            <strong>{heard}</strong>
          </p>
        )}
        {notice && <p>{notice}</p>}
        {passed && !notice && (
          <p>
            {t(
              "這題已完成，可以繼續。",
              "This question is complete. You can continue.",
            )}
          </p>
        )}
      </div>
      {clip && (
        <label className="healthy-word-audio">
          {t("重聽自己的錄音", "Replay your recording")}
          <audio controls src={clip} />
        </label>
      )}
      <p className="healthy-mic-note">
        {t(
          "錄音只在本頁暫存；語音可能由瀏覽器的網上服務處理。系統只儲存辨識文字及作答結果。此功能核對詞彙，並非發音評分。",
          "Recordings stay temporarily on this page; your browser may use an online speech service. The app saves recognised words and results, not audio. This checks vocabulary, not pronunciation quality.",
        )}
      </p>
    </div>
  );
}

export default function HealthyPractice({
  initialAttempt,
  lang,
  busy,
  action,
  onBack,
  onRetry,
}: {
  initialAttempt: HealthyAttempt;
  lang: Lang;
  busy: boolean;
  action: Action;
  onBack: () => void;
  onRetry: (id: string) => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en),
    attempt = initialAttempt;
  const [state, setState] = useState(attempt.healthyState),
    [index, setIndex] = useState(
      Math.min(9, attempt.healthyState.spoken.length),
    ),
    [answers, setAnswers] = useState(
      attempt.questions.map(() => ({ text: "" })),
    ),
    [result, setResult] = useState<VocabularyResult | null>(null),
    [submitting, setSubmitting] = useState(false),
    [notice, setNotice] = useState("");
  const pending = useRef(false),
    submitted = useRef<Record<string, unknown> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [index, Boolean(result)]);
  const q = attempt.questions[index],
    mode = attempt.format,
    spoken = state.spoken.length,
    locked = busy || submitting;
  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setSubmitting(true);
    setNotice("");
    submitted.current ??= {
      action: "study_submit",
      attemptId: attempt.id,
      answers,
    };
    try {
      const r = await action(submitted.current);
      if (r?.studyResult?.family === "vocabulary")
        setResult(r.studyResult as VocabularyResult);
      else
        setNotice(
          t(
            "未收到結果，請再次取得。已儲存的記錄不會重複加分。",
            "No result received. Retrieve it again; saved results will not award points twice.",
          ),
        );
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  async function recognized(text: string) {
    const r = await action({
      action: "study_speak",
      attemptId: attempt.id,
      index,
      transcript: text,
    });
    if (r?.healthyState) setState(r.healthyState);
    return r?.studySpeech?.correct === true;
  }
  const complete = answers.every((a) => a.text.trim());
  return (
    <section className="study-space healthy-practice">
      <div className="healthy-practice-heading">
        <button className="study-back" onClick={onBack} disabled={submitting}>
          <ArrowLeft size={17} />
          {t("返回練習小徑", "Back to exercises")}
        </button>
        <span className="healthy-pill">P5 · CH.6 · HEALTHY EATING</span>
      </div>
      <h2 ref={heading} tabIndex={-1}>
        {lang === "zh" ? attempt.zh : attempt.en}
      </h2>
      {!result && mode === "catch" ? (
        <CatchGame
          attempt={attempt}
          lang={lang}
          action={action}
          onFinish={submit}
        />
      ) : !result ? (
        <div className="panel healthy-quiz">
          <div className="healthy-question-top">
            <strong>
              {t(`第 ${index + 1} / 10 題`, `Question ${index + 1} / 10`)}
            </strong>
            <span>
              {mode === "speak"
                ? `${spoken} / 10 ✓`
                : `${answers.filter((a) => a.text.trim()).length} / 10 ✓`}
            </span>
          </div>
          <progress
            max={10}
            value={mode === "speak" ? spoken : index + 1}
            aria-label={t("練習進度", "Practice progress")}
          />
          {mode === "speak" ? (
            <SpokenFood
              key={index}
              q={q}
              index={index}
              passed={spoken > index}
              lang={lang}
              onRecognized={recognized}
            />
          ) : (
            <div className="healthy-question-content">
              {mode === "listen" ? (
                <SentenceAudio
                  key={q.audioIndex}
                  folder="healthy-eating"
                  index={q.audioIndex}
                  lang={lang}
                />
              ) : (
                <FoodPhoto
                  index={q.photo}
                  label={t("句子中的食物圖片", "Food picture for the sentence")}
                />
              )}
              <div className="healthy-answer">
                <p className="healthy-prompt">{q.prompt}</p>
                <label htmlFor="healthy-answer">
                  {t("填上食物詞彙", "Fill in the food word")}
                </label>
                <input
                  id="healthy-answer"
                  key={index}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={80}
                  value={answers[index].text}
                  disabled={locked || Boolean(submitted.current)}
                  onChange={(e) =>
                    setAnswers((old) =>
                      old.map((a, i) =>
                        i === index ? { text: e.target.value } : a,
                      ),
                    )
                  }
                  placeholder={t("在此輸入英文", "Type the English word")}
                />
                {mode === "cloze" && (
                  <div className="healthy-word-bank">
                    <small>{t("詞彙提示", "Word bank")}</small>
                    {attempt.wordBank?.map((w) => (
                      <button
                        key={w}
                        disabled={locked || Boolean(submitted.current)}
                        onClick={() =>
                          setAnswers((old) =>
                            old.map((a, i) => (i === index ? { text: w } : a)),
                          )
                        }
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="study-quiz-footer">
            <button
              className="button secondary"
              disabled={
                locked ||
                index === 0 ||
                mode === "speak" ||
                Boolean(submitted.current)
              }
              onClick={() => setIndex((i) => i - 1)}
            >
              <ArrowLeft size={17} />
              {t("上一題", "Previous")}
            </button>
            {index < 9 ? (
              <button
                className="button primary"
                disabled={
                  locked ||
                  (mode === "speak"
                    ? spoken <= index
                    : !answers[index].text.trim())
                }
                onClick={() => setIndex((i) => i + 1)}
              >
                {t("下一題", "Next")}
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                className="button primary"
                disabled={
                  locked || (mode === "speak" ? spoken < 10 : !complete)
                }
                onClick={() => void submit()}
              >
                {submitted.current
                  ? t("再次取得結果", "Retrieve results")
                  : t("交卷並查看結果", "Submit & see results")}
                <CheckCircle2 size={17} />
              </button>
            )}
          </div>
          {mode === "speak" && spoken <= index && (
            <p className="study-form-note">
              {t(
                "只有語音答對，才會解鎖下一題。",
                "Only a correct spoken word unlocks the next question.",
              )}
            </p>
          )}
        </div>
      ) : null}
      {result && (
        <div className="healthy-results">
          <div className="panel study-result-summary">
            <span className="study-result-trophy">
              <Apple size={38} />
            </span>
            <div>
              <span className="study-eyebrow">HEALTHY EATING · WELL DONE</span>
              <h3>
                {t(
                  `答對 ${result.correct} / ${result.total} 題`,
                  `${result.correct} / ${result.total} correct`,
                )}{" "}
                · {result.percent}%
              </h3>
              <p>
                {result.targetPoints === 0
                  ? t("未達 60%，再練習一次吧！", "Below 60%. Keep practising!")
                  : t(
                      "你的練習成果已存入帳戶。",
                      "Your practice results are saved.",
                    )}
              </p>
            </div>
            <div className="study-result-points">
              <strong>+{result.awardedPoints}</strong>
              <span>{t("本次獲得積分", "Points earned")}</span>
            </div>
          </div>
          <div className="healthy-review">
            {result.questions.map((question, i) => (
              <article
                key={i}
                className={
                  "panel healthy-review-item " +
                  (answersMatch(
                    result.answers[i]?.text ?? "",
                    question.answerText,
                    question.acceptedAnswers,
                  )
                    ? "correct"
                    : "retry")
                }
              >
                <FoodPhoto index={question.photo} label={question.answerText} />
                <div>
                  <strong>
                    {i + 1}. {question.answerText}{" "}
                    {answersMatch(
                      result.answers[i]?.text ?? "",
                      question.answerText,
                      question.acceptedAnswers,
                    )
                      ? "✓"
                      : "↻"}
                  </strong>
                  <p>{question.transcript}</p>
                  <small>
                    {t("你的答案：", "Your answer: ")}
                    {result.answers[i]?.text === "__miss__"
                      ? t("未接到正確食物", "No correct catch")
                      : result.answers[i]?.text}
                  </small>
                </div>
              </article>
            ))}
          </div>
          <div className="study-result-actions">
            <button className="button secondary" onClick={onBack}>
              <ArrowLeft size={17} />
              {t("返回練習小徑", "Back to exercises")}
            </button>
            <button
              className="button primary"
              disabled={locked}
              onClick={() => onRetry(attempt.exerciseId)}
            >
              <RotateCcw size={17} />
              {t("再練習一次", "Practise again")}
            </button>
          </div>
        </div>
      )}
      {notice && (
        <p role="alert" className="study-form-note">
          {notice}
        </p>
      )}
      <p className="study-rules">
        <Star size={16} />
        {t(
          "10 題全對 +2 分，答對 6–9 題 +1 分，少於 6 題 0 分。同一練習每日最多 2 分，只補進步差額；全園地每日最多 10 分。",
          "All 10 correct: +2. Six to nine: +1. Fewer than six: 0. Each exercise earns up to 2 daily through improvement only; the whole garden shares a 10-point daily limit.",
        )}
      </p>
    </section>
  );
}
