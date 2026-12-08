export const DEMON_SLAYER_IDS = [
  "ds-nezuko",
  "ds-tanjiro",
  "ds-zenitsu",
  "ds-rengoku",
  "ds-shinobu",
];

type PartsProps = { outfit: string; id: string };

export function AnimeBackdrop({ outfit, id }: PartsProps) {
  if (!DEMON_SLAYER_IDS.includes(outfit)) return null;
  const coat =
    outfit === "ds-tanjiro"
      ? `url(#${id}checks)`
      : outfit === "ds-zenitsu"
        ? `url(#${id}triangles)`
        : outfit === "ds-nezuko"
          ? "#49373f"
          : "#fcfbf3";
  return (
    <>
      <defs>
        <pattern
          id={id + "checks"}
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
        >
          <rect width="28" height="28" fill="#45ae89" />
          <path d="M0 0h14v14H0ZM14 14h14v14H14Z" fill="#253d38" />
        </pattern>
        <linearGradient id={id + "gold"} x2="0" y2="1">
          <stop stopColor="#ffe595" />
          <stop offset="1" stopColor="#f49a39" />
        </linearGradient>
        <pattern
          id={id + "triangles"}
          width="24"
          height="27"
          patternUnits="userSpaceOnUse"
        >
          <rect width="24" height="27" fill={`url(#${id}gold)`} />
          <path d="m12 5 5 10H7Z" fill="#fff9df" />
        </pattern>
        <pattern
          id={id + "hemp"}
          width="26"
          height="26"
          patternUnits="userSpaceOnUse"
        >
          <rect width="26" height="26" fill="#f3b9c6" />
          <path
            d="M0 0 26 26M26 0 0 26M13 0v26M0 13h26M0 0l13 4L26 0M0 26l13-4 13 4"
            fill="none"
            stroke="#c97991"
            strokeWidth=".7"
          />
        </pattern>
        <linearGradient id={id + "butterfly"} x2="0" y2="1">
          <stop offset=".25" stopColor="#fcfbf4" />
          <stop offset=".65" stopColor="#bce6d0" />
          <stop offset="1" stopColor="#efacc5" />
        </linearGradient>
      </defs>
      <path
        d="M87 126Q120 116 153 126L174 139 199 236Q171 256 144 248L120 219 96 248Q69 256 41 236L66 139Z"
        fill={coat}
        stroke={outfit === "ds-nezuko" ? "#352d36" : "#d1cec8"}
        strokeWidth="2"
      />
      {outfit === "ds-rengoku" && (
        <>
          <path
            d="m41 236 9-35 8 19 10-29 5 36 11-16 10 37-18 2-11-9-11 4Z M146 248l9-37 12 16 4-36 12 29 8-19 8 35-13 9-11-4-11 9Z"
            fill="#f1ad40"
          />
          <path
            d="m41 236 9-16 1 17 14-10-1 16 14-4 16 9-20 3-10-7-11 2Z M146 248l15-9 15 4-1-16 14 10 1-17 9 16-12 10-11-2-10 7Z"
            fill="#cc4f55"
          />
        </>
      )}
      {outfit === "ds-shinobu" && (
        <>
          <path
            d="m66 139-25 97q30 20 55 12l24-29 24 29q27 8 55-12l-25-97"
            fill={`url(#${id}butterfly)`}
            stroke="#514b5a"
            strokeWidth="2"
          />
          <path
            d="m45 235 26-28-5-49 21 67 13 17m95-7-26-28 5-49-21 67-13 17M46 242l23-4 13 13m112-9-23-4-13 13"
            fill="none"
            stroke="#514b5a"
            strokeWidth="2"
          />
          <path
            d="M43 236q24 16 53 12m48 0q26 8 53-12"
            fill="none"
            stroke="#3b3547"
            strokeWidth="9"
          />
          <path
            d="M48 239q25 13 44 9m56 0q22 5 44-9"
            fill="none"
            stroke="#fffef6"
            strokeWidth="3"
            strokeDasharray="2 7"
            strokeLinecap="round"
          />
        </>
      )}
    </>
  );
}

