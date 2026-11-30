import { hexToXy } from "./color.js";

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

// Every light on at full brightness, with the color lights in the color. The
// bridge won't take a scene that leaves out any of the room's lights, so
// white-only lights are in it too. Lights that only switch on and off can't
// be given a brightness.
export function sceneActions(room, hex) {
  const xy = hexToXy(hex);
  return [
    ...room.colorLights.map((light) => ({
      target: { rid: light.id, rtype: "light" },
      action: { on: { on: true }, dimming: { brightness: 100 }, color: { xy } },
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

// Puts the color in the room's scene, making the scene if it isn't there.
// Returns the room and the scene's id, which can change if someone deleted it.
export async function updateScene(bridge, { roomId, sceneId }, hex) {
  const [rooms, lights, scenes] = await Promise.all([bridge.get("room"), bridge.get("light"), bridge.get("scene")]);
  const room = roomsWithLights(rooms, lights).find((r) => r.id === roomId);
  if (!room) throw new Error('The room isn\'t on the bridge any more. Run "dailyhue setup" to choose another.');
  if (!room.colorLights.length) throw new Error(`There are no color lights in ${room.name} any more.`);

  const actions = sceneActions(room, hex);

  const existing = findScene(scenes, room.id, sceneId);
  if (existing) {
    // Only the old name is changed, so a name of your own in the Hue app stays
    const rename = existing.metadata.name === OLD_SCENE_NAME ? { metadata: { name: SCENE_NAME } } : {};
    await bridge.put(`scene/${existing.id}`, { actions, ...rename });
    return { room, sceneId: existing.id, created: false };
  }

  const [made] = await bridge.post("scene", {
    type: "scene",
    metadata: { name: SCENE_NAME },
    group: { rid: room.id, rtype: "room" },
    actions,
  });
  return { room, sceneId: made.rid, created: true };
}
