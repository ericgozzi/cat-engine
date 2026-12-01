// Scenes joined together: paths with heights (stairs), other scenes loaded into a world (world.load), their paths
// linked (world.link), and taken away again (world.unload).   npm test
import { test } from "node:test";
import * as THREE from "three";
import assert from "node:assert/strict";
import { createWorld, applyWorld, validateWorld, worldFiles, isWorld } from "../api/index.js";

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

const worldFile = () => ({
  format: 1, kind: "world", id: "home", base: "h.json",
  scenes: [{ name: "gym", file: "i.json", at: [10, 0] }, { name: "pool", file: "i.json", at: [20, 0], turn: 0 }],
  links: [{ a: "top", b: "gym:bench", road: true }, { a: "gym:gate", b: "pool:bench" }],
  slots: [{ name: "island0", at: [30, 0], from: "pool:gate", dock: "pool:bench" }],
});

test("a world file: what's wrong with it, and what it needs", () => {
  assert.ok(isWorld(worldFile()));
  assert.deepEqual(validateWorld(worldFile()), []);
  assert.deepEqual(worldFiles(worldFile()), ["h.json", "i.json"]);
  const bad = { ...worldFile(), base: 1, scenes: [{ name: "a:b", file: "x", at: [1] }, { name: "ok", file: "i.json", at: [0, 0] }, { name: "ok", file: "i.json", at: [0, 0] }], links: [{ a: "" }] };
  const paths = validateWorld(bad).map((p) => p.path);
  for (const p of ["base", "scenes[0].name", "scenes[0].file", "scenes[0].at", "scenes[2].name", "links[0].a", "links[0].b"]) assert.ok(paths.includes(p), p);
});

test("applyWorld puts a world file's scenes and links in, and says which links don't work", () => {
  const files = { "i.json": island() };
  const world = createWorld(house());
  const problems = applyWorld(world, { ...worldFile(), links: [...worldFile().links, { a: "nowhere", b: "gym:gate" }] }, files);
  assert.deepEqual(world.names().scenes, ["gym", "pool"]);
  assert.equal(problems.length, 1);
  assert.match(problems[0].message, /nowhere/);
  assert.deepEqual(world.way("room", "pool:gate").slice(-2), ["pool:p2", "pool:p1"]);
  assert.equal(world.three.root.children.filter((o) => o.userData.road).length, 1);
  assert.ok(Object.keys(world.paths().nodes).includes("gym:p1"));
});

test("applyWorld { only }: the rest later, and a link once both its ends are here", () => {
  const files = { "i.json": island() }, world = createWorld(house()), def = worldFile();
  applyWorld(world, def, files, { only: ["gym"] });
  assert.deepEqual(world.names().scenes, ["gym"]);
  assert.ok(world.way("top", "gym:gate"));
  assert.equal(world.paths().edges.filter(([a, b]) => a === "top" && b === "gym:p2").length, 1);
  applyWorld(world, def, files, { only: ["pool"] });
  assert.ok(world.way("top", "pool:gate"), "joined now");
  assert.equal(world.paths().edges.filter(([a, b]) => a === "top" && b === "gym:p2").length, 1, "not linked twice");
});

test("way: the points of a walk, or null if the paths don't join", () => {
  const world = createWorld(house());
  world.load("gym", island(), { at: [10, 0] });
  assert.equal(world.way("room", "gym:gate"), null);
  assert.deepEqual(world.way("room", "cellar"), ["room", "top", "bottom", "cellar"]);
});

test("a world file's camera views: what's wrong with them", () => {
  const def = { ...worldFile(), cameraSpots: [{ name: "street", look: [1, 2, 3], zoom: 1 }, { name: "front", at: [0, 1, 9], look: [0, 1, 0], fov: 40 }] };
  assert.deepEqual(validateWorld({ ...def, slots: [{ ...def.slots[0], camera: "street" }] }), []);
  assert.ok(validateWorld({ ...def, slots: [{ ...def.slots[0], camera: "nope" }] }).some((p) => p.path === "slots[0].camera"));
  const bad = validateWorld({ ...def, cameraSpots: [{ name: "a b", look: [1] }, { name: "x", look: [0, 0, 0], at: [1, 2] }, { name: "x", look: [0, 0, 0] }] }).map((p) => p.path);
  for (const p of ["cameraSpots[0].name", "cameraSpots[0].look", "cameraSpots[1].at", "cameraSpots[2].name"]) assert.ok(bad.includes(p), p);
});

test("world.camera.goTo: a view you can turn, a fixed one, and back", () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true, update() {} };
  camera.position.set(10, 10, 10);
  const world = createWorld(house(), { camera, controls });
  applyWorld(world, { ...worldFile(), scenes: [], links: [], slots: [], cameraSpots: [{ name: "street", look: [4, 2, 1], zoom: 2, turn: 90 }, { name: "front", at: [0, 1, 9], look: [0, 1, 0], fov: 40 }] }, {});
  assert.deepEqual(world.camera.spots, ["street", "front"]);
  assert.throws(() => world.camera.goTo("stret"), /Did you mean "street"/);
  world.camera.goTo("street", { over: 0 });
  assert.equal(camera.zoom, 2);
  assert.equal(world.camera.inShot, false, "people can still turn it");
  const here = world.camera.here();
  near(here.look[0], 4); near(here.look[1], 2); near(here.look[2], 1); near(here.zoom, 2); near(here.turn, 90);
  world.camera.goTo("front", { over: 0 });
  assert.equal(world.camera.inShot, true, "a fixed view: fingers don't move it");
  near(world.camera.view.position.z, 9 + world.root.position.z);
});

