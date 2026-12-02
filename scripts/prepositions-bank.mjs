// One preposition exercise: choose on / from / to / of.
// English Camp (7th–8th May) is the model from…to item. The first "of May"
// after the starting date is optional in the source grammar note.

const OPTIONS = ["on", "from", "to", "of"];

export const prepositionItems = [
  {
    prompt: "When is Fun Day? It is _____ the twenty-first of November.",
    blanks: ["on"],
    calendar: { year: 2026, month: 11, day: 21, label: "Fun Day" },
    explanationEn:
      "Use on before a date: Fun Day is on the twenty-first of November.",
    explanationZh: "日期前面用 on：Fun Day is on the twenty-first of November.",
  },
  {
    prompt: "Fun Day is on the twenty-first _____ November.",
    blanks: ["of"],
    calendar: { year: 2026, month: 11, day: 21, label: "Fun Day" },
    explanationEn: "Use of before a month: the twenty-first of November.",
    explanationZh: "月份前面用 of：the twenty-first of November.",
  },
  {
    prompt: "It is _____ the twenty-first _____ November.",
    blanks: ["on", "of"],
    calendar: { year: 2026, month: 11, day: 21, label: "Fun Day" },
    explanationEn:
      "We say: It is on the twenty-first of November. on goes before the date, of goes before the month.",
    explanationZh:
      "正確說法是 It is on the twenty-first of November。日期前用 on，月份前用 of。",
  },
  {
    prompt: "Sports Day is _____ the 2nd of March.",
    blanks: ["on"],
    calendar: { year: 2026, month: 3, day: 2, label: "Sports Day" },
    explanationEn:
      "A single-day event uses on: Sports Day is on the 2nd of March.",
    explanationZh: "一天的活動用 on：Sports Day is on the 2nd of March.",
  },
  {
    prompt: "The school picnic is _____ the 17th of November.",
    blanks: ["on"],
    calendar: { year: 2026, month: 11, day: 17, label: "the school picnic" },
    explanationEn:
      "The school picnic is on the 17th of November. Use on before the date.",
    explanationZh: "學校野餐在 11 月 17 日，日期前用 on。",
  },
  {
    prompt: "The party is _____ the 18th of November.",
    blanks: ["on"],
    calendar: { year: 2026, month: 11, day: 18, label: "18th November" },
    explanationEn: "A single date also uses on: on the 18th of November.",
    explanationZh: "單一日期同樣用 on：on the 18th of November.",
  },
  {
    prompt:
      "When is English Camp? It is _____ the seventh of May _____ the eighth of May.",
    blanks: ["from", "to"],
    calendar: {
      year: 2026,
      month: 5,
      day: 7,
      endDay: 8,
      label: "English Camp",
    },
    explanationEn:
      "Use from and to for a date range. English Camp is from the seventh of May to the eighth of May. from the seventh (of May) is the starting date; to the eighth of May is the finishing date. The first “of May” is optional when the month is clear.",
    explanationZh:
      "一段日期用 from … to …。English Camp is from the seventh of May to the eighth of May。from the seventh (of May) 是開始日，to the eighth of May 是結束日。第一個 of May 在月份已清楚時可以省略。",
  },
  {
    prompt: "Exam Week is _____ the 25th _____ the 29th of January.",
    blanks: ["from", "to"],
    calendar: { year: 2026, month: 1, day: 25, endDay: 29, label: "Exam Week" },
    explanationEn:
      "Exam Week is from the 25th to the 29th of January. from is the start, to is the end.",
    explanationZh:
      "Exam Week is from the 25th to the 29th of January。from 是開始，to 是結束。",
  },
  {
    prompt: "The exam is _____ 9:00 a.m. _____ 10:00 a.m.",
    blanks: ["from", "to"],
    explanationEn:
      "Use from and to for a time range too: The exam is from 9:00 a.m. to 10:00 a.m.",
    explanationZh:
      "時間範圍同樣用 from … to …：The exam is from 9:00 a.m. to 10:00 a.m.",
  },
  {
    prompt: "English Week is from the 4th _____ the 8th of December.",
    blanks: ["to"],
    calendar: {
      year: 2026,
      month: 12,
      day: 4,
      endDay: 8,
      label: "English Week",
    },
    explanationEn:
      "English Week is from the 4th to the 8th of December. to marks the finishing date.",
    explanationZh:
      "English Week is from the 4th to the 8th of December。結束日用 to。",
  },
];

export const PREPOSITION_OPTIONS = OPTIONS;

function toQuestion(item, index) {
  const answerText = item.blanks.join(" ");
  return {
    parts: [],
    options: OPTIONS,
    photo: 0,
    audioIndex: 0,
    hintLength: answerText.length,
    numeral: "",
    blanks: item.blanks.length,
    calendar: item.calendar || null,
    prompt: item.prompt,
    answerText,
    acceptedAnswers: [answerText],
    transcript: "",
    explanationZh: item.explanationZh,
    explanationEn: item.explanationEn,
  };
}

export function prepositionExercises(level) {
  if (level !== "P3") return [];
  const sortOrder = level === "P3" ? 25 : 35;
  return [
    {
      id: `${level.toLowerCase()}-prepositions-choose`,
      zh: "選介詞 on / from / to / of",
      en: "Choose on / from / to / of",
      kind: "grammar",
      family: "grammar",
      format: "prepositions",
      level,
      unit: "Dates & Prepositions",
      unitId: "prepositions",
      descriptionZh:
        "讀句子，選出正確的介詞 on、from、to 或 of。有些題目有兩個空格。",
      descriptionEn:
        "Read the sentence and choose the correct preposition: on, from, to or of. Some questions have two blanks.",
      questions: prepositionItems.map(toQuestion),
      sortOrder,
    },
  ];
}

export const allPrepositionExercises = [
  ...prepositionExercises("P3"),
  ...prepositionExercises("P5"),
];
