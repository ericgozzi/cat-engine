// Lights (docs/roadmap.md phase 7): area lights, probes (bounce light), shadows (soft, under people, wide), the lamps,
// the look's dark and quality, and looks to start from (presets).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { lookOf, lookAt, lookProblems, lampsOf, presetPatch, presetFrom, LOOK_PRESETS, PRESET_PARTS, WIDE_FROM } from "../scene/look.js";
import { buildLights, areaLightsReady, LIGHT_TYPES, lightType, createLighting, MOONLIGHT, AREA_SHADOW_SHARE } from "../scene/lighting.js";
import { createEnvironment } from "../scene/environment.js";
import { loadScene } from "../scene/build.js";
import { validateScene } from "../scene/data.js";
import { atMost } from "../core/renderer.js";

const scene = (look, extra = {}) => ({ format: 1, id: "t", ground: { shape: "disc" }, look, ...extra });
const problems = (json) => validateScene(json).filter((p) => !p.warn);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test("the look's new parts: shadows, lamps, dark, quality, preset (left out: as before)", () => {
  const L = lookOf(scene({ shadows: { contact: 0.5 }, lamps: { power: 2 }, dark: 0.7, quality: "medium", preset: "studio" }));
  assert.deepEqual(L.shadows, { soft: 0.25, contact: 0.5, wide: "auto" });
  assert.deepEqual(L.lamps, { power: 2 });
  assert.equal(L.dark, 0.7);
  assert.equal(L.quality, "medium");
  assert.equal(L.preset, "studio");
  const none = lookOf(scene({ sky: { kind: "color" } }));
  assert.equal(none.shadows, null);
  assert.equal(none.lamps, null);
  assert.equal(none.dark, null);
  assert.deepEqual(lampsOf(scene({})), { power: 1, color: null });
  assert.deepEqual(lampsOf(scene({ lamps: { color: "#FF0000" } })), { power: 1, color: "#FF0000" });
});

test("wrong shadows, lamps, dark or quality are told", () => {
  const errs = [];
  lookProblems({ shadows: { soft: 2, wide: "yes" }, lamps: { power: -1, color: "red" }, dark: 3, quality: "ultra", preset: 4 }, (p) => errs.push(p));
  assert.deepEqual(errs.sort(), ["look.dark", "look.lamps.color", "look.lamps.power", "look.preset", "look.quality", "look.shadows.soft", "look.shadows.wide"]);
  assert.deepEqual(problems(scene({ shadows: { soft: 0.4, contact: 1, wide: true }, lamps: { power: 0 }, dark: 1, quality: "low" })), []);
});

test("keyed: how dark it is and how soft the shadows are, on the timeline", () => {
  const json = scene({ shadows: { soft: 0 }, dark: 0 }, { timeline: { length: 10, tracks: [
    { target: "look", prop: "dark", keys: [[0, 0], [5, 1]] },
    { target: "look", prop: "shadows.soft", keys: [[0, 0], [10, 1]] },
  ] } });
  assert.equal(lookAt(json, 0).dark, 0);
  assert.equal(lookAt(json, 5).dark, 1);
  assert.ok(lookAt(json, 5).shadows.soft > 0.4 && lookAt(json, 5).shadows.soft < 0.6);
  assert.deepEqual(problems(json), []);
});

