// The editor's focus range (docs/roadmap.md phase 16; editor/src/focus.js): the part of the timeline Play loops.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanFocus, loadFocus, saveFocus, focusKey, startIn, pastFocus, focusFor, dragFocus } from "../editor/src/focus.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test("a range is kept per file and per animation, and taken out when it's off", () => {
  const s = memory();
  saveFocus(s, "scenes/a.json", null, { from: 2, to: 5 });
  saveFocus(s, "assets/cat.json", "wave", { from: 0.5, to: 1 });
  assert.deepEqual(loadFocus(s, "scenes/a.json"), { from: 2, to: 5 });
  assert.equal(loadFocus(s, "scenes/b.json"), null);
  assert.deepEqual(loadFocus(s, "assets/cat.json", "wave"), { from: 0.5, to: 1 });
  assert.equal(loadFocus(s, "assets/cat.json", "idle"), null);
  saveFocus(s, "scenes/a.json", null, null);
  assert.equal(s.m.has(focusKey("scenes/a.json")), false);
  s.setItem(focusKey("bad"), "{nope");
  assert.equal(loadFocus(s, "bad"), null);
});

test("cleanFocus: in order, inside the timeline, never shorter than 0.1 s", () => {
  assert.deepEqual(cleanFocus({ from: 8, to: 3 }, 10), { from: 3, to: 8 });
  assert.deepEqual(cleanFocus({ from: -2, to: 14 }, 10), { from: 0, to: 10 });
  assert.deepEqual(cleanFocus({ from: 4, to: 4 }, 10), { from: 4, to: 4.1 });
  assert.deepEqual(cleanFocus({ from: 10, to: 10 }, 10), { from: 9.9, to: 10 });
  assert.equal(cleanFocus({ from: "a", to: 2 }), null);
  assert.equal(cleanFocus(null), null);
});

test("Play starts in the range and goes back to its start at its end", () => {
  const f = { from: 2, to: 5 };
  assert.equal(startIn(f, 3), 3);
  assert.equal(startIn(f, 7), 2);
  assert.equal(startIn(f, 0), 2);
  assert.equal(startIn(f, 5), 2);
  assert.equal(startIn(null, 7), 7);
  assert.equal(pastFocus(f, 4.99), false);
  assert.equal(pastFocus(f, 5), true);
  assert.equal(pastFocus(f, 0.5), true);    // (the timeline looped round: back in)
  assert.equal(pastFocus(null, 9), false);
});

test("a new range: the picked keys' span, else a quarter of the timeline from the playhead", () => {
  assert.deepEqual(focusFor([6, 2, 4], 0, 20), { from: 2, to: 6 });
  assert.deepEqual(focusFor([3], 8, 20), { from: 8, to: 13 });
  assert.deepEqual(focusFor([], 18, 20), { from: 18, to: 20 });
  assert.deepEqual(focusFor([5, 5], 1, 20), { from: 1, to: 6 });
});

test("dragging it: an end, or all of it, kept inside and apart", () => {
  const f = { from: 2, to: 5 };
  assert.deepEqual(dragFocus(f, "from", 1, 10), { from: 3, to: 5 });
  assert.deepEqual(dragFocus(f, "from", 9, 10), { from: 4.9, to: 5 });
  assert.deepEqual(dragFocus(f, "to", -9, 10), { from: 2, to: 2.1 });
  assert.deepEqual(dragFocus(f, "move", 4, 10), { from: 6, to: 9 });
  assert.deepEqual(dragFocus(f, "move", 9, 10), { from: 7, to: 10 });
  assert.deepEqual(dragFocus(f, "move", -9, 10), { from: 0, to: 3 });
});
