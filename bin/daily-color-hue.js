#!/usr/bin/env node

import { getDailyColor } from "daily-color";

import { Bridge, discoverBridges, UnreachableError } from "../src/bridge.js";
import { CONFIG_FILE, loadConfig, saveConfig } from "../src/config.js";
import { SCENE_NAME, updateScene } from "../src/scene.js";
import { setup } from "../src/setup.js";

const HELP = `Usage: daily-color-hue [setup]

Puts today's color in a Hue scene called "${SCENE_NAME}", with every color
light in the room at full brightness. Turn the scene on in the Hue app, or
with a switch, to see it.

The first time, it finds your bridge, gets an app key from it and asks which
room to use.

Commands:
  setup        find the bridge and choose the room again

Options:
  -h, --help   show this help

Settings are kept in ${CONFIG_FILE}`;

function fail(message) {
  console.error(`daily-color-hue: ${message}`);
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
    updateScene(new Bridge(config.bridge.host, config.key), { roomId: config.room.id, sceneId: config.scene }, color);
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
if (args.includes("-h") || args.includes("--help")) {
  console.log(HELP);
  process.exit(0);
}
if (args.length > 1 || (args.length === 1 && args[0] !== "setup")) {
  fail(`Didn't understand "${args.join(" ")}". Run "daily-color-hue --help" to see what it can do.`);
}

try {
  let config = await loadConfig();
  if (!config || args[0] === "setup") {
    config = await setup(config);
    await saveConfig(config);
  }

  const color = getDailyColor();
  const { room, sceneId, created } = await update(config, color);
  if (config.scene !== sceneId || config.room.name !== room.name) {
    config.scene = sceneId;
    config.room.name = room.name;
    await saveConfig(config);
  }

  const count = room.colorLights.length;
  console.log(
    `${swatch(color)} ${color}  ${created ? "Made" : "Updated"} the "${SCENE_NAME}" scene in ${room.name} (${count} light${count === 1 ? "" : "s"}).`
  );
  if (room.whiteLights.length) {
    const names = room.whiteLights.map((light) => light.metadata.name).join(", ");
    console.log(`${names} can only be white, so the scene has them on in white.`);
  }
} catch (error) {
  fail(error.message);
}
