export const menu = [
  {
    id: "teapot",
    word: "teapot",
    plural: "teapots",
    zh: "茶壺",
    clue: "I want to brew hot tea for everyone.",
    why: "用茶壺泡茶。",
    reason: "A teapot holds tea leaves and hot water.",
  },
  {
    id: "egg",
    word: "egg cup",
    plural: "egg cups",
    zh: "蛋杯",
    clue: "I want to keep my boiled egg upright.",
    why: "用蛋杯把烚蛋直立放好。",
    reason: "An egg cup holds a boiled egg upright.",
  },
  {
    id: "jug",
    word: "jug",
    plural: "jugs",
    zh: "水壺",
    clue: "I want to pour cold juice for six friends.",
    why: "用有手柄的水壺為大家倒果汁。",
    reason: "A jug holds enough juice to pour several drinks.",
  },
  {
    id: "fork",
    word: "fork",
    plural: "forks",
    zh: "餐叉",
    clue: "I want to twirl my spaghetti.",
    why: "用餐叉捲起意粉。",
    reason: "You can wind spaghetti around a fork.",
  },
  {
    id: "knife",
    word: "knife",
    plural: "knives",
    zh: "餐刀",
    clue: "I want to cut my steak into pieces.",
    why: "用餐刀把牛扒切成小塊。",
    reason: "A knife cuts food into smaller pieces.",
  },
  {
    id: "plate",
    word: "plate",
    plural: "plates",
    zh: "碟",
    clue: "I need a flat dish for my toast and fruit.",
    why: "用平碟盛載多士和水果。",
    reason: "A plate is a flat dish for food.",
  },
  {
    id: "teaspoon",
    word: "teaspoon",
    plural: "teaspoons",
    zh: "茶匙",
    clue: "I need something small to stir sugar into my tea.",
    why: "用小茶匙攪拌茶裏的糖。",
    reason: "A teaspoon is small enough for a cup of tea.",
  },
  {
    id: "cup",
    word: "cup and saucer set",
    plural: "cup and saucer sets",
    zh: "一套茶杯和杯碟",
    clue: "I want to sip hot tea and catch drips on a little dish.",
    why: "用茶杯喝熱茶，杯碟接住滴下來的茶。",
    reason: "The cup holds the tea and the saucer catches drips.",
  },
  {
    id: "mat",
    word: "place mat",
    plural: "place mats",
    zh: "餐墊",
    clue: "My curry might spill. What can I put under my plate to protect the table?",
    why: "把餐墊放在碟下，保護餐桌。",
    reason: "A place mat protects the table from spills.",
  },
  {
    id: "glass",
    word: "glass",
    plural: "glasses",
    zh: "玻璃杯",
    clue: "I want to drink cold lemonade from something clear with no handle.",
    why: "用透明、沒有手柄的玻璃杯喝凍檸檬水。",
    reason: "A glass is clear and has no handle.",
  },
  {
    id: "spoon",
    word: "spoon",
    plural: "spoons",
    zh: "湯匙",
    clue: "I need something big enough to scoop up my soup.",
    why: "用較大的湯匙舀湯。",
    reason: "A spoon holds more soup than a little teaspoon.",
  },
] as const;

export type Item = (typeof menu)[number];
export type Id = Item["id"];
export type Order = { item: Item; count: number };
export const shiftLength = 90_000;
export const secondsLeft = (end: number, now: number) =>
  Math.max(0, Math.ceil((end - now) / 1000));

export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[j], copy[i]] = [copy[i], copy[j]];
  }
  return copy;
}

export function orderList(previous?: Id): Order[] {
  const items = shuffle(menu);
  if (items[0].id === previous) items.reverse();
  // A single item to get started, then a mix of quantities on every shift.
  const counts = [1, 2, ...shuffle([1, 1, 1, 1, 2, 2, 2, 3, 3])];
  return items.map((item, index) => ({ item, count: counts[index] }));
}

export function phrase(item: Item, count = 1) {
  if (count === 1) return (item.id === "egg" ? "an " : "a ") + item.word;
  return (count === 2 ? "two " : "three ") + item.plural;
}

export function deliver(
  order: Order,
  placed: number,
  id: Id,
  end: number,
  now: number,
) {
  if (now >= end) return "time";
  if (id !== order.item.id) return "wrong";
  return placed + 1 === order.count ? "complete" : "partial";
}

export function pictureChoices(item: Item) {
  const others = shuffle(menu.filter((other) => other.id !== item.id));
  return shuffle([item, ...others.slice(0, 3)]);
}

export function tokensFor(item: Item, spelling: boolean) {
  return spelling
    ? item.word.replaceAll(" ", "").split("")
    : ["Could", "I", "have", ...phrase(item).split(" "), "please"];
}

export function jumble(tokens: string[]) {
  const scrambled = shuffle(tokens);
  if (scrambled.every((t, i) => t === tokens[i])) {
    scrambled.push(scrambled.shift()!);
  }
  return scrambled;
}

export function inOrder(answer: string[], tokens: string[]) {
  return (
    answer.length === tokens.length && tokens.every((t, i) => answer[i] === t)
  );
}
