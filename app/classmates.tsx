import { useState } from "react";
import { RefreshCw, Search, Sparkles, Users } from "lucide-react";
import SchoolAvatar, { type AvatarProfile } from "./school-avatar";
import "./classmates.css";

export type Classmate = AvatarProfile & {
  id: string;
  zh: string;
  en: string;
  class: string;
  no: string;
};

export default function Classmates({
  members,
  classId,
  meId,
  lang,
  serverTime,
  onRefresh,
}: {
  members: Classmate[];
  classId: string;
  meId: string;
  lang: "zh" | "en";
  serverTime?: string;
  onRefresh: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const keyword = query.trim().toLocaleLowerCase();
  const visible = members.filter((s) =>
    `${s.zh} ${s.en} ${s.no}`.toLocaleLowerCase().includes(keyword),
  );
  const validTime =
    serverTime && Number.isFinite(Date.parse(serverTime))
      ? serverTime
      : undefined;
  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <section className="classmates-space" aria-labelledby="classmates-title">
      <header className="classmates-banner">
        <div>
          <span className="classmates-eyebrow">
            <Sparkles size={16} /> OUR CLASS, OUR SPARKS
          </span>
          <h2 id="classmates-title">
            {classId}{" "}
            <span>
              {t("每一位，都有自己的光芒。", "Every classmate has a spark.")}
            </span>
          </h2>
          <p>
            {t(
              "一起看看同學們的最新造型！",
              "Discover everyone's latest look!",
            )}
          </p>
        </div>
        <div className="classmates-count">
          <Users size={25} />
          <strong>{members.length}</strong>
          <span>{t("位同學（包括你）", "classmates, including you")}</span>
        </div>
      </header>
      <div className="classmates-toolbar">
        <label className="classmates-search">
          <Search size={18} />
          <span className="sr-only">
            {t("搜尋同學姓名或學號", "Search classmates by name or number")}
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("找找你的同學…", "Find a classmate…")}
          />
        </label>
        <div className="classmates-sync">
          <span>
            {t("造型自動更新", "Looks update automatically")}
            {validTime && (
              <small>
                {t("更新於 ", "Updated ")}
                <time dateTime={validTime}>
                  {new Intl.DateTimeFormat(lang === "zh" ? "zh-HK" : "en-GB", {
                    timeZone: "Asia/Hong_Kong",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  }).format(new Date(validTime))}
                </time>
              </small>
            )}
          </span>
          <button
            type="button"
            className="button secondary"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            {refreshing
              ? t("更新中…", "Refreshing…")
              : t("更新造型", "Refresh looks")}
          </button>
        </div>
      </div>
      <p className="classmates-results" role="status">
        {t(
          `顯示 ${visible.length} / ${members.length} 位同學`,
          `Showing ${visible.length} of ${members.length} classmates`,
        )}
      </p>
      <div className="classmates-grid">
        {visible.map((s, i) => (
          <article
            key={s.id}
            className={`classmate-card classmate-tone-${i % 5}`}
            data-classmate-id={s.id}
          >
            <div className="classmate-card-top">
              <span>
                {s.class} · {t("學號", "No.")} {s.no}
              </span>
              {s.id === meId && <strong>{t("這是你", "You")}</strong>}
            </div>
            <div className="classmate-stage">
              <SchoolAvatar
                profile={s}
                label={`${lang === "zh" ? s.zh : s.en} avatar`}
              />
              <span className="classmate-spark" aria-hidden="true">
                ✦
              </span>
            </div>
            <h3>{lang === "zh" ? s.zh : s.en}</h3>
            {s.zh !== s.en && <p>{lang === "zh" ? s.en : s.zh}</p>}
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <div className="classmates-empty">
          <Users size={34} />
          <h3>
            {query
              ? t("找不到這位同學", "No classmates found")
              : t("同學造型暫未載入", "Classmate looks are not loaded yet")}
          </h3>
          <p>
            {query
              ? t("試試其他姓名或學號。", "Try another name or student number.")
              : t(
                  "請按「更新造型」再試一次。",
                  "Select Refresh looks to try again.",
                )}
          </p>
          {query && (
            <button className="button secondary" onClick={() => setQuery("")}>
              {t("顯示全班", "Show the whole class")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
