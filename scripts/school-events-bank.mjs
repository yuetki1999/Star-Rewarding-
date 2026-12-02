const meaning = [
  ["Sports Day", "運動會", "2nd Mar"],
  ["Open Day", "開放日", "31st May"],
  ["the school picnic", "學校野餐", "17th Nov"],
  ["Parents' Day", "家長日", "30th Sept"],
  ["Exam Week", "考試週", "25th–29th Jan"],
  ["Test Week", "測驗週", "23rd–27th Oct"],
  ["English Week", "英語週", "4th–8th Dec"],
  ["Summer Camp", "夏令營", "9th–11th Jul"],
];

export const schoolEvents = [
  {
    answerText: "Sports Day",
    acceptedAnswers: ["sports day"],
    meaning: meaning[0][1],
    date: "2nd Mar",
    hintLength: 10,
    prompt: "_____ is on the 2nd of March. We run on the school track.",
    transcript:
      "Sports Day is on the second of March. Children run on the school track.",
    clue: "Children run on the red track. This event is on 2nd March.",
    explanationEn:
      "Sports Day is on the 2nd of March. Children run on the school track.",
    explanationZh: "Sports Day（運動會）在 3 月 2 日。同學在跑道上賽跑。",
  },
  {
    answerText: "Open Day",
    acceptedAnswers: ["open day"],
    meaning: meaning[1][1],
    date: "31st May",
    hintLength: 8,
    prompt: "Families visit the school on _____. It is on the 31st of May.",
    transcript:
      "Open Day is on the thirty-first of May. Families are welcome at the school gate.",
    clue: "The school gate has a green welcome banner. This event is on 31st May.",
    explanationEn:
      "Open Day is on the 31st of May. Families are welcome at the school gate.",
    explanationZh: "Open Day（開放日）在 5 月 31 日。家人會到校參觀。",
  },
  {
    answerText: "the school picnic",
    acceptedAnswers: ["the school picnic", "school picnic"],
    meaning: meaning[2][1],
    date: "17th Nov",
    hintLength: 17,
    prompt:
      "We have lunch on the grass at _____. It is on the 17th of November.",
    transcript:
      "The school picnic is on the seventeenth of November. We sit on the grass and have lunch.",
    clue: "We sit under a tree and have lunch. This event is on 17th November.",
    explanationEn:
      "The school picnic is on the 17th of November. We sit on the grass and have lunch.",
    explanationZh:
      "the school picnic（學校野餐）在 11 月 17 日。同學在草地野餐。",
  },
  {
    answerText: "Parents' Day",
    acceptedAnswers: ["parents' day", "parents day", "parents’ day"],
    meaning: meaning[3][1],
    date: "30th Sept",
    hintLength: 12,
    prompt:
      "Mum and Dad talk with the teacher on _____. It is on the 30th of September.",
    transcript:
      "Parents' Day is on the thirtieth of September. Parents come to talk with the teacher.",
    clue: "Parents come to school to talk with the teacher. This event is on 30th September.",
    explanationEn:
      "Parents' Day is on the 30th of September. Remember the apostrophe in Parents' Day.",
    explanationZh:
      "Parents' Day（家長日）在 9 月 30 日。請記緊 Parents 後面有撇號。",
  },
  {
    answerText: "Exam Week",
    acceptedAnswers: ["exam week"],
    meaning: meaning[4][1],
    date: "25th–29th Jan",
    hintLength: 9,
    prompt:
      "We have an exam from 9:00 a.m. to 10:00 a.m. in _____. It is from the 25th to the 29th of January.",
    transcript:
      "Exam Week is from the twenty-fifth to the twenty-ninth of January. The exam is from nine a.m. to ten a.m.",
    clue: "Pupils write quietly in a classroom. This week is from 25th to 29th January. The exam is from 9:00 a.m. to 10:00 a.m.",
    explanationEn:
      "Exam Week is from the 25th to the 29th of January. The exam is from 9:00 a.m. to 10:00 a.m.",
    explanationZh:
      "Exam Week（考試週）由 1 月 25 日至 29 日。考試時間是上午 9 時至 10 時。",
  },
  {
    answerText: "Test Week",
    acceptedAnswers: ["test week"],
    meaning: meaning[5][1],
    date: "23rd–27th Oct",
    hintLength: 9,
    prompt:
      "The test is from 10:00 a.m. to 11:00 a.m. in _____. It is from the 23rd to the 27th of October.",
    transcript:
      "Test Week is from the twenty-third to the twenty-seventh of October. The test is from ten a.m. to eleven a.m.",
    clue: "A pupil is writing a test at a desk. This week is from 23rd to 27th October. The test is from 10:00 a.m. to 11:00 a.m.",
    explanationEn:
      "Test Week is from the 23rd to the 27th of October. The test is from 10:00 a.m. to 11:00 a.m.",
    explanationZh:
      "Test Week（測驗週）由 10 月 23 日至 27 日。測驗時間是上午 10 時至 11 時。",
  },
  {
    answerText: "English Week",
    acceptedAnswers: ["english week"],
    meaning: meaning[6][1],
    date: "4th–8th Dec",
    hintLength: 12,
    prompt:
      "We read and speak a lot of English in _____. It is from the 4th to the 8th of December.",
    transcript:
      "English Week is from the fourth to the eighth of December. We love English!",
    clue: "A teacher points to a purple poster that says “We love English”. This week is from 4th to 8th December.",
    explanationEn:
      "English Week is from the 4th to the 8th of December. We love English!",
    explanationZh: "English Week（英語週）由 12 月 4 日至 8 日。",
  },
  {
    answerText: "Summer Camp",
    acceptedAnswers: ["summer camp"],
    meaning: meaning[7][1],
    date: "9th–11th Jul",
    hintLength: 11,
    prompt:
      "We sit in a circle and sing songs at _____. It is from the 9th to the 11th of July.",
    transcript:
      "Summer Camp is from the ninth to the eleventh of July. We sit in a circle and sing songs.",
    clue: "A teacher plays the guitar and children sit in a circle. This event is from 9th to 11th July.",
    explanationEn:
      "Summer Camp is from the 9th to the 11th of July. We sit in a circle and sing songs.",
    explanationZh: "Summer Camp（夏令營）由 7 月 9 日至 11 日。",
  },
];

