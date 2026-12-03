// A scene built again after an edit (the editor's): it takes the lights of the one before (scene/reuse.js), so the GPU's
// shaders, made for those lights, stay; a light set again in place (setLight) is as one built so; the file's spots
// follow a thing moved in place (restate); what's let go tells the renderer (disposeTree's "dispose").
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { loadScene } from "../scene/build.js";
import { buildLights, setLight } from "../scene/lighting.js";
import { reusePool, reuseKind } from "../scene/reuse.js";
import { disposeTree } from "../core/kit.js";

const LIGHTS = [
  { name: "lamp", type: "point", at: [1, 2, 3], color: "#FF0000", power: 5, reach: 4 },
  { name: "spot", type: "spot", at: [0, 3, 0], look: [1, 0, 1], power: 8, angle: 30, soft: 0.2 },
  { name: "dim", type: "point", at: [4, 2, 0], power: 1, shadow: false },
];
const scene = (extra = {}) => ({ format: 1, id: "t", ground: { shape: "disc" }, lights: LIGHTS, ...extra });
const lightsOf = (root) => { const out = []; root.traverse((o) => { if (o.isLight) out.push(o); }); return out; };

test("a scene built again takes the lights of the one before: the same objects, as the file has them now", () => {
  const a = loadScene(scene());
  const before = a.stageLights.slice();
  const pool = reusePool(a.root);
  const now = structuredClone(LIGHTS);
  now[0] = { ...now[0], at: [2, 2, 2], color: "#00FF00", power: 7 };
  const b = loadScene(scene({ lights: now }), { reuse: pool });
  assert.equal(b.stageLights[0], before[0]);
  assert.equal(b.stageLights[1], before[1]);
  assert.equal(b.stageLights[2], before[2]);
  const l = b.stageLights[0];
  assert.equal(l.parent, b.root);
  assert.deepEqual(l.position.toArray(), [2, 2, 2]);
  assert.equal(l.color.getHexString(), "00ff00");
  assert.equal(l.intensity, 7);
  assert.equal(l.name, "lamp");
  assert.equal(l.userData.light, 0);
  assert.equal(b.stageLights[1].target.parent, b.root);   // (a spot's target: in the new one)
  // the old one let go: the lights it gave stay whole
  a.dispose();
  assert.equal(l.parent, b.root);
  assert.equal(lightsOf(a.root).length, 0);
});

test("a light only of the same kind and shadow: one that now casts shadows is a new one", () => {
  const casting = { ...LIGHTS[2] };
  delete casting.shadow;
  const a = loadScene(scene({ lights: [LIGHTS[0], LIGHTS[1], casting] }));
  const was = a.stageLights[2];
  assert.equal(was.castShadow, true);   // (a point light casts unless it says not: the strongest four)
  const b = loadScene(scene({ lights: [LIGHTS[0], LIGHTS[1], { ...casting, shadow: false }] }), { reuse: reusePool(a.root) });
  assert.notEqual(b.stageLights[2], was);
  assert.equal(b.stageLights[2].castShadow, false);
  assert.equal(reuseKind(b.stageLights[2]), "PointLight|false");
  assert.equal(reuseKind(new THREE.Mesh()), null);
});

test("what was in a light taken again stays in the old scene (disposed with it)", () => {
  const a = loadScene(scene());
  const extra = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  a.stageLights[0].add(extra);
  const pool = reusePool(a.root);
  loadScene(scene(), { reuse: pool });
  let inOld = false;
  a.root.traverse((o) => { if (o === extra) inOld = true; });
  assert.ok(inOld);
});

test("setLight in place: as the light would be built so", () => {
  const root = new THREE.Group();
  const [p, s] = buildLights(root, LIGHTS.slice(0, 2), { power: 0.5, color: "#0000FF" });
  const moved = [{ ...LIGHTS[0], at: [5, 1, 5], power: 10, reach: 2 }, { ...LIGHTS[1], angle: 45, look: [3, 0, 3] }];
  setLight(p, moved[0], { power: 0.5, color: "#0000FF" });
  setLight(s, moved[1], { power: 0.5, color: "#0000FF" });
  const [P, S] = buildLights(new THREE.Group(), moved, { power: 0.5, color: "#0000FF" });
  for (const [x, y] of [[p, P], [s, S]]) {
    assert.deepEqual(x.position.toArray(), y.position.toArray());
    assert.equal(x.color.getHex(), y.color.getHex());
    assert.equal(x.intensity, y.intensity);
    assert.equal(x.distance, y.distance);
  }
  assert.equal(p.intensity, 5);   // (× the look's lamps)
  assert.ok(Math.abs(s.angle - S.angle) < 1e-9);
  assert.deepEqual(s.target.position.toArray(), [3, 0, 3]);
});

test("restate: a thing moved in place, its spots where it is now", () => {
  const json = { format: 1, id: "t", ground: { shape: "disc" }, layout: [{ asset: "chair", x: 1, z: 1, spots: { seat: { at: [0, 0] } } }] };
  const s = loadScene(json);
  assert.equal(s.spots.seat.x, 1);
  const moved = structuredClone(json);
  moved.layout[0].x = 3;
  s.restate(moved);
  assert.equal(s.spots.seat.x, 3);
  assert.equal(s.data.spots.seat.x, 3);
});

test("disposeTree tells each object it's gone (the renderer lets go of what it kept for it)", () => {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  g.add(m);
  let told = 0;
  m.addEventListener("dispose", () => told++);
  disposeTree(g);
  assert.equal(told, 1);
});
