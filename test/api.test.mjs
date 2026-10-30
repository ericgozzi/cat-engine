// The easy API (engine/api/): a world made from one of the project's scenes (the one with the most spots), told what
// to do, played frame by frame without a screen.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneFiles } from "./project.mjs";
import { createWorld } from "../api/index.js";

const { file, json } = sceneFiles().sort((a, b) => Object.keys(b.json.spots || {}).length - Object.keys(a.json.spots || {}).length)[0];
const play = (world, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) world.tick(1 / 30); };
const fresh = () => createWorld(json);

test(`${file}: names`, () => {
  const n = fresh().names();
  for (const k of ["things", "lamps", "spots", "places", "rooms", "characters", "moves", "assets"]) assert.ok(Array.isArray(n[k]), k);
  assert.ok(n.moves.includes("dance"));
});

test("a typo says what it probably meant", () => {
  const world = fresh(), { things, moves } = world.names();
  if (things.length) assert.throws(() => world.thing(things[0].toLowerCase() + "x"), /Did you mean/);
  assert.throws(() => world.character("someone").do(moves[0] + "z"), new RegExp(`Did you mean "${moves[0]}"`));
  assert.throws(() => world.time("half past nine"), /isn't a time/);
});

test("someone walks to a spot, gets there, and does what the spot says", async () => {
  const world = fresh(), spots = world.names().spots;
  if (!spots.length) return;
  const to = spots.at(-1), cat = world.character("walker", { at: spots[0] });
  const walking = cat.walkTo(to);
  play(world, 60);
  assert.equal(await walking, true);
  const sp = world.pointOf(to), p = cat.position;
  assert.ok(Math.hypot(p.x - sp.x, p.z - sp.z) < 0.01, `ended at ${p.x}, ${p.z}, not ${sp.x}, ${sp.z}`);
  assert.equal(cat.doing, sp.act || "idle");
});

test("a newer action takes over: the older one fails with Interrupted (and nobody waiting is fine)", async () => {
  const world = fresh(), spots = world.names().spots;
  const cat = world.character("busy", { at: [0, 0] });
  const first = cat.walkTo(spots[0] ?? [5, 5]);
  world.tick(0.1);
  const second = cat.do("dance", { times: 1 });
  await assert.rejects(first, { name: "Interrupted", message: /busy: walkTo/ });
  cat.walkTo([3, 3]);
  cat.say("one"); cat.say("two");   // (nobody waits for these: no unhandled rejection)
  cat.do("dance", { times: 1 });
  assert.equal(cat.doing, "dance");
  await assert.rejects(second, { name: "Interrupted" });
  const third = cat.do("dance", { times: 1 });
  play(world, 3);
  assert.equal(await third, true);
  assert.equal(cat.doing, "idle");
});

test("say, face, wear, teleport, remove", async () => {
  const world = fresh(), cat = world.character("chatty", { animal: "fox" });
  assert.equal(cat.look.animal, "fox");
  const said = cat.say("Hello!", { for: 1 });
  play(world, 1.2);
  assert.equal(await said, true);
  cat.teleport([1, 1]);
  assert.deepEqual([cat.position.x, cat.position.z], [1, 1]);
  const faced = cat.face([1, 5], { over: 0.2 });
  play(world, 0.3);
  assert.equal(await faced, true);
  cat.wear({ hat: "cowboy" });
  assert.equal(cat.look.hat, "cowboy");
  assert.equal(cat.look.animal, "fox");
  cat.remove();
  assert.deepEqual(world.names().characters, []);
});

test("lamps: on, off, colour, power, over time", async () => {
  const world = fresh(), [name] = world.names().lamps;
  if (!name) return;
  const lamp = world.lamp(name);
  const on = lamp.set({ color: "#FF0000", power: 3, over: 1 });
  play(world, 0.5);
  assert.ok(lamp.power > 0 && lamp.power < 3, `halfway: ${lamp.power}`);
  play(world, 0.6);
  assert.equal(await on, true);
  assert.equal(lamp.power, 3);
  assert.equal(lamp.color, "ff0000".padStart(7, "#"));
  assert.ok(lamp.three.lights.every((l) => l.intensity > 0));
  await lamp.off({ over: 0 });
  assert.equal(lamp.isOn, false);
  await lamp.on({ over: 0 });
  assert.equal(lamp.power, 3);   // (as bright as it was)
});

test("things: move, turn, colour (their own materials), hide, show; add one from the library", async () => {
  const world = fresh(), [name] = world.names().things;
  if (!name) return;
  const thing = world.thing(name);
  await thing.moveTo([1, 2], { over: 0 });
  assert.deepEqual([thing.position.x, thing.position.z], [1, 2]);
  await thing.turnTo(90, { over: 0 });
  assert.ok(Math.abs(thing.turn - 90) < 1e-9);
  const shared = [];
  thing.three.traverse((m) => { if (m.material?.userData?.shared) shared.push(m.material); });
  await thing.color("#00FF00", { over: 0 });
  thing.three.traverse((m) => { if (m.isMesh && m.material.opacity !== 0) assert.ok(!shared.includes(m.material), "painted a shared material"); });
  const hidden = thing.hide({ over: 0.2 });
  play(world, 0.3);
  assert.equal(await hidden, true);
  assert.equal(thing.visible, false);
  const added = world.add("pumpkins", { at: [2, 2], name: "pumpkins" });
  play(world, 0.5);
  assert.equal(added.visible, true);
  assert.equal(world.thing("pumpkins"), added);
});

test("the time of day: night is dark, noon is bright", async () => {
  const world = fresh(), sun = world.three.sun;
  await world.time("12:30", { over: 0 });
  const noon = sun.intensity;
  assert.ok(world.night < 0.5);
  const dusk = world.time("23:30", { over: 1 });
  play(world, 1.1);
  assert.equal(await dusk, true);
  assert.ok(world.night > 0.5 && sun.intensity < noon, `${world.night} ${sun.intensity} < ${noon}`);
});

test("wait and every go with the world's clock", async () => {
  const world = fresh();
  let frames = 0;
  const stop = world.every(() => frames++);
  const waited = world.wait(1);
  play(world, 1.05);
  assert.equal(await waited, true);
  stop();
  play(world, 0.5);
  assert.ok(frames >= 30 && frames <= 33, `${frames}`);
});

test("taps say what was tapped", () => {
  const world = fresh(), [name] = world.names().things;
  if (!name) return;
  const thing = world.thing(name), got = [];
  world.on("tap", (e) => got.push(["world", e.thing?.name]));
  thing.on("tap", () => got.push(["thing"]));
  let mesh = null;
  thing.three.traverse((m) => { if (m.isMesh) mesh ??= m; });
  world.tap({ object: mesh, point: mesh.getWorldPosition(new (mesh.position.constructor)()) });
  assert.deepEqual(got, [["thing"], ["world", name]]);   // (its own listener first)
});

test("walkTo / teleport { do }: that move once there; already there: no step; hide at once; the same clothes: no rebuild", async () => {
  const world = fresh(), spots = world.names().spots;
  if (spots.length < 2) return;
  const cat = world.character("reader", { at: spots[0] });
  const going = cat.walkTo(spots[1], { do: "read" });
  play(world, 60);
  await going;
  assert.equal(cat.doing, "read");
  const before = cat.three;
  cat.walkTo(spots[1], { do: "wave" });   // (there already)
  assert.equal(cat.doing, "wave");
  cat.teleport(spots[0], { do: "sleep" });
  assert.equal(cat.doing, "sleep");
  assert.throws(() => cat.walkTo(spots[1], { do: "fly" }), /No move called "fly"/);
  cat.hide({ over: 0 });
  world.tick(1 / 30);
  assert.equal(cat.three.root.visible, false);
  cat.wear(cat.look);
  assert.equal(cat.three, before);
});

test("a world around a scene the app built and draws itself (loaded): it doesn't move it, tick it or take it away", async () => {
  const { loadScene } = await import("../index.js");
  const house = loadScene(json, { lights: "on" });
  house.root.position.set(1, 2, 3);
  let ticked = 0;
  const tick = house.tick;
  house.tick = (...a) => { ticked++; return tick(...a); };
  const world = createWorld(json, { loaded: house });
  assert.deepEqual(house.root.position.toArray(), [1, 2, 3]);
  assert.equal(house.root.parent, null);
  world.character("guest");
  play(world, 1);
  assert.equal(ticked, 0);
  world.dispose();
  assert.ok(house.root.children.length > 0);
});

test("clouds dim the sun; lighting instead of the scene's; addLamp; the windows glow; a lamp's glow", async () => {
  const world = createWorld(json, { lighting: { sun: { power: 2 } } }), sun = world.three.sun;
  world.time("12:00", { over: 0 });
  world.tick(1 / 30);
  const clear = sun.intensity;
  world.clouds(1, { over: 0 });
  world.tick(1 / 30);
  assert.ok(Math.abs(sun.intensity - clear * 0.4) < 1e-6, `${sun.intensity} vs ${clear}`);
  world.time("12:00", { over: 0 });   // (the time again: still cloudy)
  world.tick(1 / 30);
  assert.ok(sun.intensity < clear * 0.5);

  const where = world.names().rooms[0] ?? [0, 0];
  const ceiling = world.addLamp("myCeiling", { at: where, power: 1.5, reach: 5 });
  assert.equal(world.lamp("myCeiling"), ceiling);
  assert.equal(ceiling.three.lights[0].position.y, 2.3);
  assert.throws(() => world.addLamp("myCeiling"), /already/);
  await Promise.all([ceiling.off({ over: 0 }), world.windows.set({ glow: 1, over: 0 })]);
  assert.equal(ceiling.power, 0);
  assert.equal(world.windows.glow, 1);

  const lamp = world.lamps.find((l) => l.three.glows.length);
  if (lamp) {
    lamp.set({ power: 3, glow: 2, over: 0 });
    assert.equal(lamp.three.glows[0].emissiveIntensity, 2);
  }
});

test("a tap: the thing's own listener first, then the world's, told it's handled", () => {
  const world = fresh(), name = world.names().things[0];
  if (!name) return;
  const thing = world.thing(name), heard = [];
  let mesh;
  world.root.getObjectByName(name).traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
  world.on("tap", (e) => heard.push(["world", e.handled]));
  const off = thing.on("tap", () => heard.push(["thing"]));
  world.tap({ object: mesh, point: mesh.getWorldPosition(mesh.position.clone()) });
  off();
  world.tap({ object: mesh, point: mesh.getWorldPosition(mesh.position.clone()) });
  assert.deepEqual(heard, [["thing"], ["world", true], ["world", false]]);
});

test("add: size, offset, turned as the place faces, hidden till shown (visible = true pops it in), what moves on it", async () => {
  const world = fresh(), { places, spots, assets } = world.names();   // (a scene without places: a spot)
  const place = [...places, ...spots].find((p) => world.pointOf(p).rot) ?? places[0] ?? spots[0];
  const asset = assets.includes("balloons") ? "balloons" : assets[0];
  const t = world.add(asset, { at: place, size: 2, turn: 90, offset: [0.5, 0, 0], show: false });
  assert.equal(t.visible, false);
  assert.equal(t.three.visible, false);
  assert.equal(t.three.scale.x, 2);
  assert.ok(Math.abs(t.three.rotation.y - ((world.pointOf(place).rot ?? 0) + Math.PI / 2)) < 1e-9);
  assert.deepEqual(t.three.children[0].position.toArray(), [0.5, 0, 0]);
  t.visible = true;
  play(world, 1);
  assert.equal(t.three.visible, true);
  assert.ok(Math.abs(t.three.scale.x - 2) < 1e-9);
  t.visible = false;
  play(world, 1);
  assert.equal(t.three.visible, false);
});

test("attach: your own object, as a thing (tapped, shown, hidden, gone)", async () => {
  const { Group, Mesh, BoxGeometry, MeshStandardMaterial } = await import("three");
  const world = fresh(), g = new Group(), box = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  g.add(box);
  const fish = world.attach(g, { at: [1, 2, 0.5], name: "fish" });
  assert.deepEqual(g.position.toArray(), [1, 0.5, 2]);
  assert.equal(world.thing("fish"), fish);
  let tapped = 0;
  fish.on("tap", () => tapped++);
  world.tap({ object: box, point: box.getWorldPosition(box.position.clone()) });
  assert.equal(tapped, 1);
  fish.color("#FF0000", { over: 0 });
  assert.equal(box.material.color.getHexString(), "ff0000");
  fish.remove();
  assert.equal(g.parent, null);
  assert.throws(() => world.thing("fish"), /No thing called "fish"/);
});

test("a name tag (label), kept through new clothes; a toast holds a glass", () => {
  const world = fresh(), anna = world.character("anna", { animal: "fox", label: "Anna" });
  const tags = (p) => p.three.root.children.filter((o) => o.isSprite).length;
  assert.equal(anna.label, "Anna");
  assert.equal(tags(anna), 1);
  anna.wear({ hat: "cowboy" });
  assert.equal(tags(anna), 1);
  anna.label = null;
  assert.equal(tags(anna), 0);
  anna.do("toast");
  play(world, 0.1);
  assert.equal(anna.three.props.glass.visible, true);
  anna.do("idle");
  play(world, 0.1);
  assert.equal(anna.three.props.glass.visible, false);
});

test("the camera: focus (zoom, from the other side, raised), turn, home", async () => {
  const THREE = await import("three");
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 1, 0), enabled: true };
  camera.position.set(10, 10, 10);
  const world = createWorld(json, { camera, controls }), room = world.names().rooms[0];
  const az = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  const home = az();
  if (room) {
    const done = world.camera.focus(room, { zoom: 2, from: 180 });
    play(world, 1.2);
    assert.equal(await done, true);
    const p = world.pointOf(room).x + world.root.position.x;
    assert.ok(Math.abs(controls.target.x - p) < 1e-6);
    assert.equal(camera.zoom, 2);
    assert.ok(Math.abs(Math.abs(az() - home) - Math.PI) < 1e-6, "seen from the other side");
    world.camera.focus(room, { zoom: 2, raise: 0.2, over: 0 });
    assert.ok(controls.target.y < 0.6, "raised in the view: it looks a little below it");
  }
  world.camera.turn(90, { over: 0 });
  world.camera.home({ over: 0 });
  assert.ok(controls.target.distanceTo(new THREE.Vector3(0, 1, 0)) < 1e-9);
  assert.equal(camera.zoom, 1);
  world.camera.controls = false;
  assert.equal(controls.enabled, false);
});
