// Private seed/reference data. Never import this bank into the browser app.
const scenes = [
  [
    "He",
    "drink",
    "some water",
    true,
    "Ben",
    "I feel thirsty after playing.",
    "drink some water",
    "飲水",
    "drink water",
  ],
  [
    "We",
    "eat",
    "too many sweets",
    false,
    "Lily",
    "There are lots of sweets on the table. I want to eat them all.",
    "eat too many sweets",
    "吃太多糖果",
    "eat too many sweets",
  ],
  [
    "She",
    "eat",
    "more vegetables",
    true,
    "Mia",
    "I want to make my lunch more balanced.",
    "eat more vegetables",
    "吃蔬菜",
    "eat vegetables",
  ],
  [
    "Tom",
    "drink",
    "too much cola",
    false,
    "Tom",
    "I have already had several glasses of cola.",
    "drink too much cola",
    "喝太多汽水",
    "drink too much cola",
  ],
  [
    "We",
    "wash",
    "our hands before eating",
    true,
    "Aisha",
    "My hands are dirty and lunch is ready.",
    "wash my hands before eating",
    "飯前洗手",
    "wash hands before eating",
  ],
  [
    "You",
    "eat",
    "too much fried food",
    false,
    "Max",
    "My plate is full of fried chicken, chips and onion rings.",
    "eat too much fried food",
    "吃太多油炸食物",
    "eat too much fried food",
  ],
  [
    "Lily",
    "eat",
    "breakfast before school",
    true,
    "Sam",
    "It is morning and I have not eaten anything yet.",
    "eat breakfast before school",
    "吃早餐",
    "eat breakfast",
  ],
  [
    "We",
    "add",
    "too much salt to our soup",
    false,
    "Anna",
    "My soup is already salty.",
    "add too much salt to my soup",
    "加太多鹽",
    "add too much salt",
  ],
  [
    "They",
    "choose",
    "fresh fruit for a snack",
    true,
    "Jay",
    "I am choosing a snack for break time.",
    "choose fresh fruit for a snack",
    "選擇新鮮水果",
    "choose fresh fruit",
  ],
  [
    "He",
    "eat",
    "too quickly",
    false,
    "Zoe",
    "I am rushing through my lunch with big mouthfuls.",
    "eat too quickly",
    "吃得太快",
    "eat too quickly",
  ],
].map(
  (
    [
      subject,
      verb,
      rest,
      positive,
      speaker,
      context,
      questionPhrase,
      zh,
      description,
    ],
    scene,
  ) => ({
    subject,
    verb,
    rest,
    positive,
    speaker,
    context,
    questionPhrase,
    zh,
    description,
    scene,
  }),
);

export const shouldExercises = [
  [
    "choice",
    "看圖選 should / shouldn’t",
    "Choose should / shouldn’t",
    "看圖片，選擇 should 或 shouldn’t，完成健康飲食建議。",
    "Look at each picture and choose should or shouldn’t to complete the advice.",
  ],
  [
    "verbs",
    "看圖填寫建議及動詞",
    "Should / shouldn’t + verb",
    "看圖，輸入 should 或 shouldn’t，加上括號內動詞的原形。",
    "Look at the picture. Type should or shouldn’t and the base form of the verb in brackets.",
  ],
  [
    "conversation",
    "對話小夥伴：Should I…?",
    "Advice conversations: Should I…?",
    "閱讀對話，用文字或錄音回答 Should I…?；可用完整建議或正確的簡短回答。",
    "Read the conversation and type or record your answer to Should I…? Give full advice or a suitable short answer.",
  ],
].map(([format, zh, en, descriptionZh, descriptionEn], mode) => ({
  id: `p5-bk5a-ch6-should-${format}`,
  sortOrder: 310 + mode,
  profile: {
    zh,
    en,
    level: "P5",
    family: "grammar",
    kind: "healthy-advice",
    format: `should-${format}`,
    unitId: "healthy-grammar",
    unit: "BK 5A · Ch.6",
    descriptionZh,
    descriptionEn,
  },
  questions: scenes.map((s) => {
    const modal = s.positive ? "should" : "shouldn't";
    const replyPhrase = s.questionPhrase.replace(/\bmy\b/g, "your");
    const answer =
      format === "choice"
        ? modal
        : format === "verbs"
          ? `${modal} ${s.verb}`
          : `You ${modal} ${replyPhrase}.`;
    const intro = s.positive ? "Yes" : "No";
    return {
      scene: s.scene,
      visual: s.description,
      verb: s.verb,
      prompt:
        format === "choice"
          ? `${s.subject} _____ ${s.verb} ${s.rest}.`
          : format === "verbs"
            ? `${s.subject} _____ ${s.rest}.`
            : "How would you answer your friend?",
      ...(format === "choice" ? { options: ["should", "shouldn't"] } : {}),
      ...(format === "conversation"
        ? {
            conversation: [
              { speaker: s.speaker, text: s.context },
              {
                speaker: "Friend",
                text: "Let’s think about a healthy choice.",
              },
              { speaker: s.speaker, text: `Should I ${s.questionPhrase}?` },
            ],
            question: `Should I ${s.questionPhrase}?`,
            audioIndex: s.scene,
          }
        : {}),
      answerText: answer,
      acceptedAnswers:
        format === "conversation"
          ? [
              `${intro}, ${answer.charAt(0).toLowerCase() + answer.slice(1)}`,
              `${intro}, you ${modal}.`,
            ]
          : [],
      explanationZh: `${s.zh}：${s.positive ? "這是可以提出的好建議，用 should。" : "這個習慣應避免，用 shouldn’t。"}should / shouldn’t 後面用動詞原形 ${s.verb}，不加 -s、-ing 或 to。`,
      explanationEn: `${s.positive ? "Use should for this positive advice." : "Use shouldn’t to advise against this habit."} Use the base verb ${s.verb} after should or shouldn’t.`,
    };
  }),
}));

export function shouldSeedSql() {
  const quote = (v) =>
    "'" + JSON.stringify(v).replaceAll("'", "''") + "'::jsonb";
  return (
    "INSERT INTO public.spark_study_exercises(id,profile,questions,sort_order) VALUES\n" +
    shouldExercises
      .map(
        (e) =>
          `('${e.id}',${quote(e.profile)},${quote(e.questions)},${e.sortOrder})`,
      )
      .join(",\n") +
    "\nON CONFLICT(id) DO UPDATE SET profile=excluded.profile,questions=excluded.questions,sort_order=excluded.sort_order,active=true;\n"
  );
}
