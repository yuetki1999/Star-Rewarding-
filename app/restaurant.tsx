import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Headphones,
  Lightbulb,
  Play,
  RotateCcw,
  Trophy,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import {
  deliver,
  inOrder,
  jumble,
  menu,
  orderList,
  phrase,
  pictureChoices,
  secondsLeft,
  shiftLength,
  shuffle,
  tokensFor,
  type Item,
  type Id,
} from "./restaurant-model";
import { bestKey, readBest } from "./student-events";
import { Food, Guest, Ware } from "./restaurant-art";
import { Kitchen } from "./restaurant-kitchen";
import "./restaurant.css";

type T = (zh: string, en: string) => string;
type Game = 1 | 2 | 3 | 4;
const games = [1, 2, 3, 4] as const;
function titles(t: T) {
  return {
    1: [
      t("小侍應快手賽", "Waiter rush"),
      t(
        "90 秒內，按數量拖餐具到桌上。",
        "Drag the right number of items to the table in 90 seconds.",
      ),
    ],
    2: [
      t("餐廚尋寶", "Kitchen hunt"),
      t(
        "聽聽英文，找出藏在廚房的餐具。",
        "Listen and find the tableware hidden in the kitchen.",
      ),
    ],
    3: [
      t("砌出點餐句子", "Mix & match"),
      t(
        "重排句子或字母，再選出正確圖片。",
        "Unscramble the request or spell the word, then pick a picture.",
      ),
    ],
    4: [
      t("顧客需要甚麼？", "What do I need?"),
      t(
        "看看食物和飲品，為顧客挑選餐具。",
        "Look at the food and drinks. Choose the right tableware.",
      ),
    ],
  };
}
type Result = { score: number; pieces?: number; review: Item[] };
type Finish = (result: Result) => void;
type Speak = (m: Item, slow?: boolean) => void;

function useVoice(t: T) {
  const player = useRef<HTMLAudioElement | null>(null);
  const speaking = useRef(false);
  const sequence = useRef(0);
  const [error, setError] = useState(false);
  function stop() {
    sequence.current++;
    player.current?.pause();
    if (speaking.current) window.speechSynthesis?.cancel();
    speaking.current = false;
  }
  useEffect(() => stop, []);
  function play(m: Item, slow = false) {
    stop();
    setError(false);
    const current = sequence.current;
    const audio = (player.current ??= new Audio());
    audio.src = import.meta.env.BASE_URL + "restaurant/" + m.id + ".mp3";
    audio.playbackRate = slow ? 0.72 : 1;
    audio.play().catch(() => {
      if (current !== sequence.current) return;
      if (!window.speechSynthesis) {
        setError(true);
        return;
      }
      const u = new SpeechSynthesisUtterance(phrase(m));
      u.lang = "en-GB";
      u.rate = slow ? 0.6 : 0.88;
      speaking.current = true;
      u.onerror = () => {
        if (current === sequence.current) setError(true);
      };
      window.speechSynthesis.speak(u);
    });
  }
  return {
    play,
    stop,
    warning: error ? (
      <p role="alert">
        {t(
          "暫時未能播放，請檢查聲音設定後重試。",
          "Unable to play. Check your audio and try again.",
        )}
      </p>
    ) : null,
  };
}

