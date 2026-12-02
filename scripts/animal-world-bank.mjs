// Private seed/reference data. Never import this answer bank into the browser.
export const animals = [
  [
    "turtle",
    "烏龜",
    "The _____ has a hard shell.",
    "The turtle has a hard shell.",
  ],
  [
    "shark",
    "鯊魚",
    "The _____ has sharp teeth and a fin on its back.",
    "The shark has sharp teeth and a fin on its back.",
  ],
  [
    "giraffe",
    "長頸鹿",
    "The _____ has a very long neck.",
    "The giraffe has a very long neck.",
  ],
  [
    "dolphin",
    "海豚",
    "The _____ jumps out of the sea.",
    "The dolphin jumps out of the sea.",
  ],
  [
    "flamingo",
    "紅鶴",
    "The pink _____ stands on one leg.",
    "The pink flamingo stands on one leg.",
  ],
  [
    "gorilla",
    "大猩猩",
    "The _____ is a large animal with strong arms.",
    "The gorilla is a large animal with strong arms.",
  ],
  [
    "rhino",
    "犀牛",
    "The _____ has a horn on its nose.",
    "The rhino has a horn on its nose.",
  ],
  [
    "giant panda",
    "大熊貓",
    "The _____ has black and white fur and eats bamboo.",
    "The giant panda has black and white fur and eats bamboo.",
  ],
  [
    "peacock",
    "孔雀",
    "The _____ has a beautiful fan-shaped tail.",
    "The peacock has a beautiful fan-shaped tail.",
  ],
  [
    "camel",
    "駱駝",
    "The _____ has humps on its back.",
    "The camel has humps on its back.",
  ],
  [
    "woodpecker",
    "啄木鳥",
    "The _____ taps on a tree with its beak.",
    "The woodpecker taps on a tree with its beak.",
  ],
  [
    "llama",
    "美洲駝",
    "The fluffy _____ has long ears and a long neck.",
    "The fluffy llama has long ears and a long neck.",
  ],
  [
    "whale",
    "鯨魚",
    "The huge _____ lives in the sea.",
    "The huge whale lives in the sea.",
  ],
].map(([word, zh, prompt, transcript], photo) => ({
  word,
  zh,
  prompt,
  transcript,
  photo,
}));

const modes = [
  [
    "match",
    "圖片配對",
    "Picture & word match",
    "先讀單字，再點選相應的動物圖片。",
    "Read a word and match it to its animal picture.",
  ],
  [
    "catch",
    "動物捕捉大冒險",
    "Animal Catch",
    "讀出目標單字，在移動的動物中點選正確的一隻。每題只可捕捉一次，可暫停移動。",
    "Read the target word and catch its animal as different animals move across the screen. One catch per question; pause motion whenever you need.",
  ],
  [
    "cloze",
    "看圖句子填空",
    "Picture sentence gaps",
    "看動物圖片及句子，填入正確的動物名稱。",
    "Use the picture and sentence to fill in the animal name.",
  ],
  [
    "listen",
    "聽句子串字",
    "Listen & spell",
    "聽英文句子，拼出所提及的動物。可重播及慢速播放。",
    "Listen to the sentence and spell the animal. Replay or slow down the recording.",
  ],
];

export const animalExercises = modes.map(
  ([format, zh, en, descriptionZh, descriptionEn], i) => ({
    id: `p3-bk3a-ch6-animal-${format}`,
    sortOrder: 320 + i,
    profile: {
      zh,
      en,
      descriptionZh,
      descriptionEn,
      level: "P3",
      family: "vocabulary",
      kind: "animal-world",
      format,
      unit: "BK 3A · Ch.6",
      unitId: "animal-world",
      questionCount: 10,
    },
    questions: animals.map((a) => ({
      photo: a.photo,
      audioIndex: a.photo,
      hintLength: a.word.replaceAll(" ", "").length,
      prompt:
        format === "catch"
          ? a.word
          : format === "match"
            ? "Match the animal."
            : a.prompt,
      answerText: a.word,
      // Keep the taught vocabulary: giant panda has two words; rhino is also called rhinoceros.
      acceptedAnswers: a.word === "rhino" ? ["rhinoceros"] : [],
      transcript: a.transcript,
      ...(format === "catch"
        ? {
            choices: [0, 1, 3, 6, 9].map(
              (offset) => (a.photo + offset) % animals.length,
            ),
          }
        : {}),
      explanationZh: `${a.word}：${a.zh}。${a.transcript}`,
      explanationEn: a.transcript,
    })),
  }),
);

export function animalSeedSql(active = true) {
  const quote = (v) =>
    "'" + JSON.stringify(v).replaceAll("'", "''") + "'::jsonb";
  return (
    "INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order,active) VALUES\n" +
    animalExercises
      .map(
        (e) =>
          `('${e.id}',${quote(e.profile)},${quote(e.questions)},${e.sortOrder},${active})`,
      )
      .join(",\n") +
    "\nON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=excluded.active;\n"
  );
}
