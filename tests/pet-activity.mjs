import assert from "node:assert/strict";
import { activityFor } from "../app/pet-data.ts";

for (const [id, need, expected] of [
  ["kibble", "food", "food"],
  ["chicken", "food", "food"],
  ["steak", "food", "food"],
  ["medicine", "health", "medicine"],
  ["ball", "play", "fetch"],
  ["rope", "play", "tug"],
  ["tunnel", "play", "tunnel"],
  ["feeder7", "food", "food"],
  ["fountain14", "water", "water"],
  ["launcher", "play", "fetch"],
]) {
  const item = { id, need, cost: 3 };
  const scene = activityFor("buy", "panda", item);
  assert.deepEqual(scene, {
    species: "panda",
    kind: expected,
    item,
    group: false,
  });
}
assert.deepEqual(activityFor("water", "fox"), {
  species: "fox",
  kind: "water",
  group: false,
});
assert.deepEqual(activityFor("run", "fox"), {
  species: "fox",
  kind: "fetch",
  group: false,
});
assert.deepEqual(activityFor("together", "bunny"), {
  species: "bunny",
  kind: "fetch",
  group: true,
});
for (const op of [
  "buy",
  "pat",
  "select",
  "adopt",
  "talk",
  "name",
  "peace",
  "jump",
]) {
  assert.equal(activityFor(op, "chick"), undefined);
}
console.log("Pet care activities passed");
