// Rigging and kinematics (roadmap phase 10): springs, look-at, two-bone IK (reach, hold, feet on steps), constraints,
// glTF characters. Played frame by frame without a screen.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createWorld } from "../api/index.js";
import "../plugins.js";   // (the Character plugin's files get the engine's api first)
import { buildCharacter, basePose, applyPose, poseFor, blendPose } from "../packages/character/lib/character.js";
import { makeRig, twoBone, springsOf, markSpring, stepSprings } from "../packages/character/lib/rig.js";
import { groundProbe, targetPoint } from "../core/probe.js";
import { clipFor } from "../packages/character/lib/model.js";
import { CHANNELS } from "../registry.js";

const room = () => createWorld({ format: 1, id: "rig", ground: { w: 10, d: 10 }, spots: { sofa: { at: [2, 2], act: "idle" } } });
// (a frame at a time, and what's waiting on the world's promises goes on between frames, as on a page)
const play = async (world, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) { world.tick(1 / 30); await new Promise((r) => setImmediate(r)); } };
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} is not ${b} (± ${eps})`);
const posed = (look) => {
  const parent = new THREE.Group(), c = buildCharacter(parent, "cat", look), s = { seed: 0, blink: 2, twitch: 3, phase: 0 };
  return { parent, c, s, pose: (t = 0, dt = 0) => applyPose(c, poseFor("idle", "stand", t, 0), s, t, dt) };
};
// a small thing of our own (a cup, a lantern): a box `size` m, its bottom at y
const small = (world, name, at, y = 0, size = 0.08) => {
  const o = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
  m.position.y = size / 2;
  o.add(m);
  const thing = world.attach(o, { at, name, show: false });
  o.visible = true;
  o.position.y = y;
  return thing;
};
const worldPos = (o) => { o.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); };

test("springs: the tail, the ears and the wardrobe's (a tie, a scarf, a balloon) swing as they're told", () => {
  const { c } = posed({ animal: "cat", acc: "necktie" });
  const parts = c.springs.map((s) => s.o);
  assert.ok(parts.includes(c.tail), "the tail");
  for (const e of c.ears) assert.ok(parts.includes(e), "an ear");
  assert.ok(c.springs.some((s) => s.set.weight > 0 && s.tip.y < 0), "the tie hangs");
  const bunny = posed({ animal: "bunny" }).c;   // (its own ears: floppier than the skeleton's)
  assert.ok(bunny.springs.find((s) => s.o === bunny.ears[0]).set.stiffness < c.springs.find((s) => s.o === c.ears[0]).set.stiffness);
  assert.ok(!bunny.springs.some((s) => s.o === bunny.tail), "a cotton puff: too short to swing");
  assert.ok(posed({ animal: "cat", acc: "balloon" }).c.springs.some((s) => s.set.weight < 0), "a balloon floats");
});

test("a spring lags when its holder moves, overshoots, then settles back where the pose puts it", () => {
  const root = new THREE.Group(), pivot = new THREE.Group();
  root.add(pivot);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02));
  tip.position.y = -0.15;
  pivot.add(tip);
  markSpring(pivot, { stiffness: 0.4, drag: 0.2 });
  const springs = springsOf(root), sw = pivot.userData.swing;
  assert.equal(springs.length, 1);
  stepSprings(springs, 1 / 60);
  near(sw.quaternion.w, 1, 1e-6, "still: as posed");
  let most = 0;
  for (let i = 0; i < 20; i++) { root.position.x += 0.02; stepSprings(springs, 1 / 60); most = Math.max(most, Math.abs(sw.rotation.z)); }
  assert.ok(most > 0.1, `it swung (${most})`);
  assert.ok(sw.rotation.z < 0, "the tip hangs back (towards −x) as it goes +x");
  for (let i = 0; i < 600; i++) stepSprings(springs, 1 / 60);
  near(sw.quaternion.w, 1, 1e-4, "settled");
});

test("two-bone IK: the hand gets to a point it can reach, the elbow bends the way it bends", () => {
  const { c, pose } = posed();
  pose();
  const sh = worldPos(c.bones.shoulder[1]), target = sh.clone().add(new THREE.Vector3(0.1, -0.15, 0.3));
  const tip = new THREE.Vector3(0, -0.05, 0.01);
  twoBone(c.bones.shoulder[1], c.bones.elbow[1], c.bones.wrist[1], tip, target, new THREE.Vector3(0.6, -0.5, -1).normalize(), 1, CHANNELS["elbow.bend"]);
  c.bones.wrist[1].updateWorldMatrix(true, false);
  const hand = tip.clone().applyMatrix4(c.bones.wrist[1].matrixWorld);
  assert.ok(hand.distanceTo(target) < 0.01, `the hand is ${hand.distanceTo(target)} m off`);
  const bend = -c.bones.elbow[1].rotation.x / (Math.PI / 180);   // (the channel's k: −1)
  assert.ok(bend > 20 && bend < 160, `the elbow bends forward (${bend}°)`);
  // too far: straight towards it
  const far = sh.clone().add(new THREE.Vector3(0, 0, 3));
  twoBone(c.bones.shoulder[1], c.bones.elbow[1], c.bones.wrist[1], tip, far, new THREE.Vector3(0, -1, 0), 1, CHANNELS["elbow.bend"]);
  c.bones.wrist[1].updateWorldMatrix(true, false);
  const way = tip.clone().applyMatrix4(c.bones.wrist[1].matrixWorld).sub(sh).normalize();
  assert.ok(way.z > 0.97, `it points at it (${way.toArray()})`);
});

test("look-at: the head turns to their left for something on their left, not round to what's behind, and back", () => {
  const { c, pose } = posed();
  const rig = makeRig(c);
  const tick = (n = 30) => { for (let i = 0; i < n; i++) { pose(i / 30, 1 / 30); rig.update(1 / 30); } };
  tick();
  near(c.bones.head.rotation.y, poseFor("idle", "stand", 29 / 30, 0)["head.turn"] * Math.PI / 180, 1e-6, "looking as the move does");
  rig.look(new THREE.Vector3(2, 1.4, 2));   // (+x: their left, ahead)
  tick();
  const y = c.bones.head.rotation.y;
  assert.ok(y > 0.6 && y < 0.85, `turned left about 45° (${y})`);
  rig.look(new THREE.Vector3(0, 1.4, -3));   // (right behind them)
  tick(60);
  near(c.bones.head.rotation.y, poseFor("idle", "stand", 59 / 30, 0)["head.turn"] * Math.PI / 180, 0.02, "not round to the back: as the move does");
  rig.look(new THREE.Vector3(0, 0, 1));   // (at their feet, ahead: down)
  tick();
  assert.ok(c.bones.head.rotation.x > 0.3, "down (nod +)");
  rig.look(null);
  tick(60);
  assert.ok(Math.abs(c.bones.head.rotation.x - poseFor("idle", "stand", 59 / 30, 0)["head.nod"] * Math.PI / 180) < 0.05, "back to the pose");
});

test("feet: one on a step stays on it, the other on the floor; down a step the hips go down", () => {
  for (const step of [0.15, -0.15]) {
    const { c, pose } = posed();
    const probe = { at: (x) => (x > 0 ? step : 0), tick() {} };   // (their left, +x: a step)
    const rig = makeRig(c, { feet: probe });
    pose();
    const restL = worldPos(c.bones.ankle[1]).y, restR = worldPos(c.bones.ankle[0]).y;
    for (let i = 0; i < 40; i++) { pose(0, 1 / 30); rig.update(1 / 30); }
    near(worldPos(c.bones.ankle[1]).y, restL + step, 0.01, `left foot, a step of ${step}`);
    near(worldPos(c.bones.ankle[0]).y, restR, 0.01, `right foot, a step of ${step}`);
    if (step < 0) assert.ok(c.body.position.y < basePose("stand")["body.up"] - 0.1, "the hips went down");
  }
});

test("the ground under a point: floors and steps, not walls, not people", () => {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4));
  floor.position.y = -0.05;
  const step = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 1));
  step.position.set(1, 0.1, 0);
  root.add(floor, step);
  buildCharacter(root, "cat").root.position.set(-1, 0, 0);
  const g = groundProbe(root);
  near(g.at(1, 1, 0), 0.2, 1e-6, "on the step");
  near(g.at(0, 1, 0), 0, 1e-6, "the floor");
  near(g.at(-1, 2, 0), 0, 1e-6, "under someone: the floor");
  assert.equal(g.at(9, 1, 9), null, "nothing there");
});

test("someone looks at a thing, reaches for it, holds it, walks with it, lets go: it falls to the floor", async () => {
  const world = room(), cat = world.character("cat", { at: [0, 0] });
  const cup = small(world, "cup", [0.15, 0.35], 0.75);   // (on a table that isn't there: in reach)
  await play(world, 0.5);
  cat.lookAt("cup");
  await play(world, 1);
  assert.ok(cat.three.head.rotation.x > 0.1, "looking down at it");
  const got = cat.hold("cup", { over: 0.4 });
  await play(world, 1.2);
  assert.equal(await got, true);
  assert.equal(cat.holding, cup.three);
  assert.ok(cat.three.bones.wrist.includes(cup.three.parent), "in a hand");
  const walk = cat.walkTo([3, 3]);
  await play(world, 6);
  await walk;
  const p = new THREE.Vector3();
  cup.three.getWorldPosition(p);
  assert.ok(Math.hypot(p.x - 3, p.z - 3) < 0.6, `it came along (${p.x}, ${p.z})`);
  cat.wear({ hat: "cowboy" });   // (new clothes: still in the hand)
  assert.ok(cat.three.bones.wrist.includes(cup.three.parent), "still in a hand after wear()");
  const down = cat.letGo();
  await play(world, 2);
  await down;
  assert.equal(cat.holding, null);
  assert.equal(cup.three.parent, world.root);
  const box = new THREE.Box3().setFromObject(cup.three);
  near(box.min.y, 0, 0.02, "on the floor");
});

test("reach: the hand gets there (world.targetOf: a point a metre up a spot), and back with letGo", async () => {
  const world = room(), cat = world.character("cat", { at: [0, 0] });
  await play(world, 0.3);
  const target = world.targetOf([0.25, 0.4, 1.1]);
  const r = cat.reach(target, { hand: "left", over: 0.3 });
  await play(world, 0.5);
  assert.equal(await r, true);
  const c = cat.three;
  c.root.updateWorldMatrix(true, true);
  const hand = new THREE.Vector3(0, -0.05, 0.01).applyMatrix4(c.bones.wrist[1].matrixWorld);
  assert.ok(hand.distanceTo(target) < 0.02, `the left hand is ${hand.distanceTo(target)} m off`);
  await Promise.all([cat.letGo(), play(world, 0.6)]);
  c.root.updateWorldMatrix(true, true);
  assert.ok(new THREE.Vector3(0, -0.05, 0.01).applyMatrix4(c.bones.wrist[1].matrixWorld).distanceTo(target) > 0.1, "back to the pose");
  assert.ok(world.targetOf("sofa").y === 1, "a spot: a metre over its floor");
  assert.throws(() => world.targetOf("sofaa"), /Did you mean "sofa"/);
});

test("constraints: attached to a hand it goes with it; aiming turns to face; keeping near follows", async () => {
  const world = room(), cat = world.character("cat", { at: [0, 0] });
  const lantern = small(world, "lantern", [0.3, 0]);
  lantern.attachTo("cat", { bone: "left hand", at: [0, -0.1, 0] });
  assert.equal(lantern.three.parent, cat.three.bones.wrist[1]);
  assert.throws(() => lantern.attachTo("cat", { bone: "wing" }), /bone/);
  lantern.detach();
  assert.equal(lantern.three.parent, world.root);

  const flower = small(world, "flower", [0, 3]);
  flower.aimAt("cat");
  await play(world, 2);
  near(Math.cos(flower.three.rotation.y), -1, 0.01, "facing −z, towards them");
  flower.aimAt(null);

  const pet = small(world, "pet", [4, 0]);
  pet.keepNear("cat", { min: 0.5, max: 1, speed: 2 });
  await play(world, 3);
  near(Math.hypot(pet.three.position.x, pet.three.position.z), 1, 0.05, "came to a metre away");
  cat.walkTo([-3, 0]);
  await play(world, 6);
  near(Math.hypot(pet.three.position.x + 3, pet.three.position.z), 1, 0.15, "followed them (a metre from their face)");
});

test("a glTF character: its clips for our moves, its head looks, its own clip by name", async () => {
  const body = new THREE.Group(), hips = new THREE.Bone(), head = new THREE.Bone();
  hips.name = "mixamorigHips"; head.name = "mixamorigHead";   // (GLTFLoader takes the ":" out) head.position.y = 1.5;
  hips.add(head);
  body.add(hips, new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, 0.3)));
  const clip = (name) => new THREE.AnimationClip(name, 1, [new THREE.NumberKeyframeTrack("mixamorigHips.position[y]", [0, 1], [0, 0])]);
  const gltf = { scene: body, animations: ["Idle", "Walking", "Dance_Happy", "Backflip"].map(clip) };
  assert.equal(clipFor(gltf.animations, "walk").name, "Walking");
  assert.equal(clipFor(gltf.animations, "dance").name, "Dance_Happy");
  assert.equal(clipFor(gltf.animations, "backflip").name, "Backflip");
  assert.equal(clipFor(gltf.animations, "swim"), null);

  const world = room(), bot = world.character("robot", { model: gltf, height: 1.7, at: [0, 0] });
  await bot.ready;
  const c = bot.three;
  assert.ok(c.model && c.head?.name === "mixamorigHead");
  near(new THREE.Box3().setFromObject(c.root).getSize(new THREE.Vector3()).y, 1.7, 0.01, "as tall as asked");
  bot.do("Backflip");
  assert.equal(bot.doing, "Backflip");
  assert.throws(() => bot.do("fly"), /Idle, Walking/);
  const walking = bot.walkTo([2, 0]);
  await play(world, 3);
  assert.equal(await walking, true);
  bot.lookAt([2, 5, 1.5]);   // (facing +x now: that's to their right)
  await play(world, 1);
  const q = c.head.getWorldQuaternion(new THREE.Quaternion()), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  assert.ok(fwd.z > 0.2, `the head turned towards it (${fwd.toArray()})`);
  assert.equal(bot.wear({ hat: "cowboy" }), bot, "a model wears what it came in");
  bot.remove();
  assert.ok(body.children.length === 2, "the file's own scene is untouched");
});

test("targetPoint: someone is their face, a thing its middle", async () => {
  const world = room(), cat = world.character("cat", { at: [1, 1] });
  await play(world, 0.2);
  const p = targetPoint(world.targetOf("cat"));
  assert.ok(p.y > 1.1 && p.y < 1.7, `their face is ${p.y} m up`);
  near(p.x, 1, 0.1, "over them");
  void blendPose;
});
