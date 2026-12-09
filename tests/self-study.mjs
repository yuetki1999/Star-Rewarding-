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
let passed = 0;
const check = (value, message) => {
  assert.ok(value, message);
  console.log("PASS " + message);
  passed++;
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
  return { status: r.status, data: await r.json() };
}
async function login(id) {
  const u = credentials.find((c) => c.id === id);
  const r = await call({
    action: "login",
    identity: id,
    classId: u.class,
    pin: u.pin,
  });
  assert.equal(r.status, 200);
  return r;
}
// Only the original fictional 7A students receive practice records in this test.
const learner = await login("student-03"),
  other = await login("student-02"),
  admin = await login("teacher-01");
const token = learner.data.sessionToken,
  otherToken = other.data.sessionToken,
  adminToken = admin.data.sessionToken;
const initialBalance = learner.data.students[0].balance,
  initialPoints = learner.data.selfStudy.dailyPoints;
const otherBalance = other.data.students[0].balance;
const sessions = [token, otherToken, adminToken];
const start = async (id) => {
  const r = await call(
    { action: "study_start", exerciseId: id, studentId: "student-02" },
    token,
  );
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
};
const answers = (a, count = 5, wrongTime = false) => {
  const bank = exercises.find((e) => e.id === a.exerciseId);
  return a.questions.map((q, i) => {
    const correctOption = q.options.indexOf(
      bank.questions[i].options[bank.questions[i].answer],
    );
    let indicator = bank.questions[i].indicator;
    if (wrongTime)
      indicator = q.parts.findIndex(
        (part, n) => n !== indicator && part !== "_____",
      );
    return {
      option: i < count ? correctOption : (correctOption + 1) % 4,
      indicator,
    };
  });
};
const submit = (a, choices = answers(a), extra = {}) =>
  call(
    { action: "study_submit", attemptId: a.id, answers: choices, ...extra },
    token,
  );
