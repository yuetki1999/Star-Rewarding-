import "./animal-world.css";

export function AnimalPhoto({
  index,
  label,
}: {
  index: number;
  label?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label ?? `Animal picture ${index + 1}`}
      className="animal-photo"
      data-animal={index}
      style={{
        backgroundImage: `url("${import.meta.env.BASE_URL}animal-world/atlas.png")`,
        backgroundPosition: `${((index % 4) * 100) / 3}% ${(Math.floor(index / 4) * 100) / 3}%`,
      }}
    />
  );
}
