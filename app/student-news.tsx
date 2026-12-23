import { useContext, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  ChefHat,
  ChevronRight,
  PawPrint,
  Trophy,
  X,
} from "lucide-react";
import type { StudySummary } from "./self-study";
import { LearningContext } from "./learning-context";
import { PetArt } from "./pet-art";
import {
  allowsRestaurant,
  competitionId,
  readBest,
  restaurantId,
  schoolPoints,
} from "./student-events";

type Seen = {
  day: string;
  catalogue: string[];
  tally: string;
  contest: string;
  latest?: string;
  gardenDay?: string;
};
function readSeen(key: string): Seen | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(v?.catalogue)) return v;
  } catch {}
  return null;
}

export default function StudentNews({
  preview = false,
  studentId,
  summary,
  ledger,
  lang,
  launch,
  history,
}: {
  preview?: boolean;
  studentId: string;
  summary: StudySummary;
  ledger: Parameters<typeof schoolPoints>[0];
  lang: "zh" | "en";
  launch: (id: string) => void;
  history: () => void;
}) {
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const storageKey = "spark-news-v1-" + studentId;
  const [seen, setSeen] = useState(() =>
    preview ? null : readSeen(storageKey),
  );
  const [manual, setManual] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { day, verbMatch } = summary;
  const learning = useContext(LearningContext);
  const home = learning?.home;
  const garden = home?.garden;
  const newGarden = !!garden && !seen?.gardenDay;
  const adopted = !!home?.ownedPets.length;
  const atHome =
    garden?.pets.find((p) => !p.left_at && p.species === home?.pet) ??
    garden?.pets.find((p) => !p.left_at);
  const away = adopted && !atHome && !!garden?.pets.length;
  const race =
    verbMatch &&
    !verbMatch.finalized &&
    Date.parse(verbMatch.serverNow) < Date.parse(verbMatch.cutoff)
      ? verbMatch
      : null;
  const { earned, deducted } = schoolPoints(ledger, studentId, day);
  const tally = earned + "-" + deducted;
  const contest = race?.weekStart ?? "";
  const catalogue = summary.exercises.filter((e) => !e.daily);
  const ids = catalogue.map((e) => e.id);
  const restaurant = allowsRestaurant(summary);
  if (restaurant) ids.push(restaurantId);
  // Baseline the existing catalogue once. Only additions to the pupil's own list are new.
  const fresh = seen
    ? ids.find((id) => !seen.catalogue.includes(id))
    : undefined;
  const waiting =
    restaurant && (preview || readBest(studentId).some((n) => n < 0));
  const latest = fresh ?? (seen?.day === day ? seen.latest : undefined);
  const exercise = catalogue.find(
    (e) => e.id === latest && e.todayBest === null,
  );
  const cafe = waiting && !exercise;
  const mission = summary.exercises.find(
    (e) => e.daily && !e.daily.done,
  )?.daily;
  const show =
    manual ||
    (!preview &&
      (seen?.day !== day ||
        newGarden ||
        !!fresh ||
        seen.tally !== tally ||
        seen.contest !== contest));
  useEffect(() => {
    const el = dialog.current;
    if (show) el?.showModal();
    return () => el?.close();
  }, [show]);
  function close() {
    const mark = {
      day,
      catalogue: ids,
      tally,
      contest,
      latest,
      gardenDay: seen?.gardenDay ?? (garden ? day : undefined),
    };
    try {
      if (!preview) localStorage.setItem(storageKey, JSON.stringify(mark));
    } catch {}
    setSeen(mark);
    setManual(false);
    dialog.current?.close();
  }
  function go(id: string) {
    close();
    launch(id);
  }
  return (
    <>
      <button
        className="news-bell"
        onClick={() => setManual(true)}
        aria-label={t("查看今日提示", "Open today's news")}
      >
        <BellRing size={18} />
        {t("今日提示", "Today’s news")}
      </button>
      {show && (
        <dialog
          className="modal student-news"
          aria-labelledby="news-title"
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <header className="modal-header">
            <h2 id="news-title">
              <BellRing size={21} />
              {t("今日提示", "Today’s news")}
            </h2>
            <button
              className="icon-button"
              aria-label={t("關閉提示", "Close news")}
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          {learning && home && garden && (newGarden || manual) && (
            <button
              className="news-garden"
              onClick={() => {
                close();
                learning.navigate("garden");
              }}
            >
              <span className="news-garden-copy">
                <small>
                  <PawPrint size={15} aria-hidden="true" />
                  {newGarden || seen?.gardenDay === day
                    ? t("寵物花園新開放！", "Now open!")
                    : t("寵物花園", "Pet care")}
                </small>
                <strong>My Pet Garden</strong>
                <span>
                  {away
                    ? t(
                        "小夥伴暫時不在家，看看怎樣接牠回來吧！",
                        "Your pet is away. Find out how to bring it home!",
                      )
                    : adopted
                      ? t(
                          "來摸摸你的小夥伴、餵牠吃東西，再一起玩球吧！",
                          "Give your pet a pat, share a meal and play ball together!",
                        )
                      : t(
                          `用 ${home.petGoals.chick} 分領養星星雞，幫牠改名，陪牠一起玩！`,
                          `Adopt a chick for ${home.petGoals.chick} points, give it a name and play together!`,
                        )}
                </span>
                <b>
                  {adopted
                    ? t("進入花園", "Visit my garden")
                    : t("看看可領養的寵物", "Meet the pets")}
                  <ArrowRight size={16} aria-hidden="true" />
                </b>
              </span>
              <span className="news-garden-art" aria-hidden="true">
                <PetArt species={atHome?.species || home.pet || "chick"} />
              </span>
            </button>
          )}
          {(cafe || exercise || mission) && (
            <button
              className="news-exercise"
              disabled={preview}
              onClick={() => {
                if (exercise) go(exercise.id);
                else if (cafe) go(restaurantId);
                else {
                  close();
                  document
                    .querySelector(".learning-plan")
                    ?.scrollIntoView({ block: "center" });
                }
              }}
            >
              {cafe ? <ChefHat /> : <BookOpen />}
              <span>
                <small>
                  {cafe || exercise
                    ? t("老師推出新練習了！", "New from your teacher!")
                    : t("老師的今日練習", "Today’s practice from your teacher")}
                </small>
                <strong>
                  {cafe
                    ? "My Restaurant"
                    : exercise
                      ? t(exercise.zh, exercise.en)
                      : mission && t(mission.titleZh, mission.titleEn)}
                </strong>
                <span>
                  {cafe
                    ? t(
                        "來當小侍應，完成四個餐具挑戰吧！",
                        "Be the waiter and finish four tableware games!",
                      )
                    : t(
                        "請完成練習，看看自己的進步！",
                        "Finish your practice and see how you improve!",
                      )}
                </span>
              </span>
              <ChevronRight size={18} />
            </button>
          )}
          {race && (
            <section className="news-cup">
              <Trophy size={60} aria-hidden="true" />
              <small>5BLUE · TENSES</small>
              <h3>{t("對對碰爭霸戰", "Verb Match Cup")}</h3>
              <p>
                {t(
                  "90 秒配對 20 組動詞，你做得到嗎？",
                  "Can you match 20 verb pairs in 90 seconds?",
                )}
              </p>
              <p>
                {t(
                  "冠軍 +40 分！冠、亞軍須完成 Level 3。",
                  "Win 40 points! Complete Level 3 to qualify for the top two.",
                )}
              </p>
              <div>
                <button disabled={preview} onClick={() => go(competitionId)}>
                  {t("我要挑戰", "Count me in")}
                  <ArrowRight size={16} />
                </button>
                <small>{t("星期日 23:59 結算", "Ends Sun 23:59 HK")}</small>
              </div>
            </section>
          )}
          <button
            className="news-points"
            onClick={() => {
              close();
              history();
            }}
          >
            <strong>
              {t("今日校內積分", "Today at school")}
              <ChevronRight size={17} />
            </strong>
            <span>
              {t("獲加", "Earned")} <b>+{earned}</b>
            </span>
            <span>
              {t("扣減", "Deducted")}{" "}
              <b>
                {deducted ? "−" : ""}
                {deducted}
              </b>
            </span>
            <small>
              {t(
                "只計學科、行為及活動",
                "Academic, behaviour and activities only",
              )}
            </small>
          </button>
          <button className="button secondary" onClick={close}>
            {t("知道了", "Got it")}
          </button>
        </dialog>
      )}
    </>
  );
}
