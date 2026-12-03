// Badges and icons (engine/core/badge.js, docs/roadmap.md phase 4): a thing's badge is an emoji or a Lucide icon, an
// older file's emoji reads as one and becomes one when it's saved; the engine's own lists and the editor's chrome say
// icons, never emoji (emoji are the users' content).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { badgeOf, badgeText, badgeFrom, upgradeBadge, SHAPES, WEAR, LOOK_COLORS, PATTERNS, MATERIAL_GROUPS, SCRIPT_NODES, scriptToJs } from "../index.js";
import { ROAD_KINDS } from "../packages/roads/index.js";
import { FENCE_KINDS } from "../packages/fences/index.js";
import { HOLDS } from "../characters.js";

const EMOJI = /\p{Extended_Pictographic}/u;
const ICON = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

test("a badge: an emoji, an icon, an older file's emoji, or none", () => {
  assert.deepEqual(badgeOf({ badge: { emoji: "🦊" } }), { emoji: "🦊" });
  assert.deepEqual(badgeOf({ badge: { icon: "flame" } }), { icon: "flame" });
  assert.deepEqual(badgeOf({ emoji: "🌳", label: "Park" }), { emoji: "🌳" });
  assert.deepEqual(badgeOf({ icon: "box" }), { icon: "box" });
  assert.equal(badgeOf({ label: "Plain" }), null);
  assert.equal(badgeOf(null), null);
  // a badge wins over an emoji left over
  assert.deepEqual(badgeOf({ emoji: "🌳", badge: { icon: "tree-palm" } }), { icon: "tree-palm" });
  assert.equal(badgeText({ emoji: "🌳" }), "🌳");
  assert.equal(badgeText({ badge: { icon: "flame" } }), "");
});

test("badgeFrom: what a picker or a form gives → a badge for the file", () => {
  assert.deepEqual(badgeFrom("🧺"), { emoji: "🧺" });
  assert.deepEqual(badgeFrom("tent"), { icon: "tent" });
  assert.deepEqual(badgeFrom({ icon: "tent" }), { icon: "tent" });
  assert.equal(badgeFrom(""), undefined);
  assert.equal(badgeFrom(null), undefined);
});

test("an older file's emoji becomes its badge, where the emoji was", () => {
  const old = { format: 1, id: "park", emoji: "🌳", label: "The park", ground: { shape: "disc" } };
  upgradeBadge(old);
  assert.deepEqual(Object.keys(old), ["format", "id", "badge", "label", "ground"]);
  assert.deepEqual(old.badge, { emoji: "🌳" });
  // an empty emoji: no badge at all; a file with a badge already keeps it
  assert.deepEqual(Object.keys(upgradeBadge({ id: "x", emoji: "", label: "X" })), ["id", "label"]);
  assert.deepEqual(upgradeBadge({ id: "y", emoji: "🌳", badge: { icon: "tree" } }), { id: "y", badge: { icon: "tree" } });
  // nothing to do: as it was
  const mine = { id: "z", badge: { icon: "flame" } };
  assert.equal(upgradeBadge(mine), mine);
  assert.deepEqual(mine, { id: "z", badge: { icon: "flame" } });
});

test("the engine's own lists say icons, not emoji", () => {
  for (const s of SHAPES) assert.match(s.icon, ICON, `shape ${s.id}`);
  for (const [id, k] of Object.entries(ROAD_KINDS)) assert.match(k.icon, ICON, `road kind ${id}`);
  for (const [id, k] of Object.entries(FENCE_KINDS)) assert.match(k.icon, ICON, `fence kind ${id}`);
  for (const [id, n] of Object.entries(SCRIPT_NODES)) { assert.match(n.icon, ICON, `script box ${id}`); assert.equal(n.emoji, undefined); }
  for (const table of [WEAR, LOOK_COLORS, HOLDS, PATTERNS, MATERIAL_GROUPS]) {
    for (const label of Object.values(table)) assert.doesNotMatch(label, EMOJI, label);
  }
});

test("a script as code: no icons in its comments, its own emoji at the top if it has one", () => {
  const graph = { id: "hi", label: "Hi", nodes: [{ id: "a", type: "start" }, { id: "b", type: "say", who: "cat", text: "Hello" }], links: [{ from: "a", to: "b" }] };
  const code = scriptToJs(graph, "hi");
  assert.doesNotMatch(code, /:[a-z-]+: /);
  assert.ok(code.startsWith("// Hi · a script, as code"), code.split("\n")[0]);
  assert.ok(scriptToJs({ ...graph, badge: { emoji: "👋" } }, "hi").startsWith("// 👋 Hi · a script"));
});

// Phase 4's "done when": the editor's and the workshops' own words and buttons have no emoji. Emoji are left in the
// badge picker (its list), the emoji list itself, a doc comment's example of a user's emoji, and the server's
// terminal lines.
test("no emoji in the editor's and the workshops' chrome", () => {
  const ROOT = fileURLToPath(new URL("../", import.meta.url));
  const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const ALLOWED = /BadgePicker\.vue$|emojis\.json$|[\\/]icons\.js$|Label\.vue$|[\\/]api\.mjs$/;
  const found = [];
  let read = 0;
  for (const f of [...walk(join(ROOT, "editor", "src")), ...walk(join(ROOT, "workshops"))]) {
    if (!/\.(js|mjs|vue|html|css)$/.test(f) || ALLOWED.test(f)) continue;
    read++;
    readFileSync(f, "utf8").split("\n").forEach((l, i) => { if (EMOJI.test(l)) found.push(`${f.slice(ROOT.length)}:${i + 1}: ${l.trim().slice(0, 100)}`); });
  }
  assert.ok(read > 50, `read ${read} files`);
  assert.deepEqual(found, []);
});
