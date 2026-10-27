// Every scene file of the project (engine.config.json "scenes") is valid and builds: its things, rooms, locals, routes
// and timeline, a few seconds of it played, by day and by night.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, R, sceneFiles } from "./project.mjs";

const assetIds = new Set(R.LIBRARY.map((a) => a.id));
const characterIds = R.CHARACTER_LIST.length ? new Set(R.CHARACTER_LIST.map((c) => c.id)) : null;
const scenes = sceneFiles();

test("there are scenes", () => assert.ok(scenes.length > 0));

for (const { file, json } of scenes) {
  test(file, () => {
    const errors = E.validateScene(json, { assetIds, characterIds }).filter((p) => !p.warn);
    assert.deepEqual(errors.map((p) => `${p.path}: ${p.message}`), []);
    const warn = console.warn, warned = [];
    console.warn = (...a) => warned.push(a.join(" "));
    try {
      const s = E.loadScene(json);
      for (const [t, dark] of [[0, 0], [1.5, 0], [4, 1], [9, 1]]) { s.light?.(dark > 0); s.tick(t, 0.05, { dark }); }
      for (const it of json.layout || []) if (it.name) assert.ok(s.find(it.name), `can't find ${it.name}`);
      let broken = null;
      s.root.updateMatrixWorld(true);
      s.root.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) broken ??= o.name || o.type; });
      assert.equal(broken, null, `${broken} is at NaN`);
      s.dispose();
    } finally { console.warn = warn; }
    assert.deepEqual(warned, []);
  });
}

test("scenes share geometries, a pattern never changes a shared one, and dispose leaves them", () => {
  const { json } = scenes.find((s) => (s.json.layout || []).length > 10) || scenes[0];
  const shared = (s) => { const out = new Set(); s.root.traverse((o) => { if (o.geometry?.userData.shared) out.add(o.geometry); }); return out; };
  const a = E.loadScene(json), first = shared(a);
  assert.ok(first.size > 0, "nothing shared");
  const uvs = new Map([...first].map((g) => [g, g.attributes.uv]));
  let gone = 0;
  for (const g of first) g.addEventListener("dispose", () => gone++);
  a.dispose();
  assert.equal(gone, 0, "dispose threw away shared geometries");
  const b = E.loadScene(json);
  assert.ok([...shared(b)].every((g) => !uvs.has(g) || g.attributes.uv === uvs.get(g)), "a shared geometry's UVs were changed");
  assert.ok([...first].every((g) => shared(b).has(g)), "the same scene built again made new geometries");
  // a patterned part copies its shape before laying the pattern on
  const patterned = R.MATERIAL_LIST.find((m) => m.pattern?.kind && m.pattern.kind !== "none");
  if (patterned) {
    const s = E.loadScene({ format: 1, id: "pattern", parts: [{ shape: "box", size: [1, 1, 1], at: [0, 0.5, 0], material: `@${patterned.id}` }, { shape: "box", size: [1, 1, 1], at: [3, 0.5, 0] }] });
    const meshes = []; s.root.traverse((o) => { if (o.isMesh && o.geometry.type === "BoxGeometry") meshes.push(o); });
    const [own, plain] = [meshes.find((m) => m.material.map), meshes.find((m) => !m.material.map)];
    assert.ok(own && plain && own.geometry !== plain.geometry && !own.geometry.userData.shared && plain.geometry.userData.shared);
    s.dispose();
  }
  b.dispose();
});

test("a stay names its spot: written-out stays become spots, the same point twice is one spot", () => {
  const { list, spots } = E.splitStays([
    { stay: 5, at: [1, 2], face: 0.5, act: "sip", props: ["cup"] }, { go: [0, 0] },
    { stay: 3, at: [1, 2], face: 0.5, act: "read" }, { stay: 2, at: [0, 1], pose: "chair", y: 0.4, act: "sip" },
  ], { sip: { at: [9, 9] } });
  assert.deepEqual(list, [{ stay: 5, act: "sip", props: ["cup"], spot: "sip2" }, { go: [0, 0] }, { stay: 3, act: "read", spot: "sip2" }, { stay: 2, act: "sip", spot: "sip3" }]);
  assert.deepEqual(spots, { sip: { at: [9, 9] }, sip2: { at: [1, 2], face: 0.5 }, sip3: { at: [0, 1], pose: "chair", y: 0.4 } });
  // one that names a spot moves it (and keeps what else it has)
  assert.deepEqual(E.splitStays([{ stay: 1, at: [3, 3], spot: "sip" }], { sip: { at: [9, 9], node: "n" } }).spots, { sip: { at: [3, 3], node: "n" } });
  // the steps find it: where, which way, sitting, how high
  // (with go steps between: no walking network here)
  const json = { format: 1, id: "t", spots, steps: list.flatMap((st) => (st.stay ? [{ go: [0, 0] }, st] : [st])) };
  const st = E.routineOf(json, { n: 0, solo: false }).filter((x) => !x.to)[2];
  assert.deepEqual([st.at, st.face, st.pose, st.act], [[0, 1, 0.4], null, "chair", "sip"]);
  assert.deepEqual(E.validateScene({ format: 1, id: "t", steps: [{ stay: 1, at: [0, 0] }] }).map((p) => p.path), ["steps[0]"]);
});

test("from one stay to the next they walk the walking network, from the spot's walking point to the next one's", () => {
  const json = { format: 1, id: "t",
    paths: { nodes: { a: [0, 1], m: [1, 1], b: [2, 1], x: [9, 9] }, edges: [["a", "m"], ["m", "b"], ["a", "x"]] },
    spots: { one: { at: [0, 0], node: "a" }, two: { at: [2, 0], node: "b" }, off: { at: [5, 5] } },
    steps: [{ stay: 2, spot: "one" }, { stay: 2, spot: "two" }, { go: [3, 0], act: "run" }, { stay: 1, spot: "off" }] };
  const walked = E.walkRoute(json.steps, E.resolveScene(json));
  // one → two along a, m, b (then the stay takes them onto the spot); two → off by their own go (a run); off → one:
  // nothing links them, so they can't go there (one is left out, and the file has a problem)
  assert.deepEqual(walked.map((s) => s.go || s.spot), [[0, 1], [1, 1], [2, 1], "two", [3, 0], "off"]);
  assert.ok(walked.filter((s) => s.via).length === 3 && !walked[4].via);
  assert.deepEqual(E.validateScene(json).filter((p) => !p.warn).map((p) => p.path), ["steps[0]"]);
  // off on the network too (its node: a place, linked to a): fine
  const linked = { ...json, places: { gate: [5, 4] }, paths: { ...json.paths, edges: [...json.paths.edges, ["a", "gate"]] }, spots: { ...json.spots, off: { at: [5, 5], node: "gate" } } };
  assert.deepEqual(E.walkRoute(linked.steps, E.resolveScene(linked)).map((s) => s.go || s.spot), [[5, 4], [0, 1], "one", [0, 1], [1, 1], [2, 1], "two", [3, 0], "off"]);
  assert.deepEqual(E.validateScene(linked).filter((p) => !p.warn), []);
});
