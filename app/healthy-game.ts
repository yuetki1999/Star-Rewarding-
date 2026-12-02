// Pure movement/timing rules shared by the game and deterministic tests.
export const ROUND_MS = 6000;
export const GAME_MS = 60000;
export const CATCH_MS = 4500;
export const LANES = [16, 50, 84] as const;
export function basketPosition(x: number, direction: number, deltaMs: number) {
  return Math.max(
    12,
    Math.min(
      88,
      x + Math.max(-1, Math.min(1, direction)) * Math.min(deltaMs, 80) * 0.055,
    ),
  );
}
export function caughtFood(x: number, choices: number[]) {
  const lane = LANES.findIndex((position) => Math.abs(x - position) <= 12);
  return lane < 0 ? -1 : (choices[lane] ?? -1);
}
export function gameClock(elapsed: number) {
  const safe = Math.max(0, Math.min(GAME_MS, elapsed));
  return {
    round: Math.min(9, Math.floor(safe / ROUND_MS)),
    phase: safe % ROUND_MS,
    seconds: Math.ceil((GAME_MS - safe) / 1000),
    done: safe >= GAME_MS,
  };
}