test("a fixed camera shows all it sees: nothing near it is taken out of its way", () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true, update() {} };
  camera.position.set(10, 10, 10);
  const world = createWorld(house(), { camera, controls });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 0.2), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1, 3);
  world.root.add(wall);
  const at = [0, 1, 5], look = [0, 1, 0];
  world.camera.moveTo({ at, look, fov: 40 }, { over: 0 });
  assert.equal(wall.visible, true);
  world.camera.moveTo({ at, look, fov: 40, zoom: 2 }, { over: 0 });
  near(Math.tan((world.camera.view.fov * Math.PI) / 360), Math.tan((20 * Math.PI) / 180) / 2);
});

test("a loaded scene's own cameras go with it", () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true, update() {} };
  camera.position.set(10, 10, 10);
  const world = createWorld(house(), { camera, controls });
  world.load("gym", { ...island(), cameras: [{ name: "front", at: [0, 1, 5], look: [0, 1, 0], fov: 40 }] }, { at: [10, 2, -3] });
  assert.deepEqual(world.camera.spots, ["gym:front"]);
  assert.deepEqual(world.scene("gym").cameras[0].at, [10, -2, 7]);
  assert.throws(() => world.camera.goTo("gym:fron"), /Did you mean "gym:front"/);
  world.camera.goTo("gym:front", { over: 0 });
  assert.equal(world.camera.inShot, true);
  near(world.camera.view.position.x, 10 + world.root.position.x);
});

test("a camera view says all about itself: projection, zoom, turn, tilt, lens", () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true, minPolarAngle: 0.7, maxPolarAngle: 1.1, update() {} };
  camera.position.set(10, 10, 10);
  const world = createWorld(house(), { camera, controls });
  world.camera.setSpots([
    { name: "plan", projection: "iso", look: [1, 0, 2], zoom: 1.5, turn: -45, tilt: 0 },
    { name: "low", projection: "iso", look: [1, 0, 2], zoom: 1, turn: 0, tilt: 80 },
    { name: "wide", projection: "perspective", at: [0, 1, 9], look: [0, 1, 0], fov: 40, zoom: 1 },
    { name: "long", projection: "perspective", at: [0, 1, 9], look: [0, 1, 0], fov: 40, zoom: 2 },
  ]);
  world.camera.goTo("plan", { over: 0 });
  const h = world.camera.here();
  assert.equal(h.projection, "iso");
  assert.ok(h.tilt < 0.2, `from above, not ${h.tilt}`);
  near(h.zoom, 1.5); near(h.look[0], 1); near(h.look[2], 2);
  assert.ok(controls.minPolarAngle < 0.01, "people can look from there too");
  world.camera.goTo("low", { over: 0 });
  near(world.camera.here().tilt, 80);
  assert.ok(controls.maxPolarAngle >= 80 * Math.PI / 180 - 1e-6);
  world.camera.goTo("wide", { over: 0 });
  const wide = world.camera.view.fov;
  near(wide, 40);
  world.camera.goTo("long", { over: 0 });
  assert.ok(world.camera.view.fov < wide * 0.6, "zoomed in: a longer lens");
  const bad = validateWorld({ ...worldFile(), cameraSpots: [{ name: "a", projection: "cube", look: [0, 0, 0] }, { name: "b", projection: "perspective", look: [0, 0, 0] }, { name: "c", look: [0, 0, 0], zoom: 0, tilt: 120 }] }).map((p) => p.path);
  for (const p of ["cameraSpots[0].projection", "cameraSpots[1].at", "cameraSpots[2].zoom", "cameraSpots[2].tilt"]) assert.ok(bad.includes(p), p);
});

test("a scene's camera can be iso: the flat view, looking the way it looks", () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true, update() {} };
  camera.position.set(10, 10, 10);
  const world = createWorld(house(), { camera, controls });
  world.load("gym", { ...island(), cameras: [{ name: "top", projection: "iso", at: [0, 8, 0.001], look: [0, 0, 0], zoom: 2 }] }, { at: [10, 0] });
  world.camera.goTo("gym:top", { over: 0 });
  assert.equal(world.camera.inShot, false, "people can still turn it");
  const h = world.camera.here();
  assert.ok(h.tilt < 0.5, `from above, not ${h.tilt}`);
  near(h.zoom, 2); near(h.look[0], 10);
  const d = world.camera.directionOf({ turn: 0, tilt: 0 });
  near(d[1], 1);
});

test("a world's road joins two scenes: its ends to the walking points near them", () => {
  const world = createWorld(house());
  const def = { format: 1, kind: "world", id: "w", base: "scenes/house.json", scenes: [{ name: "isle", file: "scenes/isle.json", at: [20, 0] }],
    roads: [{ name: "lane", kind: "path", points: [[3, 0], [10, 0.5], [20.3, 0]] }] };
  assert.deepEqual(validateWorld(def), []);
  const problems = applyWorld(world, def, { "scenes/isle.json": island() });
  assert.deepEqual(problems, []);
  assert.ok(world.names().scenes.includes("roads"));
  // from the house's top of the stairs to the island, along the road
  const net = world.paths(), joined = (a) => net.edges.some(([p, q]) => p === a || q === a);
  const ends = Object.keys(net.nodes).filter((n) => n.startsWith("roads:road0"));   // (a small road: a lane each way)
  assert.ok(ends.length > 2);
  assert.ok(joined("top"), "the house's end");
  assert.ok(net.edges.some(([p, q]) => [p, q].some((n) => n.startsWith("isle:")) && [p, q].some((n) => n.startsWith("roads:"))), "the island's end");
  assert.ok(validateWorld({ ...def, roads: [{ name: "x y", points: [[0, 0]] }] }).length >= 2);
});
