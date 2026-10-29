// The content adds up: every file is listed (an unlisted one never loads), ids are unique, every animation moves joints
// the skeleton has, every material and shared mesh an asset names exists, and everything builds.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { E, R, listed } from "./project.mjs";

const finite = (v) => (Array.isArray(v) ? v.every(finite) : typeof v === "number" && Number.isFinite(v));
const dupes = (list) => list.map((x) => x.id).filter((id, i, all) => all.indexOf(id) !== i);

for (const kind of ["moves", "assets", "meshes", "materials", "skeletons", "islands"]) {
  test(`every ${kind} file is in its index.js`, () => {
    const { files, imported } = listed(kind);
    assert.deepEqual(files.filter((f) => !imported.has(f)), []);
  });
}

test("ids are unique", () => {
  for (const [name, list] of Object.entries({ moves: R.MOVE_LIST, assets: R.LIBRARY, meshes: R.MESH_LIST, materials: R.MATERIAL_LIST, characters: R.CHARACTER_LIST }))
    assert.deepEqual(dupes(list), [], name);
});

test("animations move only the skeleton's joints", () => {
  const bad = [];
  for (const mv of R.MOVE_LIST) {
    const loop = mv.loop || 2;
    let last = -Infinity;
    (mv.keys || []).forEach((k, i) => {
      if (!(k.at >= 0 && k.at <= loop + 1e-6)) bad.push(`${mv.id} keys[${i}].at ${k.at} isn't in 0…${loop}`);
      if (k.at < last) bad.push(`${mv.id} keys[${i}] comes before the one above it`);
      last = k.at;
      if (k.ease !== undefined && !E.CURVES.includes(k.ease)) bad.push(`${mv.id} keys[${i}].ease: no curve called ${k.ease}`);
      // (a joint's own curve: a joint it sets, a curve there is, handles [seconds, value])
      for (const [ch, c] of Object.entries(k.curve || {})) {
        if (!R.CHANNELS[ch]) bad.push(`${mv.id} keys[${i}].curve: no joint called ${ch}`);
        for (const side of ["ease", "right", "left"]) if (c[side] !== undefined && !E.CURVES.includes(c[side])) bad.push(`${mv.id} keys[${i}].curve.${ch}.${side}: no curve called ${c[side]}`);
        if (c.left === "hold") bad.push(`${mv.id} keys[${i}].curve.${ch}.left: hold is how a key leaves, not how it's arrived at`);
        for (const w of ["in", "out"]) if (c[w] !== undefined && !(Array.isArray(c[w]) && c[w].length === 2 && finite(c[w][0]) && finite(c[w][1]))) bad.push(`${mv.id} keys[${i}].curve.${ch}.${w}: ${JSON.stringify(c[w])}`);
      }
      for (const [ch, v] of Object.entries(k)) {
        if (ch === "at" || ch === "ease" || ch === "curve") continue;
        const c = R.CHANNELS[ch];
        if (!c) bad.push(`${mv.id} keys[${i}]: no joint called ${ch}`);
        else if (c.pair ? !(finite(v) && (!Array.isArray(v) || v.length === 2)) : !finite(v)) bad.push(`${mv.id} keys[${i}].${ch}: ${JSON.stringify(v)}`);
      }
    });
    (mv.waves || []).forEach((w, i) => { if (!R.CHANNELS[w.joint]) bad.push(`${mv.id} waves[${i}]: no joint called ${w.joint}`); });
  }
  assert.deepEqual(bad, []);
});

test("every animation gives a whole pose, in every rest pose", () => {
  const rests = Object.keys(R.SKELETONS.body.rest || { stand: 1 });
  for (const mv of R.MOVE_LIST) for (const pose of rests) for (const t of [0, 0.37, 1.9, 7.3]) {
    const p = E.poseFor(mv.id, pose, t, 0.4);
    for (const ch of Object.keys(R.CHANNELS)) assert.ok(finite(p[ch]), `${mv.id} (${pose}, t=${t}): ${ch} = ${JSON.stringify(p[ch])}`);
  }
});

test("assets name materials and shared meshes that exist", () => {
  const bad = [];
  for (const a of R.LIBRARY) {
    const mats = [...(a.parts || []).map((p) => p.material), ...Object.values(a.params || {}).filter((d) => d.type === "material").map((d) => d.default)];
    for (const m of mats) if (typeof m === "string" && m.startsWith("@") && !R.MATERIALS[m.slice(1)]) bad.push(`${a.id}: no material ${m}`);
    for (const p of a.parts || []) {
      if (p.shape !== "mesh") continue;
      if (typeof p.mesh !== "string") bad.push(`${a.id}: a mesh part without its mesh`);
      else if (p.mesh.startsWith("@") ? !R.MESHES[p.mesh.slice(1)] : !a.meshes?.[p.mesh]) bad.push(`${a.id}: no mesh ${p.mesh}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("every asset builds", () => {
  const warn = console.warn, warned = [];
  console.warn = (...a) => warned.push(a.join(" "));
  try {
    const things = R.LIBRARY.filter((a) => !a.wear);
    const s = E.loadScene({ format: 1, id: "everything", layout: things.map((a, i) => ({ asset: a.id, name: a.id, x: (i % 12) * 3, z: Math.floor(i / 12) * 3 })) });
    for (const t of [0.5, 3, 11]) s.tick(t, 0.05, {});
    for (const a of things) {
      const g = s.find(a.id);
      assert.ok(g, `${a.id} isn't there`);
      let meshes = 0, broken = null;
      g.traverse((o) => { if (o.isMesh || o.isLight || o.isSprite) meshes++; if (![...o.position.toArray(), ...o.scale.toArray()].every(Number.isFinite)) broken = o.name || o.type; });
      assert.ok(meshes > 0, `${a.id} has nothing to show`);
      assert.equal(broken, null, `${a.id}: ${broken} is at NaN`);
    }
    s.dispose();
  } finally { console.warn = warn; }
  assert.deepEqual(warned, []);
});

test("every animal and every piece of clothing builds, and moves", () => {
  const W = { animal: R.ANIMALS, top: R.TOPS, pants: R.TROUSERS, hat: R.HATS, acc: R.EXTRAS };
  const scene = new THREE.Group(), state = { seed: 0.3, blink: 2, twitch: 3, phase: 0 };
  for (const [slot, list] of Object.entries(W)) for (const item of list) {
    const c = E.buildCharacter(scene, "someone", { animal: "fox", [slot]: item.id });
    for (const act of ["idle", "walk", "wave", "dance"]) E.applyPose(c, E.poseFor(act, "stand", 1.3, 0.3), state, 1.3, 0.05);
    c.root.updateMatrixWorld(true);
    c.root.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${slot} ${item.id}: ${o.name || o.type} is at NaN`));
    E.disposeCharacter(c);
  }
});
