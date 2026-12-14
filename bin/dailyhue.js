#!/usr/bin/env node

import { readFileSync } from "node:fs";

import { getDailyColor } from "daily-color";

import { Bridge, discoverBridges, UnreachableError } from "../src/bridge.js";
import { CONFIG_FILE, loadConfig, saveConfig } from "../src/config.js";
import { parseDate } from "../src/date.js";
import { SCENE_NAME, updateScene } from "../src/scene.js";
import { setup } from "../src/setup.js";

const HELP = `Usage: dailyhue [setup] [--date YYYY-MM-DD|today|tomorrow|yesterday]

Puts today's color in a Hue scene called "${SCENE_NAME}", with every color
light in the room at full brightness. Turn the scene on in the Hue app, or
with a switch, to see it.

The first time, it finds your bridge, gets an app key from it and asks which
room to use, and which lights (if any) should have colors that go with the
day's color.

Commands:
  setup               find the bridge and choose the room again

Options:
  -d, --date <date>   another day's color, like 2027-01-01 or tomorrow
  -h, --help          show this help
  -v, --version       show the version number

Settings are kept in ${CONFIG_FILE}`;

function fail(message) {
  console.error(`dailyhue: ${message}`);
  process.exit(1);
}

// A colored block, for terminals that can show any color
function swatch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `\x1b[48;2;${r};${g};${b}m    \x1b[0m`;
}

// If the bridge doesn't answer, it may have a new IP address, so look for it by its id
async function update(config, color) {
  const run = () =>
    updateScene(
      new Bridge(config.bridge.host, config.key),
      { roomId: config.room.id, sceneId: config.scene, harmony: config.room.harmony },
      color
    );
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof UnreachableError)) throw error;
    const found = (await discoverBridges().catch(() => [])).find((bridge) => bridge.id === config.bridge.id);
    if (!found || found.host === config.bridge.host) throw error;
    console.log(`The bridge has moved to ${found.host}.`);
    config.bridge.host = found.host;
    await saveConfig(config);
    return run();
  }
}

const args = process.argv.slice(2);
let runSetup = false;
let date = new Date();

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "-h" || arg === "--help") {
    console.log(HELP);
    process.exit(0);
  } else if (arg === "-v" || arg === "--version") {
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    console.log(version);
    process.exit(0);
  } else if (arg === "setup") {
    runSetup = true;
  } else if (arg === "-d" || arg === "--date" || arg.startsWith("--date=")) {
    const value = arg.startsWith("--date=") ? arg.slice(7) : args[++i];
    date = parseDate(value);
    if (!date) fail(`"${value ?? ""}" isn't a date like 2027-01-01, or today, tomorrow or yesterday.`);
  } else {
    fail(`Didn't understand "${arg}". Run "dailyhue --help" to see what it can do.`);
  }
}

try {
  let config = await loadConfig();
  if (!config || runSetup) {
    config = await setup(config);
    await saveConfig(config);
  }

  const color = getDailyColor(date);
  const { room, sceneId, created, harmony } = await update(config, color);
  if (config.scene !== sceneId || config.room.name !== room.name) {
    config.scene = sceneId;
    config.room.name = room.name;
    await saveConfig(config);
  }

  const count = room.colorLights.length;
  console.log(
    `${swatch(color)} ${color}  ${created ? "Made" : "Updated"} the "${SCENE_NAME}" scene in ${room.name} (${count} light${count === 1 ? "" : "s"}).`
  );
  if (harmony) {
    const swatches = [...new Set(harmony.colors)].map((hex) => `${swatch(hex)} ${hex}`).join(" ");
    const names = harmony.lights.map((light) => light.metadata.name);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    const name = harmony.name[0].toUpperCase() + harmony.name.slice(1);
    console.log(`${swatches}  ${name} colors, on ${list}.`);
  }
  if (room.whiteLights.length) {
    const names = room.whiteLights.map((light) => light.metadata.name).join(", ");
    console.log(`${names} can only be white, so the scene has them on in white.`);
  }
} catch (error) {
  fail(error.message);
}
