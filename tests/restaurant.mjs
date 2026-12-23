import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  deliver,
  inOrder,
  jumble,
  menu,
  orderList,
  phrase,
  pictureChoices,
  secondsLeft,
  shiftLength,
  tokensFor,
} from "../app/restaurant-model.ts";
import {
  allowsRestaurant,
  christmas,
  christmasEnd,
  schoolPoints,
  bestKey,
} from "../app/student-events.ts";

assert.equal(menu.length, 11);
assert.equal(new Set(menu.map((i) => i.id)).size, 11);
const byId = (id) => menu.find((m) => m.id === id);
assert.equal(phrase(byId("spoon"), 2), "two spoons");
assert.equal(phrase(byId("knife"), 2), "two knives");
assert.equal(phrase(byId("egg")), "an egg cup");
assert.equal(phrase(byId("glass"), 3), "three glasses");
assert.equal(phrase(byId("cup"), 2), "two cup and saucer sets");
assert.equal(shiftLength, 90000);
assert.equal(secondsLeft(shiftLength, 0), 90);
assert.equal(secondsLeft(shiftLength, 89999), 1);
assert.equal(secondsLeft(shiftLength, 90000), 0);
assert.equal(secondsLeft(shiftLength, 1e6), 0);
const order = { item: byId("spoon"), count: 2 };
assert.equal(deliver(order, 0, "spoon", 90000, 1), "partial");
assert.equal(deliver(order, 1, "teaspoon", 90000, 10), "wrong");
assert.equal(deliver(order, 1, "spoon", 90000, 89999), "complete");
assert.equal(deliver(order, 1, "spoon", 90000, 90000), "time");
for (const m of menu) {
  const audio = readFileSync(
    new URL("../public/restaurant/" + m.id + ".mp3", import.meta.url),
  );
  assert.ok(
    audio.byteLength > 8000 && audio.toString("ascii", 0, 3) === "ID3",
    m.id,
  );
  const choices = pictureChoices(m);
  assert.equal(new Set(choices).size, 4);
  assert.ok(choices.includes(m));
  for (const spell of [true, false]) {
    const target = tokensFor(m, spell);
    const mixed = jumble(target);
    assert.deepEqual([...mixed].sort(), [...target].sort());
    assert.ok(!inOrder(mixed, target));
    assert.ok(inOrder(target, target));
    assert.equal(
      target.join(spell ? "" : " "),
      spell
        ? m.word.replaceAll(" ", "")
        : "Could I have " + phrase(m) + " please",
    );
  }
  const list = orderList(m.id);
  assert.notEqual(list[0].item.id, m.id);
  assert.equal(new Set(list.map((o) => o.item.id)).size, menu.length);
  assert.equal(list[0].count, 1);
  assert.equal(list[1].count, 2);
  assert.ok(list.some((o) => o.count === 3));
}
assert.ok(allowsRestaurant({ exercises: [{ level: "P5" }] }));
assert.ok(!allowsRestaurant({ exercises: [{ level: "P3" }] }));
assert.ok(
  !allowsRestaurant({ exercises: [{ level: "P5" }], allowedLevels: ["P3"] }),
);
assert.notEqual(bestKey("a"), bestKey("b"));
const row = (
  category,
  delta,
  created_at = "2026-12-24T07:00:00Z",
  student_id = "a",
) => ({ category, delta, created_at, student_id });
assert.deepEqual(
  schoolPoints(
    [
      row("academic", 6, "2026-12-23T16:00:00Z"),
      row("behavior", -3),
      row("activity", 7, "2026-12-24T15:59:59Z"),
      row("academic", 99, "2026-12-23T15:59:59Z"),
      row("activity", -8, "2026-12-24T16:00:00Z"),
      row("academic", 9, undefined, "b"),
      row("avatar", -20),
      row("self_study", 2),
      row("system", 100),
      row("redemption", -50),
      row("refund", 50),
    ],
    "a",
    "2026-12-24",
  ),
  { earned: 13, deducted: 3 },
);
assert.equal(christmasEnd, Date.parse("2026-12-29T16:00:00Z"));
assert.equal(christmas(christmasEnd - 1), true);
assert.equal(christmas(christmasEnd), false);
assert.equal(christmas(Date.parse("2027-12-24T08:00:00Z")), false);
console.log(
  "Passed: 11 tableware items, visuals quiz choices, audio, plurals, ordering, service, access, school points and Hong Kong cutoff.",
);