export function AnimeBody({ outfit, id }: PartsProps) {
  if (!DEMON_SLAYER_IDS.includes(outfit)) return null;
  const nezuko = outfit === "ds-nezuko";
  const coat =
    outfit === "ds-tanjiro"
      ? `url(#${id}checks)`
      : outfit === "ds-zenitsu"
        ? `url(#${id}triangles)`
        : outfit === "ds-shinobu"
          ? `url(#${id}butterfly)`
          : outfit === "ds-rengoku"
            ? "#fcfbf3"
            : "#49373f";
  return (
    <g strokeLinejoin="round">
      {nezuko ? (
        <>
          <path
            d="M88 131q32-11 64 0l-7 46 24 69q-49 17-98 0l24-69Z"
            fill={`url(#${id}hemp)`}
            stroke="#c97991"
            strokeWidth="1.5"
          />
          <path
            d="m100 128 29 42m10-42-29 42"
            stroke="#f9dde1"
            strokeWidth="7"
          />
          <path
            d="M89 172h62l3 33H86Z"
            fill="#fff7e7"
            stroke="#c65b72"
            strokeWidth="1.5"
          />
          <path
            d="M89 172h15v15H88Zm30 0h16v15h-16Zm-16 15h16v17h-16Zm32 0h18v17h-18Z"
            fill="#c6536d"
          />
          <path d="M87 190h66" stroke="#dfac53" strokeWidth="4" />
          <path
            d="m117 190-9-6-7 7 17 4 12-10 8 7-15 2"
            fill="#e4b560"
            stroke="#a47146"
            strokeWidth="1.4"
          />
          <path
            d="M88 129 66 139 53 197l23 7 12-38-9 71 17-36 5-66Z M152 129l22 10 13 58-23 7-12-38 9 71-17-36-5-66Z"
            fill={coat}
            stroke="#352d36"
            strokeWidth="2"
          />
          <path d="M101 248v20m38-20v20" stroke="#eee1e8" strokeWidth="21" />
          <path
            d="m91 250 20 7m-20 2 20 7m18-16 20 7m-20 2 20 7"
            stroke="#624956"
            strokeWidth="4"
          />
          <path d="M79 276h32m19 0h32" stroke="#e58c9d" strokeWidth="6" />
        </>
      ) : (
        <>
          <path
            d="M91 211h58l7 29-17 5-19-9-18 9-18-5Z"
            fill="#302e3d"
            stroke="#242432"
            strokeWidth="1.5"
          />
          <path
            d="M101 240v29m38-29v29"
            stroke={
              outfit === "ds-zenitsu"
                ? "#f7bd56"
                : outfit === "ds-rengoku"
                  ? "#f0b04a"
                  : "#f1f2e9"
            }
            strokeWidth="24"
          />
          <path
            d="m89 245 24 5m-24 2 24 5m-24 2 24 5m14-19 24 5m-24 2 24 5m-24 2 24 5"
            stroke={outfit === "ds-zenitsu" ? "#fff6cf" : "#b6bcc3"}
            strokeWidth="1.5"
          />
          {outfit === "ds-rengoku" && (
            <path
              d="m89 268 3-20 5 10 5-18 5 19 5-10 1 19Zm38 0 3-20 5 10 5-18 5 19 5-10 1 19Z"
              fill="#c94750"
            />
          )}
          {outfit === "ds-shinobu" && (
            <path
              d="M89 268 101 243l12 25m14 0 12-25 12 25"
              fill="#b5dfd0"
              stroke="#6e667d"
              strokeWidth="1.5"
            />
          )}
          <path d="M91 133q29-10 58 0l5 77q-34 8-68 0Z" fill="#302e3d" />
          <path d="m107 127 13 9 13-9v14l-13 5-13-5Z" fill="#f8f5e8" />
          <path d="m109 126 11 9 11-9v12l-11 5-11-5Z" fill="#302e3d" />
          <path d="M120 145v49m-24-27h15" stroke="#68616d" strokeWidth="1.5" />
          {[151, 168, 185].map((cy) => (
            <circle key={cy} cx="125" cy={cy} r="2.3" fill="#d9c38b" />
          ))}
          <path
            d="M86 199h68v10H86Z"
            fill="#faf7ed"
            stroke="#c4bebc"
            strokeWidth="1.2"
          />
          <rect
            x="117"
            y="198"
            width="14"
            height="12"
            rx="2"
            fill="#d9d8d7"
            stroke="#817c84"
            strokeWidth="1.3"
          />
          <path d="M120 201h7v6h-7Z" fill="#f4f1e8" />
          <path
            d="M88 129 66 140 53 195l23 8 13-41-7 67 18-6 6-88Z M152 129l22 11 13 55-23 8-13-41 7 67-18-6-6-88Z"
            fill={coat}
            stroke={outfit === "ds-tanjiro" ? "#316e5c" : "#b7aaa5"}
            strokeWidth="1.5"
          />
          <path
            d="m88 131 12 5-6 81m58-86-12 5 6 81"
            fill="none"
            stroke={
              outfit === "ds-tanjiro"
                ? "#254739"
                : outfit === "ds-zenitsu"
                  ? "#f3cb75"
                  : "#e0d9d2"
            }
            strokeWidth="2"
          />
          {outfit === "ds-shinobu" && (
            <>
              <path
                d="m54 194 14-12-1-30 18 48m101-6-14-12 1-30-18 48"
                fill="none"
                stroke="#625b6c"
                strokeWidth="1.7"
              />
              <path
                d="m54 196 21 7m90 0 21-7"
                stroke="#403a4d"
                strokeWidth="7"
              />
              <path
                d="m57 196 17 6m92 0 17-6"
                stroke="#fffaf0"
                strokeWidth="2.5"
                strokeDasharray="1 5"
                strokeLinecap="round"
              />
            </>
          )}
          <path
            d="M79 277h32m19 0h32"
            stroke={
              outfit === "ds-zenitsu"
                ? "#dca64f"
                : outfit === "ds-rengoku"
                  ? "#a8434a"
                  : outfit === "ds-shinobu"
                    ? "#ab82b7"
                    : "#8d5960"
            }
            strokeWidth="5"
          />
        </>
      )}
    </g>
  );
}

