// Setups on their own (no engine): a scene with setups on, an edit written back into the one being edited (or the
// scene, or the setup a thing is from), their checks, and switching them on a stand-in for a built scene.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import plugin, { applySetups, recordEdit, setupPeople, createSetups, placeIn } from "../index.js";

const scene = () => ({
  id: "flat",
  layout: [
    { asset: "sofa", name: "sofa", x: 1, z: 1, turn: 0 },
    { asset: "plant", name: "plant", x: 3, z: 1 },
    { asset: "table", x: 2, z: 3 },
  ],
  walls: [[0, 0, 5, 0]],
  setups: {
    xmas: { label: "Christmas", add: [{ asset: "xmasTree", x: 4, z: 4, size: 0.7 }, { asset: "cake", at: "counter" }], change: { sofa: { x: 2 } }, hide: ["plant"] },
    yoga: { label: "Yoga", add: [{ asset: "yogaMat", x: 1, z: 4 }], people: [{ who: "cat", look: "@cat", at: [1, 4], act: "yoga", spot: "mat0" }] },
  },
});
const PLACES = { counter: { x: 0.5, y: 0.9, z: 2, turn: 1.5 }, lights: { x: 0, y: 2, z: 0, turn: 0, points: [{ x: 1, y: 2, z: 0 }, { x: 2, y: 2, z: 0 }] } };
const placeOf = (n, p) => placeIn(PLACES, n, p);
const shownOf = (file, on, editing) => applySetups(file, on, { mark: true, placeOf });
const edit = (file, on, editing, fn) => { const shown = JSON.parse(JSON.stringify(shownOf(file, on, editing))); fn(shown); return recordEdit(shown, file, { on, editing, placeOf }); };
const strip = (j) => JSON.parse(JSON.stringify(j, (k, v) => (k === "_from" ? undefined : v)));

test("the plugin: its field, its checks, its build", () => {
  assert.equal(plugin.id, "setups");
  assert.deepEqual(Object.keys(plugin.fields), ["setups"]);
  assert.equal(typeof plugin.build, "function");
  assert.equal(typeof plugin.check, "function");
});

test("with none on: the scene as it is", () => {
  const f = scene();
  assert.deepEqual(applySetups(f, []).layout, f.layout);
  assert.equal(applySetups(f, []).locals, undefined);
});

test("one on: its changes, what it hides out, what it adds after, at its place", () => {
  const j = applySetups(scene(), ["xmas"], { placeOf });
  assert.deepEqual(j.layout.map((x) => x.asset), ["sofa", "table", "xmasTree", "cake"]);
  assert.equal(j.layout[0].x, 2);
  assert.deepEqual(j.layout[3], { asset: "cake", x: 0.5, y: 0.9, z: 2, turn: 1.5 });
  assert.equal(scene().layout[0].x, 1, "the file isn't changed");
});

test("two on: the later one wins; their people as locals", () => {
  const f = scene();
  f.setups.yoga.change = { sofa: { x: 5 } };
  assert.equal(applySetups(f, ["xmas", "yoga"]).layout[0].x, 5);
  assert.equal(applySetups(f, ["yoga", "xmas"]).layout[0].x, 2);
  const j = applySetups(f, ["yoga"]);
  assert.deepEqual(j.locals, [{ look: "@cat", at: [1, 4], act: "yoga" }]);
  assert.deepEqual(setupPeople(f, ["yoga"]).map((p) => [p.who, p.spot, p.setup]), [["cat", "mat0", "yoga"]]);
});

test("a place's points: one each", () => {
  const f = { layout: [], setups: { s: { add: [{ asset: "bulb", at: "lights", point: 1 }] } } };
  assert.deepEqual(applySetups(f, ["s"], { placeOf }).layout[0], { asset: "bulb", x: 2, y: 2, z: 0, turn: 0 });
});

