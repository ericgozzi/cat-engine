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
