// A joint that goes all the way round (the skeleton's loop: true, like the arm forward): from one key to the next,
// and from one pose to the next, the short way.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./project.mjs";
import { wrapAngle, toward } from "../characters/skeleton.js";

test("angles wrap into (−180, 180]", () => {
  assert.deepEqual([181, 180, -180, 359, -181, 540, 0].map(wrapAngle), [-179, 180, 180, -1, 179, 180, 0]);
  assert.equal(toward(179, -179, 0.5, true), 180);    // (2° the short way: through 180)
  assert.equal(toward(179, -179, 0.5, false), 0);     // (a joint that doesn't loop: straight between them)
  assert.equal(toward(-170, 170, 0.25, true), -175);
});

test("the arm forward loops; an animation takes the short way round", () => {
  assert.equal(E.CHANNELS["shoulder.forward"].loop, true);
  const mv = { id: "loopTest", loop: 2, keys: [{ at: 0, "shoulder.forward": [170, 170] }, { at: 1, "shoulder.forward": [-170, -170] }] };
  const halfway = E.playMove(mv, {}, 0.5)["shoulder.forward"];
  assert.ok(halfway.every((v) => Math.abs(Math.abs(v) - 180) < 1e-9), `halfway: straight up, not down (${halfway})`);
  // (and back from the last key to the first, round the loop: through 180 again)
  assert.ok(E.playMove(mv, {}, 1.5)["shoulder.forward"].every((v) => Math.abs(Math.abs(v) - 180) < 1e-9));
  // a joint that doesn't loop still goes straight between its keys
  const elbow = { id: "elbowTest", loop: 2, keys: [{ at: 0, "elbow.bend": [150, 150] }, { at: 1, "elbow.bend": [-10, -10] }] };
  assert.deepEqual(E.playMove(elbow, {}, 0.5)["elbow.bend"], [70, 70]);
});

test("blending from one pose to the next: the short way too", () => {
  const cur = { "shoulder.forward": [170, -170] };
  E.blendPose(cur, { "shoulder.forward": [-170, 170] }, 0.5);
  assert.deepEqual(cur["shoulder.forward"], [180, 180]);
});
