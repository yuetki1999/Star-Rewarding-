import type { Id } from "./restaurant-model";

const ink = "#294c51",
  china = "#fffdf3",
  shade = "#97d9ce",
  blue = "#328c89",
  steel = "#ccdee5",
  gold = "#edac45";
function Blossom({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="none">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cy="-5"
          rx="3"
          ry="4.2"
          transform={"rotate(" + a + ")"}
          fill="#df6443"
        />
      ))}
      <circle r="3" fill="#ffdd6e" />
    </g>
  );
}
function drawing(id: Id) {
  switch (id) {
    case "teapot":
      return (
        <>
          <path d="M66 44C102 8 108 73 65 71" strokeWidth="10" fill="none" />
          <path
            d="M66 44C102 8 108 73 65 71"
            stroke={shade}
            strokeWidth="5"
            fill="none"
          />
          <path fill={china} d="M30 49Q19 29 3 34L10 41Q14 64 30 70" />
          <path fill={china} d="M31 36Q5 62 36 82H65Q94 64 69 36Z" />
          <path
            fill={shade}
            stroke="none"
            d="M24 55Q21 70 37 81H64L69 77Q34 80 24 55"
          />
          <path stroke={blue} fill="none" d="M29 42Q50 47 72 42" />
          <path fill={shade} d="M28 36Q49 11 72 36Q51 40 28 36Z" />
          <path fill={gold} d="M45 24Q39 12 50 13T55 24Z" />
          <Blossom x={51} y={60} />
          <path d="M35 49L32 54" stroke="#fff" strokeWidth="5" />
        </>
      );
    case "egg":
      return (
        <>
          <path fill="#e99e60" d="M31 51C22 13 51 -10 65 25Q72 41 68 52Z" />
          <path
            d="M38 35Q39 26 45 22"
            fill="none"
            stroke="#ffdda0"
            strokeWidth="5"
          />
          <path
            fill={china}
            d="M26 44H74Q74 66 55 71Q53 81 67 82Q76 89 50 89T33 82Q47 81 45 71Q26 66 26 44Z"
          />
          <path
            d="M28 51Q49 57 72 51"
            stroke={blue}
            fill="none"
            strokeWidth="5"
          />
          <path d="M42 64L38 61" stroke={gold} />
        </>
      );
    case "jug":
      return (
        <>
          <path
            d="M63 35Q94 19 89 51Q87 67 67 67"
            strokeWidth="11"
            fill="none"
          />
          <path
            d="M63 35Q94 19 89 51Q87 67 67 67"
            strokeWidth="5"
            stroke="#c8eff4"
            fill="none"
          />
          <path
            fill="#d5f0f7"
            d="M13 15H67Q62 33 70 49Q85 91 47 90Q11 90 23 52Q38 28 13 15Z"
          />
          <path
            fill="#ffb849"
            stroke="none"
            d="M30 44Q43 49 65 44Q89 88 47 88Q10 87 30 44"
          />
          <circle cx="50" cy="65" r="13" fill="#ffdf65" stroke="#fff2bd" />
          <path stroke="#fff2bd" d="M41 56L59 74M41 74L59 56" />
          <path d="M29 23H59M36 47L32 60" stroke="white" strokeWidth="5" />
        </>
      );
    case "glass":
      return (
        <>
          <path d="M20 14H80L72 87Q50 93 28 87Z" fill="#c9eff7" />
          <path
            d="M25 39Q42 31 53 38T75 37L70 82H30Z"
            stroke="none"
            fill="#7dd0e8"
          />
          <path d="M32 24L37 69M68 24L66 44" strokeWidth="6" stroke="white" />
          <path d="M32 82H68" stroke="#4798ab" />
          <ellipse cx="50" cy="14" rx="30" ry="5" fill="#ebfdff" />
        </>
      );
    case "plate":
      return (
        <>
          <ellipse cx="50" cy="53" rx="46" ry="34" fill={shade} />
          <ellipse cx="50" cy="49" rx="46" ry="33" fill={china} />
          <ellipse cx="50" cy="49" rx="39" ry="27" fill="none" stroke={blue} />
          <ellipse
            cx="50"
            cy="49"
            rx="29"
            ry="18"
            stroke="#edd2a0"
            fill="#fff5dc"
          />
          <path
            d="M25 49Q28 36 47 36"
            fill="none"
            stroke="#fff"
            strokeWidth="6"
          />
        </>
      );
    case "cup":
      return (
        <>
          <ellipse cx="47" cy="75" rx="43" ry="13" fill={shade} />
          <ellipse cx="47" cy="72" rx="42" ry="11" fill={china} />
          <path
            fill={china}
            d="M72 36Q99 24 94 46Q90 62 65 61L68 54Q89 53 87 41Q87 35 73 44Z"
          />
          <path d="M14 33H78Q77 65 58 72H34Q15 64 14 33Z" fill={china} />
          <path
            d="M18 45Q43 54 74 45"
            stroke={blue}
            fill="none"
            strokeWidth="4"
          />
          <ellipse cx="46" cy="33" rx="32" ry="9" fill={shade} />
          <ellipse
            cx="46"
            cy="35"
            rx="27"
            ry="5.5"
            fill="#ab5634"
            stroke="none"
          />
          <Blossom x={46} y={58} />
        </>
      );
    case "mat":
      return (
        <>
          <rect x="7" y="19" width="86" height="62" rx="6" fill="#df6a49" />
          {Array.from({ length: 8 }, (_, i) => (
            <path
              key={i}
              d={`M11 ${26 + i * 7}h78`}
              stroke="#ffab76"
              strokeWidth="2"
            />
          ))}
          <path d="M20 22v56M80 22v56" stroke="#fff5d0" strokeWidth="6" />
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={`M3 ${26 + i * 8}h4m86 0h4`} stroke="#a84839" />
          ))}
        </>
      );
    default:
      return (
        <>
          {id === "teaspoon" && (
            <g strokeWidth="2.4" fill="#fff">
              <path d="M58 59l15-6 14 7v16l-14 7-15-7Z" />
              <path d="M58 59l15 7 14-6-14-7Z" fill="#fff7da" />
              <path d="M73 66v17l14-7V60Z" fill="#c5d6dc" />
            </g>
          )}
          <g
            transform={
              id === "teaspoon"
                ? "translate(4 16) scale(.69) rotate(32 50 50)"
                : "rotate(32 50 50)"
            }
            fill={steel}
          >
            {id === "fork" ? (
              <>
                <path
                  d="M36 6L36 32Q36 42 46 45L43 88Q50 99 57 88L54 45Q64 42 64 32V6Z"
                  fill={steel}
                  stroke="none"
                />
                <path
                  d="M36 6L36 32Q36 42 46 45L43 88Q50 99 57 88L54 45Q64 42 64 32V6M45 6V30M55 6V30"
                  fill="none"
                  strokeWidth="4"
                />
              </>
            ) : id === "knife" ? (
              <>
                <path d="M56 53H36Q35 10 56 5Z" />
                <path d="M43 51H57L59 88Q51 98 43 88Z" fill="#357979" />
                <circle cx="51" cy="62" r="2.4" fill={gold} stroke="none" />
                <path d="M42 46Q41 30 48 22" stroke="white" fill="none" />
              </>
            ) : (
              <>
                <path d="M46 48C18 41 34 5 50 5S82 41 54 48L57 87Q50 99 43 87Z" />
                <path
                  d="M40 31Q40 19 49 14"
                  stroke="white"
                  fill="none"
                  strokeWidth="5"
                />
              </>
            )}
            {id !== "knife" && <path d="M49 57L48 85" stroke="white" />}
          </g>
        </>
      );
  }
}

