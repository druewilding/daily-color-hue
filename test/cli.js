import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Only options that don't touch the bridge or the settings
const cli = (...args) => spawnSync("node", ["bin/daily-color-hue.js", ...args], { encoding: "utf8" });

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

test("--version and -v show the version number", () => {
  for (const flag of ["--version", "-v"]) {
    const { status, stdout } = cli(flag);
    assert.equal(status, 0);
    assert.equal(stdout.trim(), version);
  }
});

test("--help shows how to use it", () => {
  const { status, stdout } = cli("--help");
  assert.equal(status, 0);
  assert.match(stdout, /^Usage: daily-color-hue/);
  assert.match(stdout, /--version/);
});

test("refuses things it doesn't understand", () => {
  const { status, stderr } = cli("sideways");
  assert.equal(status, 1);
  assert.match(stderr, /Didn't understand "sideways"/);
});

test("refuses a date that doesn't exist", () => {
  const { status, stderr } = cli("--date", "2027-02-30");
  assert.equal(status, 1);
  assert.match(stderr, /isn't a date/);
});
