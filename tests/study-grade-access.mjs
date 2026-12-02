import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
assert.ok(process.env.TEST_CREDENTIALS_FILE, "Private credentials required");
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
let passed = 0;
function check(v, label) {
  assert.ok(v, label);
  passed++;
  console.log("PASS " + label);
}
// Existing class accounts are only read; rejected requests create no practice or points.
for (const [classId, level, count, forbidden] of [
  ["3B", "P3", 13, "p5-simple-present"],
  ["5Blue", "P5", 22, "p3-simple-present"],
  ["7A", null, 35, null],
]) {
  const u = creds.find((c) => c.class === classId && c.role === "student");
  assert.ok(u);
  const login = await call({
    action: "login",
    identity: u.id,
    classId,
    pin: u.pin,
  });
  assert.equal(login.status, 200);
  const token = login.data.sessionToken;
  try {
    const study = login.data.selfStudy;
    check(
      study.exercises.length === count &&
        (!level || study.exercises.every((e) => e.level === level)),
      classId + " catalogue only returns eligible exercises",
    );
    check(
      JSON.stringify(study.allowedLevels) ===
        JSON.stringify(level ? [level] : ["P3", "P5"]),
      classId + " allowed-level metadata matches stored class",
    );
    if (forbidden) {
      const before = login.data.students[0].balance;
      const denied = await call(
        {
          action: "study_start",
          exerciseId: forbidden,
          classId: "7A",
          level: forbidden.startsWith("p3") ? "P3" : "P5",
          studentId: "student-02",
        },
        token,
      );
      check(
        denied.status === 403 && denied.data.error === "STUDY_LEVEL_FORBIDDEN",
        classId + " cannot bypass grade access with forged request fields",
      );
      const refresh = await call({ action: "read" }, token);
      check(
        refresh.data.students[0].balance === before &&
          JSON.stringify(refresh.data.selfStudy.recent) ===
            JSON.stringify(study.recent),
        classId + " rejected request leaves points and history unchanged",
      );
    }
  } finally {
    await call({ action: "logout" }, token);
  }
}
console.log(`${passed} grade access API checks passed`);