function Waiter({ t, finish }: { t: T; finish: Finish }) {
  const [orders, setOrders] = useState(() => orderList());
  const [{ item, count }] = orders;
  const [tray] = useState(() => shuffle(menu));
  const [placed, setPlaced] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [pieces, setPieces] = useState(0);
  const [remaining, setRemaining] = useState(shiftLength / 1000);
  const [feedback, setFeedback] = useState("");
  const [mistake, setMistake] = useState(false);
  const missed = useRef(new Set<Item>());
  const [end] = useState(() => performance.now() + shiftLength);
  const table = useRef<HTMLButtonElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const pointer = useRef<{
    id: number;
    item: Item;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const [holding, setHolding] = useState<Item | null>(null);
  const [selected, setSelected] = useState<Item | null>(null);
  const over = useRef(false);
  function endShift() {
    if (over.current) return;
    over.current = true;
    finish({ score: completed, pieces, review: Array.from(missed.current) });
  }
  useEffect(() => {
    function tick() {
      const left = secondsLeft(end, performance.now());
      setRemaining(left);
      if (!left) endShift();
    }
    const timer = setInterval(tick, 100);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [end, completed, pieces]);
  function serve(m: Item) {
    if (over.current) return;
    const status = deliver(orders[0], placed, m.id, end, performance.now());
    setSelected(null);
    setMistake(status === "wrong");
    switch (status) {
      case "time":
        endShift();
        break;
      case "wrong":
        missed.current.add(item);
        setFeedback(
          t(
            "這是 " + phrase(m) + "，再試一次！",
            "That’s " + phrase(m) + ". Try again!",
          ),
        );
        break;
      case "partial":
        setPlaced(placed + 1);
        setPieces(pieces + 1);
        setFeedback(
          t(
            "對了！還要 " + (count - placed - 1) + " 件。",
            "Great! " + (count - placed - 1) + " more to go.",
          ),
        );
        break;
      case "complete":
        setCompleted(completed + 1);
        setPlaced(0);
        setPieces(pieces + 1);
        setFeedback(t("送齊了！下一位顧客來了。", "Thank you! Next customer."));
        setOrders(orders.length > 1 ? orders.slice(1) : orderList(item.id));
        break;
    }
  }
  function inside(x: number, y: number) {
    const r = table.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  function down(e: PointerEvent<HTMLButtonElement>, m: Item) {
    if (pointer.current || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = {
      id: e.pointerId,
      item: m,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
  }
  function move(e: PointerEvent) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    if (!p.moved) {
      setHolding(p.item);
      setSelected(null);
      p.moved = true;
    }
    if (ghost.current)
      ghost.current.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
    table.current?.classList.toggle("over", inside(e.clientX, e.clientY));
  }
  function clear(e: PointerEvent) {
    if (pointer.current?.id !== e.pointerId) return;
    pointer.current = null;
    setHolding(null);
    table.current?.classList.remove("over");
  }
  function drop(e: PointerEvent) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    clear(e);
    if (p.moved) {
      if (inside(e.clientX, e.clientY)) serve(p.item);
    } else setSelected(p.item);
  }
  return (
    <>
      <div className="r-hud">
        <strong className={remaining <= 10 ? "late" : ""} role="timer">
          <Clock3 size={20} />
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </strong>
        <span>
          {t("完成訂單", "Orders")} <b>{completed}</b>
        </span>
        <span>
          {t("餐具", "Items")} <b>{pieces}</b>
        </span>
      </div>
      <div className="r-desk">
        <div className="r-customer">
          <Guest index={completed} />
          <div lang="en">
            Could I have <strong>{phrase(item, count)}</strong>, please?
          </div>
        </div>
        <button
          className="r-table"
          ref={table}
          onClick={() => {
            if (selected) serve(selected);
          }}
          aria-label={t("送到餐桌", "Serve at table")}
        >
          <span>
            {Array.from({ length: count }, (_, i) => (
              <span
                className={"r-space " + (placed > i ? "served" : "")}
                key={i}
              >
                {placed > i ? <Ware id={item.id} /> : i + 1}
              </span>
            ))}
          </span>
          <b>
            {placed} / {count}
          </b>
        </button>
      </div>
      <p className={"r-note " + (mistake ? "oops" : "")} role="status">
        {selected
          ? t("已選餐具，點一下餐桌送上。", "Tap the table to serve this item.")
          : feedback ||
            t(
              "逐件拖到餐桌，或先點餐具再點餐桌。",
              "Drag one at a time, or tap an item and then the table.",
            )}
      </p>
      <div className="r-tray">
        {tray.map((m) => (
          <button
            key={m.id}
            aria-label={m.word}
            aria-pressed={selected === m}
            onPointerDown={(e) => down(e, m)}
            onPointerMove={move}
            onPointerUp={drop}
            onLostPointerCapture={clear}
            onPointerCancel={clear}
            onClick={(e) => {
              if (e.detail === 0) setSelected(m);
            }}
          >
            <Ware id={m.id} />
          </button>
        ))}
      </div>
      <div className="r-ghost" ref={ghost}>
        {holding && <Ware id={holding.id} />}
      </div>
    </>
  );
}

function Puzzle({
  item,
  t,
  spelling,
  onReady,
  onMiss,
}: {
  item: Item;
  t: T;
  spelling: boolean;
  onReady: () => void;
  onMiss: () => void;
}) {
  const target = tokensFor(item, spelling);
  const [bank] = useState(() => jumble(target));
  const [slots, setSlots] = useState<number[]>([]);
  const full = slots.length === target.length;
  function insert(i: number) {
    if (full || slots.includes(i)) return;
    const next = [...slots, i];
    setSlots(next);
    if (next.length === target.length) {
      if (
        inOrder(
          next.map((k) => bank[k]),
          target,
        )
      )
        onReady();
      else onMiss();
    }
  }
  let offset = 0;
  const chunks = spelling
    ? item.word.split(" ").map((w) => w.length)
    : target.map(() => 1);
  return (
    <div className={"r-puzzle " + (spelling ? "letters" : "")}>
      <p>
        {spelling
          ? t("按字母拼出餐具名稱。", "Tap the letters to spell the item.")
          : t(
              "點選詞語，排出顧客的請求。",
              "Tap the words to build the customer’s request.",
            )}
      </p>
      <div className="r-answer">
        {chunks.map((length, i) => {
          const start = offset;
          offset += length;
          return (
            <span key={i}>
              {Array.from({ length }, (_, j) => {
                const k = start + j;
                return k >= slots.length ? (
                  <i key={k} />
                ) : (
                  <button
                    key={k}
                    aria-label={t("移除 ", "Remove ") + bank[slots[k]]}
                    onClick={() => setSlots(slots.filter((_, p) => p !== k))}
                  >
                    {bank[slots[k]]}
                  </button>
                );
              })}
              {!spelling &&
                (i === chunks.length - 2
                  ? ","
                  : i === chunks.length - 1
                    ? "?"
                    : "")}
            </span>
          );
        })}
      </div>
      <div className="r-bank">
        {bank.map((token, i) => (
          <button
            key={i}
            disabled={slots.includes(i) || full}
            onClick={() => insert(i)}
          >
            {token}
          </button>
        ))}
      </div>
      {full && (
        <p role="alert" className="oops">
          {t(
            "次序有點不對，點上面的字卡取回，或重新排列。",
            "Check the order. Tap a tile above to remove it or reset.",
          )}
        </p>
      )}
      <div className="r-actions">
        <button
          disabled={!slots.length}
          onClick={() => setSlots(slots.slice(0, -1))}
        >
          <Undo2 size={16} />
          {t("退一步", "Undo")}
        </button>
        <button disabled={!slots.length} onClick={() => setSlots([])}>
          <RotateCcw size={16} />
          {t("重排", "Reset")}
        </button>
      </div>
    </div>
  );
}

function RoundGame({
  mode,
  deck,
  t,
  play,
  finish,
  spelling,
  zh,
}: {
  mode: 2 | 3 | 4;
  deck: Item[];
  t: T;
  play: Speak;
  finish: Finish;
  spelling: boolean;
  zh: boolean;
}) {
  const [index, setIndex] = useState(0);
  const item = deck[index];
  const [choices, setChoices] = useState(() => pictureChoices(item));
  const [missed, setMissed] = useState<Item[]>([]);
  const [wrong, setWrong] = useState<Id[]>([]);
  const [hint, setHint] = useState(false);
  const [ready, setReady] = useState(false);
  const [right, setRight] = useState(false);
  const [miss, setMiss] = useState(false);
  const last = index === deck.length - 1;
  const count = index + Number(right);
  const progress = useRef<HTMLDivElement>(null);
  const nextStep = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (right) nextStep.current?.scrollIntoView({ block: "nearest" });
    else if (index > 0) progress.current?.scrollIntoView({ block: "start" });
  }, [index, right]);
  function mark() {
    setMissed((prev) => (prev.includes(item) ? prev : [...prev, item]));
  }
  function pick(m: Item) {
    if (right) return;
    if (m === item) {
      setRight(true);
      setMiss(false);
      if (mode !== 2) play(item);
    } else {
      mark();
      setMiss(true);
      setWrong([...wrong, m.id]);
    }
  }
  function next() {
    if (last) {
      finish({ score: deck.length - missed.length, review: missed });
      return;
    }
    const m = deck[index + 1];
    if (mode === 2) play(m);
    setIndex(index + 1);
    setChoices(pictureChoices(m));
    setHint(false);
    setRight(false);
    setMiss(false);
    setReady(false);
    setWrong([]);
  }
  return (
    <>
      <div className="r-progress" ref={progress}>
        <span>
          {index + 1} / {deck.length}
        </span>
        <progress value={count} max={deck.length} />
        <b>
          <Check size={17} />
          {count - missed.length + Number(!right && missed.includes(item))}
        </b>
      </div>
      {mode === 2 && (
        <>
          <div className="r-actions r-listen">
            <button className="r-primary" onClick={() => play(item)}>
              <Volume2 size={19} />
              {t("再聽", "Replay")}
            </button>
            <button onClick={() => play(item, true)}>
              {t("慢速", "Slower")}
            </button>
            <button
              disabled={right || hint}
              onClick={() => {
                mark();
                setHint(true);
              }}
            >
              <Lightbulb size={16} />
              {t("提示", "Hint")}
            </button>
          </div>
          <Kitchen
            zh={zh}
            pick={pick}
            found={deck.slice(0, count).map((m) => m.id)}
            target={item}
            hint={hint && !right}
          />
        </>
      )}
      {mode === 3 &&
        (ready ? (
          <p className="r-sentence">
            Could I have <strong>{phrase(item)}</strong>, please?
          </p>
        ) : (
          <Puzzle
            key={item.id}
            item={item}
            spelling={spelling}
            t={t}
            onReady={() => setReady(true)}
            onMiss={mark}
          />
        ))}
      {mode === 4 && (
        <div className="r-meal">
          <div>
            <Guest index={index} happy={right} />
            <Food id={item.id} />
          </div>
          <p lang="en">
            {item.clue} <strong>What tableware should I use?</strong>
          </p>
        </div>
      )}
      {(mode === 4 || ready) && (
        <>
          <p className="r-sub">
            {t("選出最適合的餐具。", "Choose the best picture.")}
          </p>
          <div className="r-choices">
            {choices.map((m) => (
              <button
                key={m.id}
                aria-label={m.word}
                disabled={right || wrong.includes(m.id)}
                className={
                  right && m === item
                    ? "correct"
                    : wrong.includes(m.id)
                      ? "miss"
                      : ""
                }
                onClick={() => pick(m)}
              >
                <Ware id={m.id} />
                {wrong.includes(m.id) && <X />}
                {right && m === item && <Check />}
              </button>
            ))}
          </div>
        </>
      )}
      {right ? (
        <div className="r-ok" role="status" ref={nextStep}>
          <div>
            <strong>
              {phrase(item)} {zh && " · " + item.zh}
            </strong>
            {mode === 4 && <p>{t(item.why, item.reason)}</p>}
          </div>
          <button className="r-primary" onClick={next}>
            {last ? t("成績", "Results") : t("下一題", "Next")}
            <ArrowRight size={17} />
          </button>
        </div>
      ) : miss ? (
        <p className="r-note oops" role="status">
          {mode === 2
            ? t(
                "再聽一次，留意架上和桌上的餐具。",
                "Listen again. Look on the shelves and the table.",
              )
            : t(
                "再想想，試試另一件餐具。",
                "Think again and try a different item.",
              )}
        </p>
      ) : (
        mode === 2 && (
          <p className="r-note">
            {t(
              "聽英文，點一下藏在廚房裏的餐具。",
              "Listen and tap the hidden item.",
            )}
          </p>
        )
      )}
    </>
  );
}

function Bank({
  items,
  play,
  zh,
}: {
  items: readonly Item[];
  play: Speak;
  zh: boolean;
}) {
  return (
    <div className="r-words">
      {items.map((m) => (
        <button key={m.id} onClick={() => play(m)}>
          <Ware id={m.id} />
          <span>
            <strong>{phrase(m)}</strong>
            {zh && <span>{m.zh}</span>}
            <small>{phrase(m, 2)}</small>
          </span>
          <Volume2 size={16} />
        </button>
      ))}
    </div>
  );
}

function MiniScene({ game }: { game: Game }) {
  return (
    <div aria-hidden="true" className={"r-scene scene" + game}>
      {game === 1 ? (
        <>
          <Guest />
          <Ware id="teapot" />
        </>
      ) : game === 2 ? (
        <>
          <Ware id="jug" />
          <Ware id="fork" />
          <Headphones />
        </>
      ) : game === 3 ? (
        <>
          <b>c</b>
          <b>u</b>
          <b>p</b>
          <Ware id="cup" />
        </>
      ) : (
        <>
          <Guest index={1} />
          <Food id="fork" />
        </>
      )}
    </div>
  );
}

export default function Restaurant({
  lang,
  studentId,
  onBack,
}: {
  lang: "zh" | "en";
  studentId: string;
  onBack: () => void;
}) {
  const zh = lang === "zh";
  const t: T = (zhText, en) => (zh ? zhText : en);
  const [mode, setMode] = useState<Game | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [best, setBest] = useState(() => readBest(studentId));
  const [deck, setDeck] = useState<Item[]>([]);
  const [spelling, setSpelling] = useState(false);
  const header = useRef<HTMLDivElement>(null);
  const { play, stop, warning } = useVoice(t);
  const names = titles(t);
  useEffect(() => {
    if (mode || result) header.current?.scrollIntoView({ block: "start" });
  }, [mode, running, result]);
  function open(game: Game | null) {
    stop();
    setMode(game);
    setRunning(false);
    setResult(null);
    if (!game) window.scrollTo(0, 0);
  }
  function start() {
    const next = shuffle(menu);
    setDeck(next);
    setResult(null);
    setRunning(true);
    if (mode === 2) play(next[0]);
  }
  function finish(r: Result) {
    stop();
    const scores = readBest(studentId).map((n, i) =>
      Math.max(n, best[i], i + 1 === mode ? r.score : -1),
    );
    try {
      localStorage.setItem(bestKey(studentId), JSON.stringify(scores));
    } catch {}
    setBest(scores);
    setResult(r);
    setRunning(false);
  }
  const score = (game: Game, n: number) =>
    game === 1
      ? t(n + " 張訂單", n + (n === 1 ? " order" : " orders"))
      : n + " / " + menu.length;
  return (
    <section className="bistro" ref={header}>
      <div className="r-nav">
        <button onClick={() => (mode ? open(null) : onBack())}>
          <ArrowLeft size={18} />
          {mode ? "My Restaurant" : t("自學園地", "Study garden")}
        </button>
        {mode ? <b>{names[mode][0]}</b> : <span>P5 · TABLEWARE</span>}
      </div>
      {warning}
      {!mode ? (
        <>
          <div className="r-sign">
            <div className="awning" />
            <div>
              <h2>My Restaurant</h2>
              <p>
                {t(
                  "歡迎光臨！學會 11 種餐具，來招呼客人吧。",
                  "Learn 11 tableware words and serve your guests.",
                )}
              </p>
            </div>
            <div className="r-team">
              <Guest index={1} />
              <Guest />
              <Guest index={2} />
            </div>
          </div>
          <div className="r-menu">
            {games.map((game) => (
              <button key={game} onClick={() => open(game)}>
                <MiniScene game={game} />
                <span>
                  <small>GAME 0{game}</small>
                  <strong>{names[game][0]}</strong>
                  <span>{names[game][1]}</span>
                  {best[game - 1] >= 0 && (
                    <b>
                      <Trophy size={14} />
                      {t("最佳 ", "Best ")}
                      {score(game, best[game - 1])}
                    </b>
                  )}
                </span>
                <ChevronRight size={20} />
              </button>
            ))}
          </div>
          <details className="r-book">
            <summary>
              <BookOpen size={19} />{" "}
              {t("餐具小詞典 · 點圖聽發音", "Word bank · Tap to listen")}
            </summary>
            <Bank items={menu} play={play} zh={zh} />
          </details>
          <p className="r-caption">
            {t(
              "本機記錄個人最佳成績。餐廳遊戲不另加積分。",
              "Personal bests are saved on this device. These games give no school points.",
            )}
          </p>
        </>
      ) : (
        <div className={"r-board game" + mode}>
          {result ? (
            <div className="r-start">
              <Guest happy index={mode} />
              <h2>
                {mode === 1
                  ? t("時間到！", "Time’s up!")
                  : t("完成挑戰！", "Well done!")}
              </h2>
              <strong>
                {mode === 1
                  ? t("完成 ", "Served ")
                  : t("一次答對 ", "First try ")}
                {score(mode, result.score)}
              </strong>
              {mode === 1 && (
                <p>
                  {t(
                    "共送上 " + result.pieces + " 件餐具。",
                    "You served " + result.pieces + " items.",
                  )}
                </p>
              )}
              <span>
                <Trophy size={17} /> {t("個人最佳 ", "Personal best ")}
                {score(mode, best[mode - 1])}
              </span>
              <div className="r-actions">
                <button className="r-primary" onClick={start}>
                  <RotateCcw size={17} />
                  {t("再玩一次", "Play again")}
                </button>
                <button onClick={() => open(null)}>
                  {t("回餐廳", "Menu")}
                </button>
              </div>
              {result.review.length > 0 && (
                <>
                  <h3>{t("再聽一聽這些生字", "Practise these words")}</h3>
                  <Bank items={result.review} play={play} zh={zh} />
                </>
              )}
            </div>
          ) : !running ? (
            <div className="r-start">
              <MiniScene game={mode} />
              <h2>{names[mode][0]}</h2>
              <p>{names[mode][1]}</p>
              {mode === 1 ? (
                <>
                  <strong>01:30</strong>
                  <p>
                    {t(
                      "看到 two spoons，就要分兩次送上湯匙。每送齊一張訂單就換下一位顧客。",
                      "For two spoons, drag a spoon twice. Complete as many orders as you can.",
                    )}
                  </p>
                </>
              ) : (
                <p>
                  {t(
                    "共 11 題，首次答對才計分。可以慢慢想，答錯再試。",
                    "11 items. Only first tries count. Take your time and retry mistakes.",
                  )}
                </p>
              )}
              {mode === 2 && (
                <p>
                  {t(
                    "請開啟聲音。使用提示後，這題不計分。",
                    "Turn your sound on. A hint uses your first try.",
                  )}
                </p>
              )}
              {mode === 3 && (
                <div className="r-actions">
                  {[false, true].map((s) => (
                    <button
                      key={String(s)}
                      aria-pressed={s === spelling}
                      onClick={() => setSpelling(s)}
                    >
                      {s
                        ? t("拼生字", "Spell words")
                        : t("排句子", "Build sentences")}
                    </button>
                  ))}
                </div>
              )}
              <button className="r-primary" onClick={start}>
                <Play size={18} fill="currentColor" />
                {t("開始遊戲", "Start game")}
              </button>
            </div>
          ) : mode === 1 ? (
            <Waiter t={t} finish={finish} />
          ) : (
            <RoundGame
              mode={mode}
              deck={deck}
              zh={zh}
              t={t}
              finish={finish}
              play={play}
              spelling={spelling}
            />
          )}
        </div>
      )}
    </section>
  );
}
