// Scenes joined together: paths with heights (stairs), other scenes loaded into a world (world.load), their paths
// linked (world.link), and taken away again (world.unload).   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../api/index.js";

const play = (world, seconds, each) => { for (let t = 0; t < seconds; t += 1 / 30) { world.tick(1 / 30); each?.(); } };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg ?? "value"}: ${a}, not ${b}`);

// A flat over a cellar: the sofa and the washer are at the same x and z, one floor apart, and the stairs are off to
// the side. The only way between them is the one the edges draw.
const house = () => ({
  format: 1, id: "house", ground: { w: 10, d: 10 },
  paths: {
    nodes: { room: [0, 0], top: [3, 0], bottom: [3, 3, -3], cellar: [0, 0, -3] },
    edges: [["room", "top"], ["top", "bottom"], ["bottom", "cellar"]],
  },
  spots: {
    sofa: { at: [0, 0], node: "room" },
    washer: { at: [0, 0], y: -3, node: "cellar" },
  },
});
// An island: its own 0, 0 in the middle, a loop of paths. Its points have the same names as anyone else's island.
const island = () => ({
  format: 1, id: "island", ground: { shape: "square", size: [3, 3] },
  paths: { nodes: { p1: [1, 0], p2: [-1, 0] }, edges: [["p1", "p2"]] },
  spots: { gate: { at: [1, 0], node: "p1" }, bench: { at: [-1, 0], node: "p2" } },
});

test("stairs: down to the floor below by the edges, not straight through the floor", async () => {
  const world = createWorld(house()), cat = world.character("cat", { at: "sofa" });
  let furthest = 0, lowest = 0;
  const down = cat.walkTo("washer");
  play(world, 30, () => {
    const p = cat.position;
    furthest = Math.max(furthest, p.x);
    lowest = Math.min(lowest, p.y);
    if (furthest < 2.99) assert.ok(p.y > -0.01, `at ${p.x}, ${p.z}, before the stairs, they were already at height ${p.y}`);
  });
  assert.equal(await down, true);
  near(furthest, 3, "they went to the stairs");
  near(lowest, -3, "they went down");
  near(cat.position.y, -3, "and stayed down");
});

test("stairs: back up from below starts on the floor they're on", async () => {
  const world = createWorld(house()), cat = world.character("cat", { at: "washer" });
  near(cat.position.y, -3, "they start below");
  let furthest = 0;
  const up = cat.walkTo("sofa");
  play(world, 30, () => { furthest = Math.max(furthest, cat.position.x); });
  assert.equal(await up, true);
  near(furthest, 3, "they went by the stairs");
  near(cat.position.y, 0, "and came up");
});

test("walking keeps its speed on the stairs", () => {
  const world = createWorld(house()), cat = world.character("cat", { at: [3, 0, 0] });
  world.character("x", { at: "sofa" }).hide({ over: 0 });
  cat.teleport("sofa");
  cat.walkTo("washer", { speed: 1 });
  const seen = [];
  for (let i = 0; i < 120; i++) { const a = cat.position; world.tick(1 / 30); const b = cat.position; seen.push(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); }
  for (const d of seen) assert.ok(d < 1 / 30 + 0.001, `moved ${d} in a frame`);
});

test("a scene loaded into a world: where it was put, turned, its names in front", () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 2] });
  const gate = world.pointOf("gym:gate");
  near(gate.x, 11); near(gate.z, 2);
  assert.equal(gate.node, "gym:p1");
  world.load("pool", island(), { at: [10, 8, 2], turn: 90 });
  const g2 = world.pointOf("pool:gate");
  near(g2.x, 10); near(g2.z, 7); near(g2.y, 2);
  assert.ok(world.names().spots.includes("sofa"), "the base scene keeps its names");
  assert.deepEqual(world.names().scenes, ["gym", "pool"]);
  assert.throws(() => world.pointOf("gym:benhc"), /Did you mean "bench"/);
  assert.throws(() => world.load("a:b", island()), /can't have a ":"/);
  assert.equal(world.load("gym", island()), world.load("gym", island()), "loaded once");
});

test("two scenes can use the same names, and a link walks from one to the other", async () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 0] });
  world.load("pool", island(), { at: [20, 0] });
  assert.throws(() => world.link("nowhere", "gym:gate"), /No spot, place, room or thing/);
  world.link("top", "gym:bench");
  world.link("gym:gate", "pool:bench");
  const cat = world.character("cat", { at: "sofa" }), going = cat.walkTo("pool:gate");
  play(world, 40);
  assert.equal(await going, true);
  near(cat.position.x, 21); near(cat.position.z, 0);
});

test("a link can join several spots, and can be taken away", () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 0] });
  const off = world.link(["top", "sofa"], "gym:bench");
  const way = (from, to) => { const p = world.pointOf(from); return world.route(p.x, p.z, world.pointOf(to), p.node).map((q) => q.node).filter(Boolean); };
  assert.ok(way("sofa", "gym:gate").includes("gym:p2"), "from the sofa, through the bench");
  assert.ok(way("top", "gym:gate").includes("gym:p2"), "from the top of the stairs too");
  off();
  assert.ok(!way("top", "gym:gate").includes("gym:p2"), "no way through any more");
});

test("unload takes the scene and its links away, and waits for whoever's there", async () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 0] });
  world.link("top", "gym:bench");
  const cat = world.character("cat", { at: "sofa" }), going = cat.walkTo("gym:gate");
  let done = null;
  world.unload("gym").then((v) => { done = v; });
  play(world, 30);
  await going;
  await null;
  assert.equal(done, null, "they're there: it stays");
  const home = cat.walkTo("sofa");
  play(world, 30);
  await home;
  await Promise.resolve(); await Promise.resolve();
  assert.equal(done, true, "they left: it's gone");
  assert.deepEqual(world.names().scenes, []);
  assert.throws(() => world.pointOf("gym:gate"));
  assert.equal(await world.unload("gym"), false);
});

test("loading it again while it's waiting to go: it stays", async () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 0] });
  world.link("top", "gym:bench");
  const cat = world.character("cat", { at: "sofa" });
  cat.walkTo("gym:gate");
  play(world, 30);
  const leaving = world.unload("gym");
  world.load("gym", island());
  assert.equal(await leaving, false);
  assert.ok(world.pointOf("gym:gate"));
});

test("enact: people play a loaded scene's routine there, and leave it again", () => {
  const world = createWorld(house()), before = () => world.names().characters.length;
  const scene = { ...island(), steps: [{ stay: 0.2, act: "idle", spot: "gate" }, { stay: 0.2, act: "idle", spot: "bench" }] };
  const gym = world.load("gym", scene, { at: [10, 0] });
  const kids = () => gym.scene.root.children.length, empty = kids();
  gym.enact([{ kind: "cat" }]);
  assert.deepEqual(gym.cast.people, ["cat"]);
  assert.equal(kids(), empty + 1, "they're in the scene");
  assert.equal(before(), 0, "not one of the world's characters: those walk the paths");
  const one = gym.scene.root.children.at(-1);
  gym.enact([{ kind: "cat" }]);
  assert.equal(gym.scene.root.children.at(-1), one, "the same people: they go on");
  play(world, 2);
  gym.enact([{ kind: "cat" }, { kind: "bunny" }]);
  assert.equal(kids(), empty + 2);
  play(world, 1);
  gym.enact([]);
  assert.equal(kids(), empty);
});

test("a link can lay a road, and its road goes with it", async () => {
  const world = createWorld(house());
  const roadsNow = () => world.three.root.children.filter((o) => o.userData.road).length;
  world.load("gym", island(), { at: [10, 0] });
  const off = world.link("top", "gym:bench", { road: true });
  assert.equal(roadsNow(), 1);
  const road = world.three.root.children.find((o) => o.userData.road);
  near(road.position.x, 6); near(road.geometry.parameters.depth, 6);
  off();
  assert.equal(roadsNow(), 0);
  world.link("top", "gym:bench", { road: "#333333" });
  assert.equal(roadsNow(), 1);
  await world.unload("gym");
  assert.equal(roadsNow(), 0, "a scene that goes takes its roads");
});
