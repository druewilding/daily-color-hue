import assert from "node:assert/strict";
import { test } from "node:test";

import { parseDate } from "../src/date.js";

const now = new Date(2026, 11, 31, 23, 30);

test("names today, tomorrow and yesterday", () => {
  assert.deepEqual(parseDate("today", now), new Date(2026, 11, 31));
  assert.deepEqual(parseDate("Tomorrow", now), new Date(2027, 0, 1));
  assert.deepEqual(parseDate("yesterday", now), new Date(2026, 11, 30));
});

test("takes a date", () => {
  assert.deepEqual(parseDate("2027-03-14"), new Date(2027, 2, 14));
});

test("refuses anything else", () => {
  assert.equal(parseDate("2027-02-30"), null);
  assert.equal(parseDate("next week"), null);
  assert.equal(parseDate(undefined), null);
});
