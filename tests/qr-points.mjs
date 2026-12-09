import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
const teacher = credentials.find((c) => c.role === "teacher"),
  learner = credentials.find((c) => c.id === "student-01");
let count = 0;
const sessions = [];
function check(value, message) {
  assert.ok(value, message);
  count++;
  console.log("PASS " + message);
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
try {
  const admin = await call({
    action: "login",
    identity: teacher.id,
    pin: teacher.pin,
    rememberMe: false,
  });
  assert.equal(admin.status, 200);
  sessions.push(admin.data.sessionToken);
  const student = admin.data.students.find((s) => s.id === learner.id);
  const login = await call({
    action: "login",
    identity: learner.id,
    classId: learner.class,
    pin: learner.pin,
  });
  assert.equal(login.status, 200);
  sessions.push(login.data.sessionToken);
  const before = { balance: student.balance, ledger: admin.data.ledger.length };
  const body = {
    action: "scan_points",
    qrToken: student.token,
    studentId: learner.id,
    delta: 35,
    category: "academic",
    reason: "participation",
    requestId: randomUUID(),
  };
  for (const delta of [35, -35]) {
    const reason = delta > 0 ? "participation" : "late-homework";
    let r = await call({ ...body, delta, reason });
    check(
      r.status === 401 && r.data.error === "UNAUTHORIZED",
      "Anonymous QR adjustment rejected: " + delta,
    );
    r = await call(
      { ...body, delta, reason, identity: teacher.id, role: "teacher" },
      login.data.sessionToken,
    );
    check(
      r.status === 403 && r.data.error === "FORBIDDEN",
      "Student session and forged role rejected: " + delta,
    );
    r = await call(
      { ...body, action: "points", delta, reason },
      login.data.sessionToken,
    );
    check(r.status === 403, "Student direct adjustment rejected: " + delta);
  }
  let r = await call({ ...body, action: "points" });
  check(r.status === 401, "Direct points also requires login");
  r = await call({ ...body, qrToken: "invalid" }, admin.data.sessionToken);
  check(r.status === 404, "Authenticated teacher QR is validated");
  r = await call({ action: "read" }, admin.data.sessionToken);
  check(
    r.data.students.find((s) => s.id === learner.id).balance ===
      before.balance && r.data.ledger.length === before.ledger,
    "Rejected adjustments leave balance and ledger unchanged",
  );
  await call({ action: "logout" }, admin.data.sessionToken);
  r = await call(body, admin.data.sessionToken);
  check(r.status === 401, "Logged-out teacher cannot adjust points");
} finally {
  for (const token of sessions) await call({ action: "logout" }, token);
}
console.log(`${count} teacher-only QR checks passed; no points changed`);
