import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// This manifest comes only from curricular prompts. Do not export student responses.
// Recompute the hash from the sorted list returned by tests/review-sentences.sql
// after adding new exercises and rendering their audio.
const ids = [];
for (let pack = 0; pack < 64; pack++) {
  const data = JSON.parse(
    readFileSync(
      new URL("../public/review-audio/" + pack + ".json", import.meta.url),
      "utf8",
    ),
  );
  for (const [key, value] of Object.entries(data)) {
    assert.match(key, /^[a-f0-9]{32}$/);
    assert.equal(Math.floor(parseInt(key.slice(0, 2), 16) / 4), pack);
    const clip = Buffer.from(value, "base64");
    assert.ok(
      clip.length > 1000 && clip.toString("ascii", 0, 3) === "ID3",
      key,
    );
    ids.push(key);
  }
}
assert.equal(
  createHash("sha256").update(ids.sort().join("\n")).digest("hex"),
  "fe66ce4d37fb035706080b5fd454cb3fc8812f7067ba7b60e9af908d8f0bd833",
);
console.log(ids.length + " listening prompts verified across 64 audio packs.");
