export const ORDINAL_WORDS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
  "seventeenth",
  "eighteenth",
  "nineteenth",
  "twentieth",
  "twenty-first",
  "twenty-second",
  "twenty-third",
  "twenty-fourth",
  "twenty-fifth",
  "twenty-sixth",
  "twenty-seventh",
  "twenty-eighth",
  "twenty-ninth",
  "thirtieth",
  "thirty-first",
];

export const ORDINAL_SHORT = [
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "6th",
  "7th",
  "8th",
  "9th",
  "10th",
  "11th",
  "12th",
  "13th",
  "14th",
  "15th",
  "16th",
  "17th",
  "18th",
  "19th",
  "20th",
  "21st",
  "22nd",
  "23rd",
  "24th",
  "25th",
  "26th",
  "27th",
  "28th",
  "29th",
  "30th",
  "31st",
];

const MONTHS = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const TRICKY = new Set([
  "first",
  "second",
  "third",
  "fifth",
  "eighth",
  "ninth",
  "twelfth",
  "twentieth",
  "twenty-second",
  "twenty-third",
  "twenty-fifth",
  "thirtieth",
  "thirty-first",
]);

export function acceptedOrdinal(word) {
  const lower = word.toLowerCase();
  const spaced = lower.replace(/-/g, " ");
  return [...new Set([lower, spaced])];
}

function item(day, month, extra = {}) {
  const word = ORDINAL_WORDS[day - 1];
  const short = ORDINAL_SHORT[day - 1];
  const monthName = MONTHS[month];
  return {
    day,
    month,
    year: 2026,
    numeral: short,
    answerText: word,
    acceptedAnswers: acceptedOrdinal(word),
    hintLength: word.length,
    calendarLabel: extra.calendarLabel || "",
    prompt: extra.prompt || "",
    transcript: extra.transcript || "",
    options: extra.options || [],
    explanationEn:
      extra.explanationEn ||
      `${short} is written ${word}. We say “on the ${word} of ${monthName}”.`,
    explanationZh:
      extra.explanationZh ||
      `${short} 的英文是 ${word}。日期要說 on the ${word} of ${monthName}。`,
    tricky: TRICKY.has(word),
  };
}

function choices(correct, distractors) {
  const unique = [correct, ...distractors.filter((w) => w !== correct)].slice(
    0,
    4,
  );
  return unique;
}

// Exercise 1: 10 match items, mainly tricky spellings plus 21st Fun Day.
export const ordinalMatchItems = [
  item(1, 5),
  item(2, 3),
  item(3, 4),
  item(5, 6),
  item(8, 6),
  item(9, 4),
  item(12, 8),
  item(20, 2),
  item(21, 11),
  item(31, 5),
];

// Exercise 2: calendar + choose. Covers remaining ordinals and school-event dates.
export const ordinalChooseItems = [
  item(4, 12, {
    calendarLabel: "English Week starts",
    prompt: "English Week starts on the _____ of December.",
    options: choices("fourth", ["fifth", "fourteenth", "first"]),
  }),
  item(26, 6, {
    prompt: "The party is on the _____ of June.",
    options: choices("twenty-sixth", [
      "twenty-fifth",
      "sixteenth",
      "thirtieth",
    ]),
  }),
  item(7, 5, {
    calendarLabel: "English Camp starts",
    prompt: "English Camp starts on the _____ of May.",
    options: choices("seventh", ["seventeenth", "eighth", "eleventh"]),
  }),
  item(10, 10, {
    prompt: "The concert is on the _____ of October.",
    options: choices("tenth", ["thirteenth", "twentieth", "third"]),
  }),
  item(11, 7, {
    calendarLabel: "Summer Camp ends",
    prompt: "Summer Camp ends on the _____ of July.",
    options: choices("eleventh", ["seventh", "twelfth", "eighth"]),
  }),
  item(13, 1, {
    prompt: "The outing is on the _____ of January.",
    options: choices("thirteenth", ["thirtieth", "third", "fourteenth"]),
  }),
  item(14, 2, {
    prompt: "The match is on the _____ of February.",
    options: choices("fourteenth", ["fourth", "fifteenth", "fortieth"]),
  }),
  item(15, 3, {
    prompt: "The show is on the _____ of March.",
    options: choices("fifteenth", ["fifth", "sixteenth", "fourteenth"]),
  }),
  item(16, 4, {
    prompt: "The visit is on the _____ of April.",
    options: choices("sixteenth", ["sixth", "seventeenth", "sixtieth"]),
  }),
  item(17, 11, {
    calendarLabel: "the school picnic",
    prompt: "The school picnic is on the _____ of November.",
    options: choices("seventeenth", ["seventh", "eighteenth", "twelfth"]),
  }),
];

