import assert from "node:assert/strict";
import { test } from "node:test";

import { getDailyColor } from "daily-color";

import { hexToXy, WHITE } from "../src/color.js";

test("white is the white point", () => {
  assert.deepEqual(hexToXy("#ffffff"), WHITE);
});

test("black, which has no color, is white too", () => {
  assert.deepEqual(hexToXy("#000000"), WHITE);
});

test("the primaries land on the sRGB corners", () => {
  assert.deepEqual(hexToXy("#ff0000"), { x: 0.6401, y: 0.33 });
  assert.deepEqual(hexToXy("#00ff00"), { x: 0.3, y: 0.6 });
  assert.deepEqual(hexToXy("#0000ff"), { x: 0.15, y: 0.06 });
});

test("grays are the white point", () => {
  assert.deepEqual(hexToXy("#808080"), WHITE);
});

test("takes capitals and no #", () => {
  assert.deepEqual(hexToXy("FF0000"), hexToXy("#ff0000"));
});

test("refuses anything else", () => {
  assert.throws(() => hexToXy("red"), /Not a hex color/);
  assert.throws(() => hexToXy("#fff"), /Not a hex color/);
});

test("every day of 2027 gives a point on the chart", () => {
  for (let d = new Date(2027, 0, 1); d.getFullYear() === 2027; d.setDate(d.getDate() + 1)) {
    const { x, y } = hexToXy(getDailyColor(d));
    assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${d.toDateString()}: ${x}, ${y}`);
  }
});
