import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { shouldExercises } from "../scripts/healthy-grammar-bank.mjs";
import {
  normalizeAdviceAnswer,
  adviceAnswerMatches,
} from "../app/should-answer.ts";
let checks = 0;
function check(value, label) {
  assert.ok(value, label);
  checks++;
  console.log("PASS " + label);
}
check(
  shouldExercises.length === 3 &&
    shouldExercises.every(
      (e) => e.profile.level === "P5" && e.questions.length === 10,
    ),
  "Three P5 grammar sets, ten questions each",
);
for (const set of shouldExercises) {
  check(
    new Set(set.questions.map((q) => q.scene)).size === 10,
    "Ten distinct scenes: " + set.profile.format,
  );
  check(
    set.questions.filter((q) => q.answerText.includes("shouldn't")).length ===
      5,
    "Balanced positive and negative advice: " + set.profile.format,
  );
  for (const q of set.questions) {
    check(
      adviceAnswerMatches(
        q.answerText.toUpperCase().replace("SHOULDN'T", "SHOULD NOT"),
        q.answerText,
        q.acceptedAnswers,
      ),
      "Capitalization / should not accepted: " +
        set.profile.format +
        " " +
        q.scene,
    );
    if (set.profile.format === "should-conversation") {
      check(
        q.acceptedAnswers.every((a) =>
          adviceAnswerMatches(a, q.answerText, q.acceptedAnswers),
        ),
        "Full and short conversation answers: " + q.scene,
      );
      check(
        q.conversation.at(-1).text.startsWith("Should I ") &&
          q.question.endsWith("?"),
        "Should I question in a real conversation: " + q.scene,
      );
    }
  }
}
check(
  normalizeAdviceAnswer("  No, YOU shouldn’t eat too quickly!  ") ===
    "no you shouldn't eat too quickly",
  "Curly apostrophe and punctuation normalization",
);
for (const bad of [
  "should eats",
  "should to eat",
  "should eating",
  "should ate",
  "should",
  "should not eat",
])
  check(
    !adviceAnswerMatches(bad, "should eat"),
    "Incorrect verb/polarity rejected: " + bad,
  );
check(
  !adviceAnswerMatches(
    "Yes, you should.",
    "You shouldn’t eat too many sweets.",
    ["No, you shouldn’t."],
  ),
  "Wrong short-answer polarity rejected",
);
const atlas = PNG.sync.read(
  await readFile(
    new URL("../public/healthy-grammar/scenes.png", import.meta.url),
  ),
);
check(
  atlas.width === 1536 && atlas.height === 1024,
  "4 × 3 scene atlas, 9:8 display cells",
);
for (let i = 1; i <= 10; i++) {
  const audio = await readFile(
    new URL(
      `../public/healthy-grammar/sentence-${String(i).padStart(2, "0")}.wav`,
      import.meta.url,
    ),
  );
  check(
    audio.toString("ascii", 0, 4) === "RIFF" &&
      audio.toString("ascii", 8, 12) === "WAVE" &&
      audio.length > 20000,
    "Playable conversation " + i,
  );
}
if (process.env.TEST_CREDENTIALS_FILE) {
  const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const credentials = JSON.parse(
    await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
  );
  async function api(body, token) {
    const r = await fetch(origin + "/api/system", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: r.status, data: await r.json() };
  }
  async function login(u) {
    const r = await api({
      action: "login",
      identity: u.id,
      classId: u.class,
      pin: u.pin,
    });
    assert.equal(r.status, 200);
    return r.data;
  }
  for (const classId of ["3B", "5Blue"]) {
    const u = credentials.find(
        (c) => c.class === classId && c.role === "student",
      ),
      data = await login(u),
      token = data.sessionToken;
    try {
      check(
        data.selfStudy.exercises.filter((e) => e.unitId === "healthy-grammar")
          .length === (classId === "3B" ? 0 : 3),
        classId + " correct new catalogue",
      );
      if (classId === "3B")
        for (const set of shouldExercises)
          check(
            (
              await api(
                {
                  action: "study_start",
                  exerciseId: set.id,
                  classId: "5A",
                  level: "P5",
                },
                token,
              )
            ).status === 403,
            "P3 denied " + set.id,
          );
    } finally {
      await api({ action: "logout" }, token);
    }
  }
  const student = await login(credentials.find((c) => c.id === "student-03")),
    teacher = await login(credentials.find((c) => c.id === "teacher-01"));
  try {
    for (const set of shouldExercises) {
      check(
        (await api({ action: "study_start", exerciseId: set.id })).status ===
          401,
        "Anonymous start denied",
      );
      check(
        (
          await api(
            { action: "study_start", exerciseId: set.id },
            teacher.sessionToken,
          )
        ).status === 403,
        "Teacher cannot earn grammar points",
      );
      const start = await api(
        { action: "study_start", exerciseId: set.id },
        student.sessionToken,
      );
      assert.equal(start.status, 200);
      const a = start.data.studyAttempt;
      check(
        a.questions.length === 10 &&
          new Set(a.questions.map((q) => q.scene)).size === 10,
        "HTTP shuffled ten scenes: " + set.profile.format,
      );
      check(
        a.questions.every(
          (q) =>
            ![
              "answerText",
              "acceptedAnswers",
              "explanationZh",
              "explanationEn",
            ].some((k) => k in q),
        ),
        "Answer keys hidden: " + set.profile.format,
      );
      const resumed = await api(
        { action: "study_start", exerciseId: set.id },
        student.sessionToken,
      );
      check(
        JSON.stringify(resumed.data.studyAttempt) === JSON.stringify(a),
        "HTTP resume stable: " + set.profile.format,
      );
      const answers = a.questions.map((q) => ({
        text: set.questions
          .find((bank) => bank.scene === q.scene)
          .answerText.replace("shouldn't", "should not"),
      }));
      const response = await api(
        { action: "study_submit", attemptId: a.id, answers },
        student.sessionToken,
      );
      check(
        response.status === 200 &&
          response.data.studyResult.correct === 10 &&
          response.data.studyResult.targetPoints === 2,
        "HTTP full marks: " + set.profile.format,
      );
      const replay = await api(
        { action: "study_submit", attemptId: a.id, answers },
        student.sessionToken,
      );
      check(
        JSON.stringify(replay.data.studyResult) ===
          JSON.stringify(response.data.studyResult),
        "HTTP retry idempotent: " + set.profile.format,
      );
      check(
        response.data.selfStudy.dailyPoints <= 10,
        "Shared daily cap respected",
      );
    }
  } finally {
    await api({ action: "logout" }, student.sessionToken);
    await api({ action: "logout" }, teacher.sessionToken);
  }
}
console.log(`${checks} should grammar checks passed`);
