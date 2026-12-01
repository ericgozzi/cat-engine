// A scene's look (docs/roadmap.md phase 6; engine/scene/look.js, scene/environment.js): its sky, HDRI, fog and night.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { lookOf, lookAt, lookProblems, paintSky, paintedSkyColor, physicalSkyColors, HDRIS, LOOK_PROPS } from "../scene/look.js";
import { createEnvironment, hdriURL } from "../scene/environment.js";
import { validateScene } from "../scene/data.js";
import { untoneMapped, acesFilmic } from "../core/renderer.js";
import { ISLANDS } from "../content/islands/index.js";

const scene = (look, extra = {}) => ({ format: 1, id: "t", ground: { shape: "disc" }, look, ...extra });
const problems = (json) => validateScene(json).filter((p) => !p.warn);

test("no look: nothing (files from before it are as they were)", () => {
  assert.deepEqual(lookOf({ format: 1, id: "x" }), { sky: null, environment: null, fog: null, night: null, shadows: null, lamps: null, dark: null, quality: null, preset: null, weather: null });
  for (const s of Object.values(ISLANDS)) assert.ok(!problems(s).some((p) => p.path.startsWith("look")), s.id);
});

test("what a look leaves out is as usual", () => {
  const L = lookOf(scene({ sky: { kind: "painted" }, fog: { far: 50 } }));
  assert.equal(L.sky.top, "#7FB2E5");
  assert.equal(L.sky.clouds, 0.4);
  assert.deepEqual(L.fog, { near: 20, far: 50 });
  assert.equal(L.night.moon, true);   // (a sky: a night in it)
  assert.equal(lookOf(scene({ fog: { density: 0.05, color: "#AABBCC" } })).fog.density, 0.05);
  assert.equal(lookOf(scene({ fog: { density: 0.05 } })).night, null);   // (no sky, no HDRI: no stars)
  assert.equal(lookOf(scene({ environment: { hdri: "park" } })).environment.power, 1);
});

test("the look is checked", () => {
  assert.deepEqual(problems(scene({ sky: { kind: "painted", clouds: 0.2 }, environment: { hdri: "park", power: 1.5 }, fog: { near: 5, far: 30 }, night: { stars: 0.5, fireflies: 12 } })), []);
  const bad = problems(scene({ sky: { kind: "rainbow", top: "blue" }, environment: { power: -1 }, fog: { near: 30, far: 10 }, night: { fireflies: 2.5 } })).map((p) => p.path);
  for (const p of ["look.sky.kind", "look.sky.top", "look.environment.hdri", "look.environment.power", "look.fog.far", "look.night.fireflies"]) assert.ok(bad.includes(p), p);
  const keyed = scene({ fog: { far: 50 } }, { timeline: { length: 4, tracks: [{ target: "look", prop: "fog.far", keys: [[0, 50]] }, { target: "look", prop: "fog.thickness", keys: [[0, 1]] }] } });
  assert.deepEqual(problems(keyed).map((p) => p.path), ["timeline.tracks[1].prop"]);
  const errs = []; lookProblems("blue", (p, m) => errs.push(p)); assert.deepEqual(errs, ["look"]);
});

test("its numbers on the timeline: the look at a moment", () => {
  const json = scene({ sky: { kind: "painted", clouds: 0 }, fog: { near: 10, far: 80 } }, { timeline: { length: 10, tracks: [
    { target: "look", prop: "fog.far", keys: [[0, 80], [4, 20]] },
    { target: "look", prop: "sky.clouds", keys: [[0, 0], [10, 2]] },   // (past its most: held there)
    { target: "look", prop: "fog.density", keys: [[0, 0.1]] },          // (a fog by distance has none: left alone)
  ] } });
  assert.equal(lookAt(json, 0).fog.far, 80);
  assert.equal(lookAt(json, 2).fog.far, 50);
  assert.equal(lookAt(json, 6).fog.far, 20);
  assert.equal(lookAt(json, 9.99).sky.clouds <= 1, true);
  assert.equal(lookAt(json, 3).fog.density, undefined);
  assert.equal(lookAt(json, 14).fog.far, lookAt(json, 4).fog.far);   // (it loops)
  assert.ok(Object.keys(LOOK_PROPS).every((k) => /^((sky|environment|fog|night|shadows|lamps)\.\w+|dark)$/.test(k)));
});

test("the painted sky: its horizon, its top, the ground under it, clouds", () => {
  const sky = { top: "#204080", horizon: "#E0E0E0", ground: "#00FF00", clouds: 0 };
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 0.02);
  assert.ok(near(paintedSkyColor(sky, [1, 0, 0]), [0xE0 / 255, 0xE0 / 255, 0xE0 / 255]));
  assert.ok(near(paintedSkyColor(sky, [0, 1, 0]), [0x20 / 255, 0x40 / 255, 0x80 / 255]));
  assert.ok(near(paintedSkyColor(sky, [0, -1, 0]), [0, 1, 0]));
  // clouds: somewhere up there it's whiter than the clear sky
  const w = 64, h = 32, clear = paintSky(sky, w, h), cloudy = paintSky({ ...sky, clouds: 0.8 }, w, h);
  let whiter = 0;
  for (let i = 0; i < clear.length; i += 4) if (cloudy[i] > clear[i] + 0.1) whiter++;
  assert.ok(whiter > 20, `${whiter} cloudy pixels`);
  // the first row is the bottom (straight down: the ground), the last the top
  assert.ok(near([...clear.slice(0, 3)], [0, 1, 0]));
  assert.equal(clear.length, w * h * 4);
});

