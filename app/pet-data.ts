import type { Translator } from "./learning-context";
export const pets: Record<string, [string, string, string]> = {
  chick: ["🐣", "星星雞", "Chick"],
  bunny: ["🐰", "月亮兔", "Bunny"],
  fox: ["🦊", "小狐狸", "Fox"],
  panda: ["🐼", "小熊貓", "Panda"],
};
export type Need = "food" | "water" | "play";
export type Pet = {
  species: string;
  nickname: string;
  joy: number;
  sick: boolean;
  angry_until: string | null;
  left_at: string | null;
  returned_at: string | null;
  escapes: number;
  progress: number;
  devices: Partial<Record<Need, string>>;
} & Record<Need, string>;
export type Product = {
  id: string;
  cost: number;
  hours: number;
  joy: number;
  automatic: boolean;
  need: Need | "health";
};
export type Garden = {
  now: string;
  fight: string[];
  pets: Pet[];
  shop: Product[];
};
export type Activity = {
  species: string;
  kind: "food" | "water" | "medicine" | "fetch" | "tug" | "tunnel";
  item?: Product;
  group: boolean;
};

// Only create a scene for a confirmed garden action. Replaying it is local.
export function activityFor(
  op: string,
  species: string,
  item?: Product,
): Activity | undefined {
  if (op === "together" || op === "run") {
    return { species, kind: "fetch", group: op === "together" };
  }
  if (op === "water") return { species, kind: "water", group: false };
  if (op !== "buy" || !item) return;
  const kind =
    item.need === "health"
      ? "medicine"
      : item.need !== "play"
        ? item.need
        : item.id === "rope"
          ? "tug"
          : item.id === "tunnel"
            ? "tunnel"
            : "fetch";
  return { species, kind, item, group: false };
}
const products: Record<string, [string, string, string]> = {
  medicine: ["💊", "康復藥", "Medicine"],
  kibble: ["🥣", "方便糧食", "Kibble"],
  chicken: ["🍗", "雞肉", "Chicken"],
  steak: ["🥩", "牛扒", "Steak"],
  ball: ["🎾", "彈彈球", "Bouncy ball"],
  rope: ["🪢", "拔河繩", "Tug rope"],
  tunnel: ["🎪", "探險隧道", "Play tunnel"],
  feeder: ["🍽️", "自動餵食機", "Auto feeder"],
  fountain: ["⛲", "自動飲水機", "Water fountain"],
  launcher: ["🚀", "自動發球機", "Ball launcher"],
};
export const product = (id: string) => products[id.replace(/(7|14)$/, "")];
export const speciesName = (species: string, t: Translator) =>
  t(pets[species][1], pets[species][2]);
export const petName = (pet: Pet, t: Translator) =>
  pet.nickname || speciesName(pet.species, t);
export function petPurchase(id: string, t: Translator) {
  const species = id.replace(/^adopt-/, "");
  if (pets[species]) return t("領養", "Adopt ") + speciesName(species, t);
  const p = product(id);
  if (!p) return id;
  const days = id.match(/7|14/)?.[0] ?? "3";
  return (
    t(p[1], p[2]) +
    (["feeder", "launcher", "fountain"].some((k) => id.startsWith(k))
      ? " · " + days + t(" 天", " days")
      : "")
  );
}
