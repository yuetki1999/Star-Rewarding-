import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:5175";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
assert.ok(
  process.env.TEST_CREDENTIALS_FILE,
  "Private test credentials required",
);
const creds = JSON.parse(
  await readFile(process.env.TEST_CREDENTIALS_FILE, "utf8"),
);
let passed = 0;
function check(value, label) {
  assert.ok(value, label);
  passed++;
  console.log("PASS " + label);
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
const u = creds.find((c) => c.id === "student-02");
let r = await call({
  action: "login",
  identity: u.id,
  classId: u.class,
  pin: u.pin,
});
assert.equal(r.status, 200);
const token = r.data.sessionToken,
  original = r.data.students[0],
  catalog = r.data.outfits;
try {
  const seasonal = catalog.filter(
    (o) => o.sale_month === 12 && o.collection !== "demon-slayer",
  );
  check(
    seasonal.length === 6 &&
      seasonal.every((o) => o.cost === 50) &&
      seasonal
        .map((o) => o.id)
        .sort()
        .join(",") ===
        "christmas-dress,christmas-elf,christmas-fairy,reindeer,santa,snowman",
    "Six December outfits cost 50 points each",
  );
  check(
    catalog.filter((o) => !o.sale_month).length === 5,
    "Five existing free and paid outfits remain available",
  );
  const december =
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Hong_Kong",
      month: "numeric",
    }).format(new Date()) === "12";
  check(
    seasonal.every((o) => o.availableToBuy === december),
    "Catalog uses Hong Kong server sale month",
  );
  for (const o of seasonal) {
    const before = r.data.students[0].balance,
      owned = r.data.ownedOutfits.includes(o.id),
      requestId = randomUUID();
    r = await call(
      {
        action: "avatar_buy",
        style: "girl",
        outfitId: o.id,
        requestId,
        cost: 0,
        studentId: "student-01",
      },
      token,
    );
    if (!december && !owned) {
      check(
        r.status === 409 && r.data.error === "OUTFIT_NOT_IN_SEASON",
        "Off-season purchase rejected: " + o.id,
      );
      continue;
    }
    check(
      r.status === 200 &&
        r.data.students[0].id === u.id &&
        r.data.students[0].balance === before - (owned ? 0 : 50) &&
        r.data.ownedOutfits.includes(o.id),
      "Server-priced permanent purchase: " + o.id,
    );
    const after = r.data.students[0].balance;
    const duplicates = await Promise.all([
      call(
        { action: "avatar_buy", style: "girl", outfitId: o.id, requestId },
        token,
      ),
      call(
        {
          action: "avatar_buy",
          style: "boy",
          outfitId: o.id,
          requestId: randomUUID(),
        },
        token,
      ),
    ]);
    check(
      duplicates.every(
        (x) => x.status === 200 && x.data.students[0].balance === after,
      ),
      "Concurrent retries charge once: " + o.id,
    );
    const saved = await call(
      { action: "avatar_save", style: "boy", outfitId: o.id },
      token,
    );
    const qr = await call({ action: "login_options", qrToken: original.token });
    check(
      saved.status === 200 &&
        qr.data.students[0].avatar_outfit === o.id &&
        qr.data.students[0].avatar_style === "boy" &&
        !("balance" in qr.data.students[0]),
      "Teacher QR sees latest seasonal avatar without balance: " + o.id,
    );
  }
} finally {
  await call(
    {
      action: "avatar_save",
      style:
        original.avatar_style === "neutral" ? "boy" : original.avatar_style,
      outfitId: original.avatar_outfit,
    },
    token,
  );
  await call({ action: "logout" }, token);
}
console.log(`${passed} Christmas outfit checks passed`);
