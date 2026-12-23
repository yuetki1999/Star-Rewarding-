import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CheckCircle2, X } from "lucide-react";
import { PetArt, Room } from "./pet-art";
import { petName, product, type Pet, type Activity } from "./pet-data";
import { useLearning } from "./learning-context";
import "./pet-activity.css";

function CareItem({ kind, item }: Activity) {
  if (kind === "food")
    return (
      <span className="meal-piece">
        {item && !item.automatic ? product(item.id)[0] : "🥣"}
      </span>
    );
  if (kind === "tug")
    return (
      <svg aria-hidden="true" viewBox="0 0 100 100">
        <g strokeLinecap="round" fill="none">
          {["#82364b", "#fff5d6", "#ec5365"].map((stroke, i) => (
            <path
              key={stroke}
              d="M50 10V47C7 56 35 93 50 92S94 56 50 47"
              stroke={stroke}
              strokeWidth={i === 0 ? 15 : 10}
              strokeDasharray={i === 2 ? "2 13" : undefined}
            />
          ))}
        </g>
        <rect
          x="36"
          y="31"
          width="28"
          height="19"
          rx="7"
          fill="#36b59f"
          stroke="#215c64"
          strokeWidth="3"
        />
        <path
          d="M41 38H57"
          stroke="#adf5d9"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
    );
  if (kind === "tunnel")
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 180 105"
        stroke="#385476"
        strokeWidth="3"
      >
        <ellipse
          cx="90"
          cy="94"
          rx="87"
          ry="10"
          fill="#38766545"
          stroke="none"
        />
        <path d="M32 8H148C183 8 183 94 148 94H32Z" fill="#60cebc" />
        <path d="M32 68H169Q162 94 148 94H32Z" fill="#30a5a3" stroke="none" />
        {[46, 78, 110, 142].map((x) => (
          <path
            key={x}
            d={`M${x} 9c30 2 30 83 0 85`}
            fill="none"
            stroke="#fff2a8"
            strokeWidth="8"
          />
        ))}
        <ellipse cx="32" cy="51" rx="28" ry="44" fill="#ffc469" />
        <ellipse cx="32" cy="51" rx="20" ry="35" fill="#514262" />
        <path
          d="M14 64Q36 54 50 66Q31 105 14 64"
          fill="#94607a"
          stroke="none"
        />
        <path
          d="M116 32l5 12 13 1-10 9 3 13-11-7-12 7 3-13-10-9 14-1Z"
          fill="#fff5b9"
          stroke="#bd7843"
          strokeLinejoin="round"
        />
      </svg>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80">
      {kind === "fetch" ? (
        <>
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="#f78556"
            stroke="#a94631"
            strokeWidth="4"
          />
          <path
            d="M9 29Q38 46 28 72M52 8Q40 35 71 54"
            stroke="#fff8ca"
            strokeWidth="7"
            fill="none"
          />
          <ellipse
            cx="29"
            cy="20"
            rx="9"
            ry="5"
            transform="rotate(-30 29 20)"
            fill="#ffbe8a"
          />
        </>
      ) : kind === "medicine" ? (
        <g transform="rotate(30 40 40)">
          <rect
            x="35"
            y="26"
            width="10"
            height="50"
            rx="5"
            fill="#fffdfa"
            stroke="#635577"
            strokeWidth="3"
          />
          <ellipse
            cx="40"
            cy="25"
            rx="19"
            ry="22"
            fill="#fffdfa"
            stroke="#635577"
            strokeWidth="3"
          />
          <ellipse cx="40" cy="27" rx="14" ry="15" fill="#ed728d" />
          <ellipse cx="35" cy="22" rx="5" ry="3" fill="#ffe3ea" />
        </g>
      ) : (
        <>
          <path
            d="M53 27Q79 19 72 45Q68 58 53 55"
            fill="none"
            stroke="#306599"
            strokeWidth="7"
          />
          <path
            d="M8 20H60L55 65Q34 75 14 65Z"
            fill="#e4f6ff"
            stroke="#306599"
            strokeWidth="3"
          />
          <path
            d="M13 36Q25 29 36 36T56 36L52 62Q34 70 17 62Z"
            fill="#4cbef8"
          />
          <ellipse
            cx="34"
            cy="20"
            rx="26"
            ry="6"
            fill="#bbeaff"
            stroke="#306599"
            strokeWidth="3"
          />
        </>
      )}
    </svg>
  );
}

