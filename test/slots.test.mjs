// The editor's slots (docs/plugins.md, "The editor's side"; editor/src/slots.js): what a plugin's frontend can fill, what
// each entry needs, and where its entries go among the editor's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOTS, MENUS, contributionProblems, entriesOf, placeAmong, isFor } from "../editor/src/slots.js";

const lazy = () => Promise.resolve({});

test("the slots there are, and the menus", () => {
  assert.deepEqual(Object.keys(SLOTS), ["doc", "workspace", "panel", "inspector", "outliner", "tool", "menu", "status", "world", "viewport", "settings", "help"]);
  assert.deepEqual(MENUS, ["top-bar", "add", "context", "search", "file", "view-header"]);
});

test("a plugin that's only a button", () => {
  const p = { id: "screenshot", contributes: { menu: [{ in: "top-bar", label: "Screenshot", icon: "camera", run() {} }] } };
  assert.deepEqual(contributionProblems(p), []);
  assert.deepEqual(entriesOf(p).map((x) => [x.slot, x.plugin, x.entry.label]), [["menu", "screenshot", "Screenshot"]]);
});

test("a big one: a kind of file, a workspace, a panel, inspector parts, a tool, a status", () => {
  const p = {
    id: "character",
    contributes: {
      doc: { id: "character", label: "Character", icon: "cat", folder: "characters", view: lazy },
      workspace: [{ doc: "scene", id: "rig", label: "Rig", icon: "bone", after: "animate" }],
      panel: [{ id: "pose", title: "Pose", icon: "person-standing", component: lazy, home: "right" }],
      inspector: [{ kinds: ["bone", "ik"], component: lazy }, { rail: { id: "rig", icon: "bone", title: "The rig" }, component: lazy }],
      tool: [{ id: "bone", label: "Add a bone", icon: "bone", mode: "things", done() {} }],
      status: { component: lazy },
    },
  };
  assert.deepEqual(contributionProblems(p), []);
  assert.equal(entriesOf(p).length, 7);
});

test("what's missing is said, slot by slot", () => {
  assert.deepEqual(contributionProblems({ id: "Bad" }), ["an id: lowercase letters, numbers and -"]);
  assert.deepEqual(contributionProblems({ id: "x", contributes: {
    gizmo: [{}],
    menu: [{ in: "somewhere", label: "A", icon: "a", run() {} }, { in: "top-bar", label: "B", icon: "b" }],
    panel: [{ id: "p", title: "P", icon: "p", component: lazy, home: "top" }, { id: "p", title: "Q", icon: "q", component: lazy }],
    inspector: [{ component: lazy }],
    workspace: [{ id: "w", label: "W", icon: "w" }],
  } }), [
    "gizmo: not a slot (doc, workspace, panel, inspector, outliner, tool, menu, status, world, viewport, settings, help)",
    "menu[0]: needs in: top-bar, add, context, search, file, view-header",
    "menu[1]: needs run(editor)",
    "panel[0]: needs home: left, right or bottom",
    'panel: "p" twice',
    "inspector[0]: needs kinds: [picked kinds], or rail: { id, icon, title }",
    "workspace[0]: needs doc (the kind of file: scene, asset…)",
  ]);
});

test("placed among the editor's own: after one, before one, else at the end; several after one in the order they came", () => {
  const own = ["layout", "plan", "animate", "look"].map((id) => ({ id }));
  const ids = (l) => l.map((x) => x.id);
  assert.deepEqual(ids(placeAmong(own, [{ id: "rig", after: "animate" }])), ["layout", "plan", "animate", "rig", "look"]);
  assert.deepEqual(ids(placeAmong(own, [{ id: "a", after: "plan" }, { id: "b", after: "plan" }])), ["layout", "plan", "a", "b", "animate", "look"]);
  assert.deepEqual(ids(placeAmong(own, [{ id: "first", before: "layout" }])), ["first", "layout", "plan", "animate", "look"]);
  assert.deepEqual(ids(placeAmong(own, [{ id: "x", after: "nope" }, { id: "y" }])), ["layout", "plan", "animate", "look", "x", "y"]);
  assert.deepEqual(ids(own), ["layout", "plan", "animate", "look"], "(the editor's own list left as it was)");
});

test("an entry for some kinds of file, or when something's so", () => {
  assert.equal(isFor({}, "scene"), true);
  assert.equal(isFor({ docs: ["scene"] }, "asset"), false);
  assert.equal(isFor({ docs: ["scene", "asset"] }, "asset"), true);
  assert.equal(isFor({ when: (ed) => ed.picked.length > 0 }, "scene", { picked: [] }), false);
  assert.equal(isFor({ when: (ed) => ed.picked.length > 0 }, "scene", { picked: [{ kind: "item" }] }), true);
});
