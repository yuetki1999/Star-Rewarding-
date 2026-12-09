import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
const sessions = [];
const check = (v, label) => {
  assert.ok(v, label);
  console.log("PASS " + label);
  passed++;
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
try {
  const a = await login("student-01"),
    b = await login("student-02"),
    teacher = await login("teacher-01");
  check(
    a.messageBox.threads.length === 1 &&
      a.messageBox.threads[0].studentId === "student-01",
    "Student receives only their private inbox summary",
  );
  check(
    b.messageBox.threads.length === 1 &&
      b.messageBox.threads[0].studentId === "student-02",
    "Another student receives a separate inbox",
  );
  check(
    typeof teacher.messageBox.unreadCount === "number",
    "Miss Lau receives an unread count",
  );
  let r = await call({ action: "message_thread", studentId: "student-01" });
  check(r.status === 401, "Anonymous cannot read a private thread");
  r = await call(
    { action: "message_thread", studentId: "student-01" },
    b.sessionToken,
  );
  check(r.status === 403, "A classmate cannot read another private thread");
  r = await call(
    {
      action: "message_send",
      studentId: "student-01",
      text: "Forged sender",
      requestId: randomUUID(),
    },
    b.sessionToken,
  );
  check(r.status === 403, "A classmate cannot send in another student thread");
  for (const text of ["", " \n\t ", "x".repeat(2001), 42]) {
    r = await call(
      { action: "message_send", text, requestId: randomUUID() },
      a.sessionToken,
    );
    check(
      r.status === 400 && r.data.error === "INVALID_MESSAGE",
      "Invalid empty, long or non-text message rejected",
    );
  }
  r = await call({ action: "message_thread" }, a.sessionToken);
  check(
    r.status === 200 && r.data.messageThread.studentId === "student-01",
    "Student can load own conversation without a client-selected recipient",
  );
  r = await call(
    { action: "message_thread", studentId: "student-01" },
    teacher.sessionToken,
  );
  check(r.status === 200, "Miss Lau can open a student conversation");
  r = await call(
    { action: "message_thread", studentId: "not-a-student" },
    teacher.sessionToken,
  );
  check(r.status === 404, "Unknown student thread rejected");
  r = await call(
    { action: "message_read", throughId: randomUUID() },
    a.sessionToken,
  );
  check(r.status === 404, "Unknown read marker rejected");
  r = await call({ action: "read" }, a.sessionToken);
  check(
    r.data.students[0].balance === a.students[0].balance,
    "Read and rejected requests do not affect points",
  );
  r = await call({ action: "export" }, a.sessionToken);
  check(r.status === 403, "Student cannot export private message archives");
  r = await call({ action: "export" }, teacher.sessionToken);
  check(
    r.status === 200 &&
      r.data.schemaVersion === 10 &&
      Array.isArray(r.data.privateMessages),
    "Miss Lau backup includes durable private messages",
  );
} finally {
  await Promise.allSettled(
    sessions.map((token) => call({ action: "logout" }, token)),
  );
}
console.log(
  `${passed} private messaging HTTP checks passed without sending test messages.`,
);
