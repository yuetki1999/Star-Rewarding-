import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(origin).hostname),
  "Use the dedicated local proxy",
);
assert.ok(
  process.env.TEST_CREDENTIALS_FILE,
  "Set a private TEST_CREDENTIALS_FILE",
);
const credentials = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
const check = (v, msg) => {
  assert.ok(v, msg);
  passed++;
  console.log("PASS " + msg);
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
  const u = credentials.find((c) => c.id === id),
    r = await call({
      action: "login",
      identity: id,
      classId: u.class,
      pin: u.pin,
    });
  assert.equal(r.status, 200);
  return r.data;
}
const teacher = await login("teacher-01"),
  learner = await login("student-02"); // Original fictional 7A student only.
const admin = teacher.sessionToken,
  token = learner.sessionToken;
const before = learner.students[0].balance,
  oldBookings = teacher.redemptions;
const expected = [
  ["seaweed", "紫菜1包", 10],
  ["snack-pack", "小包零食", 30],
  ["juice", "果汁", 50],
  ["pretty-notebook", "精美筆記簿", 100],
  ["dumpling-blind-box", "小籠包盲盒", 100],
  ["capybara-squishy", "水豚捏捏", 100],
  ["iphone-ruler", "iPhone間尺", 50],
  ["ballpoint-pen", "原子筆", 50],
  ["teacher-snack", "老師請食小食", 200],
  ["teacher-photo", "與老師合照一張", 200],
  ["teacher-lunch", "老師請你食lunch", 400],
];
const pending = new Set();
try {
  const active = learner.gifts.filter((g) => g.active);
  check(
    JSON.stringify(active.map((g) => [g.id, g.zh, g.cost])) ===
      JSON.stringify(expected),
    "The shop has exactly the eleven requested gifts, prices and ordering",
  );
  check(
    active.every((g) => g.stock === null),
    "Every new gift is explicitly unlimited",
  );
  for (const id of ["pencil", "notebook", "bottle", "trophy"]) {
    assert.equal(learner.gifts.find((g) => g.id === id).active, false);
    const r = await call(
      {
        action: "redeem",
        giftId: id,
        slot: learner.slots.find((s) => s.remaining > 0).slot,
        requestId: randomUUID(),
      },
      token,
    );
    assert.equal(r.status, 409);
    assert.equal(r.data.error, "GIFT_UNAVAILABLE");
  }
  check(
    true,
    "All four old test gifts are unavailable even through direct API calls",
  );
  let state = learner;
  for (const [id, , cost] of expected) {
    const key = randomUUID(),
      slot = state.slots.find((s) => s.remaining > 0).slot;
    const body = {
      action: "redeem",
      giftId: id,
      slot,
      requestId: key,
      cost: 1,
      stock: 999,
    };
    let r = await call(body, token);
    assert.equal(r.status, 200);
    pending.add(key);
    assert.equal(r.data.students[0].balance, before - cost);
    assert.equal(r.data.gifts.find((g) => g.id === id).stock, null);
    assert.equal(r.data.redemptions.find((b) => b.id === key).cost, cost);
    const retry = await call(body, token);
    assert.equal(retry.data.students[0].balance, before - cost);
    assert.equal(retry.data.redemptions.filter((b) => b.id === key).length, 1);
    r = await call({ action: "cancel", id: key }, token);
    assert.equal(r.status, 200);
    assert.equal(r.data.students[0].balance, before);
    assert.equal(r.data.gifts.find((g) => g.id === id).stock, null);
    pending.delete(key);
    const retryCancel = await call({ action: "cancel", id: key }, token);
    assert.equal(retryCancel.data.students[0].balance, before);
    state = retryCancel.data;
    check(
      true,
      `${id}: correct server price, unlimited stock, retry safety and exact cancellation refund`,
    );
  }
  const lunch = state.gifts.find((g) => g.id === "teacher-lunch");
  check(
    lunch.cost === 400 && lunch.friendCost === 150,
    "Lunch costs 400 points; exactly one extra friend costs 150",
  );
  for (const friendCount of [2, -1, "1", true, null]) {
    const invalid = await call(
      {
        action: "redeem",
        giftId: lunch.id,
        friendCount,
        slot: state.slots.find((s) => s.remaining > 0).slot,
        requestId: randomUUID(),
      },
      token,
    );
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.error, "INVALID_FRIEND");
  }
  check(
    true,
    "Friend count must be zero or one, with strict numeric validation",
  );
  let invalid = await call(
    {
      action: "redeem",
      giftId: "seaweed",
      friendCount: 1,
      slot: state.slots.find((s) => s.remaining > 0).slot,
      requestId: randomUUID(),
    },
    token,
  );
  check(
    invalid.status === 400 && invalid.data.error === "INVALID_FRIEND",
    "Other gifts cannot receive the lunch friend option",
  );
  const friendKey = randomUUID();
  const friendBody = {
    action: "redeem",
    giftId: lunch.id,
    friendCount: 1,
    friendCost: 1,
    cost: 1,
    slot: state.slots.find((s) => s.remaining > 0).slot,
    requestId: friendKey,
  };
  let friend = await call(friendBody, token);
  assert.equal(friend.status, 200);
  pending.add(friendKey);
  check(
    friend.data.students[0].balance === before - 550 &&
      friend.data.redemptions.find((b) => b.id === friendKey).cost === 550 &&
      friend.data.redemptions.find((b) => b.id === friendKey).friend_count ===
        1,
    "Lunch plus one friend deducts exactly 550 points and records the companion",
  );
  friend = await call(friendBody, token);
  assert.equal(friend.data.students[0].balance, before - 550);
  invalid = await call({ ...friendBody, friendCount: 0 }, token);
  check(
    invalid.status === 409 && invalid.data.error === "REQUEST_CONFLICT",
    "A retried lunch cannot double charge or change its companion option",
  );
  friend = await call({ action: "cancel", id: friendKey }, token);
  pending.delete(friendKey);
  check(
    friend.data.students[0].balance === before &&
      friend.data.ledger.some(
        (e) => e.id === "refund-" + friendKey && e.delta === 550,
      ),
    "Cancelling lunch refunds the full 550 points including the friend add-on",
  );
  let r = await call(
    {
      action: "redeem",
      giftId: expected[0][0],
      slot: state.slots.find((s) => s.remaining > 0).slot,
      requestId: randomUUID(),
    },
    admin,
  );
  check(r.status === 403, "Teacher preview cannot redeem as a student");
  r = await call({ action: "export" }, admin);
  check(
    r.status === 200 &&
      r.data.schemaVersion === 10 &&
      r.data.gifts.length === 15,
    "Backup retains active and archived gift definitions",
  );
  check(
    oldBookings.every(
      (b) =>
        JSON.stringify(r.data.redemptions.find((x) => x.id === b.id)) ===
        JSON.stringify(b),
    ),
    "All pre-existing redemption records remain unchanged",
  );
  check(
    r.data.redemptions.every((b) =>
      r.data.gifts.some((g) => g.id === b.gift_id),
    ),
    "Every historical booking still resolves its original gift name",
  );
  const s = r.data.students.find((s) => s.id === "student-02");
  check(
    s.balance === before &&
      s.balance ===
        r.data.ledger
          .filter((e) => e.student_id === s.id)
          .reduce((n, e) => n + e.delta, 0),
    "Cancelled gift tests leave the learner balance unchanged and fully reconciled",
  );
  console.log(`${passed} gift catalogue checks passed`);
} finally {
  for (const id of pending) await call({ action: "cancel", id }, token);
  await call({ action: "logout" }, token);
  await call({ action: "logout" }, admin);
}
