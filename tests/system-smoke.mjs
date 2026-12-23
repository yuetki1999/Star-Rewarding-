import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
if (!process.env.TEST_CREDENTIALS_FILE)
  throw Error(
    "Set TEST_CREDENTIALS_FILE to a private local PIN credential file.",
  );
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw Error("Run mutating tests only on local test data.");
let passed = 0;
const check = (v, msg) => {
  assert.ok(v, msg);
  passed++;
  console.log("PASS " + msg);
};
async function request(cookie, body, customOrigin = origin) {
  const r = await fetch(origin + "/api/system", {
    method: body ? "POST" : "GET",
    headers: {
      ...(body
        ? { "Content-Type": "application/json", Origin: customOrigin }
        : {}),
      ...(cookie ? { Authorization: `Bearer ${cookie}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await r.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { error: raw };
  }
  return {
    status: r.status,
    data,
    cookie: data.sessionToken,
  };
}
async function login(identity) {
  const user = credentials.find((c) => c.id === identity);
  if (!user) throw Error("Missing test credential");
  const r = await request("", {
    action: "login",
    identity,
    classId: user.class,
    pin: user.pin,
  });
  assert.equal(r.status, 200);
  return r.cookie;
}
const teacher = await login("teacher-01");
const a = await login("student-01"),
  b = await login("student-02"),
  c = await login("student-03");
let r = await request("");
check(r.data.user === null, "Anonymous requests cannot read student records");
r = await request(
  "",
  { action: "login", identity: "teacher-01" },
  "https://wrong.example",
);
check(r.status === 403, "Cross-origin writes rejected");
r = await request(teacher);
check(
  r.data.students.length ===
    credentials.filter((c) => c.role === "student").length,
  "Teacher sees all registered students",
);
const initial = r.data.students.find((s) => s.id === "student-01").balance;
let key = randomUUID();
const award = {
  action: "points",
  studentId: "student-01",
  delta: 13,
  category: "academic",
  reason: "participation",
  note: "Automated test",
  requestId: key,
};
r = await request(teacher, award);
check(
  r.status === 200 &&
    r.data.students.find((s) => s.id === "student-01").balance === initial + 13,
  "Custom academic award persists",
);
r = await request(teacher, award);
check(
  r.data.students.find((s) => s.id === "student-01").balance === initial + 13,
  "Retried award does not double count",
);
r = await request(teacher, {
  ...award,
  requestId: randomUUID(),
  delta: -4,
  category: "behavior",
  reason: "unkind",
});
check(
  r.status === 200 &&
    r.data.students.find((s) => s.id === "student-01").balance === initial + 9,
  "Custom deduction with a negative behavior reason persists",
);
for (const delta of [0, 1.5, 1001, -1001]) {
  r = await request(teacher, { ...award, requestId: randomUUID(), delta });
  check(r.status === 400, "Invalid amount rejected: " + delta);
}
r = await request(teacher, { ...award, requestId: randomUUID(), delta: -5 });
check(r.status === 400, "Positive reason cannot be used for a deduction");
r = await request(a, { ...award, requestId: randomUUID() });
check(r.status === 403, "Student cannot award points");
r = await request(a);
check(
  r.data.students.length === 1 &&
    r.data.students[0].id === "student-01" &&
    r.data.ledger.every((e) => e.student_id === "student-01"),
  "Student sees only own records",
);
const before = r.data.students[0].balance,
  stock = r.data.gifts.find((g) => g.id === "seaweed").stock,
  giftCost = r.data.gifts.find((g) => g.id === "seaweed").cost,
  slot = r.data.slots.find((s) => s.remaining === 3).slot;
key = randomUUID();
const redeem = { action: "redeem", giftId: "seaweed", slot, requestId: key };
r = await request(a, redeem);
check(
  r.status === 200 &&
    r.data.students[0].balance === before - giftCost &&
    r.data.gifts.find((g) => g.id === "seaweed").stock ===
      (stock === null ? null : stock - 1),
  "Redemption deducts the server price and respects stock mode",
);
r = await request(a, redeem);
check(
  r.data.students[0].balance === before - giftCost &&
    r.data.redemptions.filter((b) => b.id === key).length === 1,
  "Retried redemption does not double charge",
);
r = await request(b, { action: "cancel", id: key });
check(r.status === 403, "Student cannot cancel someone else’s booking");
r = await request(a, { action: "collect", id: key });
check(r.status === 403, "Only teacher can confirm collection");
r = await request(a, { action: "cancel", id: key });
check(
  r.status === 200 &&
    r.data.students[0].balance === before &&
    r.data.gifts.find((g) => g.id === "seaweed").stock === stock,
  "Cancellation refunds points and stock",
);
r = await request(a, { action: "cancel", id: key });
check(
  r.data.students[0].balance === before,
  "Retried cancellation does not double refund",
);
key = randomUUID();
await request(a, { ...redeem, requestId: key });
r = await request(teacher, { action: "collect", id: key });
check(
  r.status === 200 &&
    r.data.redemptions.find((b) => b.id === key).status === "collected",
  "Teacher can confirm gift collection",
);
r = await request(a, { action: "cancel", id: key });
check(r.status === 409, "Collected gift cannot be refunded");
r = await request(c, {
  action: "redeem",
  giftId: "pretty-notebook",
  slot,
  requestId: randomUUID(),
});
check(
  r.status === 409 && r.data.error === "INSUFFICIENT_POINTS",
  "Insufficient balance rejected by database",
);
await request(teacher, {
  ...award,
  studentId: "student-02",
  delta: 1000,
  requestId: randomUUID(),
});
r = await request(b);
const slot2 = r.data.slots.find((s) => s.remaining === 3).slot;
const responses = await Promise.all(
  Array.from({ length: 4 }, () =>
    request(b, {
      action: "redeem",
      giftId: "seaweed",
      slot: slot2,
      requestId: randomUUID(),
    }),
  ),
);
check(
  responses.filter((r) => r.status === 200).length === 3 &&
    responses.some((r) => r.data.error === "SLOT_FULL"),
  "Concurrent bookings cannot overbook a 3-place slot",
);
for (const res of responses.filter((r) => r.status === 200)) {
  const booking = res.data.redemptions.find(
    (v) => v.slot === slot2 && v.status === "reserved",
  );
  if (booking) await request(b, { action: "cancel", id: booking.id });
}
// Cancel any remaining local capacity-test bookings to make reruns predictable.
r = await request(b);
for (const booking of r.data.redemptions.filter(
  (v) => v.slot === slot2 && v.status === "reserved",
))
  await request(b, { action: "cancel", id: booking.id });
r = await request(b);
const stockGift =
  r.data.gifts.find((g) => g.active && g.stock !== null) ??
  r.data.gifts.find((g) => g.id === "juice");
const bottleStock = stockGift.stock;
const slots = r.data.slots
  .filter((s) => s.remaining === 3)
  .slice(0, bottleStock === null ? 4 : bottleStock + 1);
const inventoryKeys = slots.map(() => randomUUID());
const sold = await Promise.all(
  slots.map((s, i) =>
    request(b, {
      action: "redeem",
      giftId: stockGift.id,
      slot: s.slot,
      requestId: inventoryKeys[i],
    }),
  ),
);
check(
  bottleStock === null
    ? sold.every(
        (r) =>
          r.status === 200 &&
          r.data.gifts.find((g) => g.id === stockGift.id).stock === null,
      )
    : sold.filter((r) => r.status === 200).length === bottleStock &&
        sold.some((r) => r.data.error === "OUT_OF_STOCK"),
  "Concurrent redemptions respect finite or unlimited stock",
);
r = await request(b);
for (const booking of r.data.redemptions.filter(
  (v) => inventoryKeys.includes(v.id) && v.status === "reserved",
))
  await request(b, { action: "cancel", id: booking.id });
r = await request(teacher, { action: "export" });
check(
  r.status === 200 &&
    r.data.schemaVersion === 11 &&
    ["companions", "gardenPets", "gardenReceipts", "pointBatches"].every(
      (key) => Array.isArray(r.data[key]),
    ) &&
    r.data.ledger.length > 3 &&
    !("sessions" in r.data),
  "Teacher backup contains records without session tokens",
);
r = await request(a, { action: "export" });
check(r.status === 403, "Students cannot export all school records");
r = await request(teacher);
check(
  r.data.students.every(
    (s) =>
      s.balance ===
      r.data.ledger
        .filter((e) => e.student_id === s.id)
        .reduce((v, e) => v + e.delta, 0),
  ),
  "Balances reconcile exactly with immutable ledger",
);
const oldCookie = await login("student-03");
await request(oldCookie, { action: "logout" });
r = await request(oldCookie);
check(r.data.user === null, "Logout revokes the server-side session");
console.log(`\n${passed} checks passed.`);
