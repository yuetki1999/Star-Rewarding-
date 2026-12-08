export function ChristmasBackdrop({ outfit }: { outfit: string }) {
  if (outfit !== "christmas-fairy") return null;
  return (
    <g
      data-christmas-wings="fairy"
      fill="#fffdf1"
      stroke="#d1c997"
      strokeWidth="2"
    >
      <path d="M104 163C69 103 8 85 15 126C19 149 54 173 91 182C41 154 15 178 35 207C51 229 81 208 106 182Z" />
      <path d="M136 163C171 103 232 85 225 126C221 149 186 173 149 182C199 154 225 178 205 207C189 229 159 208 134 182Z" />
      <g fill="none" stroke="#bfcaa4" strokeWidth="1.5" opacity=".75">
        <path d="M101 172 28 119M86 157l-23-25m24 25-35-7M100 184l-49 20m34-11-24-1M139 172l73-53m-58 38 23-25m-24 25 35-7m-48 37 49 20m-34-11 24-1" />
      </g>
      <g fill="#fff" stroke="none" opacity=".9">
        <circle cx="32" cy="128" r="3" />
        <circle cx="60" cy="149" r="2.5" />
        <circle cx="208" cy="128" r="3" />
        <circle cx="180" cy="149" r="2.5" />
        <circle cx="48" cy="196" r="3" />
        <circle cx="192" cy="196" r="3" />
      </g>
    </g>
  );
}

export function ChristmasExtraBody({
  outfit,
  girl,
}: {
  outfit: string;
  girl: boolean;
}) {
  if (outfit === "snowman")
    return (
      <g data-christmas-body={outfit}>
        <path
          d="M88 229v41h24v-41m16 0v41h24v-41"
          fill="#f6fcff"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <path
          d="M82 266q17-7 32 0v15H77q-4-9 5-15Zm47 0q17-7 30 0 9 6 5 15h-35Z"
          fill="#d3e9ed"
          stroke="#b9d8df"
          strokeWidth="2"
        />
        <ellipse
          cx="120"
          cy="218"
          rx="52"
          ry="43"
          fill="#f6fcff"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <ellipse
          cx="120"
          cy="168"
          rx="40"
          ry="36"
          fill="#fff"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <path d="M87 139q33 14 66 0l-2 13q-31 13-62 0Z" fill="#d74658" />
        <path d="m139 149 11 1 11 36-18-3Z" fill="#d74658" />
        <path d="m143 176 15 4" stroke="#fff3d1" strokeWidth="4" />
        <g fill="#343a44" stroke="#222b34" strokeWidth="2">
          <circle cx="120" cy="169" r="6" />
          <circle cx="120" cy="201" r="7" />
          <circle cx="120" cy="229" r="7.5" />
        </g>
        <g fill="#78828c">
          <circle cx="118" cy="167" r="1.8" />
          <circle cx="118" cy="199" r="2" />
          <circle cx="118" cy="227" r="2" />
        </g>
        <ellipse
          cx="65"
          cy="212"
          rx="12"
          ry="13"
          fill="#fff"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <ellipse
          cx="175"
          cy="212"
          rx="12"
          ry="13"
          fill="#fff"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <path
          d="m82 221 5 5m66 13 6-5m-68 1 4 4"
          stroke="#c2dce5"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    );
  if (outfit === "christmas-elf")
    return (
      <g data-christmas-body={outfit}>
        <path d="M101 220v50m38-50v50" stroke="#fff4db" strokeWidth="26" />
        <path
          d="M88 230h26m12 0h26M88 240h26m12 0h26M88 250h26m12 0h26M88 260h26m12 0h26"
          stroke="#d54552"
          strokeWidth="5"
        />
        <path
          d={
            girl
              ? "M86 182h68l20 48q-54 16-108 0Z"
              : "M86 183h68l4 45h-32l-6-22-6 22H82Z"
          }
          fill="#23856b"
          stroke="#176b58"
          strokeWidth="2"
        />
        <path
          d="M88 133q32 13 64 0l-6 25-14-11-12 16-12-16-14 11Z"
          fill="#d54552"
        />
        <path d="M86 182q34 10 68 0v12q-34 10-68 0Z" fill="#383b41" />
        <rect x="110" y="181" width="21" height="18" rx="3" fill="#f1cf72" />
        <rect x="115" y="185" width="11" height="10" rx="1" fill="#383b41" />
        <circle cx="120" cy="166" r="4" fill="#f4d47a" />
        <path
          d="M59 190 80 196m80 0 21-6m-121 9 19 5m82 0 18-5"
          stroke="#d54552"
          strokeWidth="5"
        />
        <path
          d="M85 265q16-1 28 4v12H72q-16-1-15-17 8 8 28 1Zm47 4q12-5 25-4 20 7 28-1 1 16-15 17h-38Z"
          fill="#d54552"
          stroke="#b63145"
          strokeWidth="2"
        />
        <circle cx="65" cy="269" r="4" fill="#f4d47a" />
        <circle cx="177" cy="269" r="4" fill="#f4d47a" />
      </g>
    );
  if (outfit === "christmas-fairy")
    return (
      <g data-christmas-body={outfit}>
        <path d="M91 238v32m50-32v32" stroke="#ffdfc6" strokeWidth="19" />
        <path
          d="M86 174h68l29 75q-63 26-126 0Z"
          fill="#f3f4dd"
          stroke="#d7dfbd"
          strokeWidth="2"
        />
        <path
          d="M87 175h66l21 70q-14 12-25 0-15 13-29 0-14 13-29 0-12 12-24 0Z"
          fill="#fffdf6"
        />
        <path
          d="M86 134q34-14 68 0l-5 46q-29 12-58 0Z"
          fill="#fffdf6"
          stroke="#e4e5cc"
          strokeWidth="2"
        />
        <path
          d="M85 133q-22-7-23 15l5 24 21-4 7-20m60-15q22-7 23 15l-5 24-21-4-7-20"
          fill="#fffdf6"
          stroke="#e4e5cc"
          strokeWidth="2"
        />
        <path
          d="m100 131 39 47m1-47-39 47m-12 2q31 10 62 0"
          fill="none"
          stroke="#8caf7b"
          strokeWidth="5"
        />
        <path d="m120 183-14-7-2 14 16-5 15 7 1-16Z" fill="#8caf7b" />
        <g fill="#e5c96e">
          <path d="m88 216 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Zm59 12 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z" />
          <circle cx="119" cy="214" r="2" />
          <circle cx="105" cy="237" r="2" />
          <circle cx="152" cy="211" r="2" />
        </g>
        <path
          d="M83 268q14-4 27 1v12H79q-3-8 4-13Zm49 1q13-5 25-1 7 5 4 13h-29Z"
          fill="#fffdf6"
          stroke="#d6c375"
          strokeWidth="2"
        />
        <path
          d="m173 220 27-83"
          stroke="#b8a25d"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="m204 114 4 9 10 1-8 7 2 10-9-5-9 4 2-10-7-7 10-1Z"
          fill="#f1d576"
          stroke="#c6af60"
          strokeWidth="1.5"
        />
        <circle cx="205" cy="127" r="2.5" fill="#fff7d5" />
      </g>
    );
  return null;
}

