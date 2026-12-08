import { useId } from "react";
import AvatarHair from "./avatar-hair";
import {
  AnimeBackdrop,
  AnimeBody,
  AnimeHead,
  DEMON_SLAYER_IDS,
} from "./anime-avatar-parts";
import {
  ChristmasBody,
  ChristmasHead,
  ChristmasBackdrop,
  CHRISTMAS_OUTFIT_IDS,
} from "./christmas-avatar-parts";
export type AvatarProfile = {
  avatar_style?: string;
  avatar_outfit?: string;
  avatar_hair?: string;
  avatar_hair_color?: string;
  avatar_version?: number;
  avatar_updated_at?: string;
};
export default function SchoolAvatar({
  profile = {},
  label = "Student avatar",
  className = "",
  portrait = false,
}: {
  profile?: AvatarProfile;
  label?: string;
  className?: string;
  portrait?: boolean;
}) {
  const id = useId().replaceAll(":", "");
  const girl = profile.avatar_style === "girl",
    outfit = profile.avatar_outfit ?? "uniform";
  const hair = profile.avatar_hair ?? "original";
  const hairColor = /^#[0-9a-f]{6}$/i.test(profile.avatar_hair_color ?? "")
    ? profile.avatar_hair_color!
    : "#423238";
  const sport = outfit === "sport",
    galaxy = outfit === "galaxy",
    rainbow = outfit === "rainbow",
    artist = outfit === "artist";
  const festive = CHRISTMAS_OUTFIT_IDS.includes(outfit);
  const anime = DEMON_SLAYER_IDS.includes(outfit);
  const festiveColour =
    outfit === "snowman" || outfit === "christmas-fairy"
      ? "#f6fcff"
      : outfit === "christmas-elf"
        ? "#23856b"
        : outfit === "reindeer"
          ? "#ae784b"
          : "#d94159";
  const shirt = anime
    ? "#302e3d"
    : festive
      ? festiveColour
      : sport
        ? "#f4ad36"
        : galaxy
          ? "#8c6aca"
          : rainbow
            ? "#8ed9ca"
            : artist
              ? "#ffe095"
              : "#adc9e6";
  const trousers = anime
    ? "#302e3d"
    : festive
      ? festiveColour
      : sport
        ? "#293c64"
        : galaxy
          ? "#514c8a"
          : rainbow
            ? "#bca1db"
            : artist
              ? "#6db6b0"
              : "#6d727b";
  return (
    <svg
      className={"school-avatar " + className}
      viewBox={portrait ? "40 0 160 150" : "0 0 240 300"}
      role="img"
      aria-label={label}
      data-avatar-style={profile.avatar_style ?? "neutral"}
      data-avatar-outfit={outfit}
      data-avatar-hair={hair}
      data-avatar-hair-color={hairColor}
      data-avatar-version={profile.avatar_version ?? 1}
    >
      <defs>
        <pattern
          id={id + "plaid"}
          width="24"
          height="24"
          patternUnits="userSpaceOnUse"
        >
          <rect width="24" height="24" fill="#ce3c54" />
          <path
            d="M6 0v24M0 6h24"
            stroke="#184b47"
            strokeWidth="7"
            opacity=".8"
          />
          <path
            d="M18 0v24M0 18h24"
            stroke="#354665"
            strokeWidth="4"
            opacity=".8"
          />
          <path d="M12 0v24M0 12h24" stroke="#f6d881" strokeWidth="1" />
          <path
            d="M2 0v24M0 2h24"
            stroke="#fff2d5"
            strokeWidth=".6"
            opacity=".7"
          />
        </pattern>
        <pattern
          id={id + "stripe"}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <path d="M2 0v7" stroke="#799fc3" strokeWidth="1" opacity=".3" />
        </pattern>
        <linearGradient id={id + "skin"} x2="0" y2="1">
          <stop stopColor="#ffdbb8" />
          <stop offset="1" stopColor="#f5bc99" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="286" rx="65" ry="9" fill="#7e5b9b" opacity=".12" />
      <ChristmasBackdrop outfit={outfit} />
      <AnimeBackdrop outfit={outfit} id={id} />
      {(outfit === "santa" || outfit === "reindeer") && (
        <path
          d="M82 130Q120 111 158 130L177 220Q120 244 63 220Z"
          fill={shirt}
          stroke={outfit === "santa" ? "#fff8ef" : "#fff0d4"}
          strokeWidth="6"
        />
      )}
      {galaxy && (
        <path
          d="M79 133Q120 113 160 133L181 251Q120 269 59 251Z"
          fill="#bea7ef"
          stroke="#8c6aca"
          strokeWidth="3"
        />
      )}
      <AvatarHair hair={hair} color={hairColor} girl={girl} layer="back" />
      <path
        d="M88 210L113 209L114 270H90Z"
        fill={
          festive &&
          (girl || outfit === "christmas-dress" || outfit === "christmas-fairy")
            ? "none"
            : trousers
        }
      />
      <path
        d="M127 209L152 210L150 270H127Z"
        fill={
          festive &&
          (girl || outfit === "christmas-dress" || outfit === "christmas-fairy")
            ? "none"
            : trousers
        }
      />
      {girl && outfit === "uniform" && (
        <>
          <path d="M91 240v30M141 240v30" stroke="#ffdfc6" strokeWidth="19" />
          <path d="M91 255v17M141 255v17" stroke="white" strokeWidth="18" />
          <path d="M83 204H158L170 246H70Z" fill={trousers} />
          <path
            d="M98 211l-5 32m24-32v32m21-32 6 32"
            stroke="#505762"
            strokeWidth="2"
            opacity=".5"
          />
        </>
      )}
      <path d="M85 270Q98 266 111 271V281H79Q76 275 85 270Z" fill="#333846" />
      <path d="M131 271Q143 266 156 270Q165 275 162 281H130Z" fill="#333846" />
      <path d="M82 279h27m24 0h26" stroke="#667080" strokeWidth="2" />
      <path
        d="M84 135Q71 141 64 162L57 202Q56 213 65 214Q74 215 78 204L90 171Z"
        fill={shirt}
        stroke="#0000000b"
        strokeWidth="2"
      />
      <path
        d="M156 135Q169 141 176 162L183 202Q184 213 175 214Q166 215 162 204L150 171Z"
        fill={shirt}
        stroke="#0000000b"
        strokeWidth="2"
      />
      {sport && (
        <>
          <path d="M83 136L66 165L80 172L99 140Z" fill="#293c64" />
          <path d="M157 136L174 165L160 172L141 140Z" fill="#293c64" />
          <path d="M93 217v47m53-47v47" stroke="#f6b54c" strokeWidth="3" />
        </>
      )}
      <ellipse cx="65" cy="212" rx="10" ry="12" fill={"url(#" + id + "skin)"} />
      <ellipse
        cx="175"
        cy="212"
        rx="10"
        ry="12"
        fill={"url(#" + id + "skin)"}
      />
      <path
        d="M87 133Q120 121 153 133L158 211Q120 224 82 211Z"
        fill={shirt}
        stroke="#00000010"
        strokeWidth="2"
      />
      {outfit === "uniform" && (
        <path
          d="M87 133Q120 121 153 133L158 211Q120 224 82 211Z"
          fill={"url(#" + id + "stripe)"}
        />
      )}
      {rainbow && (
        <>
          <path d="M85 165h70" stroke="#fff0ae" strokeWidth="11" />
          <path d="M84 179h72" stroke="#f2a9be" strokeWidth="10" />
          <path d="M84 193h73" stroke="#a99bdb" strokeWidth="9" />
        </>
      )}
      {artist && (
        <>
          <path d="M91 153h58l5 59q-34 12-68 0Z" fill="#6db6b0" />
          <path d="M96 135v33m48-33v33" stroke="#6db6b0" strokeWidth="12" />
          <rect x="109" y="171" width="24" height="23" rx="4" fill="#86c7c0" />
          <path d="M115 179h11" stroke="white" strokeWidth="2" />
        </>
      )}
      {outfit === "uniform" && (
        <>
          {girl && (
            <path
              d="M91 141L106 148L120 174L134 148L149 141L157 216H83Z"
              fill={trousers}
            />
          )}
          <path
            d="M104 128L120 142L107 155L97 133M136 128L120 142L133 155L143 133"
            fill="#d4e2f1"
          />
          <path d="M116 141h8l4 12-4 37-5 7-8-8 5-36Z" fill="#8d334a" />
          <path d="M113 173l13-10" stroke="#243658" strokeWidth="7" />
          <path d="M113 179l13-10" stroke="#d3b58b" strokeWidth="1.8" />
          <circle cx="143" cy="164" r="9" fill="#edf1f5" stroke="#8c9bb0" />
          <path
            d="m143 157 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z"
            fill="#8295b5"
          />
        </>
      )}
      {sport && (
        <>
          <path
            d="M109 130l11 8 11-8"
            fill="none"
            stroke="#dc902c"
            strokeWidth="5"
          />
          <path d="M120 139v21" stroke="#e3a048" strokeWidth="3" />
          <circle
            cx="143"
            cy="165"
            r="8"
            fill="none"
            stroke="#bd812b"
            strokeWidth="1.5"
          />
          <path d="m140 164 3-4 3 4-3 5Z" fill="#bd812b" />
        </>
      )}
      {galaxy && (
        <path
          d="m120 153 6 13 14 2-10 10 2 14-12-6-12 6 2-14-10-10 14-2Z"
          fill="#fff1a6"
          stroke="#dfcb7a"
          strokeWidth="2"
        />
      )}
      <ChristmasBody
        outfit={outfit}
        girl={girl}
        plaid={"url(#" + id + "plaid)"}
      />
      <AnimeBody outfit={outfit} id={id} />
      <path d="M109 113v17q11 12 22 0v-17" fill="#f5bc99" />
      <ellipse cx="76" cy="82" rx="9" ry="12" fill="#f7c09e" />
      <ellipse cx="164" cy="82" rx="9" ry="12" fill="#f7c09e" />
      <ellipse cx="120" cy="78" rx="44" ry="47" fill={"url(#" + id + "skin)"} />
      <AvatarHair hair={hair} color={hairColor} girl={girl} layer="front" />
      <path
        d="M98 73q6-4 12 0m20 0q6-4 12 0"
        fill="none"
        stroke="#63423e"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse cx="105" cy="84" rx="3.5" ry="5" fill="#473437" />
      <ellipse cx="136" cy="84" rx="3.5" ry="5" fill="#473437" />
      <circle cx="106" cy="82" r="1" fill="white" />
      <circle cx="137" cy="82" r="1" fill="white" />
      <ellipse cx="92" cy="95" rx="8" ry="4" fill="#ed9893" opacity=".45" />
      <ellipse cx="148" cy="95" rx="8" ry="4" fill="#ed9893" opacity=".45" />
      <path
        d="M114 102q7 8 14 0"
        fill="none"
        stroke="#a45c57"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {artist && (
        <>
          <path
            d="M76 45Q83 18 122 19Q158 15 166 40Q122 55 76 45Z"
            fill="#629e9b"
          />
          <path
            d="M119 20l4-10"
            stroke="#457f7e"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      )}
      <ChristmasHead outfit={outfit} />
      <AnimeHead outfit={outfit} />
    </svg>
  );
}