test("nothing changed: the file as it was", () => {
  const f = scene();
  for (const [on, editing] of [[[], null], [["xmas"], "xmas"], [["xmas", "yoga"], null]]) assert.deepEqual(edit(f, on, editing, () => {}), f);
});

test("editing a setup: a thing of the scene moved is its change, the scene underneath stays", () => {
  const out = edit(scene(), ["yoga"], "yoga", (s) => { s.layout[0].x = 7; s.layout[0].turn = 1; });
  assert.equal(out.layout[0].x, 1);
  assert.deepEqual(out.setups.yoga.change, { sofa: { x: 7, turn: 1 } });
  // moved back where it is in the scene: no change left
  const back = edit(out, ["yoga"], "yoga", (s) => { s.layout[0].x = 1; s.layout[0].turn = 0; });
  assert.equal(back.setups.yoga.change, undefined);
});

test("editing a setup: deleted is hidden, new is its, its own moved; an unnamed thing gets a name", () => {
  const out = edit(scene(), ["yoga"], "yoga", (s) => {
    s.layout.splice(2, 1);                        // the table
    s.layout.push({ asset: "lamp", x: 9, z: 9 }); // new
    s.layout.find((x) => x.asset === "yogaMat").x = 1.5;
  });
  assert.equal(out.layout.length, 3);
  assert.equal(out.layout[2].name, "table1");
  assert.deepEqual(out.setups.yoga.hide, ["table1"]);
  assert.deepEqual(out.setups.yoga.add, [{ asset: "yogaMat", x: 1.5, z: 4 }, { asset: "lamp", x: 9, z: 9 }]);
});

test("a thing at a place: other settings keep it there, moved it's where it is now", () => {
  let out = edit(scene(), ["xmas"], "xmas", (s) => { s.layout.find((x) => x.asset === "cake").p = { color: "#f00" }; });
  assert.deepEqual(out.setups.xmas.add[1], { asset: "cake", at: "counter", p: { color: "#f00" } });
  out = edit(out, ["xmas"], "xmas", (s) => { s.layout.find((x) => x.asset === "cake").x = 1; });
  assert.deepEqual(out.setups.xmas.add[1], { asset: "cake", x: 1, y: 0.9, z: 2, turn: 1.5, p: { color: "#f00" } });
});

test("previewing (none edited): new is the scene's, a setup's thing is its setup's, a setting a setup changes is that setup's", () => {
  const out = edit(scene(), ["xmas"], null, (s) => {
    s.layout[0].x = 3;     // the sofa: xmas changes its x → xmas's
    s.layout[0].z = 2;     // its z: the scene's
    s.layout.find((x) => x.asset === "xmasTree").z = 5;
    s.layout.push({ asset: "rug", x: 0, z: 0 });
  });
  assert.deepEqual(out.layout[0], { asset: "sofa", name: "sofa", x: 1, z: 2, turn: 0 });
  assert.deepEqual(out.setups.xmas.change.sofa, { x: 3 });
  assert.equal(out.setups.xmas.add[0].z, 5);
  assert.equal(out.layout.at(-1).asset, "rug");
});

test("walls and the rest: the scene's; the setups' own settings (renamed in the panel) kept", () => {
  const out = edit(scene(), ["xmas"], "xmas", (s) => { s.walls.push([5, 0, 5, 5]); s.setups.xmas.label = "Xmas"; });
  assert.equal(out.walls.length, 2);
  assert.equal(out.setups.xmas.label, "Xmas");
  assert.deepEqual(out.setups.xmas.change, { sofa: { x: 2 } });
});

test("people: moved off their spot, added to the setup, deleted", () => {
  let out = edit(scene(), ["yoga"], "yoga", (s) => { s.locals[0].at = [2, 4]; });
  assert.deepEqual(out.setups.yoga.people[0], { who: "cat", look: "@cat", at: [2, 4], act: "yoga" });
  out = edit(out, ["yoga"], "yoga", (s) => { s.locals.push({ look: "@bunny", at: [3, 4], act: "yoga" }); });
  assert.equal(out.setups.yoga.people.length, 2);
  assert.equal(out.locals, undefined, "the scene has nobody of its own");
  out = edit(out, ["yoga"], "yoga", (s) => { s.locals.splice(0, 1); });
  assert.deepEqual(out.setups.yoga.people.map((p) => p.look), ["@bunny"]);
});

