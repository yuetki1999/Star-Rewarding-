import { createContext, useContext } from "react";
import { Heart } from "lucide-react";
import type { StudyResponse, StudySummary } from "./self-study";

export type Skill = "grammar" | "vocabulary" | "listening" | "spelling";
type Score = {
  total: number;
  correct: number;
  score: number;
  thisWeek: number | null;
  lastWeek: number | null;
};
type Kind = "pet" | "gift" | "outfit";
export type Wish = { kind: Kind; id: string };
export type Reward = {
  id: string;
  zh: string;
  en: string;
  cost: number;
  availableToBuy?: boolean;
  active?: boolean;
  stock?: number | null;
};
export type LearningHome = {
  garden?: import("./pet-data").Garden;
  skills: Partial<Record<Skill, Score>>;
  weekDays: number;
  days: number;
  perfect: number;
  completed: number;
  correct: number;
  listened: number;
  reviewed: number;
  wishes: Wish[];
  pet: string;
  ownedPets: string[];
  petGoals: Record<string, number>;
};
export type Mission = {
  day: string;
  slot: number;
  topic: string;
  band: "start" | "reteach" | "guided" | "practise" | "apply" | "challenge";
  titleZh: string;
  titleEn: string;
  guideZh: string;
  guideEn: string;
  example: string;
  visual: string;
  reasonZh: string;
  reasonEn: string;
  accuracy: number | null;
  done: boolean;
  started: boolean;
};
export type Translator = (zh: string, en: string) => string;
type LearningState = {
  preview: boolean;
  t: Translator;
  lang: "zh" | "en";
  summary: StudySummary;
  home: LearningHome;
  balance: number;
  unread: number;
  gifts: Reward[];
  outfits: Reward[];
  navigate: (to: string) => void;
  launch: (id: string) => void;
  refresh: () => Promise<void>;
  action: (body: Record<string, unknown>) => Promise<StudyResponse | null>;
  busy: boolean;
};
export const LearningContext = createContext<LearningState | null>(null);
export const useLearning = () => useContext(LearningContext)!;
export function WishButton({
  kind,
  id,
  label,
}: {
  kind: Kind;
  id: string;
  label: string;
}) {
  const state = useLearning();
  if (!state) return null;
  const { t, home, action, busy } = state;
  const saved = home.wishes.some((w) => w.kind === kind && w.id === id);
  const title =
    (saved
      ? t("移出願望清單", "Remove from wishlist")
      : t("加入願望清單", "Add to wishlist")) +
    " · " +
    label;
  return (
    <button
      type="button"
      className="wish-heart"
      title={title}
      aria-label={title}
      aria-pressed={saved}
      disabled={busy}
      onClick={() =>
        void action({ action: "wishlist_set", kind, itemId: id, save: !saved })
      }
    >
      <Heart size={19} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
