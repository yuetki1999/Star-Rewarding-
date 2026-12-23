import { christmas, christmasEnd } from "./student-events";

export function syncChristmas() {
  const now = Date.now();
  const active = christmas(now);
  document.documentElement.classList.toggle("christmas", active);
  clearTimeout(timer);
  if (active)
    timer = window.setTimeout(
      syncChristmas,
      Math.min(christmasEnd - now, 3600_000),
    );
}
let timer: number | undefined;
syncChristmas();
window.addEventListener("pageshow", syncChristmas);
document.addEventListener("visibilitychange", syncChristmas);
