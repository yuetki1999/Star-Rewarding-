import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  schoolEvents,
  allSchoolEventExercises,
} from "../scripts/school-events-bank.mjs";
import {
  ORDINAL_WORDS,
  allOrdinalExercises,
  ordinalListenSentences,
} from "../scripts/ordinal-numbers-bank.mjs";
import {
  prepositionItems,
  allPrepositionExercises,
} from "../scripts/prepositions-bank.mjs";

let passed = 0;
const check = (v, label) => {
  assert.ok(v, label);
  passed++;
  console.log("PASS " + label);
};

check(schoolEvents.length === 8, "Eight school events");
check(
  allSchoolEventExercises.length === 5 &&
    allSchoolEventExercises.every((e) => e.questions.length === 8),
  "Five school-event modes for P3 only, eight questions each",
);
const words = new Set();
for (const ex of allOrdinalExercises.filter((e) => e.level === "P3")) {
  for (const q of ex.questions) words.add(q.answerText);
}
check(
  ORDINAL_WORDS.every((w) => words.has(w)) && words.size === 31,
  "Ordinal set covers first through thirty-first",
);
check(
  allOrdinalExercises.length === 4 &&
    allOrdinalExercises.every((e) => e.questions.length === 10),
  "Four ordinal modes for P3 only, ten questions each",
);
check(
  prepositionItems.length === 10 &&
    new Set(prepositionItems.flatMap((i) => i.blanks)).size === 4 &&
    prepositionItems.some(
      (i) =>
        i.prompt.includes("English Camp") && i.blanks.join(" ") === "from to",
    ) &&
    prepositionItems.some(
      (i) => i.prompt.includes("twenty-first") && i.blanks.includes("on"),
    ),
  "One 10-item preposition exercise covers on/from/to/of and English Camp",
);
check(
  allPrepositionExercises.length === 1 &&
    allPrepositionExercises.every(
      (e) => e.family === "grammar" && e.format === "prepositions",
    ),
  "Prepositions exist only at P3 as a single grammar format",
);

async function checkWav(path, min, max) {
  const wav = Buffer.from(await readFile(path));
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  let data, rate, channels, bits;
  for (let p = 12; p + 8 < wav.length;) {
    const name = wav.toString("ascii", p, p + 4),
      len = wav.readUInt32LE(p + 4);
    if (name === "fmt ") {
      channels = wav.readUInt16LE(p + 10);
      rate = wav.readUInt32LE(p + 12);
      bits = wav.readUInt16LE(p + 22);
    }
    if (name === "data") data = wav.subarray(p + 8, p + 8 + len);
    p += 8 + len + (len % 2);
  }
  assert.equal(bits, 16);
  assert.ok(data && rate && channels);
  const duration = data.length / (rate * channels * 2);
  let energy = 0;
  for (let q = 0; q < data.length - 1; q += 2)
    energy += Math.abs(data.readInt16LE(q));
  assert.ok(
    duration > min && duration < max && energy / (data.length / 2) > 50,
  );
  return createHash("sha256").update(wav).digest("hex");
}

const eventHashes = new Set();
for (let i = 1; i <= 8; i++) {
  eventHashes.add(
    await checkWav(
      new URL(
        `../public/school-events/sentence-${String(i).padStart(2, "0")}.wav`,
        import.meta.url,
      ),
      1,
      20,
    ),
  );
}
check(
  eventHashes.size === 8,
  "Eight distinct school-event sentence recordings",
);

const ordinalHashes = new Set();
for (let i = 1; i <= 10; i++) {
  ordinalHashes.add(
    await checkWav(
      new URL(
        `../public/ordinals/sentence-${String(i).padStart(2, "0")}.wav`,
        import.meta.url,
      ),
      1,
      15,
    ),
  );
}
check(
  ordinalHashes.size === 10 &&
    ordinalListenSentences[0].includes("twenty-first of November"),
  "Ten distinct ordinal sentence recordings, including Fun Day",
);

const jpg = Buffer.from(
  await readFile(
    new URL("../public/school-events/photos.jpg", import.meta.url),
  ),
);
check(
  jpg[0] === 0xff && jpg[1] === 0xd8 && jpg.length > 100000,
  "School-event photo atlas is a JPEG",
);

console.log(`${passed} new study-unit asset checks passed`);
