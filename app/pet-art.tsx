import { useId } from "react";
export type Mood = "happy" | "sad" | "angry" | "bored" | "sick";
export function PetArt({
  species,
  mood = "happy",
  eating = false,
  delighted = false,
}: {
  species: string;
  mood?: Mood;
  eating?: boolean;
  delighted?: boolean;
}) {
  const id = useId();
  const fox = species === "fox",
    bunny = species === "bunny",
    chick = species === "chick",
    panda = species === "panda";
  const ink = panda
    ? "#343249"
    : fox
      ? "#994626"
      : chick
        ? "#c47b2a"
        : "#a9796e";
  const dark = "#422f37",
    accent = fox
      ? "#ee7038"
      : chick
        ? "#ffad28"
        : bunny
          ? "#f2cbbe"
          : "#e4e2ee";
  const cream = fox ? "#ffb254" : chick ? "#fff386" : "#fffefa";
  const ill = mood === "sick";
  return (
    <svg
      className={ill ? "pet-ill" : undefined}
      viewBox="0 0 160 158"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id} cx=".4" cy=".25" r=".82">
          <stop stopColor={cream} />
          <stop
            offset=".6"
            stopColor={fox ? "#ff9249" : chick ? "#ffdc55" : "#fffaf3"}
          />
          <stop offset="1" stopColor={accent} />
        </radialGradient>
      </defs>
      <ellipse
        className="pet-shadow"
        cx="80"
        cy="147"
        rx="50"
        ry="7"
        fill="#8b4e4236"
      />
      <g
        className="pet-body"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {fox && (
          <g className="pet-tail">
            <path d="M95 125Q118 71 154 82Q155 143 109 141Z" fill={accent} />
            <path
              d="M126 90Q139 79 154 82Q155 100 147 111L142 101L132 105L134 95Z"
              fill="#fff9ec"
              stroke="none"
            />
          </g>
        )}
        {bunny && <circle cx="119" cy="125" r="14" fill="white" />}
        <path
          d="M47 97Q21 152 80 145Q139 152 113 97Z"
          fill={"url(#" + id + ")"}
        />
        <ellipse
          cx="80"
          cy="128"
          rx="22"
          ry="16"
          stroke="none"
          fill={chick ? "#fff6ab" : "#fff"}
        />
        {[0, 1].map((n) => (
          <g key={n} transform={n ? "translate(160 0) scale(-1 1)" : ""}>
            <ellipse
              className={"pet-foot pet-foot-" + n}
              cx="55"
              cy="141"
              rx="13"
              ry="8"
              fill={panda ? ink : chick ? "#ff9d36" : cream}
            />
            <path
              className="pet-paw"
              d="M48 101Q25 113 42 128Q52 134 57 112"
              fill={panda ? ink : chick ? "#ffcc46" : cream}
            />
          </g>
        ))}
        <path
          d="M52 99L108 99L80 126Z"
          fill={
            fox ? "#30b8aa" : bunny ? "#ee7296" : panda ? "#58c19a" : "#579eca"
          }
          stroke="none"
        />
        <circle
          cx="80"
          cy="117"
          r="5"
          fill="#ffe58a"
          stroke="#cc8b31"
          strokeWidth="1.7"
        />
        <g className="pet-head">
          {[0, 1].map((n) => (
            <g key={n} transform={n ? "translate(160 0) scale(-1 1)" : ""}>
              {bunny && (
                <>
                  <path
                    d="M46 60C9 -10 61 -20 67 48"
                    fill={"url(#" + id + ")"}
                  />
                  <path
                    d="M49 48Q31 -5 51 21L59 48"
                    fill="#ffa7ae"
                    stroke="none"
                  />
                </>
              )}
              {fox && (
                <>
                  <path d="M29 76L22 19Q24 10 68 50" fill={accent} />
                  <path d="M35 67L31 33L55 52Z" stroke="none" fill="#71373a" />
                </>
              )}
              {panda && (
                <>
                  <circle cx="37" cy="46" r="20" fill={ink} />
                  <circle cx="37" cy="46" r="11" fill="#79586a" />
                </>
              )}
            </g>
          ))}
          <path
            d="M80 37C47 37 29 53 25 77C19 104 45 114 80 114C115 114 141 104 135 77C131 53 113 37 80 37Z"
            fill={"url(#" + id + ")"}
          />
          {fox && (
            <path
              d="M26 79Q60 77 80 95Q100 77 134 79Q137 112 80 113Q23 112 26 79"
              fill="#fff9ec"
              stroke="none"
            />
          )}
          {chick && (
            <path
              d="M74 41C53 19 79 16 81 33C90 15 107 30 88 40"
              fill="#ffb045"
            />
          )}
          {[0, 1].map((n) => (
            <g key={n} transform={n ? "translate(160 0) scale(-1 1)" : ""}>
              {panda && (
                <ellipse
                  cx="56"
                  cy="75"
                  rx="14"
                  ry="18"
                  transform="rotate(35 56 75)"
                  fill={ink}
                />
              )}
              <ellipse
                cx="42"
                cy="91"
                rx="9"
                ry="5"
                stroke="none"
                fill={mood === "sick" ? "#fa6660" : "#ff9292"}
                opacity=".8"
              />
              {delighted && !ill ? (
                <path
                  d="M47 80Q55 66 64 80"
                  fill="none"
                  stroke={panda ? "white" : dark}
                  strokeWidth="4"
                />
              ) : mood === "bored" || mood === "sick" ? (
                <path
                  d="M48 78Q55 83 63 78"
                  fill="none"
                  stroke={panda ? "white" : dark}
                  strokeWidth="3"
                />
              ) : (
                <g className="pet-eye" stroke="none">
                  <ellipse
                    cx="56"
                    cy="76"
                    rx="6.4"
                    ry="8.5"
                    fill={panda ? "#181827" : dark}
                  />
                  <circle cx="54" cy="73" r="2.7" fill="white" />
                  <circle cx="58" cy="79" r="1.2" fill="#fff" />
                </g>
              )}
              {mood === "angry" && (
                <path
                  d="M47 60L65 69"
                  stroke={panda ? "#86443d" : dark}
                  strokeWidth="4"
                />
              )}
              {mood === "sad" && (
                <path
                  d="M54 85Q45 98 54 97Q63 98 54 85"
                  fill="#74d9fa"
                  stroke="none"
                />
              )}
            </g>
          ))}
          {eating ? (
            <g className="pet-chew">
              <ellipse
                cx="80"
                cy="96"
                rx="11"
                ry="10"
                fill="#77343b"
                stroke={chick ? "#ff982c" : dark}
                strokeWidth={chick ? 5 : 2}
              />
              <path
                d="M73 100Q80 94 87 100Q80 108 73 100"
                fill="#ff8993"
                stroke="none"
              />
            </g>
          ) : chick ? (
            <path d="M68 87Q80 76 92 87Q80 103 68 87Z" fill="#ff8b2f" />
          ) : (
            <>
              <path
                d="M74 87Q80 84 86 87Q80 97 74 87"
                fill={bunny ? "#ec879b" : dark}
                stroke="none"
              />
              <path
                d={
                  mood === "happy"
                    ? "M70 95Q75 101 80 94Q85 101 90 95"
                    : "M73 99Q80 94 87 99"
                }
                fill="none"
                stroke={dark}
              />
            </>
          )}
          {ill && (
            <>
              <path
                className="pet-sweat"
                d="M127 50Q112 71 127 71Q142 71 127 50"
                fill="#7ad8fa"
                stroke="#348dba"
                strokeWidth="1.5"
              />
              <g transform="rotate(-18 85 50)">
                <rect
                  x="70"
                  y="43"
                  width="31"
                  height="13"
                  rx="5"
                  stroke="#e7ad68"
                  fill="#ffe3ad"
                />
                <path
                  d="M85 46V53M82 49.5H89"
                  stroke="#e86767"
                  strokeWidth="3"
                />
              </g>
            </>
          )}
        </g>
      </g>
    </svg>
  );
}

