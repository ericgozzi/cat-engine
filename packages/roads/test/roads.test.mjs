// The roads plugin on its own (no engine): its lines, lanes and crossings, its checks, its part of the walking network.
// The engine's own tests build roads in scenes and worlds (the engine's test/roads, lanes, connected).   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import plugin, { roadLine, roadLanes, roadCrossings, roadLength, LANE_USES } from "../index.js";

const helpers = () => {
  const out = [];
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  return { out, err: (path, message) => out.push({ path, message }), warn: () => {}, isNum, isPt: (v, n = [2]) => Array.isArray(v) && n.includes(v.length) && v.every(isNum), onLevel: () => {} };
};

test("the plugin says its fields, its items and its hooks", () => {
  assert.equal(plugin.id, "roads");
  assert.deepEqual(Object.keys(plugin.fields), ["roads", "driveOn"]);
  const items = plugin.fields.roads.items;
  assert.equal(items.kind, "road");
  assert.ok(items.points && items.lift && items.world);
  assert.equal(typeof plugin.build, "function");
  assert.equal(typeof plugin.paths, "function");
  assert.deepEqual(LANE_USES, ["walk", "run", "cycle", "drive"]);
});

test("a road's line: rounded corners, its ends where they are, widths going from one to the next", () => {
  const line = roadLine({ points: [[0, 0], [5, 0], [10, 0]], widths: [1, 1, 3] });
  assert.deepEqual([line[0].x, line.at(-1).x], [0, 10]);
  assert.equal(line[0].w, 1);
  assert.equal(line.at(-1).w, 3);
  assert.ok(Math.abs(roadLength({ points: [[0, 0], [10, 0]] }) - 10) < 1e-9);
});

test("lanes: a car keeps right or left; a street has sidewalks and a crossing at each end", () => {
  assert.deepEqual(roadLanes({ kind: "road" }).map((l) => l.way), ["back", "on"]);
  assert.equal(roadLanes({ kind: "road" }, "left")[0].at, 0.5);
  assert.equal(roadLanes({ kind: "street" }).filter((l) => l.kerb).length, 2);
  assert.deepEqual(roadCrossings({ kind: "street", points: [[0, 0], [0, 20]] }), [0, 20]);
  assert.deepEqual(roadCrossings({ kind: "walkway", points: [[0, 0], [0, 20]] }), []);
});

test("its checks: points, kind, widths, lanes, which side cars keep to", () => {
  const h = helpers();
  plugin.fields.roads.check([{ kind: "motorway", points: [[0, 0]], widths: [1, 2], lanes: [{ use: ["fly"] }] }], {}, h);
  for (const p of ["roads[0].points", "roads[0].kind", "roads[0].widths", "roads[0].lanes[0].use"]) assert.ok(h.out.some((x) => x.path === p), p);
  const h2 = helpers();
  plugin.fields.driveOn.check("middle", {}, h2);
  assert.equal(h2.out[0].path, "driveOn");
});

test("its part of the walking network: a line a lane, one way for cars, crossings, loose ends", () => {
  const { nodes, edges, uses, ends } = plugin.paths({ roads: [{ kind: "street", points: [[0, 0], [0, 20]] }] });
  assert.ok(Object.keys(nodes).some((n) => n.startsWith("road0l0_")));
  assert.ok(edges.some((e) => e[2]?.crossing));
  assert.ok(edges.some((e) => e[2]?.oneWay && e[2].use.includes("drive")));
  assert.deepEqual(uses["road0l0_0"], ["walk", "run"]);
  assert.equal(ends.length, 8);   // (four lanes, two ends each)
  assert.ok(ends[0].skip("road0l3_1") && !ends[0].skip("road1_0"));
  // a walkway: one lane, named without l
  assert.ok(Object.keys(plugin.paths({ roads: [{ points: [[0, 0], [5, 0]] }] }).nodes).includes("road0_0"));
});

test("mirrored, its lanes change sides", () => {
  const r = { lanes: [{ at: 0.5, use: ["drive"] }, { use: ["walk"] }] };
  plugin.fields.roads.items.mirror(r);
  assert.deepEqual(r.lanes.map((l) => l.at), [-0.5, -0]);
});
