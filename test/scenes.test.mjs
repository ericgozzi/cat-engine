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
