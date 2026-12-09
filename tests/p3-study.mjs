import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { exercises } from "../scripts/english-tense-bank.mjs";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(origin).hostname),
  "Use the dedicated local test proxy",
);
assert.ok(
  process.env.TEST_CREDENTIALS_FILE,
  "Set a private TEST_CREDENTIALS_FILE",
);
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
const u = credentials.find((x) => x.id === "student-02"); // Original fictional 7A learner only.
let passed = 0;
const check = (v, message) => {
  assert.ok(v, message);
  passed++;
  console.log("PASS " + message);
};
async function call(body, token) {
  const r = await fetch(origin + "/api/system", {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  assert.equal(r.status, 200, JSON.stringify(data));
  return data;
}
const login = await call({
  action: "login",
  identity: u.id,
  classId: u.class,
  pin: u.pin,
});
const token = login.sessionToken;
let state = login;
const initialBalance = state.students[0].balance,
  initialDaily = state.selfStudy.dailyPoints;
const p3 = exercises.filter((e) => e.level === "P3");
async function attempt(exercise, count = 5, wrongTime = false) {
  const start = await call(
    { action: "study_start", exerciseId: exercise.id, level: "P5" },
    token,
  );
  const a = start.studyAttempt;
  const choices = a.questions.map((q, i) => {
    const correct = q.options.indexOf(
      exercise.questions[i].options[exercise.questions[i].answer],
    );
    const indicator = exercise.questions[i].indicator;
    return {
      option: i < count ? correct : (correct + 1) % 4,
      indicator: wrongTime
        ? q.parts.findIndex((p, n) => n !== indicator && p !== "_____")
        : indicator,
    };
  });
  const expected = Math.min(
    Math.max(
      0,
      (count === 5 && !wrongTime ? 2 : count >= 3 && !wrongTime ? 1 : 0) -
        start.selfStudy.exercises.find((e) => e.id === exercise.id).weekPoints,
    ),
    10 - start.selfStudy.dailyPoints,
  );
  const r = await call(
    {
      action: "study_submit",
      attemptId: a.id,
      answers: choices,
      level: "P5",
      dailyPoints: 0,
    },
    token,
  );
  assert.equal(r.studyResult.awardedPoints, expected);
  state = r;
  return r;
}
try {
  check(
    state.selfStudy.exercises.filter(
      (e) => e.level === "P3" && (!e.family || e.family === "tense"),
    ).length === 3 &&
      state.selfStudy.exercises.filter(
        (e) => e.level === "P5" && (!e.family || e.family === "tense"),
      ).length === 6,
    "Catalogue separates three P3 tense sets from the six existing P5 tense sets",
  );
  let r = await attempt(p3[0], 2);
  check(
    r.studyResult.correct === 2 &&
      r.studyResult.targetPoints === 0 &&
      r.studyResult.level === "P3",
    "P3 below 60% earns zero and ignores a forged P5 level",
  );
  r = await attempt(p3[0], 3);
  check(r.studyResult.targetPoints === 1, "P3 exactly 60% targets one point");
  r = await attempt(p3[0]);
  check(
    r.studyResult.correct === 5 && r.studyResult.targetPoints === 2,
    "P3 full marks targets two points and tops up only the improvement",
  );
  check(
    r.ledger
      .filter((e) => e.reason === p3[0].id)
      .every((e) => e.note.includes("P3 English")),
    "P3 ledger entries carry the correct year level",
  );
  r = await attempt(p3[1], 5, true);
  check(
    r.studyResult.correct === 0 && r.studyResult.awardedPoints === 0,
    "P3 requires both correct verb and correct circled time indicator",
  );
  for (const e of p3.slice(1)) {
    r = await attempt(e);
    assert.equal(r.studyResult.percent, 100);
    assert.equal(r.studyResult.level, "P3");
  }
  check(
    true,
    "Present continuous and simple past P3 sets both grade all five questions correctly",
  );
  check(
    state.selfStudy.recent
      .filter((a) => p3.some((e) => e.id === a.exerciseId))
      .every((a) => a.level === "P3"),
    "Recent practice clearly identifies P3 attempts",
  );
  for (const e of exercises.filter((e) => e.level === "P5")) await attempt(e);
  check(
    state.selfStudy.dailyPoints === 10 &&
      state.students[0].balance - initialBalance === 10 - initialDaily,
    "P3 and P5 share a single ten-point daily allowance",
  );
  r = await attempt(p3[2]);
  check(
    r.studyResult.percent === 100 && r.studyResult.awardedPoints === 0,
    "Switching back to P3 cannot bypass the combined daily cap",
  );
  check(
    r.studyResult.questions.every((q) => q.explanationZh && q.explanationEn),
    "P3 answers include Chinese and English explanations",
  );
  check(
    state.students[0].balance === state.ledger.reduce((n, e) => n + e.delta, 0),
    "Combined P3 and P5 rewards reconcile with the student ledger",
  );
  console.log(`${passed} P3 study checks passed`);
} finally {
  await call({ action: "logout" }, token);
}
