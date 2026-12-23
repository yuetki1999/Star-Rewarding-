export const restaurantId = "p5-my-restaurant";
export const competitionId = "5blue-verb-match";
export const christmasEnd = Date.parse("2026-12-30T00:00:00+08:00");

type RecordLine = {
  student_id: string;
  category: string;
  created_at: string;
  delta: number;
};
export function schoolPoints(ledger: RecordLine[], id: string, day: string) {
  const start = Date.parse(day + "T00:00:00+08:00");
  const end = start + 86400000;
  let earned = 0,
    deducted = 0;
  for (const line of ledger) {
    if (
      line.student_id !== id ||
      !["academic", "behavior", "activity"].includes(line.category)
    )
      continue;
    const time = Date.parse(line.created_at);
    if (!(time >= start && time < end)) continue;
    if (line.delta > 0) earned += line.delta;
    else deducted -= line.delta;
  }
  return { earned, deducted };
}

export function allowsRestaurant(summary: {
  exercises: { level: string }[];
  allowedLevels?: string[];
}) {
  return (
    (summary.allowedLevels?.includes("P5") ?? true) &&
    summary.exercises.some((e) => e.level === "P5")
  );
}
export const bestKey = (id: string) => "spark-restaurant-best-v1-" + id;
export function readBest(id: string): number[] {
  try {
    const list = JSON.parse(localStorage.getItem(bestKey(id)) ?? "[]");
    if (
      Array.isArray(list) &&
      list.length === 4 &&
      list.every((v) => Number.isInteger(v) && v >= -1)
    )
      return list;
  } catch {}
  return [-1, -1, -1, -1];
}

export function christmas(now: number) {
  return now >= Date.parse("2026-12-01T00:00:00+08:00") && now < christmasEnd;
}