test("a copy of a thing (Ctrl D, the same _from): a new one", () => {
  const out = edit(scene(), ["xmas"], "xmas", (s) => { s.layout.push({ ...s.layout[0], x: 6 }); });
  assert.equal(out.layout.length, 3);
  assert.deepEqual(strip(out.setups.xmas.add.at(-1)), { asset: "sofa", name: "sofa", x: 6, z: 1, turn: 0 });
});

test("checks", () => {
  const got = [];
  const h = { err: (p, m) => got.push(["err", p, m]), warn: (p, m) => got.push(["warn", p, m]), isNum: (v) => typeof v === "number" && Number.isFinite(v) };
  plugin.fields.setups.check(scene().setups, scene(), h);
  assert.deepEqual(got, []);
  plugin.fields.setups.check({ "9x": {}, a: { add: [{}], hide: ["nope"], change: { ghost: {} }, people: [{ at: "x" }], colour: 1 } }, scene(), h);
  const said = got.map((g) => `${g[0]} ${g[1]}`);
  for (const s of ["err setups.9x", "err setups.a.add[0]", "warn setups.a.hide", "warn setups.a.change.ghost", "err setups.a.people[0].at", "warn setups.a.colour"]) assert.ok(said.includes(s), s);
  const w = [];
  plugin.check({ setups: { s: { add: [{ asset: "a", at: "nowhere" }] } } }, { warn: (p, m) => w.push(p), data: { places: {} } });
  assert.deepEqual(w, ["setups.s.add[0].at"]);
});

// a stand-in for a built scene: groups with userData.layoutItem, as loadScene makes them
function fakeGroup(item, i) {
  return { userData: i === null ? { placed: true } : { layoutItem: i }, visible: true, item,
    position: { x: item.x || 0, y: item.y || 0, z: item.z || 0, set(x, y, z) { Object.assign(this, { x, y, z }); } },
    rotation: { y: item.turn || 0 }, scale: { x: 1, setScalar(v) { this.x = v; } }, updateMatrix() {} };
}
test("on a page: on, off, moved, hidden, built when first on, popping in", () => {
  const f = scene(), root = { children: f.layout.map(fakeGroup), traverse() {} };
  const placedItems = [];
  const s = createSetups(root, f, (item) => { placedItems.push(item); const g = fakeGroup(item, null); root.children.push(g); return g; });
  s.ready({ places: PLACES, restate() {} });
  const api = s.api;
  assert.deepEqual(api.list().map((x) => x.name), ["xmas", "yoga"]);
  api.on("xmas", { pop: false });
  assert.deepEqual(api.active(), ["xmas"]);
  assert.equal(root.children[0].position.x, 2);
  assert.equal(root.children[1].visible, false);
  assert.deepEqual(placedItems.map((x) => x.asset), ["xmasTree", "cake"]);
  assert.equal(placedItems[1].x, 0.5);
  const tree = root.children[3];
  assert.equal(tree.visible, true);
  assert.equal(tree.scale.x, 0.7);
  api.off("xmas");   // (popping out)
  assert.equal(tree.visible, true);
  s.tick(0, 1);
  assert.equal(tree.visible, false);
  assert.equal(root.children[0].position.x, 1);
  assert.equal(root.children[1].visible, true);
  api.on("xmas");    // (again: the same ones, not built again)
  assert.equal(placedItems.length, 2);
  assert.ok(tree.scale.x < 0.1);
  s.tick(0, 1);
  assert.equal(tree.scale.x, 0.7);
  api.set(["yoga"], { pop: false });
  assert.deepEqual(api.people().map((p) => p.who), ["cat"]);
  assert.equal(tree.visible, false);
});
