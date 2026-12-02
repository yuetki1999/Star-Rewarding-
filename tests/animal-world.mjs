import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { animals, animalExercises } from "../scripts/animal-world-bank.mjs";
let checks = 0;
function check(value, label) {
  assert.ok(value, label);
  checks++;
  console.log("PASS " + label);
}
check(
  animals.length === 13 && new Set(animals.map((a) => a.word)).size === 13,
  "Thirteen distinct animals including handwritten additions",
);
check(
  ["woodpecker", "llama", "whale"].every((w) =>
    animals.some((a) => a.word === w),
  ),
  "Three extended vocabulary words",
);
check(
  animalExercises.map((e) => e.profile.format).join(",") ===
    "match,catch,cloze,listen",
  "Requested four exercise modes",
);
for (const e of animalExercises) {
  check(
    e.profile.level === "P3" &&
      e.profile.questionCount === 10 &&
      e.questions.length === 13,
    "P3 bank sampled to ten: " + e.profile.format,
  );
  check(
    new Set(e.questions.map((q) => q.photo)).size === 13,
    "Each animal has one picture: " + e.profile.format,
  );
  for (const q of e.questions) {
    check(
      q.answerText === animals[q.photo].word &&
        q.audioIndex === q.photo &&
        q.transcript.includes(q.answerText),
      "Picture, word and sentence agree: " + e.profile.format + " " + q.photo,
    );
    if (e.profile.format === "catch")
      check(
        q.prompt === q.answerText &&
          q.choices.includes(q.photo) &&
          new Set(q.choices).size === 5 &&
          q.choices.every((p) => Number.isInteger(p) && p >= 0 && p < 13),
        "Target and four distinct distractors: " + q.photo,
      );
    if (e.profile.format === "cloze" || e.profile.format === "listen")
      check(
        q.prompt.split("_____").length === 2,
        "One animal blank: " + e.profile.format + " " + q.photo,
      );
  }
}
const atlas = PNG.sync.read(
  await readFile(new URL("../public/animal-world/atlas.png", import.meta.url)),
);
check(
  atlas.width === 1536 && atlas.height === 1024,
  "Four by four atlas with 3:2 cells",
);
for (let i = 1; i <= 13; i++) {
  const wav = await readFile(
    new URL(
      `../public/animal-world/sentence-${String(i).padStart(2, "0")}.wav`,
      import.meta.url,
    ),
  );
  check(
    wav.toString("ascii", 0, 4) === "RIFF" &&
      wav.toString("ascii", 8, 12) === "WAVE" &&
      wav.length > 20000,
    "Playable English sentence " + i,
  );
}
if (process.env.TEST_CREDENTIALS_FILE) {
  const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
  const creds = JSON.parse(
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
  for (const [classId, count] of [
    ["3B", 4],
    ["5Blue", 0],
    ["7A", 4],
  ]) {
    const u = creds.find((c) => c.class === classId && c.role === "student");
    const login = await api({
      action: "login",
      identity: u.id,
      classId,
      pin: u.pin,
    });
    assert.equal(login.status, 200);
    const token = login.data.sessionToken;
    try {
      check(
        login.data.selfStudy.exercises.filter(
          (e) => e.unitId === "animal-world",
        ).length === count,
        classId + " correct Animal World access",
      );
      if (classId === "5Blue")
        for (const e of animalExercises) {
          const denied = await api(
            {
              action: "study_start",
              exerciseId: e.id,
              classId: "3B",
              level: "P3",
            },
            token,
          );
          check(
            denied.status === 403 &&
              denied.data.error === "STUDY_LEVEL_FORBIDDEN",
            "P5 cannot start " + e.profile.format,
          );
        }
    } finally {
      await api({ action: "logout" }, token);
    }
  }
}
console.log(`${checks} Animal World checks passed`);