export default function PetActivity({
  activity,
  pet,
  here,
  close,
}: {
  activity: Activity;
  pet: Pet;
  here: Pet[];
  close: () => void;
}) {
  const { t } = useLearning();
  const { kind, group, item } = activity;
  const dialog = useRef<HTMLDialogElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | undefined>(
    undefined,
  );
  const [offset, setOffset] = useState<{ x: number; y: number }>();
  const [dropOffset, setDropOffset] = useState<{ x: number; y: number }>();
  const [missed, setMissed] = useState(false);
  const [round, setRound] = useState(0);
  const [performing, setPerforming] = useState(false);
  const [swallowed, setSwallowed] = useState(false);
  const medicine = kind === "medicine",
    water = kind === "water",
    fetching = kind === "fetch";
  const serving = kind === "food" || water || medicine;
  const total = medicine ? 1 : 3;
  const done = round === total && !performing;
  const cast = group ? here : [pet];
  const name = petName(pet, t);
  const title = group
    ? t("一起玩球", "Play together")
    : {
        food: t("開餐了！", "Meal time!"),
        water: t("喝水時間", "Water break"),
        medicine: t("照顧小病人", "Get well soon"),
        fetch: t("追球遊戲", "Fetch"),
        tug: t("一起拔河", "Tug of war"),
        tunnel: t("隧道捉迷藏", "Hide and seek"),
      }[kind];
  const cta = {
    food: t("餵一口", "Feed a bite"),
    water: t("喝一口", "Take a sip"),
    medicine: t("餵藥", "Give medicine"),
    fetch: t("拋球", "Throw the ball"),
    tug: t("拉一下", "Pull the rope"),
    tunnel: t("叫牠出來", "Call your pet"),
  }[kind];
  const hint = {
    food: t(
      "把食物拖到我的嘴邊，或點一下餵我！",
      "Drag the food to my mouth or tap to feed me!",
    ),
    water: t(
      "把水杯拖到我的嘴邊，或點一下給我喝！",
      "Drag the cup to my mouth or tap to give me a drink!",
    ),
    medicine: t(
      "把藥匙拖到我的嘴邊，或點一下餵藥。",
      "Drag the spoon to my mouth or tap to give me medicine.",
    ),
    fetch: t("點一下球，看看誰追得到！", "Tap the ball and watch us chase it!"),
    tug: t("點一下繩結，和我一起拉！", "Tap the knot and pull with me!"),
    tunnel: t(
      "我躲起來了，點一下隧道找我吧！",
      "I'm hiding. Tap the tunnel to find me!",
    ),
  }[kind];
  const success = medicine
    ? t(
        "我康復了，謝謝你照顧我！",
        "I feel better. Thank you for looking after me!",
      )
    : water
      ? t("喝完了，好舒服！", "That was refreshing!")
      : serving
        ? t("吃飽了，謝謝你！", "I'm full. Thank you!")
        : t("好好玩！再來一次吧！", "That was fun! Let's play again!");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!performing) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const bite = window.setTimeout(
      () => setSwallowed(true),
      reduced ? 50 : 700,
    );
    const end = window.setTimeout(
      () => setPerforming(false),
      reduced ? 270 : medicine ? 2100 : 1400,
    );
    return () => {
      clearTimeout(bite);
      clearTimeout(end);
    };
  }, [performing, medicine]);
  function perform(delivered?: { x: number; y: number }) {
    if (performing || done) return;
    setDropOffset(delivered);
    setMissed(false);
    setSwallowed(false);
    setRound((n) => n + 1);
    setPerforming(true);
  }
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!serving || !e.isPrimary || e.button !== 0 || performing || done)
      return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setMissed(false);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const pos = drag.current;
    if (pos && pos.id === e.pointerId)
      setOffset({ x: e.clientX - pos.x, y: e.clientY - pos.y });
  }
  function resetDrag() {
    drag.current = undefined;
    setOffset(undefined);
  }
  function drop(e: PointerEvent<HTMLButtonElement>) {
    const pos = drag.current;
    if (!pos || pos.id !== e.pointerId) return;
    const box = face.current?.getBoundingClientRect();
    resetDrag();
    const tap = Math.hypot(pos.x - e.clientX, pos.y - e.clientY) < 9;
    if (
      tap ||
      (box &&
        Math.abs(e.clientX - box.left - box.width * 0.5) < box.width * 0.48 &&
        Math.abs(e.clientY - box.top - box.height * 0.6) < box.height * 0.43)
    )
      perform(tap ? undefined : { x: e.clientX - pos.x, y: e.clientY - pos.y });
    else setMissed(true);
  }
  const recovered = medicine && round > 0 && swallowed;
  const enjoying = (performing && swallowed) || done;
  const stageClass = [
    "moment-stage",
    "moment-" + kind,
    performing ? "is-moving" : "",
    done ? "is-finished" : "",
    offset ? "is-dragging" : "",
    recovered ? "is-well" : "",
  ].join(" ");
  // Keep the pack spaced out and leave enough room for the ball to land.
  const right = round % 2 === 1;
  function position(i: number) {
    if (fetching) {
      if (cast.length === 1) return right ? 72 : 28;
      return right ? 87 - (cast.length - 1 - i) * 17 : 13 + i * 17;
    }
    if (kind === "tunnel" && (performing || done)) return right ? 82 : 18;
    return 50;
  }
  return (
    <dialog
      ref={dialog}
      className="pet-moment"
      aria-labelledby="moment-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <small>{group ? t("我的小夥伴", "My pets") : name}</small>
          <h2 id="moment-title">{title}</h2>
        </div>
        <button
          className="learn-close"
          onClick={close}
          aria-label={t("關閉互動", "Close activity")}
        >
          <X size={21} />
        </button>
      </header>
      <div className={stageClass}>
        <Room />
        {cast.map((p, i) => {
          const sick = medicine ? !recovered : p.sick;
          return (
            <div
              key={p.species}
              ref={i === 0 ? face : undefined}
              className={"moment-pet" + (sick ? " is-sick" : "")}
              style={{
                left: position(i) + "%",
                width:
                  cast.length > 1
                    ? "18%"
                    : kind === "tunnel"
                      ? "31%"
                      : fetching
                        ? "34%"
                        : "39%",
              }}
            >
              <PetArt
                species={p.species}
                mood={sick ? "sick" : "happy"}
                eating={serving && performing && !recovered}
                delighted={enjoying && !sick}
              />
            </div>
          );
        })}
        {performing && fetching && (
          <span
            aria-hidden="true"
            className={"moment-projectile " + (right ? "to-right" : "to-left")}
          >
            <CareItem {...activity} />
          </span>
        )}
        {performing && serving && (
          <span
            className="moment-bite"
            aria-hidden="true"
            style={
              dropOffset && {
                left: `calc(50% + ${dropOffset.x}px)`,
                top: `calc(86% + ${dropOffset.y}px)`,
              }
            }
          >
            <CareItem {...activity} />
          </span>
        )}
        {enjoying && (
          <span className="moment-stars" aria-hidden="true">
            <i>✦</i>
            <i>♥</i>
            <i>✦</i>
            <i>♥</i>
          </span>
        )}
        {!done && (
          <button
            className="moment-item"
            aria-label={
              (serving ? t("點按或拖動", "Tap or drag") : t("點一下", "Tap")) +
              " · " +
              cta
            }
            disabled={performing}
            style={
              offset
                ? { translate: offset.x + "px " + offset.y + "px" }
                : undefined
            }
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={drop}
            onPointerCancel={resetDrag}
            onLostPointerCapture={resetDrag}
            onClick={(e) => {
              if (!serving || e.detail === 0) perform();
            }}
          >
            <CareItem {...activity} />
          </button>
        )}
      </div>
      <div className="moment-body">
        <div className="moment-progress" aria-label={round + " / " + total}>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={i < round ? "complete" : ""}
              aria-hidden="true"
            >
              ♥
            </span>
          ))}{" "}
          {round} / {total}
        </div>
        <p role="status">
          {done || recovered
            ? success
            : missed
              ? t(
                  "差一點點！拖到我的臉上，或直接按下面的按鈕。",
                  "Almost! Drag to my face or use the button below.",
                )
              : performing
                ? serving
                  ? medicine
                    ? t("咕嚕…", "Gulp…")
                    : water
                      ? t("咕嚕咕嚕！", "Glug, glug!")
                      : t("啊唔，好味！", "Munch, munch!")
                  : t("來了！", "Here I come!")
                : hint}
        </p>
        <div className="moment-buttons">
          {done && !serving && (
            <button
              className="button secondary"
              onClick={() => {
                setRound(0);
                setSwallowed(false);
              }}
            >
              {t("再玩一次", "Play again")}
            </button>
          )}
          {done ? (
            <button className="button primary" onClick={close}>
              {t("返回花園", "Back to garden")}
            </button>
          ) : (
            <button
              className="button primary"
              disabled={performing}
              onClick={() => perform()}
            >
              {cta}
            </button>
          )}
        </div>
        <small className="moment-receipt">
          <CheckCircle2 size={15} />
          {item
            ? t(
                "已扣 " + item.cost + " 分，互動不會再扣分。",
                "Spent " + item.cost + " points. No extra charge for playing.",
              )
            : t("已記錄這次照顧，互動免費。", "Care saved. Play for free.")}
        </small>
      </div>
    </dialog>
  );
}
