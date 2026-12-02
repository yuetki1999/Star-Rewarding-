import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { grammarExercises } from "../scripts/bk5a-grammar-bank.mjs";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
function check(value, label) {
  assert.ok(value, label);
  console.log("PASS " + label);
  passed++;
}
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
async function login(id) {
  const c = credentials.find((c) => c.id === id);
  const r = await api({
    action: "login",
    identity: id,
    classId: c.class,
    pin: c.pin,
  });
  assert.equal(r.status, 200);
  return r.data;
}
const student = await login("student-02"),
  teacher = await login("teacher-01"),
  younger = await login(
    credentials.find((c) => c.class === "3B" && c.role === "student").id,
  ),
  older = await login(
    credentials.find((c) => c.class === "5Blue" && c.role === "student").id,
  );
const token = student.sessionToken;
try {
  check(
    older.selfStudy.exercises.filter((e) => e.family === "grammar" && e.format !== "prepositions" && e.unitId !== "prepositions").length ===
      2 && younger.selfStudy.exercises.every((e) => e.family !== "grammar" || e.unitId === "prepositions"),
    "Only P5 receives the two grammar sets",
  );
  check(
    student.selfStudy.exercises
      .filter((e) => e.family === "grammar" && e.format !== "prepositions" && e.unitId !== "prepositions")
      .every((e) => e.questionCount === 10),
    "Each set has ten questions",
  );
  let balance = student.students[0].balance,
    earned = student.selfStudy.dailyPoints;
  for (const set of grammarExercises) {
    check(
      (
        await api(
          { action: "study_start", exerciseId: set.id },
          younger.sessionToken,
        )
      ).status === 403,
      "P3 forged " + set.format + " access rejected",
    );
    check(
      (
        await api(
          { action: "study_start", exerciseId: set.id },
          teacher.sessionToken,
        )
      ).status === 403,
      "Teacher " + set.format + " points rejected",
    );
    check(
      (await api({ action: "study_start", exerciseId: set.id })).status === 401,
      "Unauthenticated " + set.format + " access rejected",
    );
    let r = await api({ action: "study_start", exerciseId: set.id }, token);
    assert.equal(r.status, 200);
    const a = r.data.studyAttempt;
    check(
      a.family === "grammar" &&
        a.questions.length === 10 &&
        a.questions.every(
          (q) =>
            !("answerText" in q) &&
            !("acceptedAnswers" in q) &&
            !("explanationEn" in q),
        ),
      "Hidden " + set.format + " answers are never sent before submission",
    );
    const resumed = await api(
      { action: "study_start", exerciseId: set.id },
      token,
    );
    check(
      resumed.data.studyAttempt.id === a.id &&
        JSON.stringify(resumed.data.studyAttempt.questions) ===
          JSON.stringify(a.questions),
      set.format + " resume preserves questions and recipe order",
    );
    const answers = a.questions.map((q) => {
      const reference = set.questions.find(
        (x) => x.prompt === q.prompt && x.recipeTitle === q.recipeTitle,
      );
      return { text: "  " + reference.answerText.toUpperCase() + "  " };
    });
    if (set.format === "sequence") {
      a.questions.forEach((q, i) => {
        if (q.step > 1 && q.step < 5)
          answers[i] = { text: ["Then", "Next", "After that"][i % 3] };
      });
    }
    check(
      (
        await api(
          {
            action: "study_submit",
            attemptId: a.id,
            answers: answers.slice(1),
          },
          token,
        )
      ).status === 400,
      set.format + " incomplete submission rejected",
    );
    check(
      (
        await api(
          {
            action: "study_submit",
            attemptId: a.id,
            answers: answers.map(() => ({ text: 42 })),
          },
          token,
        )
      ).status === 400,
      set.format + " malformed answers rejected",
    );
    r = await api({ action: "study_submit", attemptId: a.id, answers }, token);
    assert.equal(r.status, 200);
    const result = r.data.studyResult;
    check(
      result.correct === 10 && result.total === 10 && result.targetPoints === 2,
      set.format +
        " full marks, case normalization and accepted sequence alternatives",
    );
    check(
      result.questions.every(
        (q) => q.answerText && q.explanationZh && q.explanationEn,
      ),
      set.format + " submitted feedback includes bilingual explanations",
    );
    const award = result.awardedPoints;
    check(
      award >= 0 && award <= Math.min(2, 10 - earned),
      set.format + " obeys existing shared cap",
    );
    earned += award;
    balance += award;
    check(
      r.data.students[0].balance === balance,
      set.format + " ledger award matches balance",
    );
    const replay = await api(
      { action: "study_submit", attemptId: a.id, answers },
      token,
    );
    check(
      replay.status === 200 && replay.data.students[0].balance === balance,
      set.format + " response retry cannot duplicate points",
    );
    check(
      (
        await api(
          {
            action: "study_submit",
            attemptId: a.id,
            answers: answers.map(() => ({ text: "different" })),
          },
          token,
        )
      ).status === 409,
      set.format + " changed retry rejected",
    );
  }
} finally {
  await Promise.allSettled(
    [student, teacher, younger, older].map((s) =>
      api({ action: "logout" }, s.sessionToken),
    ),
  );
}
console.log(`${passed} BK5A grammar API checks passed.`);
