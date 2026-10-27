// The mesh editor's tools (engine/workshops/meshedit.js) keep a mesh whole: every edge between two faces.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as ME from "../workshops/meshedit.js";

// edges used by one face only, or by three or more (a hole or a T-join)
const open = (P) => {
  const n = new Map();
  P.f.forEach((f) => f.forEach((p, k) => { const q = f[(k + 1) % f.length], e = p < q ? `${p}_${q}` : `${q}_${p}`; n.set(e, (n.get(e) || 0) + 1); }));
  return [...n.values()].filter((c) => c !== 2).length;
};

test("loop cut: a ring round a cube, then one across it", () => {
  const C = ME.cube(1), r = ME.loopCut(C, C.f[0][0], C.f[0][1]);
  assert.equal(r.P.f.length, 10);
  assert.equal(r.edges.length, 4);
  assert.equal(open(r.P), 0);
  const r2 = ME.loopCut(r.P, ...r.edges[0].split("_").map(Number));
  assert.equal(r2.P.f.length, 16);
  assert.equal(open(r2.P), 0);
});

test("loop cut: clay stays whole", () => {
  const S = ME.clay(1), r = ME.loopCut(S, S.f[0][0], S.f[0][1]);
  assert.ok(r.edges.length > 0);
  assert.equal(open(r.P), 0);
});
