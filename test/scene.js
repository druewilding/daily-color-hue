import assert from "node:assert/strict";
import { test } from "node:test";

import { getPalette } from "daily-color";

import { hexToXy } from "../src/color.js";
import { chooseHarmony } from "../src/harmony.js";
import { findScene, harmonyLights, roomsWithLights, SCENE_NAME, sceneActions, updateScene } from "../src/scene.js";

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
  {
    id: "study",
    metadata: { name: "Study" },
    children: ["desk", "shelf", "window"].map((name) => ({ rid: `${name}-device`, rtype: "device" })),
  },
];

const lights = [
  { id: "lamp", owner: { rid: "lamp-device" }, metadata: { name: "Lamp" }, color: {} },
  { id: "ceiling", owner: { rid: "ceiling-device" }, metadata: { name: "Ceiling" } },
  { id: "hall-light", owner: { rid: "hall-device" }, metadata: { name: "Hall light" }, color: {} },
  ...["desk", "shelf", "window"].map((name) => ({
    id: name,
    owner: { rid: `${name}-device` },
    metadata: { name: name[0].toUpperCase() + name.slice(1) },
    color: {},
  })),
];

// Pretends to be a bridge, remembering what was asked of it
function fakeBridge({ scenes = [] } = {}) {
  const calls = [];
  return {
    calls,
    async get(resource) {
      return { room: rooms, light: lights, scene: scenes }[resource];
    },
    async put(resource, body) {
      calls.push(["put", resource, body]);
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

test("the scene turns every light on, at full brightness, with the color lights in the color", () => {
  const room = { colorLights: [{ id: "lamp" }], whiteLights: [{ id: "ceiling", dimming: {} }, { id: "plug" }] };
  assert.deepEqual(sceneActions(room, "#ff0000"), [
    {
      target: { rid: "lamp", rtype: "light" },
      action: { on: { on: true }, dimming: { brightness: 100 }, color: { xy: { x: 0.6401, y: 0.33 } } },
    },
    {
      target: { rid: "ceiling", rtype: "light" },
      action: { on: { on: true }, dimming: { brightness: 100 } },
    },
    {
      // Only switches on and off, so it has no brightness
      target: { rid: "plug", rtype: "light" },
      action: { on: { on: true } },
    },
  ]);
});

test("a light can have a color of its own", () => {
  const room = { colorLights: [{ id: "lamp" }, { id: "shelf" }], whiteLights: [] };
  const actions = sceneActions(room, "#ff0000", { shelf: "#0000ff" });
  assert.deepEqual(
    actions.map((action) => action.action.color.xy),
    [hexToXy("#ff0000"), hexToXy("#0000ff")]
  );
});

test("the harmony lights are the chosen ones still in the room, in the order they were chosen", () => {
  const room = { colorLights: [{ id: "a" }, { id: "b" }, { id: "c" }] };
  assert.deepEqual(
    harmonyLights(room, ["c", "gone", "a"]).map((light) => light.id),
    ["c", "a"]
  );
  assert.deepEqual(harmonyLights(room), []);
});

test("at least one light keeps the day's color", () => {
  const room = { colorLights: [{ id: "a" }, { id: "b" }] };
  assert.deepEqual(
    harmonyLights(room, ["b", "a"]).map((light) => light.id),
    ["b"]
  );
});

test("finds the scene it knows about, or else by its name and room", () => {
  const scenes = [
    { id: "a", metadata: { name: SCENE_NAME }, group: { rid: "hall" } },
    { id: "b", metadata: { name: "Relax" }, group: { rid: "living" } },
    { id: "c", metadata: { name: SCENE_NAME }, group: { rid: "living" } },
    { id: "mine", metadata: { name: "My own name" }, group: { rid: "living" } },
  ];
  assert.equal(findScene(scenes, "living", "mine").id, "mine");
  assert.equal(findScene(scenes, "living", "gone").id, "c");
  assert.equal(findScene(scenes, "living").id, "c");
  assert.equal(findScene(scenes, "nowhere"), undefined);
});

test("updates the scene it knows about, keeping a name of your own", async () => {
  const scenes = [{ id: "known", metadata: { name: "My own name" }, group: { rid: "living" } }];
  const bridge = fakeBridge({ scenes });
  const result = await updateScene(bridge, { roomId: "living", sceneId: "known" }, "#ff0000");
  assert.equal(result.sceneId, "known");
  assert.equal(result.created, false);
  const [[method, resource, body]] = bridge.calls;
  assert.equal(method, "put");
  assert.equal(resource, "scene/known");
  assert.equal(body.metadata, undefined);
  assert.equal(body.actions.length, 2);
});

test("renames a scene from before it was spelled color", async () => {
  const scenes = [{ id: "known", metadata: { name: "Daily colour" }, group: { rid: "living" } }];
  const bridge = fakeBridge({ scenes });
  await updateScene(bridge, { roomId: "living", sceneId: "known" }, "#ff0000");
  const [[, , body]] = bridge.calls;
  assert.deepEqual(body.metadata, { name: "Daily color" });
});

test("makes the scene the first time", async () => {
  const bridge = fakeBridge();
  const result = await updateScene(bridge, { roomId: "living" }, "#ff0000");
  assert.equal(result.sceneId, "new-scene");
  assert.equal(result.created, true);
  const [[method, resource, body]] = bridge.calls;
  assert.equal(method, "post");
  assert.equal(resource, "scene");
  assert.equal(body.metadata.name, "Daily color");
  assert.deepEqual(body.group, { rid: "living", rtype: "room" });
  // The bridge wants every light in the room, white ones too
  assert.deepEqual(
    body.actions.map((action) => action.target.rid),
    ["lamp", "ceiling"]
  );
});

test("uses the room's scene of the same name if the known one was deleted", async () => {
  const scenes = [{ id: "other", metadata: { name: SCENE_NAME }, group: { rid: "living" } }];
  const bridge = fakeBridge({ scenes });
  const result = await updateScene(bridge, { roomId: "living", sceneId: "gone" }, "#ff0000");
  assert.equal(result.sceneId, "other");
  assert.deepEqual(
    bridge.calls.map(([method, resource]) => [method, resource]),
    [["put", "scene/other"]]
  );
});

test("says so when the room has gone", async () => {
  await assert.rejects(updateScene(fakeBridge(), { roomId: "attic" }, "#ff0000"), /isn't on the bridge any more/);
});

test("the chosen lights get colors that go with the day's color, and the rest get the color", async () => {
  const hex = "#3fa2c1";
  const bridge = fakeBridge();
  const { harmony } = await updateScene(bridge, { roomId: "study", harmony: ["window", "desk"] }, hex);
  assert.equal(harmony.name, chooseHarmony(hex).name);
  assert.deepEqual(
    harmony.lights.map((light) => light.id),
    ["window", "desk"]
  );

  const [[, , body]] = bridge.calls;
  const xy = Object.fromEntries(body.actions.map(({ target, action }) => [target.rid, action.color.xy]));
  assert.deepEqual(xy.shelf, hexToXy(hex));
  assert.deepEqual(xy.window, hexToXy(harmony.colors[0]));
  assert.deepEqual(xy.desk, hexToXy(harmony.colors[1]));
  for (const color of harmony.colors) {
    assert.ok(getPalette(hex)[chooseHarmony(hex).key].includes(color));
  }
});

test("without harmony lights, every light gets the day's color", async () => {
  const bridge = fakeBridge();
  const { harmony } = await updateScene(bridge, { roomId: "study" }, "#3fa2c1");
  assert.equal(harmony, undefined);
  const [[, , body]] = bridge.calls;
  for (const { action } of body.actions) assert.deepEqual(action.color.xy, hexToXy("#3fa2c1"));
});
