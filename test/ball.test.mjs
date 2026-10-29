// A ball joint (the skeleton's ball: true, like the shoulder): blended as one turn, as a rig does (a quaternion: the
// short way, in a straight arc), and at a key it's exactly what the key says.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E } from "./project.mjs";

const SH = ["shoulder.forward", "shoulder.out", "shoulder.twist"];
// where their right arm points (in the body's numbers), for the shoulder's numbers
function armDir(v) {
  const r = { x: 0, y: 0, z: 0 };
  for (const n of SH) { const c = E.CHANNELS[n]; r[c.turn] = (v[n]?.[0] ?? 0) * c.k * (c.mirror ? -1 : 1) * (Math.PI / 180); }
  return new THREE.Vector3(0, -1, 0).applyEuler(new THREE.Euler(r.x, r.y, r.z, "XZY"));
}

test("the shoulder is a ball joint", () => {
  assert.equal(E.SKELETONS.body.bones.find((b) => b.id === "shoulder").ball, true);
});

test("at a key, every animation's shoulder is what the key says", () => {
  for (const mv of E.MOVE_LIST) {
    for (const k of mv.keys || []) {
      const p = E.playMove({ ...mv, waves: [] }, E.basePose(mv.pose || "stand"), k.at);
      for (const n of SH) if (k[n] !== undefined) k[n].forEach((v, j) => {
        const d = Math.abs(E.wrapAngle ? E.wrapAngle(p[n][j] - v) : ((((p[n][j] - v) + 180) % 360 + 360) % 360) - 180);
        assert.ok(d < 0.01, `${mv.id} key at ${k.at}: ${n}[${j}] is ${p[n][j]}, the key says ${v}`);
      });
    }
  }
});

test("between two keys the arm moves along the shortest arc (whatever its twist)", () => {
  const sh = ([f, o, t]) => ({ "shoulder.forward": [f, f], "shoulder.out": [o, o], "shoulder.twist": [t, t] });
  for (const [x, y] of [[[90, 0, 0], [0, 90, 0]], [[25, 10, 0], [165, 30, 0]], [[0, 0, 0], [170, 20, 0]], [[-3, 10, -14], [-46, 10, -125]], [[45, 60, 30], [150, 10, -40]]]) {
    const a = sh(x), b = sh(y);
    const mv = { id: "arcTest", loop: 2, keys: [{ at: 0, ease: "linear", ...a }, { at: 1, ease: "linear", ...b }] };
    const da = armDir(a), db = armDir(b);
    for (const t of [0.25, 0.5, 0.75]) {
      const m = armDir(E.playMove(mv, {}, t));
      // (on the way: the two parts add up to the whole arc; and as far along it as the time says)
      assert.ok(Math.abs(m.angleTo(da) + m.angleTo(db) - da.angleTo(db)) < 1e-6, `${x} → ${y} at ${t}: off the arc`);
      assert.ok(Math.abs(m.angleTo(da) - t * da.angleTo(db)) < 1e-6, `${x} → ${y} at ${t}: not ${t * 100}% along`);
    }
  }
});