export function AnimeHead({ outfit }: { outfit: string }) {
  if (outfit === "ds-nezuko")
    return (
      <>
        <path
          d="M85 101q35 17 70 0"
          fill="none"
          stroke="#7c7756"
          strokeWidth="1.6"
        />
        <rect
          x="97"
          y="101"
          width="46"
          height="13"
          rx="5"
          fill="#91bb79"
          stroke="#476f4f"
          strokeWidth="1.5"
        />
        <path
          d="M105 102v11m27-11v11M100 105h39"
          stroke="#5c8a58"
          strokeWidth="2"
        />
        <path
          d="m153 45-13-12-1 19 15-2 12-10-3 18-11-8Z"
          fill="#eea5bf"
          stroke="#b66c89"
          strokeWidth="1.3"
        />
        <circle cx="153" cy="48" r="3" fill="#f9d3dd" />
      </>
    );
  if (outfit === "ds-tanjiro")
    return (
      <g stroke="#785d61" strokeWidth=".9">
        {[74, 166].map((x) => (
          <g key={x}>
            <path d={`M${x} 90v10`} />
            <rect
              x={x - 4}
              y="99"
              width="8"
              height="18"
              rx="1"
              fill="#fff4dc"
            />
            <circle cx={x} cy="104" r="2.5" fill="#d96365" stroke="none" />
            <path d={`m${x - 3} 115 3-8 3 8m-6-4h6`} fill="none" />
          </g>
        ))}
      </g>
    );
  if (outfit === "ds-shinobu")
    return (
      <g transform="translate(157 38) rotate(22)">
        <path
          d="M0 0C-23-22-23 9-3 13L0 3C23-22 24 9 3 13Z"
          fill="#b6dfd4"
          stroke="#63516f"
          strokeWidth="2"
        />
        <path d="M-3 2C-16-9-19-1-4 10M3 2C16-9 19-1 4 10" fill="#e8b2d2" />
        <path
          d="M0-1v15m0-14-4-6m4 6 4-6"
          stroke="#63516f"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    );
  return null;
}
