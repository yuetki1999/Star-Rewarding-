import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { foods, healthyExercises } from "../scripts/healthy-eating-bank.mjs";
import { basketPosition, caughtFood, gameClock } from "../app/healthy-game.ts";
import { PNG } from "pngjs";
let checks = 0;
function check(value, label) {
  assert.ok(value, label);
  checks++;
  console.log("PASS " + label);
}
check(
  foods.length === 24 && new Set(foods.map((f) => f.word)).size === 24,
  "24 distinct food words",
);
check(
  healthyExercises.length === 4 &&
    healthyExercises.every(
      (e) =>
        e.profile.level === "P5" &&
        e.questions.length === 24 &&
        e.profile.questionCount === 10,
    ),
  "Four P5 banks sample ten per attempt",
);
for (const f of foods) {
  check(
    f.sentence.includes("_____") && f.word.length > 0,
    `Sentence for ${f.word}`,
  );
  for (const prefix of ["word", "sentence"]) {
    const audio = await readFile(
      new URL(
        `../public/healthy-eating/${prefix}-${String(f.photo + 1).padStart(2, "0")}.wav`,
        import.meta.url,
      ),
    );
    check(
      audio.toString("ascii", 0, 4) === "RIFF" &&
        audio.toString("ascii", 8, 12) === "WAVE" &&
        audio.length > 8000,
      `Playable ${prefix} recording ${f.photo + 1}`,
    );
  }
}
const atlas = PNG.sync.read(
  await readFile(
    new URL("../public/healthy-eating/foods.png", import.meta.url),
  ),
);
check(
  atlas.width * 2 === atlas.height * 3 &&
    atlas.width % 6 === 0 &&
    atlas.height % 4 === 0,
  "24 square atlas cells with a 6 × 4 grid",
);
check(
  basketPosition(50, 1, 40) > 50 && basketPosition(50, -1, 40) < 50,
  "Joystick moves in both directions",
);
check(
  basketPosition(88, 1, 80) === 88 && basketPosition(12, -1, 80) === 12,
  "Basket stays inside the sky",
);
check(
  caughtFood(16, [4, 8, 12]) === 4 &&
    caughtFood(50, [4, 8, 12]) === 8 &&
    caughtFood(84, [4, 8, 12]) === 12 &&
    caughtFood(33, [4, 8, 12]) === -1,
  "Collision selects a single lane, gaps miss",
);
check(
  gameClock(0).seconds === 60 &&
    gameClock(59999).seconds === 1 &&
    gameClock(60000).done,
  "Sixty-second timer boundary",
);
check(
  gameClock(5999).round === 0 &&
    gameClock(6000).round === 1 &&
    gameClock(59999).round === 9,
  "Ten fixed six-second rounds",
);
if (process.env.TEST_CREDENTIALS_FILE) {
  const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const creds = JSON.parse(
    await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
  );
  async function call(body, token) {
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
  for (const classId of ["3B", "5Blue"]) {
    const u = creds.find((c) => c.class === classId && c.role === "student");
    const login = await call({
      action: "login",
      identity: u.id,
      classId,
      pin: u.pin,
    });
    assert.equal(login.status, 200);
    const token = login.data.sessionToken;
    try {
      const list = login.data.selfStudy.exercises.filter(
        (e) => e.unitId === "healthy-eating",
      );
      check(
        list.length === (classId === "3B" ? 0 : 4),
        `${classId} sees the correct Healthy Eating catalogue`,
      );
      if (classId === "3B")
        for (const e of healthyExercises)
          check(
            (
              await call(
                {
                  action: "study_start",
                  exerciseId: e.id,
                  level: "P5",
                  classId: "5Blue",
                },
                token,
              )
            ).status === 403,
            "P3 rejected: " + e.id,
          );
    } finally {
      await call({ action: "logout" }, token);
    }
  }
  const u = creds.find((c) => c.id === "student-03");
  const login = await call({
    action: "login",
    identity: u.id,
    classId: u.class,
    pin: u.pin,
  });
  assert.equal(login.status, 200);
  const token = login.data.sessionToken;
  try {
    for (const mode of ["speak", "cloze", "listen"]) {
      const exerciseId = "p5-bk5a-ch6-" + mode;
      const start = await call({ action: "study_start", exerciseId }, token);
      assert.equal(start.status, 200);
      const a = start.data.studyAttempt;
      check(
        a.questions.length === 10 &&
          new Set(a.questions.map((q) => q.photo)).size === 10,
        "HTTP ten unique shuffled questions: " + mode,
      );
      check(
        a.questions.every(
          (q) =>
            ![
              "answerText",
              "acceptedAnswers",
              "transcript",
              "explanationZh",
            ].some((k) => k in q),
        ),
        "HTTP answer keys hidden: " + mode,
      );
      const resume = await call({ action: "study_start", exerciseId }, token);
      check(
        JSON.stringify(resume.data.studyAttempt.questions) ===
          JSON.stringify(a.questions),
        "HTTP same pending shuffle: " + mode,
      );
      if (mode === "speak") {
        check(
          (
            await call(
              {
                action: "study_speak",
                attemptId: a.id,
                index: 9,
                transcript: "milk",
              },
              token,
            )
          ).status === 409,
          "HTTP speech cannot skip",
        );
        for (let i = 0; i < 10; i++) {
          const wrong = await call(
            {
              action: "study_speak",
              attemptId: a.id,
              index: i,
              transcript: "wrong word",
            },
            token,
          );
          check(
            wrong.data.studySpeech.correct === false &&
              wrong.data.healthyState.spoken.length === i,
            "HTTP wrong word stays locked",
          );
          const correct = await call(
            {
              action: "study_speak",
              attemptId: a.id,
              index: i,
              transcript: foods[a.questions[i].photo].word,
            },
            token,
          );
          check(
            correct.data.studySpeech.correct &&
              correct.data.healthyState.spoken.length === i + 1,
            "HTTP correct word unlocks next",
          );
        }
      }
      const answers = a.questions.map((q) => ({ text: foods[q.photo].word }));
      const result = await call(
        { action: "study_submit", attemptId: a.id, answers },
        token,
      );
      check(
        result.status === 200 && result.data.studyResult.correct === 10,
        "HTTP submission: " + mode,
      );
      const replay = await call(
        { action: "study_submit", attemptId: a.id, answers },
        token,
      );
      check(
        JSON.stringify(replay.data.studyResult) ===
          JSON.stringify(result.data.studyResult),
        "HTTP idempotent result: " + mode,
      );
    }
  } finally {
    await call({ action: "logout" }, token);
  }
}
console.log(`${checks} Healthy Eating checks passed`);
