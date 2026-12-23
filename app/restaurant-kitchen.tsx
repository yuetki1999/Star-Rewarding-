import { useState } from "react";
import { menu, shuffle, type Item, type Id } from "./restaurant-model";
import { Ware } from "./restaurant-art";

const slots = [
  [73, 76, -10],
  [234, 78, 7],
  [458, 78, -6],
  [149, 193, 3],
  [329, 196, -11],
  [534, 194, 9],
  [63, 312, 8],
  [249, 317, -7],
  [421, 313, 3],
  [161, 440, -12],
  [503, 441, 14],
];

function Plant({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {[-75, -42, -15, 23, 49, 78].map((a, i) => (
        <path
          key={a}
          d="M0 0Q-32 -25 0 -60Q19 -43 0 0Z"
          fill={["#779c42", "#50865b", "#9dbb54"][i % 3]}
          stroke="#416847"
          strokeWidth="2"
          transform={"rotate(" + a + ")"}
        />
      ))}
      <path d="M-25 0H25L19 39H-19Z" fill="#d97252" />
      <path d="M-27 0H27V10H-27Z" fill="#f59962" />
      <path d="M-10 18V31" stroke="#ffbd7a" strokeWidth="5" />
    </g>
  );
}
function Jar({
  x,
  y,
  colour = "#e19740",
  scale = 1,
}: {
  x: number;
  y: number;
  colour?: string;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="-22" y="-63" width="44" height="64" rx="10" fill="#fffee5" />
      <path d="M-16 -43H16V-9Q0 -4 -16 -9Z" fill={colour} stroke="none" />
      <rect x="-20" y="-70" width="40" height="13" rx="4" fill="#9c6948" />
      <path d="M-11 -48V-21" stroke="white" strokeWidth="5" opacity=".8" />
      <rect
        x="-9"
        y="-33"
        width="26"
        height="15"
        fill="#fff1bd"
        stroke="none"
      />
    </g>
  );
}

function Counter() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 510"
      fill="none"
      stroke="#724b35"
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path fill="#f3d5a6" d="M0 0H600V510H0Z" stroke="none" />
      {Array.from({ length: 15 }, (_, i) => (
        <path key={i} d={`M${i * 44} 0V365`} stroke="#edc18b" strokeWidth="2" />
      ))}
      <rect x="260" y="-16" width="157" height="227" fill="#fff0c9" rx="60" />
      <rect
        x="271"
        y="-5"
        width="135"
        height="206"
        rx="53"
        fill="#b6e6e8"
        stroke="#bc7b4d"
      />
      <path
        d="M275 61q10 -14 22 -8q11 -19 33 5h-55M336 96q15 -21 26 -12q11 -25 37 9Z"
        stroke="none"
        fill="#fbfff2"
      />
      <path
        d="M339 2V202M271 66H406M271 135H406"
        stroke="#fff4d4"
        strokeWidth="9"
      />
      {[117, 237].map((y) => (
        <g key={y}>
          <rect x="-3" y={y} width="606" height="16" rx="3" fill="#c67b48" />
          <path d={`M0 ${y + 3}H600`} stroke="#f8bb72" strokeWidth="5" />
          <path d={`M0 ${y + 21}H600`} stroke="#9a674130" strokeWidth="7" />
        </g>
      ))}
      <Jar x={150} y={115} scale={1.26} colour="#bf6554" />
      <Jar x={189} y={116} scale={0.72} colour="#9cbe72" />
      <Plant x={554} y={75} size={1.05} />
      <Jar x={386} y={116} scale={0.72} colour="#bf8258" />
      <g transform="translate(7 158)">
        {["#ce5e41", "#5b9c88", "#f0b554", "#558795"].map((f, i) => (
          <g
            key={f}
            transform={`translate(${i * 21} 0) rotate(${i === 3 ? 10 : 0} 0 70)`}
          >
            <rect
              width="19"
              y={i * 6 - 13}
              height={90 - i * 6}
              fill={f}
              rx="4"
            />
            <path stroke="#ffeaba" d={`M4 ${i * 6 + 3}h10M4 62h10`} />
          </g>
        ))}
      </g>
      <path d="M212 195h56l-7 40h-41z" fill="#c35a36" />
      <path
        d="M225 195q-33 -50 7 -33l8 23q-6 -43 14 -35q21 6 -2 43"
        fill="#eaa849"
      />
      <path d="M224 178l7 -4m13 -4l9 3" stroke="#fff0b9" strokeWidth="5" />
      <Jar x={416} y={235} colour="#69a678" scale={1.12} />
      <Jar x={459} y={236} colour="#e68739" scale={0.85} />
      <path d="M0 321H600V465H0" fill="#ba7547" />
      <path d="M0 299H600L625 355H-25Z" fill="#efb56e" />
      <rect x="-3" y="354" width="606" height="18" fill="#da8652" />
      {[32, 210, 386].map((x) => (
        <g key={x}>
          <rect x={x} y="379" width="159" height="41" rx="6" fill="#589681" />
          <rect
            x={x + 58}
            y="391"
            width="43"
            height="11"
            rx="5"
            fill="#ffdc83"
          />
        </g>
      ))}
      <path d="M490 278q43 -22 89 0l-8 56h-74z" fill="#be6944" />
      {[510, 524, 541, 559].map((x, i) => (
        <path
          key={x}
          d={`M${x} 303l${i * 4 - 6} -47`}
          stroke="#f4c27c"
          strokeWidth="9"
        />
      ))}
      <path d="M479 292H592l-14 58H494Z" fill="#379491" />
      <path d="M503 305H567M510 333H564" stroke="#d9f0cd" />
      <path d="M91 311H178L174 348H104Z" fill="#d7523d" />
      <path d="M93 308Q136 265 183 308Z" fill="#f38d5c" />
      <rect x="128" y="279" width="17" height="12" rx="6" fill="#663c34" />
      <path d="M88 317H100M180 317H194" strokeWidth="9" />
      <Jar x={342} y={351} scale={1.12} />
      <path d="M0 425Q300 369 600 424V517H0Z" fill="#fff1ce" />
      {[25, 105, 185, 265, 345, 425, 505, 585].map((x) => (
        <path
          key={x}
          d={`M${x} 412l${(x - 300) * 0.1} 96`}
          stroke="#e166552d"
          strokeWidth="30"
        />
      ))}
      <path d="M0 441H600M0 501H600" stroke="#ea745a3b" strokeWidth="23" />
      <g transform="rotate(5 340 430)">
        <rect x="280" y="408" width="129" height="62" rx="4" fill="#f2ad6f" />
        <path d="M284 449h120m-119 -20h120" stroke="#d79458" strokeWidth="2" />
      </g>
      {[311, 344, 379].map((x, i) => (
        <g key={x}>
          <circle
            cx={x}
            cy={433 + i * 3}
            r="19"
            fill={i === 1 ? "#f7ac37" : "#e24e31"}
          />
          <path
            d={`M${x} ${422 + i * 3}l-8 -15 13 4 7 -7 -1 14z`}
            fill="#64884c"
            stroke="none"
          />
        </g>
      ))}
      <Jar x={57} y={470} colour="#e6a044" scale={1.1} />
    </svg>
  );
}