const formats = [
  [
    "match",
    "圖片配對",
    "Match the picture",
    "看相片，配對正確的校園活動名稱。每個名稱只用一次。",
    "Match each picture to the correct school event. Use each name once.",
  ],
  [
    "spell",
    "看圖串字",
    "Look and spell",
    "看相片，拼出正確的校園活動名稱。",
    "Look at each picture and spell the school event.",
  ],
  [
    "cloze",
    "圖片提示填空",
    "Picture-aided blanks",
    "看相片、讀句子，再填入合適的校園活動名稱。",
    "Use the picture and sentence to fill in the school event.",
  ],
  [
    "listen-choose",
    "聽句子選詞",
    "Listen and choose",
    "聽句子，選出聽到的校園活動名稱。可重播或慢速播放。",
    "Listen to the sentence and choose the school event. Replay or slow it down.",
  ],
  [
    "clues",
    "讀提示串字",
    "Read the clues and spell",
    "讀提示，拼出正確的校園活動名稱。",
    "Read the clue and spell the school event.",
  ],
];

function questionsFor(format) {
  return schoolEvents.map((event, photo) => ({
    parts: [],
    options: [],
    photo,
    audioIndex: photo,
    hintLength: event.hintLength,
    numeral: "",
    prompt:
      format === "cloze" ? event.prompt : format === "clues" ? event.clue : "",
    answerText: event.answerText,
    acceptedAnswers: event.acceptedAnswers,
    transcript: event.transcript,
    explanationZh: event.explanationZh,
    explanationEn: event.explanationEn,
  }));
}

const p3Start = 16;
const p5Start = 26;

export function schoolEventExercises(level) {
  if (level !== "P3") return [];
  const start = level === "P3" ? p3Start : p5Start;
  return formats.map(([format, zh, en, descriptionZh, descriptionEn], i) => ({
    id: `${level.toLowerCase()}-school-events-${format}`,
    zh,
    en,
    kind: "vocabulary",
    family: "vocabulary",
    format,
    level,
    unit: "School Events",
    unitId: "school-events",
    descriptionZh,
    descriptionEn,
    questions: questionsFor(format),
    sortOrder: start + i,
  }));
}

export const allSchoolEventExercises = [
  ...schoolEventExercises("P3"),
  ...schoolEventExercises("P5"),
];
