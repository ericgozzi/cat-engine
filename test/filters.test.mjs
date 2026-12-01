// A camera's filters (docs/roadmap.md phase 8; engine/scene/filters.js, core/post.js): the data, keys, validation,
// and drawing without them where the renderer can't.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { FILTERS, FILTER_KINDS, FILTER_PROPS, filterOf, filtersOf, drawOrder, forQuality, filterKeyed } from "../scene/filters.js";
import { filtersAt, cameraPose, cameraAt } from "../scene/lighting.js";
import { validateScene } from "../scene/data.js";
import { createPost, canFilter } from "../core/post.js";
import { ISLANDS } from "../content/islands/index.js";

const cam = (filters, extra = {}) => ({ name: "main", at: [5, 4, 5], look: [0, 0, 0], filters, ...extra });
const scene = (cameras, timeline) => ({ format: 1, id: "t", ground: { shape: "disc" }, cameras, ...(timeline ? { timeline } : {}) });
const problems = (json) => validateScene(json).filter((p) => !p.warn);

test("no filters: nothing (files from before them are as they were)", () => {
  assert.deepEqual(filtersOf({ name: "a", at: [0, 0, 0], look: [1, 0, 0] }), []);
  assert.deepEqual(filtersOf(null), []);
  for (const s of Object.values(ISLANDS)) assert.ok(!problems(s).some((p) => p.path.includes("filters")), s.id);
});

test("a filter: its numbers as usual unless it says, kept within their range; on unless off", () => {
  const b = filterOf({ kind: "bloom", power: 2 });
  assert.equal(b.on, true);
  assert.equal(b.power, 2);
  assert.equal(b.reach, FILTERS.bloom.keys.reach.value);
  assert.equal(filterOf({ kind: "bloom", power: 99 }).power, FILTERS.bloom.keys.power.max);
  assert.equal(filterOf({ kind: "grain", on: false }).on, false);
  assert.equal(filterOf({ kind: "lines" }).color, "#2A2420");
  assert.equal(filterOf({ kind: "focus", focus: "fox" }).focus, "fox");
  assert.equal(filterOf({ kind: "bloom", focus: "fox" }).focus, null);   // (only the focus kinds follow a thing)
  assert.equal(filterOf({ kind: "sparkle-o-matic" }), null);
});

test("every kind has a label with an icon, a tip, a stage and keys with a default inside their range", () => {
  for (const k of FILTER_KINDS) {
    const F = FILTERS[k];
    assert.match(F.label, /^:[\w-]+: \S/, k);
    assert.ok(F.tip && ["light", "picture"].includes(F.stage), k);
    for (const [n, K] of Object.entries(F.keys)) assert.ok(K.min <= K.value && K.value <= K.max, `${k}.${n}`);
  }
  assert.equal(FILTER_PROPS["filter.bloom.power"].label, "Glow: power");
  assert.equal(FILTER_PROPS["filter.focus.distance"].label, "Focus: distance (m)");
});

test("the order drawn: the light ones first in their own order, then the picture ones as listed; one of each kind", () => {
  const list = filtersOf(cam([{ kind: "vignette" }, { kind: "bloom" }, { kind: "grain" }, { kind: "shade" }, { kind: "bloom", power: 3 }, { kind: "lines", on: false }]));
  assert.deepEqual(list.map((f) => f.kind), ["vignette", "bloom", "grain", "shade", "lines"]);   // (the second bloom left out)
  assert.deepEqual(drawOrder(list).map((f) => f.kind), ["shade", "bloom", "vignette", "grain"]);   // (lines: off)
  assert.deepEqual(forQuality(drawOrder(list), "low").map((f) => f.kind), ["bloom", "vignette", "grain"]);   // (heavy ones off on low)
  assert.equal(forQuality(drawOrder(list), "medium").length, 4);
});

test("keys: a filter's number on the timeline, without disturbing where the camera is", () => {
  const json = scene([cam([{ kind: "bloom", power: 0.5 }])], { length: 10, tracks: [
    { target: "main", prop: "filter.bloom.power", keys: [[0, 0], [4, 2]] },
    { target: "main", keys: [[0, { at: [1, 2, 3], look: [0, 0, 0] }]] }] });
  assert.equal(filtersAt(json, json.cameras[0], 2).find((f) => f.kind === "bloom").power, 1);
  assert.equal(filtersAt(json, json.cameras[0], 8).find((f) => f.kind === "bloom").power, 2);
  assert.equal(filtersOf(json.cameras[0])[0].power, 0.5);   // (its own value, unkeyed)
  assert.deepEqual(cameraPose(json, json.cameras[0], 0).at, [1, 2, 3]);   // (the filter's track first: the pose still from its own)
  assert.deepEqual(cameraAt(json, 0).at, [1, 2, 3]);
  assert.ok(filterKeyed(json, "main", "filter.bloom.power"));
  assert.ok(!filterKeyed(json, "main", "filter.bloom.reach"));
  assert.deepEqual(problems(json), []);
});

test("the file is checked: kinds, numbers, colours, repeats, a thing to follow, a track's prop", () => {
  const bad = problems(scene([cam([{ kind: "nope" }, { kind: "bloom", power: -1 }, { kind: "bloom" }, { kind: "lines", color: "red" }, { kind: "grain", on: "yes" }, { kind: "vignette", focus: "fox" }, { kind: "grade", glow: 1 }])],
    { length: 5, tracks: [{ target: "main", prop: "filter.bloom.nope", keys: [] }] })).map((p) => p.path);
  for (const p of ["cameras[0].filters[0].kind", "cameras[0].filters[1].power", "cameras[0].filters[2].kind", "cameras[0].filters[3].color", "cameras[0].filters[4].on", "cameras[0].filters[5].focus", "cameras[0].filters[6].glow", "timeline.tracks[0].prop"])
    assert.ok(bad.includes(p), p);
  assert.deepEqual(problems(scene([cam([{ kind: "focus", focus: "bench", range: 2 }, { kind: "tiltShift", at: 0.4 }, { kind: "halftone", angle: 30 }])])), []);
});

test("scene/filters.js imports nothing (scene/data.js uses it: no import cycle through the timeline, which hung the editor's server)", () => {
  assert.doesNotMatch(readFileSync(new URL("../scene/filters.js", import.meta.url), "utf8"), /^import /m);
});

test("a renderer that can't draw filters draws the scene as it is", () => {
  const drawn = [], renderer = { isWebGPU: false, render: (s, c) => drawn.push([s, c]) };
  const sc = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const post = createPost(renderer, sc);
  post.render(camera, filtersOf(cam([{ kind: "bloom" }])));
  assert.deepEqual(drawn, [[sc, camera]]);
  assert.equal(post.drawing, false);
  assert.equal(canFilter(renderer), false);
  assert.equal(canFilter({ isWebGPU: true, isNoRenderer: true }), false);
  assert.equal(canFilter({ isWebGPU: true }), true);
});