export function Ware({ id }: { id: Id }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="dish"
      fill="none"
      stroke={ink}
      strokeWidth="3.2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {drawing(id)}
    </svg>
  );
}

export function Guest({
  index = 0,
  happy = false,
}: {
  index?: number;
  happy?: boolean;
}) {
  const kind = index % 3,
    fur = ["#ffb452", "#fff8e8", "#b57a58"][kind],
    line = "#593c34";
  return (
    <svg
      viewBox="0 0 140 136"
      className="diner"
      aria-hidden="true"
      stroke={line}
      strokeWidth="3.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g fill={fur}>
        {kind === 1 ? (
          [47, 93].map((x) => (
            <g key={x} transform={`rotate(${x < 70 ? -9 : 9} ${x} 50)`}>
              <ellipse cx={x} cy="34" rx="15" ry="31" />
              <ellipse
                cx={x}
                cy="32"
                rx="7"
                ry="21"
                stroke="none"
                fill="#ffb69f"
              />
            </g>
          ))
        ) : kind === 2 ? (
          [32, 108].map((x) => (
            <g key={x}>
              <circle cx={x} cy="44" r="20" />
              <circle cx={x} cy="44" r="11" fill="#814c3d" stroke="none" />
            </g>
          ))
        ) : (
          <>
            <path d="M24 67L21 21Q23 15 56 39H87Q119 15 119 22L115 68" />
            <path
              stroke="none"
              fill="#fa8660"
              d="M31 51L30 34L45 43M109 51L110 34L95 43"
            />
          </>
        )}
        <path
          d="M25 134Q25 89 69 92Q112 89 115 134Z"
          fill={["#168579", "#da6351", "#4189b7"][kind]}
        />
        <path
          d="M23 54Q36 31 70 33Q103 31 117 54C142 99 101 108 70 108S-2 99 23 54"
          stroke="none"
        />
        <path
          d={
            kind === 0
              ? "M23 54C-2 99 39 108 70 108S142 99 117 54M53 37Q70 31 87 37"
              : "M23 54Q36 31 70 33Q103 31 117 54C142 99 101 108 70 108S-2 99 23 54"
          }
          fill="none"
        />
        {kind === 0 && (
          <path
            d="M54 39L60 49M69 37V48M84 39L80 49"
            stroke="#dc6f36"
            strokeWidth="6"
          />
        )}
        {kind !== 1 && (
          <ellipse
            fill="#fff0ce"
            cx="70"
            cy="86"
            rx="24"
            ry="17"
            stroke="none"
          />
        )}
        {[47, 93].map((x) => (
          <g key={x}>
            {happy ? (
              <path d={`M${x - 6} 71q6 -10 12 0`} fill="none" />
            ) : (
              <>
                <ellipse
                  cx={x}
                  cy="69"
                  rx="5"
                  ry="7"
                  fill={line}
                  stroke="none"
                />
                <circle cx={x + 1} cy="66" r="1.7" fill="white" stroke="none" />
              </>
            )}
            <ellipse
              cx={x < 70 ? 35 : 105}
              cy="82"
              rx="8"
              ry="4"
              fill="#ee8574"
              stroke="none"
            />
          </g>
        ))}
        <path d="M66 78Q70 76 74 78L70 81Z" fill={line} />
        <path
          d="M60 86Q64 94 70 86Q76 94 80 86"
          fill="none"
          strokeWidth="2.8"
        />
        <path
          fill="#ffcd63"
          d="M69 116Q52 103 55 121L57 126L70 120Q87 133 84 115Q83 107 69 116Z"
        />
        {[29, 111].map((x) => (
          <ellipse key={x} cx={x} cy="125" rx="15" ry="9" />
        ))}
      </g>
    </svg>
  );
}

