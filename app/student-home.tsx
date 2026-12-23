import {
  ArrowRight,
  Award,
  BarChart3,
  Flame,
  Gift,
  Heart,
  MessageCircle,
  NotebookPen,
  PawPrint,
  Star,
} from "lucide-react";
import { DailyPanel } from "./daily-learning";
import {
  useLearning,
  WishButton,
  type LearningHome,
  type Skill,
  type Translator,
  type Wish,
} from "./learning-context";

import { pets, petName } from "./pet-data";
function badges(h: LearningHome, t: Translator): [boolean, string][] {
  return [
    ...[1, 3, 7, 14, 30].map(
      (n) =>
        [
          h.days >= n,
          t("學習 " + n + " 天", n + " study day" + (n > 1 ? "s" : "")),
        ] as [boolean, string],
    ),
    ...[10, 50, 100].map(
      (n) =>
        [h.completed >= n, t("完成 " + n + " 份練習", n + " exercises")] as [
          boolean,
          string,
        ],
    ),
    ...[100, 500].map(
      (n) =>
        [h.correct >= n, t("答對 " + n + " 題", n + " correct answers")] as [
          boolean,
          string,
        ],
    ),
    [h.perfect > 0, t("首次全對", "First perfect score")],
    [h.listened >= 10, t("完成 10 份聆聽", "10 listening exercises")],
  ];
}
function useGoals() {
  const { home, gifts, outfits, t, balance } = useLearning();
  return home.wishes.map((w) => {
    const item =
      w.kind === "gift"
        ? gifts.find((g) => g.id === w.id)
        : w.kind === "outfit"
          ? outfits.find((o) => o.id === w.id)
          : null;
    const cost = item?.cost ?? home.petGoals[w.id];
    const short = Math.max(0, cost - balance);
    const label = item
      ? t(item.zh, item.en)
      : pets[w.id]
        ? t(pets[w.id][1], pets[w.id][2])
        : w.id;
    const unavailable =
      w.kind !== "pet" &&
      (!item ||
        item.active === false ||
        item.stock === 0 ||
        item.availableToBuy === false);
    const note = unavailable
      ? t("暫未能兌換", "Currently unavailable")
      : short
        ? t("還差 " + short + " 分", short + " more points to go")
        : w.kind === "pet"
          ? t("可以領養了！", "Ready to adopt!")
          : t("積分足夠了！", "You have enough points!");
    return { ...w, cost, label, note, unavailable };
  });
}
const skillKeys: Skill[] = ["vocabulary", "grammar", "listening", "spelling"];
function Report() {
  const { t, home, summary, launch, navigate, busy } = useLearning();
  const names = {
    vocabulary: t("詞彙", "Vocabulary"),
    grammar: t("文法", "Grammar"),
    listening: t("聆聽", "Listening"),
    spelling: t("拼寫", "Spelling"),
  };
  const deltas = skillKeys
    .map((skill) => {
      const s = home.skills[skill];
      return {
        skill,
        change:
          s?.thisWeek != null && s.lastWeek != null
            ? s.thisWeek - s.lastWeek
            : 0,
      };
    })
    .sort((a, b) => b.change - a.change);
  const gain = deltas[0];
  const next =
    skillKeys
      .filter((k) => home.skills[k])
      .sort((a, b) => home.skills[a]!.score - home.skills[b]!.score)[0] ??
    "vocabulary";
  const exercises = summary.exercises.filter((e) => !e.daily);
  const focus = exercises.filter((e) =>
    next === "grammar"
      ? !e.family || e.family === "grammar"
      : next === "listening"
        ? e.format?.startsWith("listen")
        : next === "spelling"
          ? ["spell", "calendar-spell", "listen"].includes(e.format ?? "")
          : e.format === "match",
  );
  const goal = focus.find((e) => e.todayBest == null) ?? focus[0];
  return (
    <section className="panel learning-report" id="learning-report">
      <h2>
        <BarChart3 size={23} />
        {t("我的學習報告", "My Learning Report")}
      </h2>
      <p>
        {t(
          "最近 28 天 · 每份練習每日首次答對率",
          "Last 28 days · first attempt per exercise per day",
        )}
      </p>
      {skillKeys.map((key) => {
        const s = home.skills[key],
          score = s?.score ?? 0;
        return (
          <div className="skill-line" key={key}>
            <div className="learn-line">
              <strong>
                {names[key]}{" "}
                {t(
                  {
                    vocabulary: "Vocabulary",
                    grammar: "Grammar",
                    listening: "Listening",
                    spelling: "Spelling",
                  }[key],
                  "",
                )}
              </strong>
              {s ? (
                <span>
                  <small>
                    {s.correct}/{s.total}
                  </small>{" "}
                  <b>{score}%</b>
                </span>
              ) : (
                <small>{t("未有紀錄", "No scores yet")}</small>
              )}
            </div>
            <div className="skill-track">
              <i
                style={{
                  width: score + "%",
                  background:
                    score >= 80
                      ? "#299873"
                      : score >= 60
                        ? "#e3ad32"
                        : "#e78652",
                }}
              />
            </div>
          </div>
        );
      })}
      {gain.change > 0 && (
        <p className="gain">
          {t(
            "這星期的" +
              names[gain.skill] +
              "答對率比上星期高 " +
              gain.change +
              " 個百分點！",
            names[gain.skill] +
              " is up " +
              gain.change +
              " percentage points from last week!",
          )}
        </p>
      )}
      {goal && (
        <button
          className="report-goal"
          disabled={busy}
          onClick={() => launch(goal.id)}
        >
          <span>
            <small>
              {t("下一個目標", "Next goal")} · {names[next]}
            </small>
            <strong>
              {t(goal.zh, goal.en)} · {goal.questionCount}{" "}
              {t("題", "questions")}
            </strong>
          </span>
          <ArrowRight size={18} />
        </button>
      )}
      <details className="learn-help">
        <summary>{t("成績怎樣計算？", "About my scores")}</summary>
        <p>
          {t(
            "答對題數除以總題數。聆聽後拼寫會同時計入聆聽、拼寫及相應課題。遊戲、朗讀和錯題重溫不計入答對率。星期一開始新一週，兩週都有成績才比較。",
            "Scores use correct answers divided by total questions. Dictation counts towards listening, spelling and its topic. Games, speaking and reviews are excluded. Weeks start Monday. Comparisons require scores in both weeks.",
          )}
        </p>
      </details>
      <button className="resume-link" onClick={() => navigate("mistakes")}>
        <NotebookPen size={16} />
        {t("個人錯題簿", "My Mistakes")} · {summary.mistakes?.active ?? 0}{" "}
        {t("題學習中", "in progress")}
      </button>
    </section>
  );
}
export function StudentHome() {
  const { home, balance, unread, t, navigate, summary } = useLearning();
  const earned = badges(home, t),
    count = earned.filter(([ok]) => ok).length;
  const goals = useGoals(),
    goal = goals.find((g) => !g.unavailable) ?? goals[0];
  const garden = home.garden;
  const pet =
    garden?.pets.find((p) => p.species === home.pet && !p.left_at) ??
    garden?.pets.find((p) => !p.left_at);
  const attention = garden?.pets.find(
    (p) =>
      p.left_at ||
      p.sick ||
      [p.food, p.water, p.play].some(
        (end) => Date.parse(end) <= Date.parse(garden.now),
      ),
  );
  return (
    <div className="student-home">
      <div className="learning-stats">
        <span>
          <Flame />
          {t(
            "本週學習 " + home.weekDays + " 天",
            home.weekDays +
              (home.weekDays === 1 ? " day" : " days") +
              " this week",
          )}
        </span>
        <button onClick={() => navigate("history")}>
          <Star />
          {balance} {t("積分", "pts")}
        </button>
        <button
          onClick={() => {
            const d =
              document.querySelector<HTMLDetailsElement>("#badge-shelf");
            if (d) {
              d.open = true;
              d.scrollIntoView({ block: "center" });
            }
          }}
        >
          <Award />
          {count} {t("個徽章", "badges")}
        </button>
        <button onClick={() => navigate("garden")}>
          {pet ? (
            <>
              <span>{pets[pet.species][0]}</span>
              {petName(pet, t)} Lv. {home.days + 1}
            </>
          ) : (
            <>
              <PawPrint />
              {home.ownedPets.length
                ? t("寵物花園", "My Pet Garden")
                : t("領養寵物", "Adopt a pet")}
            </>
          )}
        </button>
      </div>
      <div className="home-learning-grid">
        <div>
          <DailyPanel />
          <div className="home-reminders">
            {attention || garden?.fight.length ? (
              <button onClick={() => navigate("garden")}>
                <PawPrint size={18} />
                <span>
                  {garden?.fight.length
                    ? t(
                        "寵物在打架，快來分開牠們！",
                        "Your pets are fighting. Help them make peace!",
                      )
                    : attention &&
                      petName(attention, t) +
                        " · " +
                        (attention.escapes === 3
                          ? t(
                              "已由愛護動物機構接走",
                              "In the care of animal welfare",
                            )
                          : attention.left_at
                            ? t(
                                "完成練習接牠回家",
                                "Study to bring your pet home",
                              )
                            : attention.sick
                              ? t("生病了，需要藥物", "Needs medicine")
                              : t("需要你照顧", "Needs your care"))}
                </span>
                <ArrowRight size={16} />
              </button>
            ) : null}
            <button onClick={() => navigate("wishlist")}>
              <Heart size={18} />
              <span>
                {goal
                  ? goal.label + " · " + goal.note
                  : t("加入心願禮物，設定儲分目標", "Choose a wishlist goal")}
              </span>
              <ArrowRight size={16} />
            </button>
            {unread > 0 && (
              <button onClick={() => navigate("messages")}>
                <MessageCircle size={18} />
                <span>
                  {t(
                    "Miss Lau 有 " + unread + " 個新訊息",
                    unread + " new messages from Miss Lau",
                  )}
                </span>
                <ArrowRight size={16} />
              </button>
            )}
            {!!summary.mistakes?.new && (
              <button onClick={() => navigate("mistakes")}>
                <NotebookPen size={18} />
                <span>
                  {t(
                    "今天新增 " + summary.mistakes.new + " 道錯題，看看解說",
                    summary.mistakes.new +
                      " new mistakes today · See explanations",
                  )}
                </span>
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
        <div>
          <Report />
          <details id="badge-shelf" className="panel badge-shelf">
            <summary>
              <Award size={18} />
              {t("我的徽章", "My badges")} · {count} / {earned.length}
            </summary>
            <p>
              {t(
                "每份練習每天只計首次成績。",
                "Only the first attempt per exercise each day counts.",
              )}
            </p>
            <div>
              {earned.map(([ok, name]) => (
                <span className={ok ? "earned" : ""} key={name}>
                  {ok ? "🏅" : "○"} {name}
                </span>
              ))}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
export function WishlistPage() {
  const { home, t, balance, navigate, action, busy } = useLearning();
  const goals = useGoals();
  const promote = (w: Wish) =>
    void action({
      action: "wishlist_set",
      kind: w.kind,
      itemId: w.id,
      save: true,
    });
  return (
    <div className="learning-book">
      <section className="panel">
        <div className="learn-line">
          <h2>
            <Heart size={22} />
            {t("我的儲分目標", "My savings goals")}
          </h2>
          <strong>
            ⭐ {balance} {t("分", "pts")}
          </strong>
        </div>
        {!goals.length && (
          <p>
            {t(
              "在服飾、禮物或寵物旁按愛心，就能在首頁追蹤目標。",
              "Tap a heart beside a gift, outfit or pet to track it on your home page.",
            )}
          </p>
        )}
        {goals.map((w, n) => (
          <article className="wish-row" key={w.kind + w.id}>
            <WishButton kind={w.kind} id={w.id} label={w.label} />
            <div>
              <strong>
                {w.label} · {w.cost} {t("分", "pts")}
              </strong>
              <div className="skill-track">
                <i
                  style={{
                    width:
                      Math.max(
                        0,
                        Math.min(100, (100 * balance) / (w.cost || 1)),
                      ) + "%",
                  }}
                />
              </div>
              <small>{w.note}</small>
            </div>
            <div>
              {n > 0 && !w.unavailable && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => promote(w)}
                >
                  {t("設為首選", "Set priority")}
                </button>
              )}
              <button
                className="button secondary"
                onClick={() =>
                  w.kind === "pet"
                    ? document
                        .getElementById("pet-shelf")
                        ?.scrollIntoView({ block: "start" })
                    : navigate(w.kind === "gift" ? "gifts" : "avatar")
                }
              >
                {t("查看", "View")}
                <ArrowRight size={15} />
              </button>
            </div>
          </article>
        ))}
        <div className="learn-actions">
          <button
            className="button secondary"
            onClick={() => navigate("avatar")}
          >
            {t("挑選服飾", "Browse outfits")}
          </button>
          <button
            className="button secondary"
            onClick={() => navigate("gifts")}
          >
            <Gift size={17} />
            {t("禮物商店", "Gift shop")}
          </button>
        </div>
      </section>
      <section className="panel" id="pet-shelf">
        <h2>
          <PawPrint size={22} />
          {t("學習小夥伴", "Learning pets")} · Lv. {home.days + 1}
        </h2>
        <p>
          {t(
            "累積 " +
              home.days +
              " 個學習日。每天完成練習或錯題重溫，所有夥伴一起升一級。到寵物花園用積分領養。",
            home.days +
              " study days. All pets level up together once per study day. Spend points to adopt in My Pet Garden.",
          )}
        </p>
        <div className="pet-grid">
          {Object.entries(pets).map(([id, [icon, zh, en]]) => {
            const owned = home.ownedPets.includes(id),
              cost = home.petGoals[id],
              active = id === home.pet;
            return (
              <article key={id} className={active ? "active" : ""}>
                {!owned && <WishButton kind="pet" id={id} label={t(zh, en)} />}
                <span>{icon}</span>
                <h3>{t(zh, en)}</h3>
                <small>
                  {owned
                    ? t("已領養", "Adopted")
                    : cost + t(" 分解鎖", " pts to unlock")}
                </small>
                <button
                  className="button secondary"
                  onClick={() => navigate("garden")}
                >
                  {owned
                    ? t("寵物花園", "My Pet Garden")
                    : t("去領養", "View adoption")}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
