import assert from "node:assert/strict";
import { test } from "node:test";

import { getDailyColor, getPalette } from "daily-color";

import { chooseHarmony, HARMONIES, harmonyColors, spread } from "../src/harmony.js";

test("the same color always gets the same harmony", () => {
  assert.equal(chooseHarmony("#3fa2c1"), chooseHarmony("#3FA2C1"));
  assert.equal(chooseHarmony("#3fa2c1"), chooseHarmony("#3fa2c1"));
});

test("over a year, every harmony comes up, and none takes over", () => {
  const counts = new Map(HARMONIES.map((harmony) => [harmony.name, 0]));
  for (let day = 0; day < 365; day++) {
    const name = chooseHarmony(getDailyColor(new Date(2027, 0, 1 + day))).name;
    counts.set(name, counts.get(name) + 1);
  }
  for (const [name, count] of counts) assert.ok(count > 50 && count < 130, `${name} came up ${count} times`);
});

test("every harmony is in daily-color's palette", () => {
  const palette = getPalette("#3fa2c1");
  for (const { key } of HARMONIES) assert.ok(Array.isArray(palette[key]), key);
});

test("more lights than colors take turns", () => {
  assert.deepEqual(spread(["a", "b"], 2), ["a", "b"]);
  assert.deepEqual(spread(["a", "b"], 3), ["a", "b", "a"]);
  assert.deepEqual(spread(["a", "b", "c"], 4), ["a", "b", "c", "a"]);
});

test("fewer lights than colors get them evenly", () => {
  // Tetradic: two lights get the colors either side, one gets the opposite
  assert.deepEqual(spread(["90", "180", "270"], 2), ["90", "270"]);
  assert.deepEqual(spread(["90", "180", "270"], 1), ["180"]);
});

test("gives a color for each light, from the day's harmony", () => {
  const { name, colors } = harmonyColors("#3fa2c1", 2);
  assert.equal(name, chooseHarmony("#3fa2c1").name);
  assert.equal(colors.length, 2);
});
