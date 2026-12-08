import {
  ChristmasExtraBody,
  ChristmasExtraHead,
} from "./christmas-extra-parts";
export { ChristmasBackdrop } from "./christmas-extra-parts";
export const CHRISTMAS_OUTFIT_IDS = [
  "christmas-dress",
  "santa",
  "reindeer",
  "snowman",
  "christmas-elf",
  "christmas-fairy",
];

export function ChristmasBody({
  outfit,
  girl,
  plaid,
}: {
  outfit: string;
  girl: boolean;
  plaid: string;
}) {
  if (["snowman", "christmas-elf", "christmas-fairy"].includes(outfit))
    return <ChristmasExtraBody outfit={outfit} girl={girl} />;
  const dress = outfit === "christmas-dress",
    santa = outfit === "santa",
    reindeer = outfit === "reindeer";
  if (!dress && !santa && !reindeer) return null;
  const skirt = dress || girl;
  return (
    <g data-christmas-body={outfit}>
      {skirt && (
        <>
          <path d="M91 238v32m50-32v32" stroke="#ffdfc6" strokeWidth="19" />
          <path d="M91 255v17m50-17v17" stroke="#fffaf2" strokeWidth="18" />
        </>
      )}
      {dress ? (
        <>
          <path d="M87 133Q120 121 153 133L157 190H83Z" fill={plaid} />
          <path
            d="M84 136q-13-7-14 9l7 34 15-5-5-28m69-10q13-7 14 9l-7 34-15-5 5-28"
            fill={plaid}
            stroke="#e75967"
            strokeWidth="2"
          />
          <path d="M86 184H154L182 251Q120 277 58 251Z" fill="#195d50" />
          <path
            d="M87 182H153L178 240Q120 264 62 240Z"
            fill={plaid}
            stroke="#ae314c"
            strokeWidth="2"
          />
          <path
            d="m99 193-13 49m30-49-3 53m19-53 11 49"
            stroke="#742943"
            strokeWidth="2"
            opacity=".4"
          />
          <path
            d="M84 180Q120 187 156 180L157 191Q120 198 83 191Z"
            fill="#216b54"
          />
          <path d="m120 187-17-8-1 16 18-5 16 8 1-19Z" fill="#388b64" />
          <circle cx="120" cy="188" r="4" fill="#f6d57d" />
        </>
      ) : santa ? (
        <>
          {skirt && (
            <path d="M86 180H154L177 243Q120 260 63 243Z" fill="#d94159" />
          )}
          <path d="M107 132q13 14 26 0l-5 54h-16Z" fill="#fff8ef" />
          <path
            d="M91 134q29 23 58 0"
            fill="none"
            stroke="#fff8ef"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d={skirt ? "M66 242q54 19 108 0" : "M84 210q36 10 72 0"}
            fill="none"
            stroke="#fff8ef"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M84 180Q120 187 156 180V193Q120 200 84 193Z"
            fill="#393444"
          />
          <rect x="109" y="180" width="23" height="19" rx="3" fill="#f7cd65" />
          <rect x="114" y="184" width="13" height="11" rx="1" fill="#393444" />
          {!skirt && (
            <>
              <path d="M90 258h24m13 0h24" stroke="#fff8ef" strokeWidth="10" />
              <path d="M89 266h25v9H87Zm38 0h25v9h-25Z" fill="#393444" />
            </>
          )}
        </>
      ) : (
        <>
          {skirt && (
            <path
              d="M87 182H153L173 247Q120 263 67 247Z"
              fill="#ae784b"
              stroke="#98633f"
              strokeWidth="2"
            />
          )}
          <ellipse cx="120" cy="172" rx="23" ry="34" fill="#fff0d4" />
          <path
            d="M87 132Q120 118 153 132L165 164Q139 169 120 146Q101 169 75 164Z"
            fill="#bc8856"
          />
          <path
            d="M77 163Q101 169 120 146Q139 169 163 163"
            fill="none"
            stroke="#fff8ed"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path d="m120 146-9 25m9-25 10 25" stroke="#73513d" strokeWidth="2" />
          <circle cx="110" cy="172" r="4" fill="#fff8ed" />
          <circle cx="130" cy="172" r="4" fill="#fff8ed" />
          {skirt && (
            <path
              d="M70 246q50 17 100 0"
              fill="none"
              stroke="#fff8ed"
              strokeWidth="7"
            />
          )}
        </>
      )}
      <path
        d="m58 199 20 4m84 0 20-4"
        stroke={dress ? "#216b54" : "#fff8ef"}
        strokeWidth="9"
      />
    </g>
  );
}

export function ChristmasHead({ outfit }: { outfit: string }) {
  if (outfit === "christmas-dress")
    return (
      <g>
        <path
          d="M78 48q42-27 83 0"
          fill="none"
          stroke="#216b54"
          strokeWidth="6"
        />
        <path
          d="m151 39-17-10-3 19 19-4 15 11 4-20Z"
          fill="#ce3a55"
          stroke="#aa3049"
          strokeWidth="2"
        />
        <circle cx="150" cy="42" r="4" fill="#f6d57d" />
      </g>
    );
  if (outfit === "santa")
    return (
      <g>
        <path
          d="M80 43Q96 2 138 8Q159 8 172 42L153 39Q143 16 134 28L158 44Z"
          fill="#d94159"
          stroke="#bc304b"
          strokeWidth="2"
        />
        <path
          d="M79 44q41-13 82 0"
          fill="none"
          stroke="#fff8ef"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <circle cx="172" cy="41" r="11" fill="#fff8ef" />
        <path
          d="M91 30q16-15 34-15"
          fill="none"
          stroke="#ef7181"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    );
  if (outfit === "reindeer")
    return (
      <g>
        <path
          d="M82 43 68 23Q47 19 60 42L78 56m80-13 14-20q21-4 8 19l-18 14"
          fill="#ba8757"
          stroke="#92623f"
          strokeWidth="2"
        />
        <path
          d="m69 34 10 11m92-11-10 11"
          stroke="#f3cfad"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M95 32 87 13m3 7-14-6m10-1 1-9m58 28 8-19m-3 7 14-6m-10-1-1-9"
          fill="none"
          stroke="#936343"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M77 54Q78 22 120 22Q162 22 163 54Q120 40 77 54Z"
          fill="#bc8856"
        />
        <path
          d="M77 55q43-17 86 0"
          fill="none"
          stroke="#fff4df"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <ellipse cx="120" cy="39" rx="10" ry="7" fill="#d74359" />
        <circle cx="116" cy="37" r="2" fill="#ffa3a8" />
      </g>
    );
  return <ChristmasExtraHead outfit={outfit} />;
}
