import assert from "node:assert/strict";
import { test } from "node:test";

import { findScene, roomsWithLights, SCENE_NAME, sceneActions, updateScene } from "../src/scene.js";

const rooms = [
  {
    id: "living",
    metadata: { name: "Living room" },
    children: [
      { rid: "lamp-device", rtype: "device" },
      { rid: "ceiling-device", rtype: "device" },
    ],
  },
  { id: "hall", metadata: { name: "Hall" }, children: [{ rid: "hall-device", rtype: "device" }] },
];

const lights = [
  { id: "lamp", owner: { rid: "lamp-device" }, metadata: { name: "Lamp" }, color: {} },
  { id: "ceiling", owner: { rid: "ceiling-device" }, metadata: { name: "Ceiling" } },
  { id: "hall-light", owner: { rid: "hall-device" }, metadata: { name: "Hall light" }, color: {} },
];

// Pretends to be a bridge, remembering what was asked of it
function fakeBridge({ scenes = [], missing = [] } = {}) {
  const calls = [];
  return {
    calls,
    async get(resource) {
      return { room: rooms, light: lights, scene: scenes }[resource];
    },
    async put(resource, body) {
      calls.push(["put", resource, body]);
      if (missing.includes(resource)) throw Object.assign(new Error("not found"), { status: 404 });
    },
    async post(resource, body) {
      calls.push(["post", resource, body]);
      return [{ rid: "new-scene", rtype: "scene" }];
    },
  };
}

test("sorts each room's lights into color and white", () => {
  const [living, hall] = roomsWithLights(rooms, lights);
  assert.equal(living.name, "Living room");
  assert.deepEqual(
    living.colorLights.map((l) => l.id),
    ["lamp"]
  );
  assert.deepEqual(
    living.whiteLights.map((l) => l.id),
    ["ceiling"]
  );
  assert.deepEqual(
    hall.colorLights.map((l) => l.id),
    ["hall-light"]
  );
});

test("the scene turns every light on, at full brightness, in the color", () => {
  assert.deepEqual(sceneActions([{ id: "lamp" }], "#ff0000"), [
    {
      target: { rid: "lamp", rtype: "light" },
      action: { on: { on: true }, dimming: { brightness: 100 }, color: { xy: { x: 0.6401, y: 0.33 } } },
    },
  ]);
});

test("finds the scene by its name and room", () => {
  const scenes = [
    { id: "a", metadata: { name: SCENE_NAME }, group: { rid: "hall" } },
    { id: "b", metadata: { name: "Relax" }, group: { rid: "living" } },
    { id: "c", metadata: { name: SCENE_NAME }, group: { rid: "living" } },
  ];
  assert.equal(findScene(scenes, "living").id, "c");
  assert.equal(findScene(scenes, "nowhere"), undefined);
});

test("updates the scene it knows about", async () => {
  const bridge = fakeBridge();
  const result = await updateScene(bridge, { roomId: "living", sceneId: "known" }, "#ff0000");
  assert.equal(result.sceneId, "known");
  assert.equal(result.created, false);
  assert.deepEqual(
    bridge.calls.map(([method, resource]) => [method, resource]),
    [["put", "scene/known"]]
  );
});

test("makes the scene the first time", async () => {
  const bridge = fakeBridge();
  const result = await updateScene(bridge, { roomId: "living" }, "#ff0000");
  assert.equal(result.sceneId, "new-scene");
  assert.equal(result.created, true);
  const [[method, resource, body]] = bridge.calls;
  assert.equal(method, "post");
  assert.equal(resource, "scene");
  assert.equal(body.metadata.name, SCENE_NAME);
  assert.deepEqual(body.group, { rid: "living", rtype: "room" });
  assert.equal(body.actions.length, 1);
});

test("uses a scene of the same name if the known one was deleted", async () => {
  const scenes = [{ id: "other", metadata: { name: SCENE_NAME }, group: { rid: "living" } }];
  const bridge = fakeBridge({ scenes, missing: ["scene/gone"] });
  const result = await updateScene(bridge, { roomId: "living", sceneId: "gone" }, "#ff0000");
  assert.equal(result.sceneId, "other");
  assert.deepEqual(
    bridge.calls.map(([method, resource]) => [method, resource]),
    [
      ["put", "scene/gone"],
      ["put", "scene/other"],
    ]
  );
});

test("says so when the room has gone", async () => {
  await assert.rejects(updateScene(fakeBridge(), { roomId: "attic" }, "#ff0000"), /isn't on the bridge any more/);
});
