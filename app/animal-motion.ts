export type MotionBounds = {
  width: number;
  height: number;
  speedScale: number;
};
export type AnimalMotion = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turnIn: number;
};
export const ANIMAL_SPEEDS = [0.5, 1, 1.5, 2] as const;
export type AnimalSpeed = (typeof ANIMAL_SPEEDS)[number];

function turn(
  animal: AnimalMotion,
  bounds: MotionBounds,
  random: () => number,
) {
  const angle =
    Math.atan2(animal.vy, animal.vx) + (random() - 0.5) * Math.PI * 1.8;
  const speed = (360 + random() * 240) * bounds.speedScale;
  animal.vx = Math.cos(angle) * speed;
  animal.vy = Math.sin(angle) * speed;
  animal.turnIn = 0.18 + random() * 0.37;
}

export function createAnimalMotion(
  bounds: MotionBounds,
  random = Math.random,
): AnimalMotion {
  const animal = {
    x: random() * bounds.width,
    y: random() * bounds.height,
    vx: 1,
    vy: 0,
    turnIn: 0,
  };
  turn(animal, bounds, random);
  return animal;
}

// Clamp long background-frame gaps so returning to the tab never teleports an animal.
export function stepAnimalMotion(
  animal: AnimalMotion,
  delta: number,
  bounds: MotionBounds,
  speed: AnimalSpeed = 1,
  random = Math.random,
) {
  const dt = Math.max(0, Math.min(delta, 0.04)) * speed;
  animal.turnIn -= dt;
  if (animal.turnIn <= 0) turn(animal, bounds, random);
  animal.x += animal.vx * dt;
  animal.y += animal.vy * dt;
  if (animal.x < 0 || animal.x > bounds.width) {
    animal.x = Math.max(0, Math.min(bounds.width, animal.x));
    animal.vx = animal.x === 0 ? Math.abs(animal.vx) : -Math.abs(animal.vx);
  }
  if (animal.y < 0 || animal.y > bounds.height) {
    animal.y = Math.max(0, Math.min(bounds.height, animal.y));
    animal.vy = animal.y === 0 ? Math.abs(animal.vy) : -Math.abs(animal.vy);
  }
}
