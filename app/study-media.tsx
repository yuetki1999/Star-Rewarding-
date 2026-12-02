import { useRef, useState } from "react";
import { Headphones, Volume2 } from "lucide-react";

type Lang = "zh" | "en";

const monthNames = {
  en: [
    "",
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  zh: [
    "",
    "一月",
    "二月",
    "三月",
    "四月",
    "五月",
    "六月",
    "七月",
    "八月",
    "九月",
    "十月",
    "十一月",
    "十二月",
  ],
};

export type CalendarCue = {
  year?: number;
  month: number;
  day: number;
  endDay?: number;
  label?: string;
};

export function EventPhoto({
  index,
  label,
}: {
  index: number;
  label?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label ?? `School event picture ${index + 1}`}
      className="event-photo"
      data-photo={index}
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}school-events/photos.jpg")`,
        backgroundPosition: `${((index % 4) * 100) / 3}% ${Math.floor(index / 4) * 100}%`,
      }}
    />
  );
}

export function NumeralTile({ value }: { value: string }) {
  return (
    <div className="numeral-tile" aria-label={value}>
      <strong>{value}</strong>
    </div>
  );
}

export function MonthCalendar({
  calendar,
  lang,
}: {
  calendar: CalendarCue;
  lang: Lang;
}) {
  const year = calendar.year ?? 2026;
  const month = calendar.month;
  const start = calendar.day;
  const end = calendar.endDay ?? calendar.day;
  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  const weekdays =
    lang === "zh"
      ? ["日", "一", "二", "三", "四", "五", "六"]
      : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className="study-calendar">
      {calendar.label ? (
        <div className="study-calendar-label">{calendar.label}</div>
      ) : null}
      <h4>
        {lang === "zh"
          ? `${year} 年 ${monthNames.zh[month]}`
          : `${monthNames.en[month]} ${year}`}
      </h4>
      <div className="study-calendar-grid">
        {weekdays.map((d) => (
          <span className="study-calendar-weekday" key={d}>
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          const on = d !== null && d >= start && d <= end;
          const focus = d === start || (calendar.endDay && d === end);
          return (
            <span
              key={i}
              className={
                "study-calendar-day" +
                (on ? " circled" : "") +
                (focus ? " focus" : "") +
                (d === null ? " empty" : "")
              }
            >
              {d ?? ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function SentenceAudio({
  folder,
  index,
  lang,
}: {
  folder: string;
  index: number;
  lang: Lang;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [slow, setSlow] = useState(false),
    [error, setError] = useState(false);
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return (
    <div className="cooking-audio">
      <span className="cooking-audio-icon">
        <Headphones size={31} />
      </span>
      <h4>{t("聽一聽這個句子", "Listen to the sentence")}</h4>
      <audio
        ref={player}
        key={folder + index}
        controls
        preload="none"
        src={`${import.meta.env.BASE_URL}${folder}/sentence-${String(index + 1).padStart(2, "0")}.wav`}
        aria-label={t("英語句子錄音", "English sentence recording")}
        onLoadedMetadata={() => {
          if (player.current) player.current.playbackRate = slow ? 0.75 : 1;
        }}
        onError={() => setError(true)}
      />
      <div>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            if (player.current) {
              player.current.currentTime = 0;
              player.current.playbackRate = slow ? 0.75 : 1;
              void player.current.play().catch(() => setError(true));
            }
          }}
        >
          <Volume2 size={16} />
          {t("播放／重播", "Play / Replay")}
        </button>
        <button
          type="button"
          className="button secondary"
          aria-pressed={slow}
          onClick={() => {
            setSlow(!slow);
            if (player.current) player.current.playbackRate = !slow ? 0.75 : 1;
          }}
        >
          {slow ? t("慢速 0.75×", "Slow 0.75×") : t("正常 1×", "Normal 1×")}
        </button>
      </div>
      {error && (
        <p role="alert">
          {t(
            "錄音暫時未能播放，請檢查網絡後重試。",
            "Audio could not play. Check your connection and try again.",
          )}
        </p>
      )}
    </div>
  );
}

export function normalizeStudyAnswer(value: string) {
  return value
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/-/g, " ");
}

export function answersMatch(
  given: string,
  expected?: string,
  accepted: string[] = [],
) {
  const g = normalizeStudyAnswer(given);
  return [expected ?? "", ...accepted].some(
    (item) => normalizeStudyAnswer(item) === g,
  );
}

export function audioFolder(unitId?: string) {
  if (unitId === "animal-world") return "animal-world";
  if (unitId === "school-events") return "school-events";
  if (unitId === "ordinal-numbers") return "ordinals";
  return "cooking";
}
