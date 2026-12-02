import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
assert.ok(
  process.env.TEST_CREDENTIALS_FILE,
  "Set private TEST_CREDENTIALS_FILE",
);
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
const sessions = [];
function check(v, label) {
  assert.ok(v, label);
  console.log("PASS " + label);
  passed++;
}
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
  const c = credentials.find((c) => c.id === id);
  const r = await call({
    action: "login",
    identity: id,
    pin: c.pin,
    classId: c.class,
  });
  assert.equal(r.status, 200);
  sessions.push(r.data.sessionToken);
  return r.data;
}
const allowed = [
  "id",
  "zh",
  "en",
  "class",
  "no",
  "avatar_style",
  "avatar_outfit",
  "avatar_hair",
  "avatar_hair_color",
  "avatar_version",
  "avatar_updated_at",
].sort();
let changed, original;
try {
  const a = await login("student-01"),
    b = await login("student-02"),
    teacher = await login("teacher-01");
  for (const [classId, count] of [
    ["3B", 25],
    ["5Blue", 18],
    ["7A", 3],
  ]) {
    const c = credentials.find(
      (c) => c.class === classId && c.role === "student",
    );
    const d = await login(c.id);
    check(
      d.classmates.length === count &&
        d.classmates.every((m) => m.class === classId),
      classId + " returns the entire stored class only",
    );
    check(
      d.classmates.some((m) => m.id === c.id),
      classId + " includes the viewer for a whole-class gallery",
    );
    check(
      d.classmates.every(
        (m) =>
          JSON.stringify(Object.keys(m).sort()) === JSON.stringify(allowed),
      ),
      classId + " exposes only the explicit name and avatar field allowlist",
    );
    check(
      d.students.length === 1 && d.students[0].id === c.id,
      classId + " private student record remains viewer-only",
    );
    check(
      d.ledger.every((e) => e.student_id === c.id) &&
        d.redemptions.every((e) => e.student_id === c.id),
      classId + " classmates do not expose others points or bookings",
    );
    const forged = await call(
      {
        action: "read",
        classId: "1A",
        class: "5Blue",
        studentId: "student-02",
      },
      d.sessionToken,
    );
    check(
      JSON.stringify(forged.data.classmates.map((m) => m.id)) ===
        JSON.stringify(d.classmates.map((m) => m.id)),
      classId + " forged class and identity fields cannot change gallery scope",
    );
    check(
      d.classmates.every(
        (m, i) => !i || Number(m.no) >= Number(d.classmates[i - 1].no),
      ),
      classId + " classmates are sorted numerically by student number",
    );
  }
  const anonymous = await call({ action: "read" });
  check(
    anonymous.data.user === null && !anonymous.data.classmates,
    "Anonymous visitors receive no classmate gallery",
  );
  check(
    teacher.classmates.length === 0 && teacher.students.length === 46,
    "Teacher roster behavior remains intact",
  );
  original = b.students[0];
  changed = b;
  const saved = await call(
    {
      action: "avatar_save",
      style: "girl",
      outfitId: "sport",
      hairId: "braid",
      hairColor: "#ed37bb",
    },
    b.sessionToken,
  );
  assert.equal(saved.status, 200);
  const latest = await call({ action: "read" }, a.sessionToken),
    peer = latest.data.classmates.find((m) => m.id === original.id);
  check(
    peer.avatar_style === "girl" &&
      peer.avatar_outfit === "sport" &&
      peer.avatar_hair === "braid" &&
      peer.avatar_hair_color === "#ed37bb",
    "Another signed-in classmate sees the saved style, outfit, hair and colour",
  );
  check(
    peer.avatar_version > original.avatar_version &&
      peer.avatar_updated_at === saved.data.students[0].avatar_updated_at,
    "Classmate version and update time match the current cloud avatar",
  );
  check(
    saved.data.students[0].balance === original.balance,
    "Free avatar changes leave points unchanged",
  );
  if (process.env.CLASSMATE_PREVIEW === "1") {
    console.log("PREVIEW look ready for 25 seconds");
    await new Promise((resolve) => setTimeout(resolve, 25000));
  }
} finally {
  if (changed && original) {
    const r = await call(
      {
        action: "avatar_save",
        style: original.avatar_style,
        outfitId: original.avatar_outfit,
        hairId: original.avatar_hair,
        hairColor: original.avatar_hair_color,
      },
      changed.sessionToken,
    );
    assert.equal(r.status, 200);
    check(
      r.data.students[0].avatar_hair_color === original.avatar_hair_color &&
        r.data.students[0].avatar_outfit === original.avatar_outfit,
      "Fictional test student original look restored",
    );
  }
  await Promise.allSettled(
    sessions.map((token) => call({ action: "logout" }, token)),
  );
}
console.log(
  `${passed} classmate privacy, class isolation and fresh-avatar checks passed.`,
);
