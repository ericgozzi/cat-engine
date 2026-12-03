// Roads' lanes: who uses each (walk, run, cycle, drive) and which way; which side cars keep to (driveOn); where people
// cross a street (one at each end, or where it says: none, or one placed); characters going by bike.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../api/index.js";
import { resolveScene, walkGraph, validateScene } from "../scene/data.js";
import { roadLanes, roadCrossings } from "../packages/roads/index.js";
const validateSceneOf = (j) => validateScene(j).filter((p) => !p.warn);

// a straight street going north (+z) from z 0 to z 20, and a small road going east from its far end
const town = (more = {}) => ({
  format: 1, id: "town", ground: { shape: "disc", size: [60, 60] },
  roads: [{ kind: "street", points: [[0, 0], [0, 10], [0, 20]] }, { kind: "road", points: [[0, 20], [10, 20], [20, 20]] }],
  ...more,
});
const lane = (d, i, j) => Object.keys(d.nodes).filter((n) => n.startsWith(`road${i}l${j}_`)).sort((a, b) => Number(a.split("_")[1]) - Number(b.split("_")[1]));

test("a road's lanes: a car keeps right (or left, if the scene says), each way its own lane", () => {
  const right = roadLanes({ kind: "road" }), left = roadLanes({ kind: "road" }, "left");
  assert.deepEqual(right.map((l) => [l.at, l.way]), [[-0.5, "back"], [0.5, "on"]]);
  assert.deepEqual(left.map((l) => [l.at, l.way]), [[0.5, "back"], [-0.5, "on"]]);
  assert.equal(roadLanes({ kind: "street" }).filter((l) => l.kerb).length, 2);   // (a sidewalk on each kerb)
  assert.equal(roadLanes({ kind: "walkway" }).length, 1);
  // going north, the right is -x: the lane north is on that side, the one south on the other
  const d = resolveScene(town());
  const north = lane(d, 0, 2), south = lane(d, 0, 1);
  assert.ok(d.nodes[north[0]][0] < 0 && d.nodes[south[0]][0] > 0);
  const d2 = resolveScene(town({ driveOn: "left" }));
  assert.ok(d2.nodes[lane(d2, 0, 2)[0]][0] > 0);
});

test("a car keeps to its lane, one way: up one side, back down the other", () => {
  const d = resolveScene(town()), g = walkGraph(d.nodes, d.edges);
  const north = lane(d, 0, 2), south = lane(d, 0, 1);
  const up = g.route(north[0], north.at(-1), { by: "drive", strict: true });
  assert.ok(up && up.every((n) => north.includes(n)));
  // (not against it: back the other way, turning round at the end)
  const back = g.route(north.at(-1), north[0], { by: "drive", strict: true });
  assert.ok(back && back.some((n) => south.includes(n)));
  const down = g.route(south.at(-1), south[0], { by: "drive", strict: true });
  assert.ok(down && down.every((n) => south.includes(n)));
});

test("people keep to the sidewalks and cross at the crossings: one at each end, or where it says", () => {
  const d = resolveScene(town()), g = walkGraph(d.nodes, d.edges);
  const leftWalk = lane(d, 0, 0), rightWalk = lane(d, 0, 3), cars = [...lane(d, 0, 1), ...lane(d, 0, 2)];
  const across = g.route(leftWalk[3], rightWalk[3], { by: "walk", strict: true });
  assert.ok(across, "a way across");
  assert.ok(!across.some((n) => cars.includes(n)), "not along the car lanes");
  assert.deepEqual(roadCrossings(town().roads[0]), [0, 20]);
  // its crossings taken away: no way across; one placed in the middle: across there
  const none = resolveScene(town({ roads: [{ ...town().roads[0], crossings: [] }] }));
  assert.equal(walkGraph(none.nodes, none.edges).route(lane(none, 0, 0)[3], lane(none, 0, 3)[3], { strict: true }), null);
  const mid = resolveScene(town({ roads: [{ ...town().roads[0], crossings: [10] }] }));
  const crossing = mid.edges.filter((e) => e[2]?.crossing);
  assert.equal(crossing.length, 1);
  assert.ok(Math.abs(mid.nodes[crossing[0][0]][1] - 10) < 1.5);
  // a car never takes a sidewalk or a crossing
  assert.equal(g.route(leftWalk[0], leftWalk.at(-1), { by: "drive", strict: true }), null);
});

test("by bike: the way bikes can go, at a bike's speed, pedalling", () => {
  const world = createWorld(town());
  const rider = world.character("rider", { at: [-1.25, 0] });   // (on the lane going north)
  assert.throws(() => rider.walkTo([0, 10], { by: "unicycle" }), /by is/);
  const from = rider.position;
  rider.walkTo([1.2, 19], { by: "cycle" });
  for (let k = 0; k < 30; k++) world.tick(1 / 30);
  const to = rider.position, gone = Math.hypot(to.x - from.x, to.z - from.z);
  assert.ok(gone > 3 && gone < 5, `a second by bike: ${gone.toFixed(2)} m`);   // (on foot: about 1.1)
});

test("a link between two walking points can go one way: { oneWay: true }, from the first to the second", () => {
  const yard = {
    format: 1, id: "yard", ground: { shape: "disc", size: [20, 20] },
    paths: { nodes: { a: [0, 0], b: [4, 0], c: [4, 4] }, edges: [["a", "b", { oneWay: true }], ["b", "c"]] },
  };
  const E = validateSceneOf(yard);
  assert.deepEqual(E, []);
  const d = resolveScene(yard), g = walkGraph(d.nodes, d.edges);
  assert.deepEqual(g.route("a", "c", { strict: true }), ["a", "b", "c"]);
  assert.equal(g.route("c", "a", { strict: true }), null);   // (not back against it)
  // in a world too (its names in front)
  const world = createWorld({ format: 1, id: "base", ground: { shape: "disc", size: [40, 40] } });
  world.load("yard", yard, { at: [10, 0] });
  assert.ok(world.way("yard:a", "yard:c"));
  assert.equal(world.way("yard:c", "yard:a"), null);
  // checked: a third part that isn't { oneWay }
  assert.ok(validateSceneOf({ ...yard, paths: { ...yard.paths, edges: [["a", "b", "yes"]] } }).some((p) => p.path === "paths.edges[0]"));
});
