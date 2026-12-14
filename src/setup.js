import { hostname } from "node:os";
import { createInterface } from "node:readline/promises";
import { setTimeout as sleep } from "node:timers/promises";

import { Bridge, createKey, discoverBridges } from "./bridge.js";
import { roomsWithLights } from "./scene.js";

// Finds the bridge, gets an app key, and asks which room to use. Keeps the old
// key if it's the same bridge and the key still works.
export async function setup(old) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on("SIGINT", () => {
    console.log();
    process.exit(130);
  });

  try {
    const host = await chooseBridge(rl);

    let bridge = new Bridge(host, old?.bridge.host === host ? old.key : undefined);
    if (!bridge.key || !(await keyWorks(bridge))) {
      bridge = new Bridge(host, await pressButton(host));
    }

    const [{ bridge_id: id }] = await bridge.get("bridge");
    console.log(`Connected to the bridge (${id}).\n`);

    const room = await chooseRoom(rl, bridge);
    const harmony = await chooseHarmonyLights(rl, room);
    return { bridge: { id, host }, key: bridge.key, room: { id: room.id, name: room.name, harmony } };
  } finally {
    rl.close();
  }
}

async function chooseBridge(rl) {
  console.log("Looking for your Hue bridge…");
  let bridges = [];
  try {
    bridges = await discoverBridges();
  } catch {
    // Fall back to asking
  }

  if (bridges.length === 1) {
    console.log(`Found one at ${bridges[0].host}.\n`);
    return bridges[0].host;
  }

  if (bridges.length > 1) {
    bridges.forEach((bridge, i) => console.log(`  ${i + 1}. ${bridge.host}`));
    const chosen = await pick(rl, "Which bridge? ", bridges.length);
    return bridges[chosen].host;
  }

  console.log("Couldn't find it. You can see its IP address in the Hue app, under Settings → Bridges.");
  let host = "";
  while (!host) host = (await rl.question("Bridge IP address: ")).trim();
  return host;
}

async function keyWorks(bridge) {
  try {
    await bridge.get("bridge");
    return true;
  } catch (error) {
    if (error.status === 401 || error.status === 403) return false;
    throw error;
  }
}

async function pressButton(host) {
  const device = (
    hostname()
      .replace(/\.local$/, "")
      .slice(0, 19) || "computer"
  ).replace(/#/g, "");
  console.log("Press the round button on top of the bridge. I'll wait for a minute…");
  for (let i = 0; i < 30; i++) {
    const key = await createKey(host, device);
    if (key) {
      console.log("Got an app key.");
      return key;
    }
    await sleep(2000);
  }
  throw new Error('The button wasn\'t pressed in time. Run "dailyhue setup" to try again.');
}

async function chooseRoom(rl, bridge) {
  const [rooms, lights] = await Promise.all([bridge.get("room"), bridge.get("light")]);
  const choices = roomsWithLights(rooms, lights)
    .filter((room) => room.colorLights.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!choices.length) throw new Error("None of the rooms on the bridge have color lights.");

  console.log("Rooms with color lights:");
  choices.forEach((room, i) => {
    const count = room.colorLights.length;
    console.log(`  ${i + 1}. ${room.name} (${count} light${count === 1 ? "" : "s"})`);
  });
  return choices[await pick(rl, "Which room? ", choices.length)];
}

// With more than one color light, asks which (if any) should have colors that
// go with the day's color instead of the color itself
async function chooseHarmonyLights(rl, room) {
  const lights = [...room.colorLights].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name));
  if (lights.length < 2) return [];

  console.log("\nThe lights can all have the day's color, or some can have colors that go with it.");
  console.log("Each day picks split complementary, analogous, triadic or tetradic colors.");
  console.log(`Color lights in ${room.name}:`);
  lights.forEach((light, i) => console.log(`  ${i + 1}. ${light.metadata.name}`));
  for (;;) {
    const answer = await rl.question("Which should have the other colors? (like 2,4, or Enter for none) ");
    const chosen = parseNumbers(answer, lights.length);
    if (chosen) return chosen.map((i) => lights[i].id);
    console.log(`Type numbers from 1 to ${lights.length}, leaving at least one light for the day's color.`);
  }
}

// Numbers from 1 to count, separated by commas or spaces, counting from 0.
// Nothing means none; returns null if they don't make sense or take every one.
export function parseNumbers(text, count) {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const numbers = [...new Set(parts.map(Number))];
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > count) || numbers.length >= count) return null;
  return numbers.map((n) => n - 1);
}

// Asks for a number from 1 to count until it gets one, and returns it counting from 0
async function pick(rl, question, count) {
  for (;;) {
    const answer = Number((await rl.question(question)).trim());
    if (Number.isInteger(answer) && answer >= 1 && answer <= count) return answer - 1;
    console.log(`Type a number from 1 to ${count}.`);
  }
}
