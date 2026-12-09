import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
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
async function login(id) {
  const u = creds.find((c) => c.id === id);
  const r = await call({
    action: "login",
    identity: id,
    classId: u.class,
    pin: u.pin,
  });
  assert.equal(r.status, 200);
  return r.data;
}
let passed = 0;
function check(v, label) {
  assert.ok(v, label);
  passed++;
  console.log("PASS " + label);
}
const a = await login("student-02"),
  admin = await login("teacher-01"),
  peer = await login("student-01");
const token = a.sessionToken,
  original = a.students[0];
try {
  const hair = a.hairstyles;
  check(
    hair.length === 17 && hair.filter((h) => h.cost === 10).length === 10,
    "All 16 requested hairstyles plus original style are available",
  );
  check(
    hair
      .filter((h) => h.style === "girl" && h.cost === 0)
      .map((h) => h.id)
      .join(",") === "braid,ponytail,pigtails",
    "Three requested girl hairstyles are free",
  );
  check(
    hair
      .filter((h) => h.style === "boy" && h.cost === 0)
      .map((h) => h.id)
      .join(",") === "shaved,buzz,short-spike",
    "Three requested boy hairstyles are free",
  );
  check(
    hair.filter((h) => h.style === "girl" && h.cost === 10).length === 4 &&
      hair.filter((h) => h.style === "boy" && h.cost === 10).length === 6,
    "Four girl styles and six boy styles cost exactly 10 each",
  );
  let r = await call({
    action: "avatar_save",
    style: "girl",
    outfitId: "uniform",
    hairId: "braid",
    hairColor: "#ff00cc",
  });
  check(r.status === 401, "Anonymous visitors cannot save hair");
  r = await call(
    {
      action: "hair_buy",
      style: "boy",
      hairId: "afro",
      requestId: randomUUID(),
    },
    admin.sessionToken,
  );
  check(r.status === 403, "Teacher cannot spend student hair points");
  for (const [i, h] of hair
    .filter((h) => h.cost === 0 && h.style !== "any")
    .entries()) {
    const color = [
      "#ff00cc",
      "#000000",
      "#ffffff",
      "#00aaff",
      "#123ABC",
      "#39df87",
    ][i];
    r = await call(
      {
        action: "avatar_save",
        style: h.style,
        outfitId: "uniform",
        hairId: h.id,
        hairColor: color,
        studentId: "student-01",
      },
      token,
    );
    check(
      r.status === 200 &&
        r.data.students[0].id === "student-02" &&
        r.data.students[0].balance === original.balance &&
        r.data.students[0].avatar_hair === h.id &&
        r.data.students[0].avatar_hair_color === color.toLowerCase(),
      "Free style and arbitrary colour save: " + h.id,
    );
  }
  for (const value of [
    "red",
    "#fff",
    "#12345z",
    "url(javascript:alert(1))",
    null,
    123,
  ]) {
    r = await call(
      {
        action: "avatar_save",
        style: "girl",
        outfitId: "uniform",
        hairId: "braid",
        hairColor: value,
      },
      token,
    );
    assert.equal(r.status, 400);
    assert.equal(r.data.error, "INVALID_HAIR_COLOR");
  }
  check(true, "Invalid colour strings, null and non-hex values are rejected");
  r = await call(
    {
      action: "avatar_save",
      style: "boy",
      outfitId: "uniform",
      hairId: "braid",
      hairColor: "#123456",
    },
    token,
  );
  check(
    r.status === 400 && r.data.error === "INVALID_HAIR",
    "Incompatible hairstyle cannot be saved",
  );
  r = await call(
    {
      action: "avatar_save",
      style: "girl",
      outfitId: "uniform",
      hairId: "missing",
      hairColor: "#123456",
    },
    token,
  );
  check(r.status === 400, "Unknown hairstyle rejected");
  let balance = original.balance;
  for (const h of hair.filter((h) => h.cost > 0)) {
    const owned = a.ownedHairstyles.includes(h.id),
      requestId = randomUUID();
    const body = {
      action: "hair_buy",
      style: h.style,
      outfitId: "uniform",
      hairId: h.id,
      hairColor: "#A486DF",
      requestId,
      cost: 0,
      studentId: "student-01",
    };
    r = await call(body, token);
    balance -= owned ? 0 : 10;
    check(
      r.status === 200 &&
        r.data.students[0].balance === balance &&
        r.data.ownedHairstyles.includes(h.id) &&
        r.data.students[0].avatar_hair === h.id &&
        r.data.students[0].avatar_hair_color === "#a486df",
      "Server-priced permanent 10-point purchase: " + h.id,
    );
    const duplicate = await Promise.all([
      call(body, token),
      call({ ...body, requestId: randomUUID() }, token),
    ]);
    assert.ok(
      duplicate.every(
        (x) => x.status === 200 && x.data.students[0].balance === balance,
      ),
    );
  }
  check(true, "Concurrent and repeated purchases never charge twice");
  r = await call(
    {
      action: "avatar_save",
      style: "boy",
      outfitId: "sport",
      hairId: "afro",
      hairColor: "#16dca7",
    },
    token,
  );
  check(
    r.status === 200 && r.data.students[0].balance === balance,
    "Owned hair can be recoloured and worn with free PE kit at no cost",
  );
  const version = r.data.students[0].avatar_version;
  const qr = await call({ action: "login_options", qrToken: original.token });
  check(
    qr.data.students[0].avatar_hair === "afro" &&
      qr.data.students[0].avatar_hair_color === "#16dca7" &&
      qr.data.students[0].avatar_version === version &&
      !("balance" in qr.data.students[0]),
    "No-login QR returns latest hair and colour without balance",
  );
  r = await call(
    { action: "avatar_save", style: "boy", outfitId: "uniform" },
    token,
  );
  check(
    r.status === 200 &&
      r.data.students[0].avatar_hair === "afro" &&
      r.data.students[0].avatar_hair_color === "#16dca7",
    "Old clients preserve compatible hair and custom colour",
  );
  r = await call(
    { action: "avatar_save", style: "girl", outfitId: "uniform" },
    token,
  );
  check(
    r.status === 200 &&
      r.data.students[0].avatar_hair === "original" &&
      r.data.ownedHairstyles.includes("afro"),
    "Switching avatar style preserves all purchases",
  );
  const exported = (await call({ action: "export" }, admin.sessionToken)).data;
  check(
    exported.schemaVersion === 10 &&
      exported.hairItems.filter((h) => h.student_id === "student-02").length ===
        10,
    "Teacher backup includes permanent hair purchases",
  );
  const item = exported.hairItems.find((h) => h.student_id === "student-02");
  const other = hair.find((h) => h.cost === 10 && h.id !== item.hair_id);
  r = await call(
    {
      action: "hair_buy",
      style: other.style,
      hairId: other.id,
      hairColor: "#123456",
      requestId: item.purchase_id,
    },
    token,
  );
  check(
    r.status === 409 && r.data.error === "REQUEST_CONFLICT",
    "Reusing another hair purchase key is rejected",
  );
  for (const s of exported.students)
    assert.equal(
      exported.ledger
        .filter((l) => l.student_id === s.id)
        .reduce((sum, l) => sum + l.delta, 0),
      s.balance,
    );
  check(true, "All balances reconcile with permanent hair purchase ledger");
  const readPeer = await call({ action: "read" }, peer.sessionToken);
  check(
    readPeer.data.students[0].balance === peer.students[0].balance &&
      readPeer.data.students[0].avatar_hair === peer.students[0].avatar_hair,
    "Forged student id never changes another account",
  );
} finally {
  await call(
    {
      action: "avatar_save",
      style:
        original.avatar_style === "neutral" ? "boy" : original.avatar_style,
      outfitId: original.avatar_outfit,
      hairId: original.avatar_hair,
      hairColor: original.avatar_hair_color,
    },
    token,
  );
  for (const s of [a, admin, peer])
    await call({ action: "logout" }, s.sessionToken);
}
console.log(`${passed} hairstyle API checks passed`);
