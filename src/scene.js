import { hexToXy } from "./color.js";
import { harmonyColors } from "./harmony.js";

export const SCENE_NAME = "Daily color";

// What the scene was called before version 1.3, so those scenes can be renamed
const OLD_SCENE_NAME = "Daily colour";

// Rooms hold devices, and lights belong to devices. Sorts each room's lights
// into those that can show a color and those that are only white.
export function roomsWithLights(rooms, lights) {
  return rooms.map((room) => {
    const devices = new Set(room.children.filter((child) => child.rtype === "device").map((child) => child.rid));
    const inRoom = lights.filter((light) => devices.has(light.owner.rid));
    return {
      id: room.id,
      name: room.metadata.name,
      colorLights: inRoom.filter((light) => light.color),
      whiteLights: inRoom.filter((light) => !light.color),
    };
  });
}

// Every light on at full brightness, with the color lights in the color, or
// in their own color from `colors` (light id to hex). The bridge won't take a
// scene that leaves out any of the room's lights, so white-only lights are in
// it too. Lights that only switch on and off can't be given a brightness.
export function sceneActions(room, hex, colors = {}) {
  return [
    ...room.colorLights.map((light) => ({
      target: { rid: light.id, rtype: "light" },
      action: { on: { on: true }, dimming: { brightness: 100 }, color: { xy: hexToXy(colors[light.id] ?? hex) } },
    })),
    ...room.whiteLights.map((light) => ({
      target: { rid: light.id, rtype: "light" },
      action: light.dimming ? { on: { on: true }, dimming: { brightness: 100 } } : { on: { on: true } },
    })),
  ];
}

// The scene it knows about, or else the room's scene with our name (or the old one)
export function findScene(scenes, roomId, sceneId) {
  return (
    scenes.find((scene) => scene.id === sceneId) ??
    scenes.find((scene) => [SCENE_NAME, OLD_SCENE_NAME].includes(scene.metadata.name) && scene.group.rid === roomId)
  );
}

// The lights chosen for colors that go with the day's color, in the order
// they were chosen, leaving out any that have gone. At least one light stays
// on the day's color.
export function harmonyLights(room, ids = []) {
  const lights = ids.map((id) => room.colorLights.find((light) => light.id === id)).filter(Boolean);
  return lights.length < room.colorLights.length ? lights : lights.slice(0, -1);
}

// Puts the color in the room's scene, making the scene if it isn't there.
// Lights in `harmony` (light ids) get colors that go with it. Returns the room,
// the scene's id, which can change if someone deleted it, and the harmony used.
export async function updateScene(bridge, { roomId, sceneId, harmony: ids }, hex) {
  const [rooms, lights, scenes] = await Promise.all([bridge.get("room"), bridge.get("light"), bridge.get("scene")]);
  const room = roomsWithLights(rooms, lights).find((r) => r.id === roomId);
  if (!room) throw new Error('The room isn\'t on the bridge any more. Run "dailyhue setup" to choose another.');
  if (!room.colorLights.length) throw new Error(`There are no color lights in ${room.name} any more.`);

  const chosen = harmonyLights(room, ids);
  let harmony;
  const colors = {};
  if (chosen.length) {
    harmony = { ...harmonyColors(hex, chosen.length), lights: chosen };
    chosen.forEach((light, i) => (colors[light.id] = harmony.colors[i]));
  }
  const actions = sceneActions(room, hex, colors);

  const existing = findScene(scenes, room.id, sceneId);
  if (existing) {
    // Only the old name is changed, so a name of your own in the Hue app stays
    const rename = existing.metadata.name === OLD_SCENE_NAME ? { metadata: { name: SCENE_NAME } } : {};
    await bridge.put(`scene/${existing.id}`, { actions, ...rename });
    return { room, sceneId: existing.id, created: false, harmony };
  }

  const [made] = await bridge.post("scene", {
    type: "scene",
    metadata: { name: SCENE_NAME },
    group: { rid: room.id, rtype: "room" },
    actions,
  });
  return { room, sceneId: made.rid, created: true, harmony };
}