// Exercise 3: calendar + spell. Focus on trickier mid/late-month spellings + Fun Day.
export const ordinalSpellItems = [
  item(18, 11, {
    calendarLabel: "18th November",
    prompt: "Look at the calendar. Spell the circled date in English.",
  }),
  item(29, 8, {
    prompt: "Look at the calendar. Spell the circled date in English.",
  }),
  item(21, 11, {
    calendarLabel: "Fun Day",
    prompt: "When is Fun Day? Spell the date in English.",
    explanationEn:
      "Fun Day is on the twenty-first of November. Remember the hyphen in twenty-first.",
    explanationZh: "Fun Day 在 11 月 21 日。twenty-first 中間要有連字號。",
  }),
  item(22, 11, {
    prompt: "Look at the calendar. Spell the circled date in English.",
    explanationEn:
      "22nd is twenty-second. Keep the hyphen, and remember second not twentytwo.",
    explanationZh:
      "22nd 寫成 twenty-second。請記緊連字號，以及 second 的拼法。",
  }),
  item(23, 10, {
    calendarLabel: "Test Week starts",
    prompt: "Test Week starts on this day. Spell the ordinal number.",
    explanationEn: "23rd is twenty-third. Keep the hyphen, and use third.",
    explanationZh: "23rd 寫成 twenty-third。請記緊連字號和 third。",
  }),
  item(24, 12, {
    prompt: "Look at the calendar. Spell the circled date in English.",
  }),
  item(25, 1, {
    calendarLabel: "Exam Week starts",
    prompt: "Exam Week starts on this day. Spell the ordinal number.",
    explanationEn: "25th is twenty-fifth. Use fifth, not fiveth.",
    explanationZh: "25th 寫成 twenty-fifth。是 fifth，不是 fiveth。",
  }),
  item(27, 9, {
    prompt: "Look at the calendar. Spell the circled date in English.",
  }),
  item(28, 2, {
    prompt: "Look at the calendar. Spell the circled date in English.",
  }),
  item(30, 9, {
    calendarLabel: "Parents' Day",
    prompt: "Parents' Day is on this day. Spell the ordinal number.",
    explanationEn: "30th is thirtieth. Change y in thirty to ie, then add th.",
    explanationZh: "30th 寫成 thirtieth。thirty 的 y 要改成 ie，再加 th。",
  }),
];