export function ChristmasExtraHead({ outfit }: { outfit: string }) {
  if (outfit === "snowman")
    return (
      <g data-christmas-head={outfit}>
        <path
          d="M120 16V4m0 7-14-8m14 10 14-9"
          fill="none"
          stroke="#79583e"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M120 16a54 59 0 1 1 0 118 54 59 0 1 1 0-118Zm0 16a44 47 0 1 0 0 94 44 47 0 1 0 0-94Z"
          fill="#f6fcff"
          fillRule="evenodd"
          stroke="#d9e8ec"
          strokeWidth="2"
        />
        <path d="M91 44q29-18 58 0l-8 14q-21-10-42 0Z" fill="#fff" />
        <circle cx="109" cy="40" r="3" fill="#343a44" />
        <circle cx="132" cy="40" r="3" fill="#343a44" />
        <path
          d="m118 46 5 11 21-6-21-7Z"
          fill="#ec973b"
          stroke="#d7802c"
          strokeWidth="1.5"
        />
      </g>
    );
  if (outfit === "christmas-elf")
    return (
      <g data-christmas-head={outfit}>
        <path
          d="m77 75-18-12q2 20 21 25m83-13 18-12q-2 20-21 25"
          fill="#f7c09e"
          stroke="#e1a98b"
          strokeWidth="1.5"
        />
        <path
          d="M79 42Q89 5 137 7q26 2 38 35-25-15-35-15l14 21Z"
          fill="#23856b"
          stroke="#176b58"
          strokeWidth="2"
        />
        <path
          d="M78 42q42-14 84 0l-3 15-13-6-12 8-14-10-14 10-13-8-13 6Z"
          fill="#d54552"
        />
        <circle cx="176" cy="41" r="9" fill="#fff4db" />
        <path
          d="m121 13 5 10m8-11 6 10"
          stroke="#50a888"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
    );
  if (outfit === "christmas-fairy")
    return (
      <g data-christmas-head={outfit}>
        <path
          d="M78 48q42-24 84 0"
          fill="none"
          stroke="#8caf7b"
          strokeWidth="5"
        />
        <path
          d="M85 43q-14-14-16-3 5 10 16 3m72 1q14-14 16-3-5 10-16 3"
          fill="#a2bd88"
        />
        <path
          d="m141 27 4 9 10 1-8 7 2 10-8-5-9 4 2-10-7-7 10-1Z"
          fill="#f1d576"
          stroke="#c6af60"
          strokeWidth="1.5"
        />
      </g>
    );
  return null;
}