test("looks to start from: each one valid, applied over the scene's (its quality kept, what it leaves out gone)", () => {
  const ids = new Set();
  for (const p of LOOK_PRESETS) {
    assert.ok(!ids.has(p.id) && p.label && p.icon); ids.add(p.id);
    const json = scene({ fog: { near: 1, far: 2 }, quality: "low", shadows: { wide: false } });
    const { look, lighting } = presetPatch(json, p);
    assert.equal(look.preset, p.id);
    assert.equal(look.quality, "low");
    assert.deepEqual(look.fog, p.look.fog);   // (candle dinner has none: gone)
    assert.deepEqual(problems({ ...json, look, lighting }), [], p.id);
  }
  assert.ok(LOOK_PRESETS.some((p) => p.look.dark === 1) && LOOK_PRESETS.some((p) => p.look.lamps));
  // saved as a project's own, and back
  const json = scene({ sky: { kind: "color", color: "#112233" }, shadows: { soft: 0.5 }, quality: "low", preset: "x" }, { lighting: { sun: { power: 1 } } });
  const mine = presetFrom(json, { label: "Mine", icon: "star" });
  assert.deepEqual(Object.keys(mine.look).sort(), ["shadows", "sky"]);
  assert.equal(mine.lighting.sun.power, 1);
  const back = presetPatch(scene({}), { id: "mine", ...mine });
  assert.deepEqual(back.look.sky, json.look.sky);
  assert.ok(PRESET_PARTS.every((k) => k in back.look === k in mine.look));
});

test("an area light: a panel facing where it shines, lit once its tables are in", async () => {
  const root = new THREE.Group();
  const [area, point, probe] = buildLights(root, [
    { name: "window", type: "area", at: [0, 1.5, -2], look: [0, 1.5, 0], width: 1.2, height: 1.6, power: 6 },
    { name: "bulb", at: [0, 2, 0] },
    { name: "room", type: "probe", at: [0, 1.3, 0], size: [5, 2.6, 4], power: 0.8 },
  ]);
  assert.ok(area.isRectAreaLight && near(area.width, 1.2) && near(area.height, 1.6) && area.intensity === 6);
  root.updateMatrixWorld(true);
  const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(area.quaternion);
  assert.ok(near(facing.z, 1, 1e-4), "it faces its look");
  assert.ok(point.isPointLight && point.intensity === 3);
  assert.ok(!probe.isLight && probe.userData.probe && probe.intensity === 0.8);
  assert.deepEqual(probe.userData.probe.size, [5, 2.6, 4]);
  await areaLightsReady();
  await new Promise((ok) => setTimeout(ok, 0));
  assert.equal(area.layers.mask, 1);
  assert.equal(THREE.UniformsLib.LTC_FLOAT_1?.isDataTexture, true);
  assert.equal(lightType({ type: "area" }).aims, true);
  assert.equal(LIGHT_TYPES.length, 4);
  assert.deepEqual(problems(scene(undefined, { lights: [{ name: "a", type: "area", at: [0, 1, 0], width: 2 }, { name: "p", type: "probe", at: [0, 1, 0], size: [3, 2, 3] }] })), []);
  const bad = problems(scene(undefined, { lights: [{ type: "area", at: [0, 1, 0], width: 0 }, { type: "probe", at: [0, 1, 0], size: [3, 2] }] })).map((p) => p.path);
  assert.deepEqual(bad, ["lights[0].width", "lights[1].size"]);
});

test("the look's lamps: every lamp's power times it, its colour halfway to it; keys too", () => {
  const json = scene({ lamps: { power: 2, color: "#FF0000" } }, {
    lights: [{ name: "lamp", at: [0, 2, 0], color: "#FFFFFF", power: 3 }],
    timeline: { length: 4, loop: false, tracks: [{ target: "lamp", prop: "power", keys: [[0, 1], [4, 5]] }] },
  });
  const s = loadScene(json), lamp = s.find("lamp");
  assert.equal(lamp.intensity, 6);
  assert.ok(near(lamp.color.r, 1) && lamp.color.g < 0.6 && lamp.color.g > 0.1);
  for (let k = 0; k < 130; k++) s.tick(k / 30, 1 / 30, {});
  assert.ok(near(lamp.intensity, 10), `its last key, times 2 (${lamp.intensity})`);
  s.dispose();
  // no lamps in the look: as before
  const old = loadScene(scene(undefined, { lights: [{ name: "lamp", at: [0, 2, 0], power: 3 }] }));
  assert.equal(old.find("lamp").intensity, 3);
  old.dispose();
});