try {
  check(
    exercises.length === 9 &&
      exercises.filter((e) => e.level === "P3").length === 3 &&
      exercises.filter((e) => e.level === "P5").length === 6 &&
      exercises.every(
        (e) =>
          e.questions.length === 5 &&
          e.questions.every(
            (q) =>
              q.options.length === 4 &&
              new Set(q.options).size === 4 &&
              q.parts.filter((p) => p === "_____").length === 1 &&
              q.parts[q.indicator] !== "_____" &&
              q.options[q.answer],
          ),
      ),
    "All nine P3 and P5 tense sets have five valid verb-and-time questions",
  );
  let r = await call({ action: "study_start", exerciseId: exercises[0].id });
  check(r.status === 401, "Anonymous users cannot earn practice points");
  r = await call(
    { action: "study_start", exerciseId: exercises[0].id },
    adminToken,
  );
  check(r.status === 403, "Teachers cannot earn student practice points");
  r = await call({ action: "study_start", exerciseId: "missing" }, token);
  check(r.status === 404, "Unknown exercises are rejected");
  check(
    learner.data.selfStudy.exercises.length === 36 &&
      !JSON.stringify(learner.data.selfStudy).includes("explanationEn"),
    "Directory includes metadata without answer keys",
  );
  check(
    learner.data.selfStudy.day ===
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Hong_Kong",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    "Daily allowance uses the Hong Kong calendar date",
  );
  check(
    new Date(learner.data.selfStudy.nextResetAt).getUTCHours() === 16,
    "Next reset is Hong Kong midnight",
  );
  let a = (await start(exercises[0].id)).studyAttempt;
  check(
    a.questions.every(
      (q) => !("answer" in q) && !("indicator" in q) && !("explanationEn" in q),
    ),
    "Starting a practice does not reveal answers or explanations",
  );
  const resumed = (await start(exercises[0].id)).studyAttempt;
  check(
    resumed.id === a.id,
    "Restarting an unfinished exercise resumes the same server attempt",
  );
  r = await call(
    { action: "study_submit", attemptId: a.id, answers: answers(a) },
    otherToken,
  );
  check(r.status === 404, "Students cannot submit another student attempt");
  for (const invalid of [
    null,
    [],
    answers(a).map((x) => ({ option: x.option })),
    answers(a).map((x) => ({ ...x, option: "1" })),
    answers(a).map((x) => ({ ...x, indicator: 99 })),
  ]) {
    r = await submit(a, invalid);
    assert.equal(r.status, 400);
  }
  check(true, "Incomplete, forged and out-of-range answers are rejected");
  r = await submit(a, answers(a, 2), {
    score: 100,
    awardedPoints: 100,
    studentId: "student-02",
  });
  check(
    r.status === 200 &&
      r.data.studyResult.correct === 2 &&
      r.data.studyResult.targetPoints === 0 &&
      r.data.studyResult.awardedPoints === 0,
    "Below 60% earns zero, ignoring client-supplied scores and student IDs",
  );
  a = (await start(exercises[0].id)).studyAttempt;
  const passAnswers = answers(a, 3);
  const duplicate = await Promise.all([
    submit(a, passAnswers),
    submit(a, passAnswers),
  ]);
  check(
    duplicate.every(
      (x) =>
        x.status === 200 &&
        x.data.studyResult.correct === 3 &&
        x.data.studyResult.targetPoints === 1,
    ) &&
      duplicate[0].data.students[0].balance ===
        duplicate[1].data.students[0].balance,
    "Exactly 60% earns one target point; simultaneous retries award once",
  );
  r = await submit(a, answers(a));
  check(
    r.status === 409,
    "Changing answers on an already submitted attempt is rejected",
  );
  a = (await start(exercises[0].id)).studyAttempt;
  r = await submit(a, answers(a, 4));
  check(
    r.status === 200 &&
      r.data.studyResult.targetPoints === 1 &&
      r.data.studyResult.awardedPoints === 0,
    "80% remains one point; same-level retries cannot farm rewards",
  );
  a = (await start(exercises[0].id)).studyAttempt;
  const prior = r.data.selfStudy.exercises.find(
    (e) => e.id === exercises[0].id,
  ).todayPoints;
  const remaining = 10 - r.data.selfStudy.dailyPoints;
  r = await submit(a);
  check(
    r.status === 200 &&
      r.data.studyResult.correct === 5 &&
      r.data.studyResult.targetPoints === 2 &&
      r.data.studyResult.awardedPoints ===
        Math.min(Math.max(0, 2 - prior), remaining),
    "All correct targets two points and pays only the improvement difference",
  );
  check(
    r.data.studyResult.questions.every(
      (q) =>
        Number.isInteger(q.answer) &&
        Number.isInteger(q.indicator) &&
        q.explanationZh &&
        q.explanationEn,
    ),
    "Submission returns verb, circled time indicator and bilingual explanations",
  );
  a = (await start(exercises[1].id)).studyAttempt;
  r = await submit(a, answers(a, 5, true));
  check(
    r.data.studyResult.correct === 0 && r.data.studyResult.awardedPoints === 0,
    "Correct verbs without correct time indicators do not count as correct questions",
  );
  const remainingSets = await Promise.all(
    exercises.slice(1).map((e) => start(e.id)),
  );
  const results = await Promise.all(
    remainingSets.map((d) => submit(d.studyAttempt)),
  );
  check(
    results.every(
      (x) => x.status === 200 && x.data.studyResult.targetPoints === 2,
    ),
    "All nine P3 and P5 tense exercises can be completed",
  );
  let final = await call(undefined, token);
  check(
    final.data.selfStudy.dailyPoints === 10 &&
      final.data.students[0].balance - initialBalance === 10 - initialPoints,
    "Concurrent exercise submissions cannot exceed ten points per Hong Kong day",
  );
  a = (await start(exercises[5].id)).studyAttempt;
  r = await submit(a);
  check(
    r.data.studyResult.percent === 100 &&
      r.data.studyResult.awardedPoints === 0 &&
      r.data.selfStudy.dailyPoints === 10,
    "Practice and feedback stay available after the daily cap",
  );
  const otherAfter = await call(undefined, otherToken);
  check(
    otherAfter.data.students[0].balance === otherBalance,
    "Forged student IDs cannot change another account balance",
  );
  r = await call({ action: "export" }, adminToken);
  check(
    r.status === 200 &&
      r.data.schemaVersion === 10 &&
      Array.isArray(r.data.studyAttempts) &&
      !("studyAttempts" in final.data),
    "Teacher backup includes practice history; student responses exclude school-wide attempts",
  );
  const student = r.data.students.find((s) => s.id === "student-03");
  check(
    student.balance ===
      r.data.ledger
        .filter((e) => e.student_id === student.id)
        .reduce((sum, e) => sum + e.delta, 0),
    "Self-study rewards reconcile with the permanent points ledger",
  );
  const relevant = r.data.studyAttempts.filter(
    (x) => x.student_id === "student-03" && x.submitted_at,
  );
  check(
    relevant.every(
      (x) =>
        x.awarded_points === 0 ||
        r.data.ledger.some(
          (e) => e.id === "study-" + x.id && e.delta === x.awarded_points,
        ),
    ),
    "Each positive practice reward has exactly one linked ledger entry",
  );
  console.log(`${passed} self-study checks passed`);
} finally {
  for (const session of sessions) await call({ action: "logout" }, session);
}
