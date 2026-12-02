// Private seed/reference bank. Do not import into the browser bundle.
export const foods = [
  ["papaya", "木瓜", "I cut a ripe _____ for breakfast.", []],
  ["melon", "蜜瓜", "We share a sweet _____ after lunch.", []],
  ["rice", "白飯", "I eat a bowl of _____ with my vegetables.", []],
  ["cereal", "穀類早餐", "I put _____ in a bowl and add some milk.", []],
  ["pasta", "意粉", "Dad cooks _____ with tomato sauce for dinner.", []],
  ["cheese", "芝士", "I put a slice of _____ in my sandwich.", []],
  ["yoghurt", "乳酪", "I eat a cup of plain _____ with fruit.", ["yogurt"]],
  ["corn", "粟米", "There is a yellow cob of _____ on my plate.", []],
  ["pumpkin", "南瓜", "Mum makes orange _____ soup for dinner.", []],
  ["lettuce", "生菜", "I wash the green _____ before making a salad.", []],
  ["beef", "牛肉", "The cook cuts the _____ into pieces for the stew.", []],
  ["pork", "豬肉", "Dad cooks the _____ with vegetables for dinner.", []],
  ["banana", "香蕉", "I peel a yellow _____ before I eat it.", ["bananas"]],
  ["grapes", "提子", "I wash a bunch of purple _____ for my snack.", ["grape"]],
  [
    "dragon fruit",
    "火龍果",
    "This pink _____ has white flesh and tiny black seeds.",
    [],
  ],
  [
    "biscuits",
    "餅乾",
    "There are three round _____ on the plate.",
    ["biscuit"],
  ],
  ["bread", "麵包", "I cut two slices of _____ for my sandwich.", []],
  ["milk", "牛奶", "I drink a glass of _____ at breakfast.", []],
  ["carrot", "紅蘿蔔", "The rabbit eats an orange _____.", ["carrots"]],
  ["mushrooms", "蘑菇", "I add some brown _____ to the soup.", ["mushroom"]],
  ["chicken", "雞肉", "We cook the _____ drumsticks in the oven.", []],
  ["fish", "魚", "We steam a whole _____ for dinner.", []],
  ["lamb", "羊肉", "The chef cooks two _____ chops for lunch.", []],
  ["spinach", "菠菜", "I wash the dark green _____ leaves before cooking.", []],
].map(([word, zh, sentence, acceptedAnswers], photo) => ({
  word,
  zh,
  sentence,
  acceptedAnswers,
  photo,
}));

const modes = [
  [
    "catch",
    "食物從天降",
    "Food from the sky",
    "看英文，用搖桿接住正確食物。60 秒，共 10 輪。",
    "Read the word and steer the basket. 60 seconds, ten rounds.",
  ],
  [
    "speak",
    "看圖開口說",
    "Look, record & say",
    "看圖片、聽示範，錄音朗讀。答對才可進入下一題。",
    "Look at the picture, listen, then record the word. Say it correctly to unlock the next question.",
  ],
  [
    "cloze",
    "食物句子填空",
    "Picture sentence blanks",
    "用圖片提示，在句子中填上食物詞彙。",
    "Use the picture to complete the sentence with a food word.",
  ],
  [
    "listen",
    "聽句子串字",
    "Listen & spell",
    "聽完整英語句子，串出缺少的食物詞彙。",
    "Listen to the sentence and spell the missing food word.",
  ],
];
export const healthyExercises = modes.map(
  ([format, zh, en, descriptionZh, descriptionEn], i) => ({
    id: `p5-bk5a-ch6-${format}`,
    sortOrder: 300 + i,
    profile: {
      zh,
      en,
      level: "P5",
      family: "vocabulary",
      kind: "healthy-eating",
      format,
      unit: "BK 5A · Ch.6",
      unitId: "healthy-eating",
      questionCount: 10,
      descriptionZh,
      descriptionEn,
    },
    questions: foods.map((f) => ({
      photo: f.photo,
      audioIndex: f.photo,
      hintLength: f.word.length,
      prompt:
        format === "catch"
          ? f.word
          : format === "speak"
            ? "Look at the picture and say the food word."
            : f.sentence,
      answerText: f.word,
      acceptedAnswers: f.acceptedAnswers,
      transcript: f.sentence.replace("_____", f.word),
      explanationZh: `${f.word}：${f.zh}。`,
      explanationEn: f.sentence.replace("_____", f.word),
      ...(format === "catch"
        ? { choices: [f.photo, (f.photo + 7) % 24, (f.photo + 13) % 24] }
        : {}),
    })),
  }),
);

export function healthySeedSql() {
  const quote = (v) =>
    "'" + JSON.stringify(v).replaceAll("'", "''") + "'::jsonb";
  return (
    "INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES\n" +
    healthyExercises
      .map(
        (e) =>
          `('${e.id}',${quote(e.profile)},${quote(e.questions)},${e.sortOrder})`,
      )
      .join(",\n") +
    "\nON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=true;\n"
  );
}
