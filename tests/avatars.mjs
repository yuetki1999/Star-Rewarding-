import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw Error("Use local test proxy");
if (!process.env.TEST_CREDENTIALS_FILE)
  throw Error("Set private TEST_CREDENTIALS_FILE");
const creds = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
const check = (v, m) => {
  assert.ok(v, m);
  passed++;
  console.log("PASS " + m);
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
  const u = creds.find((c) => c.id === id);
  const r = await call({
    action: "login",
    identity: id,
    pin: u.pin,
    classId: u.class,
  });
  assert.equal(r.status, 200);
  return r.data;
}
const admin = await login("teacher-01"),
  a = await login("student-01"),
  b = await login("student-02"),
  poor = await login("student-3b-01");
check(
  admin.students.length === 46 &&
    admin.students.every(
      (s) => s.avatar_outfit && s.avatar_style && s.avatar_version >= 1,
    ),
  "All 46 students have persistent avatars",
);
check(
  a.outfits
    .filter((o) => o.cost === 0)
    .map((o) => o.id)
    .sort()
    .join(",") === "sport,uniform" &&
    a.ownedOutfits.includes("uniform") &&
    a.ownedOutfits.includes("sport"),
  "Both school uniform and PE kit are free for every student",
);
let r = await call({ action: "avatar_save", style: "girl", outfitId: "sport" });
check(r.status === 401, "Anonymous visitors cannot modify avatars");
r = await call(
  { action: "avatar_save", style: "girl", outfitId: "sport" },
  admin.sessionToken,
);
check(
  r.status === 403,
  "Teacher cannot change student style through own account",
);
const aBalance = a.students[0].balance,
  bStyle = b.students[0].avatar_style;
r = await call(
  {
    action: "avatar_save",
    style: "girl",
    outfitId: "sport",
    studentId: "student-02",
  },
  a.sessionToken,
);
check(
  r.status === 200 &&
    r.data.students[0].id === "student-01" &&
    r.data.students[0].avatar_style === "girl" &&
    r.data.students[0].avatar_outfit === "sport" &&
    r.data.students[0].balance === aBalance,
  "Free style change affects only the signed-in student and does not deduct points",
);
const version = r.data.students[0].avatar_version;
r = await call(undefined, b.sessionToken);
check(
  r.data.students[0].avatar_style === bStyle,
  "Forged student id cannot modify another avatar",
);
r = await call({ action: "login_options", qrToken: a.students[0].token });
check(
  r.status === 200 &&
    r.data.students[0].avatar_style === "girl" &&
    r.data.students[0].avatar_outfit === "sport" &&
    r.data.students[0].avatar_version === version,
  "No-login QR immediately reads the latest saved avatar",
);
r = await call(
  { action: "avatar_save", style: "other", outfitId: "uniform" },
  a.sessionToken,
);
check(r.status === 400, "Invalid gender style rejected");
r = await call(
  { action: "avatar_save", style: "boy", outfitId: "unknown" },
  a.sessionToken,
);
check(r.status === 400, "Unknown outfit rejected");
r = await call(
  { action: "avatar_save", style: "boy", outfitId: "galaxy" },
  poor.sessionToken,
);
check(r.status === 403, "Unowned paid outfit cannot be equipped for free");
r = await call(
  {
    action: "avatar_buy",
    style: "boy",
    outfitId: "galaxy",
    requestId: randomUUID(),
  },
  poor.sessionToken,
);
check(
  r.status === 409 && r.data.error === "INSUFFICIENT_POINTS",
  "Insufficient points cannot buy paid clothing",
);
const outfit = b.outfits.find((o) => o.id === "galaxy");
const original = b.students[0].balance;
const already = b.ownedOutfits.includes(outfit.id);
const purchase = {
  action: "avatar_buy",
  style: "boy",
  outfitId: outfit.id,
  requestId: randomUUID(),
  cost: 0,
};
r = await call(purchase, b.sessionToken);
check(
  r.status === 200 &&
    r.data.students[0].balance === original - (already ? 0 : outfit.cost) &&
    r.data.ownedOutfits.includes(outfit.id) &&
    r.data.students[0].avatar_outfit === outfit.id,
  "Purchase uses server price, permanently unlocks outfit and equips it atomically",
);
const after = r.data.students[0].balance;
const retries = await Promise.all([
  call(purchase, b.sessionToken),
  call({ ...purchase, requestId: randomUUID() }, b.sessionToken),
]);
check(
  retries.every(
    (x) => x.status === 200 && x.data.students[0].balance === after,
  ),
  "Concurrent duplicate purchases cannot charge twice",
);
r = await call(
  { action: "avatar_save", style: "girl", outfitId: "uniform" },
  b.sessionToken,
);
assert.equal(r.status, 200);
r = await call(
  { action: "avatar_save", style: "girl", outfitId: "galaxy" },
  b.sessionToken,
);
check(
  r.status === 200 && r.data.students[0].balance === after,
  "Purchased clothes may be changed and re-equipped for free",
);
r = await call({ action: "login_options", qrToken: b.students[0].token });
check(
  r.data.students[0].avatar_style === "girl" &&
    r.data.students[0].avatar_outfit === "galaxy" &&
    !("balance" in r.data.students[0]),
  "QR returns updated paid outfit without exposing points balance",
);
r = await call({ action: "export" }, admin.sessionToken);
check(
  r.data.schemaVersion === 10 &&
    Array.isArray(r.data.avatarItems) &&
    r.data.avatarItems.some(
      (i) => i.student_id === "student-02" && i.outfit_id === "galaxy",
    ) &&
    r.data.ledger.some(
      (l) => l.student_id === "student-02" && l.category === "avatar",
    ),
  "Teacher backup contains avatar ownership and spending ledger",
);
for (const s of r.data.students) {
  const balance = r.data.ledger
    .filter((l) => l.student_id === s.id)
    .reduce((n, l) => n + l.delta, 0);
  assert.equal(balance, s.balance);
}
check(
  true,
  "All account balances reconcile with avatar purchases and other ledger entries",
);
for (const u of [admin, a, b, poor])
  await call({ action: "logout" }, u.sessionToken);
console.log(`${passed} avatar checks passed`);
