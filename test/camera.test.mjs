// A camera's settings (scene/lighting.js CAMERA_SETTINGS): what it is when it doesn't say, keyed and blended, put on a
// three.js camera (applyCamera), taken off again (releaseCamera), and the scene file's check.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CAMERA_SETTINGS, cameraPose, applyCamera, releaseCamera } from "../scene/lighting.js";
import { validateScene } from "../scene/data.js";

const cam = { name: "cam", at: [0, 2, 10], look: [0, 1, 0] };

test("a camera's settings: its own, else as usual", () => {
  const p = cameraPose({}, { ...cam, zoom: 2, roll: 10 });
  assert.equal(p.zoom, 2);
  assert.equal(p.roll, 10);
  assert.equal(p.exposure, CAMERA_SETTINGS.exposure);
  assert.equal(p.fov, CAMERA_SETTINGS.fov);
});

test("keyed: the timeline blends each setting from one key to the next", () => {
  const timeline = { length: 4, tracks: [{ target: "cam", keys: [[0, { at: cam.at, look: cam.look, zoom: 1, roll: 0, exposure: 1 }], [2, { at: cam.at, look: cam.look, zoom: 3, roll: 20, exposure: 2 }]] }] };
  const mid = cameraPose({ timeline }, cam, 1);
  assert.ok(mid.zoom > 1 && mid.zoom < 3, `zoom ${mid.zoom}`);
  assert.ok(mid.roll > 0 && mid.roll < 20, `roll ${mid.roll}`);
  assert.equal(cameraPose({ timeline }, cam, 2).zoom, 3);
});

test("applyCamera: zoom, roll, shift, near and far, exposure; releaseCamera: back", () => {
  const c = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 500), renderer = { toneMappingExposure: 1.2 };
  applyCamera(c, { ...cam, zoom: 2, roll: 15, shiftY: 0.1, near: 0.5, far: 80, exposure: 2 }, { renderer });
  assert.equal(c.zoom, 2);
  assert.equal(c.near, 0.5);
  assert.equal(c.far, 80);
  assert.ok(c.view?.enabled, "shifted");
  assert.ok(Math.abs(c.up.x) > 0.1, "rolled (its up leans)");
  assert.ok(Math.abs(renderer.toneMappingExposure - 2.4) < 1e-9);
  releaseCamera(c, { renderer });
  assert.equal(c.zoom, 1);
  assert.ok(!c.view?.enabled);
  assert.deepEqual(c.up.toArray(), [0, 1, 0]);
  assert.equal(renderer.toneMappingExposure, 1.2);
});

test("shake: it moves with time, the same each time", () => {
  const a = new THREE.PerspectiveCamera(), b = new THREE.PerspectiveCamera();
  applyCamera(a, { ...cam, shake: 1 }, { t: 1 });
  applyCamera(b, { ...cam, shake: 1 }, { t: 1 });
  assert.deepEqual(a.position.toArray(), b.position.toArray());
  applyCamera(b, { ...cam, shake: 1 }, { t: 2 });
  assert.notDeepEqual(a.position.toArray(), b.position.toArray());
});

test("the file is checked: a camera's settings in their ranges", () => {
  const bad = JSON.stringify(validateScene({ format: 1, cameras: [{ ...cam, shake: 3, near: 10, far: 5 }] }));
  assert.match(bad, /cameras\[0\]\.shake/);
  assert.match(bad, /cameras\[0\]\.near/);
  assert.doesNotMatch(JSON.stringify(validateScene({ format: 1, cameras: [{ ...cam, zoom: 2, roll: -10, exposure: 1.5 }] })), /cameras\[0\]\./);
});

test("iso: flat, from far back through a very long lens; what it looks at as big as before", () => {
  const p = new THREE.PerspectiveCamera(35, 16 / 9), f = new THREE.PerspectiveCamera(35, 16 / 9);
  applyCamera(p, { ...cam, fov: 35 });
  applyCamera(f, { ...cam, fov: 35, projection: "iso" });
  assert.ok(f.fov < 2, `a long lens: ${f.fov}`);
  const look = new THREE.Vector3(...cam.look), half = (c) => c.position.distanceTo(look) * Math.tan((c.fov * Math.PI) / 360);
  assert.ok(Math.abs(half(p) - half(f)) < 1e-6, "the same frame round what it looks at");
  // the same way: from the camera's side
  const a = new THREE.Vector3(...cam.at).sub(look).normalize(), b = f.position.clone().sub(look).normalize();
  assert.ok(a.dot(b) > 0.9999);
  assert.ok(f.far > f.position.distanceTo(look) && f.near < f.position.distanceTo(look));
  // zoom: closer, in iso too
  const z = new THREE.PerspectiveCamera(35, 16 / 9);
  applyCamera(z, { ...cam, fov: 35, projection: "iso", zoom: 2 });
  assert.ok(Math.abs(half(z) - half(p) / 2) < 1e-6);
});
