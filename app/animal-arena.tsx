import { useEffect, useRef } from "react";
import { AnimalPhoto } from "./animal-photo";
import {
  createAnimalMotion,
  stepAnimalMotion,
  type AnimalMotion,
  type MotionBounds,
  type AnimalSpeed,
} from "./animal-motion";

export default function AnimalArena({
  choices,
  paused,
  speed,
  locked,
  lang,
  onCatch,
}: {
  choices: number[];
  paused: boolean;
  speed: AnimalSpeed;
  locked: boolean;
  lang: "zh" | "en";
  onCatch: (photo: number) => void;
}) {
  const arena = useRef<HTMLDivElement>(null);
  const stopped = useRef(paused || locked);
  const playbackSpeed = useRef(speed);
  useEffect(() => {
    stopped.current = paused || locked;
  }, [paused, locked]);
  useEffect(() => {
    playbackSpeed.current = speed;
  }, [speed]);
  useEffect(() => {
    const field = arena.current;
    if (!field) return;
    const buttons = [
      ...field.querySelectorAll<HTMLButtonElement>(".animal-runner"),
    ];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let bounds: MotionBounds = { width: 0, height: 0, speedScale: 1 };
    let animals: AnimalMotion[] = [];
    let frame = 0,
      previous = 0;
    const paint = () =>
      buttons.forEach((button, i) => {
        const animal = animals[i];
        button.style.transform = `translate3d(${animal.x + 8}px,${animal.y + 8}px,0)`;
      });
    const resize = () => {
      bounds = {
        width: Math.max(
          0,
          field.clientWidth - (buttons[0]?.offsetWidth ?? 140) - 16,
        ),
        height: Math.max(
          0,
          field.clientHeight - (buttons[0]?.offsetHeight ?? 100) - 16,
        ),
        speedScale: field.clientWidth < 600 ? 0.72 : 1,
      };
      if (!animals.length)
        animals = buttons.map(() => createAnimalMotion(bounds));
      if (reducedMotion.matches)
        animals.forEach((animal, index) => {
          animal.x = (index % 2) * bounds.width;
          animal.y = (Math.floor(index / 2) * bounds.height) / 2;
        });
      else
        animals.forEach((animal) => {
          animal.x = Math.min(bounds.width, animal.x);
          animal.y = Math.min(bounds.height, animal.y);
        });
      paint();
    };
    const animate = (time: number) => {
      const delta = previous ? (time - previous) / 1000 : 0;
      previous = time;
      if (!stopped.current && !reducedMotion.matches && !document.hidden) {
        animals.forEach((animal, i) => {
          if (!buttons[i].matches(":focus-visible"))
            stepAnimalMotion(animal, delta, bounds, playbackSpeed.current);
        });
        paint();
      }
      frame = requestAnimationFrame(animate);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(field);
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [choices]);
  return (
    <div
      ref={arena}
      className={
        "animal-arena" + (paused ? " paused" : "") + (locked ? " saving" : "")
      }
      role="group"
      aria-label={lang === "zh" ? "點選動物捕捉" : "Tap an animal to catch it"}
    >
      {choices.map((photo, index) => (
        <button
          key={photo}
          type="button"
          className="animal-runner"
          data-catch-photo={photo}
          aria-label={
            lang === "zh"
              ? `捕捉動物圖片 ${index + 1}`
              : `Catch animal picture ${index + 1}`
          }
          disabled={locked}
          onPointerDown={(event) => {
            if (event.button === 0 && !locked) onCatch(photo);
          }}
          onClick={(event) => {
            if (event.detail === 0 && !locked) onCatch(photo);
          }}
        >
          <AnimalPhoto index={photo} />
        </button>
      ))}
    </div>
  );
}
