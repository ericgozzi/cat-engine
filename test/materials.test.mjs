// Physical materials (docs/roadmap.md phase 9): the new finishes, relief from patterns, pictures, the old finishes as
// they were.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { finishLook, materialLook, standardMaterial, FINISHES, FINISH_INFO, reliefOf, needsUVs, seeThrough, textureURL } from "../core/materials.js";
import { partMesh } from "../core/parts.js";
import { loadScene } from "../scene/build.js";

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const mesh = (material, part = {}) => partMesh({ shape: "box", size: [1, 1, 1], ...part }, material?.color || "#808080", null, null, material);

test("the first five finishes are as they were", () => {
  assert.deepEqual(finishLook({}).o, { roughness: 0.82, metalness: 0 });
  assert.deepEqual(finishLook({ finish: "shiny" }).o, { roughness: 0.35, metalness: 0 });
  assert.deepEqual(finishLook({ finish: "metal" }).o, { roughness: 0.3, metalness: 0.7 });
  assert.deepEqual(finishLook({ finish: "glass" }).o, { roughness: 0.1, metalness: 0, transparent: true, opacity: 0.45 });
  assert.equal(finishLook({ finish: "glow" }, "#FF0000").o.emissive, "#FF0000");
  for (const f of ["matte", "shiny", "metal", "glass", "glow"]) assert.equal(finishLook({ finish: f }).type, "standard");
  const m = mesh({ id: "x", color: "#808080", finish: "shiny", rough: 0.2 });
  assert.ok(m.material.isMeshStandardMaterial && !m.material.isMeshPhysicalMaterial && m.material.roughness === 0.2);
});

test("the new finishes: three's physical material, and a toon one", () => {
  assert.equal(FINISHES.length, 11);
  assert.ok(FINISHES.every((f) => FINISH_INFO[f]?.label));
  const v = mesh({ id: "velvet", color: "#802040", finish: "velvet" }).material;
  assert.ok(v.isMeshPhysicalMaterial && v.sheen === 1 && v.sheenColor.r > v.color.r);
  const g = mesh({ id: "g", finish: "glazed", coat: 0.5 }).material;
  assert.ok(g.isMeshPhysicalMaterial && g.clearcoat === 0.5);
  const clear = mesh({ id: "c", finish: "clear", ior: 1.33 });
  assert.ok(clear.material.transmission === 1 && near(clear.material.ior, 1.33) && clear.material.thickness > 0);
  assert.equal(clear.castShadow, false);
  const b = mesh({ id: "b", finish: "bubble" }).material;
  assert.ok(b.iridescence === 1 && b.transmission === 1);
  const br = mesh({ id: "br", finish: "brushed" }).material;
  assert.ok(br.anisotropy === 0.8 && br.metalness === 0.8);
  const t = mesh({ id: "t", finish: "toon", steps: 4 }).material;
  assert.ok(t.isMeshToonMaterial && t.gradientMap.image.width === 4);
  assert.ok(seeThrough("clear") && seeThrough("bubble") && !seeThrough("velvet"));
  // a part's own finish (no material) too
  assert.ok(partMesh({ shape: "ball", size: [1, 1, 1], finish: "velvet" }, "#336699", null, null, null).material.isMeshPhysicalMaterial);
  // on its own: a floor of glazed tiles
  const floor = standardMaterial({ color: "#FFFFFF", finish: "glazed", pattern: { kind: "tiles", size: 0.2 } });
  assert.ok(floor.isMeshPhysicalMaterial && floor.clearcoat === 1 && floor.map);
});

test("shared as before: the same material, the same three.js material", () => {
  const oak = { id: "oak", color: "#C99A66", finish: "velvet" };
  assert.equal(mesh(oak).material, mesh(oak).material);
  const tiles = { id: "tiles", color: "#FFFFFF", pattern: { kind: "tiles", size: 0.15 }, relief: 0.5 };
  assert.equal(mesh(tiles).material, mesh(tiles).material);
  assert.notEqual(mesh(tiles).material, mesh({ ...tiles, relief: 0.8 }).material);
});

test("relief: the pattern's depth as a normal and a roughness map (none: as before)", () => {
  const bricks = { id: "brick", color: "#B5553E", pattern: { kind: "bricks", size: 0.5 } };
  assert.equal(reliefOf(bricks), 0);
  const flat = mesh(bricks).material;
  assert.ok(flat.map && !flat.normalMap && !flat.roughnessMap);
  const deep = mesh({ ...bricks, relief: 0.7 }).material;
  assert.ok(deep.normalMap?.isDataTexture && deep.roughnessMap?.isDataTexture);
  assert.ok(near(deep.normalMap.repeat.x, 2));   // (laid on in metres, as the pattern)
  assert.equal(reliefOf({ relief: 0.7 }), 0);   // (no pattern: nothing to lift)
});

test("pictures: a colour, a normal, a roughness image, laid on in metres", () => {
  const m = { id: "oakPic", color: "#FFFFFF", image: { color: "content/textures/oak.jpg", normal: "content/textures/oak_n.png", size: 2 } };
  assert.ok(needsUVs(m) && !needsUVs({ color: "#FFFFFF" }));
  const L = materialLook(m, "#FFFFFF");
  assert.ok(L.o.map && L.o.normalMap && !L.o.roughnessMap);
  assert.equal(L.o.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(L.o.normalMap.colorSpace, THREE.NoColorSpace);
  assert.ok(near(L.o.map.repeat.x, 0.5));
  const box = mesh(m);
  assert.ok(box.geometry.attributes.uv && box.material.map);
  assert.ok(textureURL("content/textures/oak.jpg").endsWith("/content/textures/oak.jpg"));
  assert.ok(textureURL("engine/content/textures/x.png").endsWith("/content/textures/x.png"));
});

test("a scene's own floor and walls take the new finishes and relief", () => {
  const s = loadScene({ format: 1, id: "t",
    materials: { tile: { id: "tile", color: "#DDE6EE", finish: "glazed", pattern: { kind: "tiles", size: 0.2 }, relief: 0.6 } },
    walls: [{ a: [0, 0], b: [3, 0], kind: "ext" }, { a: [3, 0], b: [3, 3], kind: "ext" }, { a: [3, 3], b: [0, 3], kind: "ext" }, { a: [0, 3], b: [0, 0], kind: "ext" }],
    rooms: { kitchen: { label: "Kitchen", rect: [0, 0, 3, 3], material: "@tile" } } });
  let found = null;
  s.root.traverse((o) => { if (o.material?.isMeshPhysicalMaterial && o.material.clearcoat === 1) found = o; });
  assert.ok(found, "a glazed floor");
  assert.ok(found.material.normalMap && found.geometry.attributes.uv);
  s.dispose();
});