// a renderer as far as the look needs one
const renderer = (level = "high") => ({ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, isWebGPU: false, quality: { level, shadowSize: 2048 } });
function sunLight() {
  const sun = new THREE.DirectionalLight();
  sun.position.set(-6, 14, 8);
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  return sun;
}
function ground(size) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, 0.2, size), new THREE.MeshStandardMaterial()));
  return g;
}

test("shadows: the sun's box round the scene, soft edges; as before without them", () => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), sun = sunLight();
  s.add(sun, sun.target);
  const env = createEnvironment(s, { renderer: renderer() }), root = ground(6);
  s.add(root);
  env.set(scene({ shadows: { soft: 0.6 } }));
  env.setArea(root);
  env.update(cam, { sun });
  const c = sun.shadow.camera;
  assert.ok(c.right - c.left < 14 && c.right - c.left > 6, `fitted round 6 m (${c.right - c.left})`);
  assert.ok(sun.shadow.radius > 1);
  const soft = sun.shadow.radius;
  env.set(scene({ shadows: { soft: 0.1 } }));
  env.update(cam, { sun });
  assert.ok(sun.shadow.radius < soft);
  // no shadows in the look: the sun as the view had it
  env.set(scene({}));
  env.update(cam, { sun });
  assert.deepEqual([c.left, c.right, c.near, c.far, sun.shadow.radius], [-14, 14, 1, 60, 1]);
  env.dispose();
});

test("wide shadows: two cascades for a big scene (the sun's own off meanwhile), none on low", async () => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), sun = sunLight();
  s.add(sun, sun.target);
  const env = createEnvironment(s, { renderer: renderer() }), root = ground(WIDE_FROM + 10);
  s.add(root);
  env.set(scene({ shadows: {} }));
  env.setArea(root);
  env.update(cam, { sun });
  for (let i = 0; i < 20 && !env.group.getObjectByName("sun (wide shadows)"); i++) await new Promise((ok) => setTimeout(ok, 20));
  env.update(cam, { sun });
  const wide = env.group.getObjectByName("sun (wide shadows)");
  assert.ok(wide?.isSunLight && wide.visible && wide.castShadow);
  assert.equal(sun.layers.mask, 0);
  assert.equal(wide.intensity, sun.intensity);
  env.set(scene({ shadows: { wide: false } }));
  env.update(cam, { sun });
  assert.ok(!wide.visible);
  assert.equal(sun.layers.mask, 1);
  env.dispose();
  // a phone (low): never
  const env2 = createEnvironment(s, { renderer: renderer("low") });
  env2.set(scene({ shadows: { wide: true } }));
  env2.setArea(root);
  env2.update(cam, { sun });
  await new Promise((ok) => setTimeout(ok, 50));
  env2.update(cam, { sun });
  assert.equal(env2.group.getObjectByName("sun (wide shadows)"), undefined);
  assert.equal(sun.layers.mask, 1);
  env2.dispose();
});

test("a soft dark spot under each character, as dark as contact says", () => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), root = ground(6);
  const cat = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.3));
  cat.add(body); cat.traverse((o) => { o.userData.character = "cat"; });
  root.add(cat); s.add(root);
  const env = createEnvironment(s, { renderer: renderer() });
  env.set(scene({ shadows: { contact: 0.8 } }));
  env.setArea(root);
  env.update(cam, { dt: 0.016 });
  const spot = cat.children.find((o) => o.userData.contact);
  assert.ok(spot?.visible && spot.material.opacity > 0.3);
  assert.equal(cat.children.filter((o) => o.userData.contact).length, 1);
  assert.equal(body.children.length, 0);   // (on the character, not on each of its parts)
  env.set(scene({ shadows: { contact: 0 } }));
  env.update(cam, { dt: 0.016 });
  assert.ok(!spot.visible);
  env.dispose();
  assert.equal(cat.children.filter((o) => o.userData.contact).length, 0);
});

