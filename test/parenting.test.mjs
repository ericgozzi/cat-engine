// Spots, places and walking points put on a placed thing and taken off again (the editor's Ctrl P / Alt P): they stay
// where they are, and from then on move and turn with it.   npm test
import { reframe } from "../packages/walking/index.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";

const sofa = { asset: "sofa", name: "sofa", x: 2, z: 1, y: 0.4, turn: 0.7 };
const scene = {
  format: 1, id: "parentTest",
  layout: [sofa],
  spots: { sit: { at: [2.5, 1.2], face: 1.2, pose: "sofa", node: "door" }, stand: { at: [3, 3] } },
  paths: { nodes: { door: [0.5, 0.5] } },
  places: { lamp: [1.5, 0.8, 0.9], flat: [3, 2], rail: { points: [[1, 1], { at: [2, 0.5, 1], tall: true }], turn: 0.3 } },
};
const close = (a, b, what) => assert.ok(Math.abs(a - b) < 2e-3, `${what}: ${a} ≠ ${b}`);
function same(a, b) {
  for (const [k, sp] of Object.entries(a.spots)) { close(sp.x, b.spots[k].x, `${k} x`); close(sp.z, b.spots[k].z, `${k} z`); close(sp.y, b.spots[k].y, `${k} y`); assert.equal(sp.face === null, b.spots[k].face === null); if (sp.face !== null) close(sp.face, b.spots[k].face, `${k} face`); }
  for (const [k, n] of Object.entries(a.nodes)) { close(n[0], b.nodes[k][0], `${k} x`); close(n[1], b.nodes[k][1], `${k} z`); }
  for (const [k, p] of Object.entries(a.places)) {
    // (one made of points: its points are where it is, its own x y z is just its frame's)
    for (const c of p.points.length ? ["turn"] : ["x", "y", "z", "turn"]) close(p[c], b.places[k][c], `${k} ${c}`);
    p.points.forEach((q, j) => { for (const c of ["x", "y", "z"]) close(q[c], b.places[k].points[j][c], `${k} point ${j} ${c}`); assert.equal(q.tall, b.places[k].points[j].tall); });
  }
}
// what the editor does: the value out of one holder, into the other
function move(s, key, name, to) {
  const out = structuredClone(s), own = key === "nodes" ? out.paths.nodes : out[key];
  const from = out.layout.find((it) => it[key]?.[name] !== undefined) || null, holder = from ? from[key] : own;
  const v = reframe(key, holder[name], from, to === null ? null : out.layout[to]);
  delete holder[name];
  (to === null ? own : (out.layout[to][key] ??= {}))[name] = v;
  return out;
}

test("onto a placed thing and off again: everything stays where it is", () => {
  const before = E.resolveScene(scene);
  let s = scene;
  for (const [key, name] of [["spots", "sit"], ["spots", "stand"], ["nodes", "door"], ["places", "lamp"], ["places", "flat"], ["places", "rail"]]) s = move(s, key, name, 0);
  assert.deepEqual(Object.keys(s.spots), []);
  assert.deepEqual(Object.keys(s.layout[0].places).sort(), ["flat", "lamp", "rail"]);
  same(before, E.resolveScene(s));
  for (const [key, name] of [["spots", "sit"], ["spots", "stand"], ["nodes", "door"], ["places", "lamp"], ["places", "flat"], ["places", "rail"]]) s = move(s, key, name, null);
  same(before, E.resolveScene(s));
  assert.equal(s.spots.stand.face, undefined);          // (none given: still none)
  assert.equal(s.places.flat.length, 2);                // (on the floor: still [x, z])
  assert.deepEqual(E.validateScene(s).filter((p) => !p.warn), []);
});

test("on a thing, they move and turn with it", () => {
  const s = move(scene, "spots", "sit", 0);
  s.layout[0] = { ...s.layout[0], x: 5, turn: 0.7 + Math.PI / 2 };
  const sp = E.resolveScene(s).spots.sit, was = E.resolveScene(scene).spots.sit;
  close(sp.rot, was.rot + Math.PI / 2, "turned with it");
  // (as far from the thing as before)
  close(Math.hypot(sp.x - 5, sp.z - 1), Math.hypot(was.x - 2, was.z - 1), "distance");
});