// Food cues are separate from the answer pictures.
export function Food({ id }: { id: Id }) {
  const hot = ["teapot", "cup", "spoon", "mat"].includes(id);
  const fruit = (x: number, y: number) => (
    <g transform={`translate(${x} ${y})`}>
      <circle r="15" fill="#ffb33d" />
      <path
        d="M-10 -4Q-5 -10 2 -10"
        fill="none"
        stroke="#ffe7a5"
        strokeWidth="4"
      />
      <path d="M0 -15q0 -12 14 -11Q12 -15 0 -15" fill="#59965a" />
    </g>
  );
  return (
    <svg
      className="dish"
      viewBox="0 0 120 105"
      aria-hidden="true"
      fill="none"
      stroke="#74462f"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <ellipse cx="60" cy="93" rx="49" ry="6" fill="#ae643b28" stroke="none" />
      {hot && (
        <path
          d="M44 27Q36 20 42 12M59 22Q52 14 60 5M75 26Q68 19 76 11"
          stroke="#ab7b67"
          strokeWidth="4"
        />
      )}
      {id === "egg" ? (
        <>
          <path
            d="M32 62C32 30 52 10 60 10S89 34 89 62Q89 92 60 92T32 62"
            fill="#fff7e3"
          />
          <circle cx="60" cy="62" r="19" fill="#ffae30" stroke="#ed8724" />
        </>
      ) : id === "glass" || id === "jug" ? (
        <>
          <path
            d="M38 10H60V27Q76 37 76 47V87Q76 94 68 94H29Q20 94 20 87V47Q20 36 38 27Z"
            fill={id === "jug" ? "#f9a135" : "#ffda6c"}
          />
          <rect x="34" y="5" width="30" height="12" rx="3" fill={blue} />
          <path d="M25 50H71V77H25Z" fill="#fff6d8" stroke="none" />
          {fruit(50, 62)}
          {id === "jug" ? (
            fruit(88, 77)
          ) : (
            <path d="M70 85Q73 52 110 62Q111 96 70 85Z" fill="#ffdd3b" />
          )}
        </>
      ) : id === "teaspoon" ? (
        [0, 1, 2].map((i) => (
          <g
            key={i}
            transform={`translate(${i === 2 ? 42 : 15 + i * 48} ${i === 2 ? 12 : 48})`}
          >
            <path d="M0 10L20 0L42 10V34L21 44L0 34Z" fill="white" />
            <path d="M0 10L21 19L42 10M21 19V44" />
            <path d="M25 22v15l12 -6v-14" fill="#d5e6e7" stroke="none" />
          </g>
        ))
      ) : id === "teapot" || id === "cup" ? (
        <>
          <path d="M26 43L40 30H73L86 43V90H26Z" fill="#fff8d7" />
          <path d="M31 44H81M55 35Q94 14 100 51" />
          <rect x="89" y="46" width="22" height="25" rx="4" fill="#e65c40" />
          <path d="M40 75Q36 48 70 52Q67 82 40 75M41 74L58 61" fill="#68ac65" />
        </>
      ) : id === "knife" ? (
        <>
          <path
            d="M10 72Q3 39 50 20Q96 4 111 49Q117 83 89 88Q50 96 10 72Z"
            fill="#da6745"
            stroke="#8e4632"
            strokeWidth="6"
          />
          <path d="M29 66L54 33M49 75L79 32M72 76L96 46" strokeWidth="6" />
          <ellipse cx="86" cy="64" rx="12" ry="10" fill="#fbe2a0" />
        </>
      ) : id === "plate" ? (
        <>
          <path d="M20 44Q-1 10 48 11T80 46V86H20Z" fill="#e48e42" />
          <path
            d="M29 44Q17 22 49 22T70 44V76H29Z"
            fill="#ffe099"
            stroke="none"
          />
          {fruit(90, 75)}
        </>
      ) : (
        <>
          <path d="M7 54H113Q104 96 60 94Q16 96 7 54Z" fill="#df7352" />
          <ellipse
            cx="60"
            cy="55"
            rx="53"
            ry="17"
            fill={id === "mat" ? "#a45622" : "#ffb446"}
          />
          {id === "fork" ? (
            <>
              {[0, 1, 2, 3].map((i) => (
                <path
                  key={i}
                  d={`M${16 + i * 5} 53q10 -46 41 -24q24 -14 37 19q-3 36 -64 3q-18 -9 14 -18`}
                  stroke="#ffe185"
                  strokeWidth="5"
                />
              ))}
              <circle cx="51" cy="36" r="13" fill="#ca472d" />
              <path d="M50 24q13 -23 27 -9Q64 33 50 24" fill="#489453" />
            </>
          ) : (
            <>
              <path
                d="M35 49l6 6M59 56l8 -6M78 55l5 4"
                stroke="#59944b"
                strokeWidth="7"
              />
              <path
                d="M28 59h5M52 45h4M89 50h4"
                stroke="#ec6033"
                strokeWidth="7"
              />
            </>
          )}
          <path d="M36 77Q60 85 84 77" stroke="#fff4d9" strokeWidth="5" />
        </>
      )}
    </svg>
  );
}