test("quality: the look's is the most a page draws at", () => {
  assert.equal(atMost("high", "low"), "low");
  assert.equal(atMost("low", "high"), "low");
  assert.equal(atMost("medium", null), "medium");
  assert.equal(atMost("high", "auto"), "high");
});

test("an area light with shadows: a soft spot on its panel carries part of its light, keys and all", () => {
  const root = new THREE.Group();
  const [area] = buildLights(root, [{ name: "window", type: "area", at: [0, 2, 0], look: [0, 0, 0], width: 2, height: 0.5, power: 5, color: "#FFFFFF", shadow: true }]);
  const spot = area.children.find((o) => o.isSpotLight);
  assert.ok(spot?.castShadow && spot.target === area.target);
  assert.ok(near(area.color.r, 1 - AREA_SHADOW_SHARE));   // (the panel draws its share)
  root.updateMatrixWorld(true);
  assert.ok(near(spot.intensity, 5 * AREA_SHADOW_SHARE * 2 * 0.5));
  area.intensity = 10;   // (a key of its power)
  root.updateMatrixWorld(true);
  assert.ok(near(spot.intensity, 10 * AREA_SHADOW_SHARE * 2 * 0.5));
  assert.equal(problems(scene(undefined, { lights: [{ name: "w", type: "area", at: [0, 2, 0], shadow: true }] })).length, 0);
  // without shadow: no spot, the panel's whole colour
  const [plain] = buildLights(new THREE.Group(), [{ type: "area", at: [0, 2, 0], color: "#FFFFFF" }]);
  assert.ok(!plain.children.length && near(plain.color.r, 1));
});

test("night: the sun and the sky go towards moonlight", () => {
  const s = new THREE.Scene(), L = createLighting(s), json = scene(undefined, { lighting: { sun: { power: 2 }, sky: { power: 1 } } });
  L.set(json);
  assert.equal(L.sun.intensity, 2);
  L.set(json, 1);
  assert.ok(near(L.sun.intensity, 0.4) && near(L.sky.intensity, 0.55));
  assert.equal(L.sun.color.getHexString(), new THREE.Color(MOONLIGHT.sun).getHexString());
});

test("bounce light: baked again by itself when the light in the room changes, and when the scene is built again", async () => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
  const r = { ...renderer(), initialized: true };   // (a pretend renderer: each bake fails at once, which counts as done)
  const env = createEnvironment(s, { renderer: r });
  const build = () => { const root = ground(6); buildLights(root, [{ name: "room", type: "probe", at: [0, 1.3, 0], size: [2, 2, 2] }, { name: "lamp", at: [0, 2, 0], power: 3 }]); s.add(root); return root; };
  let root = build();
  env.set(scene({}));
  env.setArea(root);
  const warn = console.warn; console.warn = () => {};
  try {
    const run = async (secs) => { for (let t = 0; t < secs; t += 0.1) { env.update(cam, { dt: 0.1 }); await new Promise((ok) => setTimeout(ok, 0)); } };
    for (let i = 0; i < 40 && !env.group.getObjectByName("bounce: room"); i++) await run(0.2);
    await run(1);
    assert.ok(env.group.getObjectByName("bounce: room"));
    assert.equal(env.baking, 0);
    const grid = env.group.getObjectByName("bounce: room"), bake = grid.bake.bind(grid);
    let bakes = 0;
    grid.bake = (...a) => { bakes++; return bake(...a); };
    await run(2);
    assert.equal(bakes, 0, "nothing changed: not again");
    // a lamp much brighter: baked again, once it has stayed so
    root.getObjectByName("lamp").intensity = 30;
    await run(2);
    assert.ok(bakes > 0, "it was baked again");
    assert.equal(env.baking, 0);
    // the scene built again: again
    s.remove(root); root = build(); env.setArea(root);
    assert.ok(env.baking > 0);
  } finally { console.warn = warn; env.dispose(); }
});