test("a physical sky's colours: blue by day, dark at night, warm at sunset", () => {
  const day = new THREE.Color(physicalSkyColors(1, 0).top), night = new THREE.Color(physicalSkyColors(-0.4, 0).top), low = new THREE.Color(physicalSkyColors(0.05, 0).horizon);
  assert.ok(day.b > day.r && day.b > 0.3);
  assert.ok(night.getHSL({}).l < 0.15);
  assert.ok(low.r > low.b);
});

test("the engine's HDRIs are there, and three reads them", () => {
  for (const h of HDRIS) {
    const url = new URL(hdriURL(h.id));
    assert.ok(url.pathname.endsWith(`/content/hdri/${h.id}.hdr`));
    const b = readFileSync(url), out = new HDRLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    assert.equal(out.width, 256); assert.equal(out.height, 128);
    assert.ok(b.length < 40000, `${h.id}: small`);
  }
  assert.ok(hdriURL("content/hdri/mine.hdr").endsWith("/content/hdri/mine.hdr"));
});

// a renderer as far as the look needs one: its tone mapping
const renderer = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1, isWebGPU: false, quality: { level: "low" } };

test("drawn: a painted sky behind, the fog its horizon's colour; nothing left when it's gone", async () => {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.05, 500);
  s.background = new THREE.Color("#FBF6EA");   // (the page's)
  const env = createEnvironment(s, { renderer });
  env.set(scene({ sky: { kind: "painted", horizon: "#C0D0E0" }, fog: { near: 10, far: 60 } }));
  env.update(cam, {});
  assert.ok(s.background.isDataTexture && s.background.mapping === THREE.EquirectangularReflectionMapping);
  assert.ok(env.drawsBackground);
  // the fog, tone-mapped, comes out as the horizon
  const shown = acesFilmic([s.fog.color.r, s.fog.color.g, s.fog.color.b]), want = new THREE.Color("#C0D0E0");
  [want.r, want.g, want.b].forEach((x, i) => assert.ok(Math.abs(shown[i] - x) < 0.01));
  assert.equal(s.fog.far, 60);
  // a flat camera: a flat picture of it
  env.update(new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), {});
  assert.ok(s.background.isDataTexture && s.background.mapping !== THREE.EquirectangularReflectionMapping);
  // at night: darker, stars and a moon
  env.update(cam, { night: 1 });
  assert.ok(s.backgroundIntensity < 0.3);
  assert.ok(env.group.getObjectByName("moon").visible);
  assert.ok(env.group.getObjectByName("stars").visible);
  // the editor outside Look: not drawn (the view's own background), the fog gone
  env.show({ sky: false, fog: false, night: false });
  assert.equal(s.background.getHexString(), "fbf6ea");
  assert.equal(s.fog, null);
  env.show({ sky: true, fog: true, night: true });
  // no look any more: the page's background again
  env.set(scene(undefined));
  assert.equal(s.background.getHexString(), "fbf6ea");
  assert.equal(s.fog, null);
  assert.ok(!env.drawsBackground);
  env.dispose();
  assert.ok(!s.children.includes(env.group));
});

test("drawn: a plain sky, with what isn't the look's left alone", () => {
  const s = new THREE.Scene(), env = createEnvironment(s, { renderer }), cam = new THREE.PerspectiveCamera();
  env.set(scene({ fog: { density: 0.04 } }));
  env.update(cam, {});
  assert.equal(s.background, null);   // (a fog, no sky: the background is the view's)
  s.background = new THREE.Color("#123456");   // (the editor's night preview, say)
  env.update(cam, { night: 0.5 });
  assert.equal(s.background.getHexString(), "123456");
  assert.ok(s.fog.isFogExp2 && s.fog.density === 0.04);
  env.set(scene({ sky: { kind: "color", color: "#336699" } }));
  assert.equal(s.background.getHexString(), new THREE.Color("#336699").lerp(new THREE.Color("#1B2340"), 0.5).getHexString());
});

test("the weather: one of WEATHERS, checked; each says its clouds, its fog and its light", async () => {
  const { WEATHERS } = await import("../scene/look.js");
  assert.equal(lookOf(scene({ weather: "rain", sky: { kind: "physical" } })).weather, "rain");
  assert.equal(lookOf(scene({ weather: "hail" })).weather, null);
  assert.ok(problems({ ...scene({ weather: "hail" }) }).some((p) => p.path === "look.weather"));
  for (const w of WEATHERS) { assert.ok(w.clouds >= 0 && w.clouds <= 1, w.id); assert.ok(w.sun.power >= 0 && w.sky.power >= 0, w.id); }
});
