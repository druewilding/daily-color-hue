import assert from "node:assert/strict";
import { test } from "node:test";

import { parseNumbers } from "../src/setup.js";

test("reads the lights' numbers, counting from 0", () => {
  assert.deepEqual(parseNumbers("2,4", 5), [1, 3]);
  assert.deepEqual(parseNumbers(" 4 2 ", 5), [3, 1]);
  assert.deepEqual(parseNumbers("1, 1", 5), [0]);
});

test("nothing means none", () => {
  assert.deepEqual(parseNumbers("", 5), []);
  assert.deepEqual(parseNumbers("  ", 5), []);
});

test("refuses numbers that aren't lights, or every light", () => {
  assert.equal(parseNumbers("0", 5), null);
  assert.equal(parseNumbers("6", 5), null);
  assert.equal(parseNumbers("two", 5), null);
  assert.equal(parseNumbers("1.5", 5), null);
  assert.equal(parseNumbers("1,2", 2), null);
});