export function Room() {
  const id = useId();
  return (
    <svg
      className="pet-room-art"
      viewBox="0 0 900 380"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + "wall"} x2="0" y2="1">
          <stop stopColor="#ffedc7" />
          <stop offset="1" stopColor="#ffcfac" />
        </linearGradient>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="#89d7f6" />
          <stop offset="1" stopColor="#e3fcf3" />
        </linearGradient>
        <pattern
          id={id + "paper"}
          width="52"
          height="52"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M26 16Q26 26 36 26Q26 26 26 36Q26 26 16 26Q26 26 26 16"
            fill="#fff4d855"
          />
        </pattern>
        <clipPath id={id + "window"}>
          <rect x="280" y="18" width="340" height="161" rx="48" />
        </clipPath>
      </defs>
      <path fill={"url(#" + id + "wall)"} d="M0 0H900V380H0Z" />
      <path fill={"url(#" + id + "paper)"} d="M0 0H900V226H0Z" />
      <path d="M0 200H900V380H0Z" fill="#edb488" />
      <path d="M0 203H900" stroke="#c28466" strokeWidth="17" />
      <path d="M0 197H900" stroke="#fff3d9" strokeWidth="13" />
      <path
        d="M0 251H900M0 306H900M0 372H900M-80 380L150 208M140 380L280 208M340 380L400 208M560 380L500 208M760 380L620 208M980 380L750 208"
        stroke="#d69470"
        fill="none"
        strokeWidth="3"
      />
      <g clipPath={"url(#" + id + "window)"}>
        <rect
          x="280"
          y="18"
          width="340"
          height="161"
          fill={"url(#" + id + "sky)"}
        />
        <circle cx="500" cy="66" r="31" fill="#fff098" />
        <path
          d="M305 82Q305 64 326 68C320 39 370 29 380 60Q413 54 414 82ZM517 108Q517 87 539 89Q549 53 577 85Q605 78 608 108"
          fill="#fff"
        />
        <path
          d="M250 126Q378 71 438 141Q553 81 652 133V191H250Z"
          fill="#87ce9e"
        />
        <path
          d="M238 170Q379 107 482 155Q594 91 642 149V196H270Z"
          fill="#bce786"
        />
        {[302, 345, 550, 591].map((x) => (
          <g key={x} transform={"translate(" + x + " 133)"}>
            <path d="M0 0V50" stroke="#8f7656" strokeWidth="6" />
            <circle cy="-16" r="22" fill="#56b887" />
            <circle cx="-6" cy="-24" r="13" fill="#71d592" />
          </g>
        ))}
        {[305, 358, 389, 411, 475, 525, 557, 612].map((x, i) => (
          <circle
            key={x}
            cx={x}
            cy={163 - (i % 3) * 5}
            r="4"
            fill={i % 2 ? "#fff8e8" : "#ffad99"}
          />
        ))}
        <path
          d="M450 10V190M260 110H640"
          fill="none"
          stroke="#fff8e5"
          strokeWidth="9"
        />
      </g>
      <rect
        x="276"
        y="14"
        width="348"
        height="169"
        rx="49"
        fill="none"
        stroke="#c38b70"
        strokeWidth="9"
      />
      <rect
        x="280"
        y="18"
        width="340"
        height="161"
        rx="47"
        fill="none"
        stroke="#fff9ed"
        strokeWidth="12"
      />
      <rect x="253" y="172" width="394" height="17" rx="8" fill="#fff7dc" />
      {[0, 1].map((n) => (
        <g key={n} transform={n ? "translate(900 0) scale(-1 1)" : ""}>
          <path
            d="M245 -8Q253 64 244 103Q263 116 290 103Q330 67 352 -8"
            fill="#58b7ad"
          />
          <path d="M247 104L228 168Q267 187 300 168L284 104" fill="#69c9bc" />
          <path
            d="M274 92Q303 50 313 -4M269 115L260 168"
            fill="none"
            stroke="#34968f"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <rect x="240" y="98" width="52" height="14" rx="7" fill="#ffcb54" />
          <path
            d="M-10 15Q102 99 239 6"
            fill="none"
            stroke="#a9684e"
            strokeWidth="3"
          />
          {[20, 63, 107, 151, 198].map((x, i) => (
            <g
              key={x}
              transform={"translate(" + x + " " + [34, 49, 54, 49, 31][i] + ")"}
            >
              <circle r="16" fill="#fff7af55" />
              <circle
                r="8"
                fill={
                  ["#fff1a4", "#fa8e8b", "#fff6a9", "#69cbc3", "#fff8ae"][i]
                }
              />
            </g>
          ))}
        </g>
      ))}
      <g transform="translate(25 72)">
        <path
          d="M66 116Q10 21 7 66Q1 86 66 116M62 120Q121 28 126 71Q124 101 62 120M65 115Q19 4 61 2Q98 1 65 115"
          fill="#479e75"
        />
        <path
          d="M62 120Q-10 80 1 117Q8 128 62 120M64 114Q96 54 104 87Q120 117 64 114"
          fill="#85c97e"
        />
        <path d="M29 106H101L91 158Q64 169 39 158Z" fill="#e97852" />
        <rect x="21" y="103" width="86" height="15" rx="7" fill="#ff9875" />
        <path
          d="M38 132L52 145L65 132L77 145L91 132"
          fill="none"
          stroke="#ffcf91"
          strokeWidth="5"
        />
      </g>
      <g transform="translate(692 111)">
        <rect x="0" y="18" width="171" height="95" rx="10" fill="#ad6d52" />
        <rect x="-6" y="12" width="183" height="16" rx="7" fill="#f09d70" />
        <rect x="11" y="37" width="149" height="66" rx="6" fill="#815245" />
        {["#71cabe", "#fada7b", "#fd9a97", "#70aeda"].map((color, i) => (
          <rect
            key={color}
            x={20 + 15 * i}
            y={46 + (i % 2) * 10}
            width="13"
            height={55 - (i % 2) * 10}
            rx="3"
            fill={color}
          />
        ))}
        <path d="M92 61H151L146 100H97Z" fill="#e2bc78" />
        <path
          d="M93 72H150M94 84H148M95 95H146"
          stroke="#be8c56"
          strokeWidth="4"
        />
        <circle cx="33" cy="-14" r="29" fill="#d68250" />
        <circle cx="33" cy="-14" r="23" fill="#fffae1" />
        <path
          d="M33 -30V-13L47 -8"
          stroke="#7f5643"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M117 11Q87 -48 120 -27Q142 -58 130 12" fill="#48af88" />
        <path d="M93 -14H145L138 14H100Z" fill="#fd9e8e" />
      </g>
      <ellipse cx="450" cy="302" rx="330" ry="69" fill="#c37e5a" />
      <ellipse cx="450" cy="296" rx="330" ry="69" fill="#71c9b7" />
      <ellipse
        cx="450"
        cy="295"
        rx="310"
        ry="58"
        fill="#a6e5cd"
        stroke="#faffd4"
        strokeDasharray="8 7"
        strokeWidth="3"
      />
      <circle cx="165" cy="315" r="23" fill="#f38472" />
      <path
        d="M149 298Q179 305 179 332M144 324Q165 308 181 300"
        stroke="#fff1c4"
        fill="none"
        strokeWidth="7"
      />
      <path d="M745 326H824L811 301H758Z" fill="#5293bd" />
      <ellipse
        cx="784"
        cy="301"
        rx="28"
        ry="9"
        fill="#bbf2ff"
        stroke="#f7fbff"
        strokeWidth="5"
      />
    </svg>
  );
}
