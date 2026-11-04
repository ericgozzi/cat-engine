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

test("a lamp that isn't there: what it probably meant, and the lamps there are", () => {
  const world = createWorld({ format: 1, id: "lit", ground: { w: 4, d: 4 }, lights: [{ name: "floorLamp", kind: "point", at: [0, 1.5, 0] }] });
  assert.deepEqual(world.names().lamps, ["floorLamp"]);
  assert.throws(() => world.lamp("floorlamp"), /Did you mean "floorLamp"\? Lamps here: floorLamp/);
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

test("a hat in a colour: the look keeps it, the hat wears it, and it isn't there otherwise", async () => {
  const world = fresh(), plain = { animal: "fox", hat: "helmet" };
  const red = world.character("red", { look: { ...plain, hatColor: "#D8433B" } }), own = world.character("own", { look: plain });
  assert.equal(red.look.hatColor, "#D8433B");
  assert.ok(!("hatColor" in own.look), "no colour: no field (a look is saved as it is)");
  const reds = [], greys = [];
  red.three.root.traverse((m) => { if (m.isMesh && m.userData.part === "hat:helmet") reds.push(m.material.color); });
  own.three.root.traverse((m) => { if (m.isMesh && m.userData.part === "hat:helmet") greys.push(m.material.color); });
  assert.ok(reds.length > 3 && reds.length === greys.length);
  assert.ok(reds.every((c) => c.r > c.b * 1.3), "all of it red");
  assert.ok(greys.some((c) => Math.abs(c.r - c.b) < 0.2), "the other one is still metal");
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

// a world with a camera (the stage's kind: flat, an orbit's controls) and two cameras of the scene's own
async function filmed() {
  const THREE = await import("three");
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100), controls = { target: new THREE.Vector3(0, 0.6, 0), enabled: true };
  camera.position.set(10, 14, 10);
  camera.lookAt(controls.target);
  const cams = [{ name: "stoveShot", at: [1, 1.6, 3], look: [1, 0.8, 0], fov: 40 }, { name: "wide", at: [6, 5, 6], look: [0, 0, 0] }];
  const world = createWorld({ ...json, cameras: cams }, { camera, controls });
  return { THREE, world, camera, controls };
}
const inView = (THREE, cam, p) => { cam.updateMatrixWorld(); const v = p.clone().project(cam); return Math.max(Math.abs(v.x), Math.abs(v.y)); };

test("the scene's cameras: a cut, a glide, and back to the flat view", async () => {
  const { THREE, world, camera, controls } = await filmed();
  assert.deepEqual(world.names().cameras, ["stoveShot", "wide"]);
  assert.throws(() => world.camera.cut("stoveshto"), /Did you mean "stoveShot"/);
  world.camera.cut("stoveShot");
  const v = world.camera.view, at = world.root.localToWorld(new THREE.Vector3(1, 1.6, 3));
  assert.ok(v.isPerspectiveCamera && v !== camera, "seen through the shot's camera");
  assert.ok(v.position.distanceTo(at) < 1e-6, "where the editor put it");
  assert.ok(Math.abs(v.fov - 40) < 1e-6);
  assert.equal(controls.enabled, false, "people can't turn it in a shot");
  const going = world.camera.moveTo("wide", { over: 1 });
  play(world, 0.5);
  assert.ok(world.camera.view.position.distanceTo(at) > 0.1, "on the way");
  play(world, 0.7);
  assert.equal(await going, true);
  assert.ok(world.camera.view.position.distanceTo(world.root.localToWorld(new THREE.Vector3(6, 5, 6))) < 1e-6);
  const back = world.camera.home({ over: 1 });
  play(world, 1.2);
  assert.equal(await back, true);
  assert.equal(world.camera.view, camera);
  assert.equal(controls.enabled, true);
});

test("a shot of someone: from the front, the face in the middle; closer is closer", async () => {
  const { THREE, world } = await filmed();
  const cat = world.character("cat", { at: [0, 0] });
  cat.turnTo(90, { over: 0 });
  play(world, 0.1);
  world.camera.focus(cat, { shot: "closeup", over: 0 });
  const v = world.camera.view, face = cat.three.head.localToWorld(new THREE.Vector3(0, 0.15, 0));
  assert.ok(inView(THREE, v, face) < 0.15, "the face in the middle");
  const feet = world.root.localToWorld(new THREE.Vector3(cat.position.x, 0, cat.position.z));
  assert.ok(v.position.x - feet.x > 0.5, "in front of them (they face +x)");
  const close = v.position.distanceTo(face);
  world.camera.focus("cat", { shot: "full", from: "back", over: 0 });
  assert.ok(world.camera.view.position.x < feet.x, "from behind");
  assert.ok(world.camera.view.position.distanceTo(face) > close * 1.5, "a full shot is further away");
  assert.throws(() => world.camera.focus(cat, { shot: "selfie" }), /No shot called/);
  assert.throws(() => world.camera.focus(cat, { shot: "portrait", from: "behind" }), /side/);
});

test("follow: the view goes along with someone who walks (flat, and in a shot)", async () => {
  const { THREE, world, controls } = await filmed();
  const spots = world.names().spots;
  if (spots.length < 2) return;
  const cat = world.character("walker", { at: spots[0] });
  const framed = world.camera.follow(cat);
  play(world, 3);
  assert.equal(await framed, true);
  cat.walkTo(spots.at(-1));
  play(world, 40);
  const p = world.root.localToWorld(new THREE.Vector3(cat.position.x, 0, cat.position.z));
  assert.ok(Math.hypot(controls.target.x - p.x, controls.target.z - p.z) < 0.05, "the view's middle is where they are");

  world.camera.follow(cat, { shot: "full", over: 0.5 });
  play(world, 1);
  cat.walkTo(spots[0]);
  play(world, 40);
  const face = cat.three.head.localToWorld(new THREE.Vector3(0, 0.15, 0));
  assert.ok(inView(THREE, world.camera.view, face) < 0.85, "still in the shot (a full shot: the face near the top)");
  world.camera.stop();
  const stays = world.camera.view.position.clone();
  cat.walkTo(spots.at(-1));
  play(world, 2);
  assert.ok(world.camera.view.position.distanceTo(stays) < 1e-9, "stopped: it stays");
});

test("a snapshot of someone: from a camera of its own, the view untouched, everything as it was", async () => {
  const { THREE, world, camera } = await filmed();
  const cat = world.character("cat", { at: [0, 0], label: "Mimi" });
  play(world, 0.1);
  const renders = [], vp = new THREE.Vector4(0, 0, 400, 300);
  const renderer = {
    domElement: {}, getPixelRatio: () => 2, getDrawingBufferSize: (v) => v.set(800, 600),
    getViewport: (v) => v.copy(vp), setViewport() {}, getScissor: (v) => v.set(0, 0, 400, 300), setScissor() {},
    getScissorTest: () => false, setScissorTest() {},
    render: (scene, cam) => renders.push({ cam, tag: cat.three.root.children.find((o) => o.isSprite)?.visible, seen: world.root.children.filter((o) => o.visible && !o.isLight).length }),
  };
  const w2 = createWorld(json, { renderer });
  await assert.rejects(() => fresh().snapshot("cat"), /needs a screen/);
  assert.ok(w2.snapshot);
  const { snapshot } = await import("../api/camera.js");
  const before = world.root.children.filter((o) => o.visible).length;
  const url = await snapshot(world, renderer, cat, { alone: true, size: 128 });
  assert.equal(typeof url, "string");
  assert.ok(renders[0].cam.isPerspectiveCamera && renders[0].cam !== world.camera.view);
  assert.equal(renders[0].tag, false, "no name tag in the picture");
  assert.equal(renders[0].seen, 1, "alone: just them");
  assert.equal(renders[1].cam, camera, "the view drawn again straight after");
  assert.equal(cat.three.root.children.find((o) => o.isSprite).visible, true);
  assert.equal(world.root.children.filter((o) => o.visible).length, before, "everything back");
});

test("the camera moves smoothly: it eases off and in, and a new move takes over without stopping", async () => {
  const { THREE, world } = await filmed();
  world.camera.moveTo({ at: [0, 2, 8], look: [0, 1, 0], fov: 30 }, { over: 0 });
  const step = () => { const v = world.camera.view.position.clone(); world.tick(1 / 60); return world.camera.view.position.distanceTo(v); };
  const run = (frames) => Array.from({ length: frames }, step);

  world.camera.moveTo({ at: [6, 2, 8], look: [6, 1, 0], fov: 30 }, { over: 2 });
  const one = run(70);
  assert.ok(one[1] < one[60] / 8, "it eases off");
  assert.ok(one.every((d, i) => !i || Math.abs(d - one[i - 1]) < 0.02), "no jumps in its speed");

  // told something else in full flight: it carries on, it doesn't stop and start again
  const was = one.at(-1);
  world.camera.moveTo({ at: [14, 2, 8], look: [14, 1, 0], fov: 30 }, { over: 2 });
  const two = run(125);
  assert.ok(two[0] > was * 0.5 && two[0] < was * 1.6, `a new move goes on at about the same speed (${was.toFixed(3)} → ${two[0].toFixed(3)})`);
  assert.ok(two.at(-3) < two[60] / 8, "and it eases in");
  assert.equal(await world.camera.moveTo({ at: [14, 2, 8], look: [14, 1, 0], fov: 30 }, { over: 0 }), true);

  // the way back: going against the way it was moving, it doesn't lurch
  world.camera.moveTo({ at: [20, 2, 8], look: [20, 1, 0], fov: 30 }, { over: 2 });
  run(60);
  world.camera.moveTo({ at: [0, 2, 8], look: [0, 1, 0], fov: 30 }, { over: 2 });
  assert.ok(step() < 0.05, "turning back starts gently");
});

test("a shot: what's in the way is out of it while it lasts (never anyone), and back after", async () => {
  const { THREE, world } = await filmed();
  const cat = world.character("cat", { at: [0, 0] }), dog = world.character("dog", { at: [0, 0.6] });
  play(world, 0.1);
  // a cupboard between the camera and the cat's face, the dog too
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.1), new THREE.MeshBasicMaterial());
  const face = cat.three.head.localToWorld(new THREE.Vector3(0, 0.15, 0));
  box.position.copy(world.root.worldToLocal(face.clone())).add(new THREE.Vector3(0, 0, 0.8));
  world.root.add(box);
  world.root.updateMatrixWorld(true);   // (as a frame drawn would)
  world.camera.focus(cat, { shot: "closeup", from: "front", over: 0 });
  assert.equal(box.visible, false, "the cupboard's out of the shot");
  assert.ok(dog.three.root.visible, "people stay");
  world.camera.home({ over: 0 });
  assert.equal(box.visible, true, "and back in the house");
});
