import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  cookingWords,
  cookingExercises,
} from "../scripts/cooking-vocabulary-bank.mjs";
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
const learner = await login("student-02"),
  admin = await login("teacher-01"),
  younger = await login(
    credentials.find((c) => c.class === "3B" && c.role === "student").id,
  ),
  p5 = await login(
    credentials.find((c) => c.class === "5Blue" && c.role === "student").id,
  );
const token = learner.sessionToken;
try {
  const catalog = learner.selfStudy.exercises.filter(
    (e) =>
      e.family === "vocabulary" &&
      (e.unitId === "bk5a-ch5" || e.unit === "BK 5A · Ch.5"),
  );
  check(
    catalog.length === 4 &&
      catalog.every(
        (e) =>
          e.level === "P5" &&
          e.questionCount === 10 &&
          e.unit === "BK 5A · Ch.5",
      ),
    "Four P5 BK5A Ch5 modes have ten questions each",
  );
  check(
    p5.selfStudy.exercises.filter(
      (e) => e.unitId === "bk5a-ch5" || e.unit === "BK 5A · Ch.5",
    ).length === 4 &&
      younger.selfStudy.exercises.every(
        (e) => e.unitId !== "bk5a-ch5" && e.unit !== "BK 5A · Ch.5",
      ),
    "P5 receives the cooking unit; P3 does not",
  );
  check(
    cookingWords.length === 10 &&
      new Set(cookingWords.map((w) => w[0])).size === 10 &&
      cookingExercises.every((e) => e.questions.length === 10),
    "All modes cover all ten supplied cooking verbs",
  );
  let r = await call(
    { action: "study_start", exerciseId: catalog[0].id },
    younger.sessionToken,
  );
  check(
    r.status === 403 && r.data.error === "STUDY_LEVEL_FORBIDDEN",
    "P3 cannot open a cooking exercise by forged ID",
  );
  r = await call(
    { action: "study_start", exerciseId: catalog[0].id },
    admin.sessionToken,
  );
  check(r.status === 403, "Teachers cannot earn vocabulary points");
  r = await call({ action: "study_start", exerciseId: catalog[0].id });
  check(r.status === 401, "Anonymous visitors cannot open vocabulary attempts");
  let points = learner.selfStudy.dailyPoints,
    balance = learner.students[0].balance;
  for (const mode of cookingExercises) {
    r = await call({ action: "study_start", exerciseId: mode.id }, token);
    assert.equal(r.status, 200);
    const a = r.data.studyAttempt;
    check(
      a.family === "vocabulary" &&
        a.questions.length === 10 &&
        new Set(a.questions.map((q) => q.photo)).size === 10 &&
        a.questions.every(
          (q) =>
            !("answerText" in q) &&
            !("transcript" in q) &&
            !("explanationEn" in q),
        ),
      mode.format +
        ": randomized photos cover all verbs without revealing answers or transcripts",
    );
    check(
      ["match", "cloze"].includes(mode.format)
        ? a.wordBank?.length === 10
        : !a.wordBank,
      mode.format + ": only matching and aided blanks have a word bank",
    );
    const resumed = await call(
      { action: "study_start", exerciseId: mode.id },
      token,
    );
    check(
      resumed.data.studyAttempt.id === a.id &&
        JSON.stringify(resumed.data.studyAttempt.questions) ===
          JSON.stringify(a.questions),
      mode.format + ": unfinished attempt resumes in the same order",
    );
    const answer = a.questions.map((q) => ({
      text: "  " + cookingWords[q.photo][0].toUpperCase() + "  ",
    }));
    const invalid = await call(
      { action: "study_submit", attemptId: a.id, answers: answer.slice(1) },
      token,
    );
    assert.equal(invalid.status, 400);
    const body = {
      action: "study_submit",
      attemptId: a.id,
      answers: answer,
      score: 100,
      award: 999,
      studentId: "student-01",
    };
    const replies = await Promise.all([call(body, token), call(body, token)]);
    r = replies[0];
    assert.ok(replies.every((x) => x.status === 200));
    const result = r.data.studyResult,
      award = Math.min(
        2,
        Math.max(0, 10 - points),
        Math.max(
          0,
          2 - (catalog.find((e) => e.id === mode.id)?.weekPoints ?? 0),
        ),
      );
    check(
      result.correct === 10 &&
        result.total === 10 &&
        result.percent === 100 &&
        result.targetPoints === 2 &&
        result.awardedPoints === award,
      mode.format +
        ": uppercase/trimmed answers grade ten-of-ten using server scoring",
    );
    check(
      replies[1].data.studyResult.awardedPoints === award &&
        r.data.students[0].balance === balance + award,
      mode.format + ": simultaneous submit awards once",
    );
    check(
      result.questions.every(
        (q) =>
          q.answerText && q.transcript && q.explanationZh && q.explanationEn,
      ),
      mode.format +
        ": answers, transcript and bilingual feedback appear after submission",
    );
    const changed = await call(
      { ...body, answers: answer.map((x, i) => (i ? x : { text: "wrong" })) },
      token,
    );
    assert.equal(changed.status, 409);
    points += award;
    balance += award;
  }
  check(
    points <= 10,
    "Vocabulary and tense practice share the daily ten-point cap",
  );
  const backup = (await call({ action: "export" }, admin.sessionToken)).data;
  check(
    backup.schemaVersion === 9 &&
      backup.studyAttempts.some(
        (a) => a.exercise_profile.family === "vocabulary" && a.correct === 10,
      ),
    "Teacher backup preserves ten-question vocabulary results",
  );
  for (const s of backup.students)
    assert.equal(
      backup.ledger
        .filter((l) => l.student_id === s.id)
        .reduce((n, l) => n + l.delta, 0),
      s.balance,
    );
  check(true, "Vocabulary rewards reconcile with every account balance");
  const hashes = new Set();
  for (let i = 1; i <= 10; i++) {
    const response = await fetch(
      origin + "/cooking/sentence-" + String(i).padStart(2, "0") + ".wav",
    );
    assert.equal(response.status, 200);
    const wav = Buffer.from(await response.arrayBuffer());
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    let data, rate, channels, bits;
    for (let p = 12; p + 8 < wav.length;) {
      const name = wav.toString("ascii", p, p + 4),
        len = wav.readUInt32LE(p + 4);
      if (name === "fmt ") {
        channels = wav.readUInt16LE(p + 10);
        rate = wav.readUInt32LE(p + 12);
        bits = wav.readUInt16LE(p + 22);
      }
      if (name === "data") data = wav.subarray(p + 8, p + 8 + len);
      p += 8 + len + (len % 2);
    }
    assert.equal(bits, 16);
    assert.ok(data && rate && channels);
    const duration = data.length / (rate * channels * 2);
    let energy = 0;
    for (let p = 0; p < data.length - 1; p += 2)
      energy += Math.abs(data.readInt16LE(p));
    assert.ok(duration > 1 && duration < 15 && energy / (data.length / 2) > 50);
    hashes.add(createHash("sha256").update(wav).digest("hex"));
  }
  check(
    hashes.size === 10,
    "Ten distinct, non-silent sentence recordings load and contain valid playable PCM audio",
  );
  const photo = await fetch(origin + "/cooking/photos.png");
  const png = Buffer.from(await photo.arrayBuffer());
  check(
    photo.ok &&
      png.toString("hex", 0, 8) === "89504e470d0a1a0a" &&
      png.readUInt32BE(16) * 3 === png.readUInt32BE(20) * 4,
    "Photo atlas loads with twelve equal square cells in a four-by-three grid",
  );
  console.log(`${passed} cooking vocabulary checks passed`);
} finally {
  for (const s of [learner, admin, younger, p5])
    await call({ action: "logout" }, s.sessionToken);
}