export function Kitchen({
  target,
  found,
  hint,
  pick,
  zh,
}: {
  target: Item;
  found: Id[];
  hint: boolean;
  pick: (m: Item) => void;
  zh: boolean;
}) {
  const [layout] = useState(() => shuffle(menu));
  return (
    <div className="r-kitchen">
      <Counter />
      {layout.map((m, i) => {
        const [x, y, angle] = slots[i];
        const done = found.includes(m.id);
        return (
          <button
            key={m.id}
            disabled={done}
            aria-label={m.word}
            className={done ? "picked" : hint && target === m ? "hint" : ""}
            style={{
              left: x / 6 + "%",
              top: y / 5.1 + "%",
              transform: `translate(-50%,-50%) rotate(${angle}deg)`,
            }}
            onClick={() => pick(m)}
          >
            <Ware id={m.id} />
            {done && <span>{zh ? "已找到" : "Found"}</span>}
          </button>
        );
      })}
      <svg
        viewBox="0 0 600 510"
        fill="none"
        stroke="#764e37"
        strokeWidth="3"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <Plant x={295} y={92} size={0.78} />
        <Jar x={100} y={119} scale={0.52} colour="#73a476" />
        <path d="M396 108l53 -20 26 27-19 15-62 -6z" fill="#d97254" />
        <path d="M410 108l33 -12M420 116l30 -11" stroke="#ffc78a" />
        <Plant x={203} y={213} size={0.77} />
        <Jar x={489} y={240} scale={0.57} colour="#bd6d47" />
        <path d="M302 234l69 -18 6 22H302Z" fill="#ffe084" />
        <Plant x={4} y={328} size={1.06} />
        <path d="M182 338l47 -9 41 24-42 24-60 -15z" fill="#f8eab6" />
        <path d="M189 339l42 23 13 -9-40 -20" fill="#df7860" stroke="none" />
        <Jar x={461} y={354} scale={0.52} />
        <Plant x={588} y={446} size={1.16} />
        <g transform="rotate(-9 271 470)">
          <rect
            x="194"
            y="460"
            width="133"
            height="35"
            rx="17"
            fill="#dc8743"
          />
          <path
            d="M224 460l8 16m20 -16 8 16m20 -16 8 16"
            stroke="#ffe3a3"
            strokeWidth="7"
          />
        </g>
        <path d="M395 465l55 -17 33 42-21 16-72 -6z" fill="#83b49c" />
      </svg>
    </div>
  );
}
