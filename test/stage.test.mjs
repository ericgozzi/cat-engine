// A scene's stage: its own lights (point, spot; a timeline keys their power and moves them), its sun and sky, its
// camera, and what's wrong with them told.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";

const scene = {
  format: 1, id: "stageTest",
  ground: { shape: "disc", size: 6 },
  camera: { at: [6, 5, 6], look: [0, 0.5, 0], fov: 40 },
  lighting: { sun: { at: [4, 10, 2], color: "#FFE0C0", power: 1.5 }, sky: { power: 0.8 } },
  lights: [{ name: "lamp", at: [0, 2, 0], power: 4 }, { name: "spot", type: "spot", at: [2, 3, 0], look: [0, 0, 0], angle: 25 }],
  timeline: { length: 4, loop: false, tracks: [{ target: "lamp", prop: "power", keys: [[0, 0], [2, 8]] }, { target: "spot", prop: "x", keys: [[0, 2], [2, -2]] }] },
};

test("lights: built by name, their power and where they are keyed", () => {
  assert.deepEqual(E.validateScene(scene).filter((p) => !p.warn), []);
  const s = E.loadScene(scene);
  assert.equal(s.stageLights.length, 2);
  const lamp = s.find("lamp"), spot = s.find("spot");
  assert.ok(lamp.isPointLight && spot.isSpotLight);
  for (let k = 0; k < 120; k++) s.tick(k / 30, 1 / 30, {});   // (4 s)
  assert.ok(Math.abs(lamp.intensity - 8) < 1e-6, `the lamp at its last key (${lamp.intensity})`);
  assert.ok(Math.abs(spot.position.x + 2) < 1e-6);
  s.dispose();
});

test("the sun and the sky: the scene's, else as usual", () => {
  const L = E.lightingOf(scene);
  assert.equal(L.sun.power, 1.5);
  assert.equal(L.sky.color, E.LIGHTING.sky.color);   // (left out: as usual)
  assert.equal(L.sky.power, 0.8);
  assert.deepEqual(E.lightingOf({}).sun.at, E.LIGHTING.sun.at);
});

test("a wrong camera or light is told", () => {
  const bad = E.validateScene({ ...scene, camera: { at: [0, 1], look: [0, 0, 0], fov: 400 }, lights: [{ at: [0, 1, 2], type: "lamp" }] }).map((p) => p.path);
  assert.ok(bad.includes("camera") && bad.includes("camera.fov") && bad.includes("lights[0].type"));
});

test("cameras: the main one, each moved by its own keys, the cuts say which is live", () => {
  const json = {
    format: 1, id: "camsTest", ground: { shape: "disc", size: 6 },
    cameras: [{ name: "wide", at: [8, 6, 8], look: [0, 0, 0] }, { name: "close", at: [2, 1.5, 2], look: [0, 1, 0], fov: 25, main: true }],
    timeline: { length: 10, loop: false, tracks: [
      { target: "wide", keys: [[0, { at: [8, 6, 8], look: [0, 0, 0] }], [4, { at: [-8, 6, 8], look: [0, 0, 0] }]] },
      { target: "cuts", keys: [[0, "wide"], [5, "close"]] },
    ] },
  };
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
  assert.equal(E.mainCamera(json).name, "close");
  assert.equal(E.cameraAt(json, 1).name, "wide");                 // (the cut at 0)
  assert.deepEqual(E.cameraAt(json, 4.5).at, [-8, 6, 8]);         // (its keys moved it)
  const c = E.cameraAt(json, 6);
  assert.equal(c.name, "close");
  assert.equal(c.fov, 25);
  assert.equal(E.cameraAt({ ...json, timeline: undefined }, 6).name, "close");   // (no cuts: the main one)
  const bad = E.validateScene({ ...json, timeline: { ...json.timeline, tracks: [{ target: "cuts", keys: [[0, "nobody"]] }] } }).map((p) => p.path);
  assert.ok(bad.includes("timeline.tracks[0].keys[0]"));
});

test("an older file's one camera is a camera named camera (its timeline track too)", () => {
  const json = { format: 1, id: "old", camera: { at: [1, 2, 3], look: [0, 0, 0] }, timeline: { length: 4, tracks: [{ target: "camera", keys: [[0, { at: [5, 5, 5], look: [0, 0, 0] }]] }] } };
  assert.equal(E.camerasOf(json)[0].name, "camera");
  assert.deepEqual(E.cameraAt(json, 1).at, [5, 5, 5]);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn), []);
});