// Exercise 4: listen and choose the ordinal. Reinforces tricky spellings + Fun Day.
export const ordinalListenItems = [
  item(21, 11, {
    transcript: "When is Fun Day? It is on the twenty-first of November.",
    options: choices("twenty-first", [
      "twenty-second",
      "thirty-first",
      "twelfth",
    ]),
    explanationEn: "Fun Day is on the twenty-first of November.",
    explanationZh: "Fun Day 在 11 月 21 日，要聽 twenty-first。",
  }),
  item(6, 3, {
    transcript: "The class party is on the sixth of March.",
    options: choices("sixth", ["sixteenth", "sixtieth", "seventh"]),
  }),
  item(31, 5, {
    transcript: "Open Day is on the thirty-first of May.",
    options: choices("thirty-first", [
      "thirtieth",
      "twenty-first",
      "thirteenth",
    ]),
  }),
  item(8, 6, {
    transcript: "The concert is on the eighth of June.",
    options: choices("eighth", ["eighths", "fifth", "eighteenth"]),
    explanationEn: "8th is eighth. There is only one t, and it ends with -hth.",
    explanationZh: "8th 寫成 eighth。只有一個 t，字尾是 -hth。",
  }),
  item(9, 4, {
    transcript: "The visit is on the ninth of April.",
    options: choices("ninth", ["nineth", "nineteenth", "fifth"]),
    explanationEn: "9th is ninth. Drop the e in nine, then add th.",
    explanationZh: "9th 寫成 ninth。nine 要去掉 e，再加 th。",
  }),
  item(12, 8, {
    transcript: "My birthday is on the twelfth of August.",
    options: choices("twelfth", ["twelveth", "twentieth", "fifth"]),
    explanationEn: "12th is twelfth. Change ve in twelve to f, then add th.",
    explanationZh: "12th 寫成 twelfth。twelve 的 ve 要改成 f，再加 th。",
  }),
  item(20, 2, {
    transcript: "The show is on the twentieth of February.",
    options: choices("twentieth", ["twelfth", "thirtieth", "twenty-first"]),
    explanationEn: "20th is twentieth. Change y in twenty to ie, then add th.",
    explanationZh: "20th 寫成 twentieth。twenty 的 y 要改成 ie，再加 th。",
  }),
  item(19, 10, {
    transcript: "The outing is on the nineteenth of October.",
    options: choices("nineteenth", ["ninth", "ninetieth", "eighteenth"]),
  }),
  item(25, 1, {
    transcript: "The exam starts on the twenty-fifth of January.",
    options: choices("twenty-fifth", [
      "twenty-first",
      "twenty-fourth",
      "fifth",
    ]),
  }),
  item(30, 9, {
    transcript: "Parents' Day is on the thirtieth of September.",
    options: choices("thirtieth", ["thirty-first", "thirteenth", "twentieth"]),
  }),
];

const formats = [
  [
    "match",
    "數字配對",
    "Match the numbers",
    "把阿拉伯序數（1st、21st）配對正確的英文（first、twenty-first）。",
    "Match each Arabic number (1st, 21st) to the English word (first, twenty-first).",
    ordinalMatchItems,
  ],
  [
    "calendar-choose",
    "看日曆選詞",
    "Read the calendar and choose",
    "看日曆，選出正確的英文序數詞。",
    "Read the calendar and choose the correct ordinal number in English.",
    ordinalChooseItems,
  ],
  [
    "calendar-spell",
    "看日曆串字",
    "Read the calendar and spell",
    "看日曆，拼出正確的英文序數詞，例如 twenty-first。",
    "Read the calendar and spell the ordinal number, for example twenty-first.",
    ordinalSpellItems,
  ],
  [
    "listen-choose",
    "聽句子選詞",
    "Listen and choose",
    "聽句子，選出正確的英文序數詞。可重播或慢速播放。",
    "Listen to the sentence and choose the correct ordinal number in English. Replay or slow it down.",
    ordinalListenItems,
  ],
];

function toQuestion(entry, format, audioIndex) {
  return {
    parts: [],
    options: entry.options || [],
    photo: 0,
    audioIndex: format === "listen-choose" ? audioIndex : 0,
    hintLength: entry.hintLength,
    numeral: entry.numeral,
    calendar: {
      year: entry.year,
      month: entry.month,
      day: entry.day,
      label: entry.calendarLabel || "",
    },
    prompt: entry.prompt || "",
    answerText: entry.answerText,
    acceptedAnswers: entry.acceptedAnswers,
    transcript: entry.transcript || "",
    explanationZh: entry.explanationZh,
    explanationEn: entry.explanationEn,
  };
}

export function ordinalExercises(level) {
  if (level !== "P3") return [];
  const start = level === "P3" ? 21 : 31;
  return formats.map(
    ([format, zh, en, descriptionZh, descriptionEn, items], i) => ({
      id: `${level.toLowerCase()}-ordinals-${format}`,
      zh,
      en,
      kind: "vocabulary",
      family: "vocabulary",
      format,
      level,
      unit: "Ordinal Numbers",
      unitId: "ordinal-numbers",
      descriptionZh,
      descriptionEn,
      questions: items.map((entry, n) => toQuestion(entry, format, n)),
      sortOrder: start + i,
    }),
  );
}

export const allOrdinalExercises = [
  ...ordinalExercises("P3"),
  ...ordinalExercises("P5"),
];

export const ordinalListenSentences = ordinalListenItems.map(
  (item) => item.transcript,
);
