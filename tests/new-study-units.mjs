import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  schoolEvents,
  schoolEventExercises,
} from "../scripts/school-events-bank.mjs";
import {
  ordinalExercises,
  ORDINAL_WORDS,
} from "../scripts/ordinal-numbers-bank.mjs";
import {
  prepositionExercises,
  prepositionItems,
} from "../scripts/prepositions-bank.mjs";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
assert.ok(process.env.TEST_CREDENTIALS_FILE);
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
const check = (v, label) => {
  assert.ok(v, label);
  passed++;
  console.log("PASS " + label);
};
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
async function login(id) {
  const u = credentials.find((c) => c.id === id);
  const r = await call({
    action: "login",
    identity: id,
    classId: u.class,
    pin: u.pin,
  });
  assert.equal(r.status, 200);
  return r.data;
}

const learner = await login("student-02");
const younger = await login(
  credentials.find((c) => c.class === "3B" && c.role === "student").id,
);
const p5 = await login(
  credentials.find((c) => c.class === "5Blue" && c.role === "student").id,
);
const token = learner.sessionToken;

function units(study, unitId) {
  return study.exercises.filter((e) => e.unitId === unitId);
}

try {
  check(
    units(learner.selfStudy, "school-events").length === 5 &&
      units(learner.selfStudy, "ordinal-numbers").length === 4 &&
      units(learner.selfStudy, "prepositions").length === 1,
    "7A test class receives only P3 copies of the three units",
  );
  check(
    units(younger.selfStudy, "school-events").length === 5 &&
      units(younger.selfStudy, "ordinal-numbers").length === 4 &&
      units(younger.selfStudy, "prepositions").length === 1 &&
      units(younger.selfStudy, "bk5a-ch5").length === 0,
    "P3 receives only the P3 copies, not the cooking unit",
  );
  check(
    units(p5.selfStudy, "school-events").length === 0 &&
      units(p5.selfStudy, "ordinal-numbers").length === 0 &&
      units(p5.selfStudy, "prepositions").length === 0,
    "P5 receives none of the P3-only units",
  );

  const events = schoolEventExercises("P3");
  const start = await call(
    { action: "study_start", exerciseId: events[0].id },
    token,
  );
  const attempt = start.data.studyAttempt;
  check(
    attempt.family === "vocabulary" &&
      attempt.questions.length === 8 &&
      attempt.questions.every(
        (q) => !("answerText" in q) && !("transcript" in q),
      ),
    "School-event matching hides answers until submission",
  );
  const answers = attempt.questions.map((q) => {
    const event = schoolEvents[q.photo];
    return { text: "  " + event.answerText.toUpperCase() + "  " };
  });
  const submitted = await call(
    { action: "study_submit", attemptId: attempt.id, answers },
    token,
  );
  const result = submitted.data.studyResult;
  check(
    submitted.status === 200 &&
      result.correct === 8 &&
      result.percent === 100 &&
      result.targetPoints === 2,
    "Uppercase school-event names grade as full marks",
  );

  const picnicStart = await call(
    { action: "study_start", exerciseId: events[1].id },
    token,
  );
  const picnic = picnicStart.data.studyAttempt;
  const picnicAnswers = picnic.questions.map((q) => {
    const event = schoolEvents[q.photo];
    const text =
      event.answerText === "the school picnic"
        ? "School Picnic"
        : event.answerText;
    return { text };
  });
  const picnicResult = await call(
    { action: "study_submit", attemptId: picnic.id, answers: picnicAnswers },
    token,
  );
  check(
    picnicResult.data.studyResult.correct === 8,
    "school picnic is accepted without the article",
  );

  const listen = await call(
    {
      action: "study_start",
      exerciseId: events.find((e) => e.format === "listen-choose").id,
    },
    token,
  );
  check(
    listen.data.studyAttempt.wordBank?.length === 8 &&
      listen.data.studyAttempt.questions.every((q) => !("transcript" in q)),
    "Listen-and-choose provides a word bank and hides transcripts",
  );

  const ordinals = ordinalExercises("P3");
  const spell = await call(
    { action: "study_start", exerciseId: ordinals[2].id },
    token,
  );
  const spellAnswers = spell.data.studyAttempt.questions.map((q) => {
    const word = ORDINAL_WORDS.find(
      (_, i) => q.calendar && q.calendar.day === i + 1,
    );
    return { text: word.replace("-", " ").toUpperCase() };
  });
  const spelled = await call(
    {
      action: "study_submit",
      attemptId: spell.data.studyAttempt.id,
      answers: spellAnswers,
    },
    token,
  );
  check(
    spelled.data.studyResult.correct === 10 &&
      spelled.data.studyResult.targetPoints === 2,
    "Ordinal spelling accepts hyphen or space and mixed case, not just the canonical hyphen",
  );

  const preps = prepositionExercises("P3")[0];
  const prepStart = await call(
    { action: "study_start", exerciseId: preps.id },
    token,
  );
  const prepAttempt = prepStart.data.studyAttempt;
  check(
    prepAttempt.format === "prepositions" &&
      prepAttempt.questions.length === 10 &&
      prepAttempt.questions.every((q) => !("answerText" in q)),
    "Preposition items hide answers until submission",
  );
  // Recover answers from the prompt + local bank (prompts are unique).
  const prepAnswers = prepAttempt.questions.map((q) => {
    const item = prepositionItems.find((it) => it.prompt === q.prompt);
    return { text: item.blanks.join(" ") };
  });
  const prepResult = await call(
    { action: "study_submit", attemptId: prepAttempt.id, answers: prepAnswers },
    token,
  );
  check(
    prepResult.data.studyResult.correct === 10 &&
      prepResult.data.studyResult.targetPoints === 2,
    "All ten preposition items, including two-blank English Camp, grade correctly",
  );

  const blocked = await call(
    { action: "study_start", exerciseId: "p5-school-events-match" },
    younger.sessionToken,
  );
  check(
    blocked.status === 403 && blocked.data.error === "STUDY_LEVEL_FORBIDDEN",
    "P3 cannot open a P5 school-event exercise",
  );

  console.log(`${passed} new study-unit API checks passed`);
} finally {
  for (const s of [learner, younger, p5])
    await call({ action: "logout" }, s.sessionToken);
}
