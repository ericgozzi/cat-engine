// Node materials (docs/roadmap.md phase 12): a material's graph checked, compiled to TSL, drawn as a node material
// (and without it where node materials can't be drawn).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as TSL from "three/tsl";
import * as GPU from "three/webgpu";
import { NODE_KINDS, NODE_GROUPS, nodesProblems, compileNodes, starterNodes, hasNodes, nodeMaterial, useNodes, canNodes } from "../core/nodes.js";
import { partMesh } from "../core/parts.js";
import { standardMaterial } from "../core/materials.js";

const problems = (g) => { const out = []; nodesProblems(g, (p, m) => out.push(p)); return out; };
const grass = {
  boxes: [
    { id: "n", kind: "noise", at: [0, 0], size: 0.4 },
    { id: "m", kind: "mix", at: [240, 0], a: "#2E7D32", b: "#A5D6A7" },
    { id: "r", kind: "rim", at: [0, 200] },
    { id: "out", kind: "output", at: [480, 0] },
  ].filter((b) => b.kind !== "rim"),
  links: [{ from: "n", out: "value", to: "m", in: "t" }, { from: "m", out: "color", to: "out", in: "color" }],
};

test("every box is described: a group, an icon, its ins and outs typed, a way to make it", () => {
  for (const [k, K] of Object.entries(NODE_KINDS)) {
    assert.ok(NODE_GROUPS[K.group] && K.label && K.icon && typeof K.make === "function", k);
    for (const I of Object.values(K.ins || {})) assert.ok(["float", "color", "vec3"].includes(I.type), k);
    for (const t of Object.values(K.outs || {})) assert.ok(["float", "color", "vec3"].includes(t), k);
  }
});

test("a graph's problems: unknown boxes, joins to nothing, loops, no output", () => {
  assert.deepEqual(problems(starterNodes()), []);
  assert.deepEqual(problems(grass), []);
  assert.ok(hasNodes({ nodes: grass }) && !hasNodes({}) && !hasNodes({ nodes: { boxes: [] } }));
  assert.deepEqual(problems({ boxes: [{ id: "a", kind: "lava" }] }), ["nodes.boxes[0].kind", "nodes.boxes"]);
  assert.deepEqual(problems({ ...grass, links: [...grass.links, { from: "n", out: "nope", to: "ghost", in: "t" }] }), ["nodes.links[2]"]);
  assert.deepEqual(problems({ ...grass, links: [...grass.links, { from: "n", out: "nope", to: "m", in: "t" }] }), ["nodes.links[2].out"]);
  assert.deepEqual(problems({ ...grass, boxes: grass.boxes.map((b) => (b.id === "m" ? { ...b, a: "green" } : b)) }), ["nodes.boxes[1].a"]);
  const loop = { boxes: [{ id: "a", kind: "math" }, { id: "b", kind: "math" }, { id: "out", kind: "output" }],
    links: [{ from: "a", out: "value", to: "b", in: "a" }, { from: "b", out: "value", to: "a", in: "a" }] };
  assert.deepEqual(problems(loop), ["nodes.links"]);
  // (a loop still compiles: the boxes in it take their defaults)
  assert.ok(compileNodes({ ...loop, links: [...loop.links, { from: "a", out: "value", to: "out", in: "rough" }] }, TSL).roughnessNode);
});

test("compiled to TSL: only what's joined to the output; types converted", () => {
  const out = compileNodes(grass, TSL);
  assert.deepEqual(Object.keys(out), ["colorNode"]);
  assert.ok(out.colorNode.isNode);
  const more = compileNodes({
    boxes: [{ id: "t", kind: "time" }, { id: "s", kind: "math", op: "sine" }, { id: "c", kind: "color", color: "#FF0000" }, { id: "out", kind: "output" }],
    links: [{ from: "t", out: "value", to: "s", in: "a" }, { from: "s", out: "value", to: "out", in: "puff" }, { from: "s", out: "value", to: "out", in: "glow" },
      { from: "c", out: "color", to: "out", in: "opacity" }],
  }, TSL);
  assert.deepEqual(Object.keys(more).sort(), ["emissiveNode", "opacityNode", "positionNode"]);
  for (const k of ["box", "pattern"]) assert.ok(k);   // (every kind compiles on its own, below)
  for (const [kind, K] of Object.entries(NODE_KINDS)) {
    if (kind === "output") continue;
    for (const o of Object.keys(K.outs)) {
      const want = K.outs[o] === "float" ? "rough" : "color";
      const r = compileNodes({ boxes: [{ id: "x", kind }, { id: "out", kind: "output" }], links: [{ from: "x", out: o, to: "out", in: want }] }, TSL);
      assert.ok(Object.values(r)[0]?.isNode, `${kind}.${o}`);
    }
  }
});

test("a material with a graph is drawn as a node material, its finish kept; without node materials, as it was", () => {
  assert.ok(canNodes());
  const moss = { id: "moss", color: "#5B8C3A", finish: "velvet", nodes: grass };
  const part = partMesh({ shape: "box", size: [1, 1, 1] }, moss.color, null, null, moss);
  assert.ok(part.material.isNodeMaterial && part.material.isMeshPhysicalNodeMaterial && part.material.sheen === 1);
  assert.ok(part.material.colorNode);
  assert.equal(partMesh({ shape: "box", size: [1, 1, 1] }, moss.color, null, null, moss).material, part.material);   // (shared)
  assert.ok(standardMaterial(moss).isNodeMaterial);
  assert.ok(nodeMaterial({ ...moss, finish: "toon" }, "toon", {}).isMeshToonNodeMaterial);
  // where node materials can't be drawn: the material as it is, without its graph
  useNodes({});
  try {
    const plain = partMesh({ shape: "box", size: [1, 1, 1], name: "own" }, moss.color, null, null, moss).material;
    assert.ok(!plain.isNodeMaterial && plain.isMeshPhysicalMaterial);
    assert.ok(!standardMaterial(moss).isNodeMaterial);
  } finally { useNodes({ tsl: TSL, webgpu: GPU }); }
});

test("a scene's own material with a wrong graph is told", async () => {
  const { validateScene } = await import("../scene/data.js");
  const json = { format: 1, id: "t", ground: { shape: "disc" }, materials: { lava: { id: "lava", color: "#FF5500", nodes: { boxes: [{ id: "n", kind: "noise" }] } } } };
  assert.deepEqual(validateScene(json).filter((p) => !p.warn).map((p) => p.path), ["materials.lava.nodes.boxes"]);
  json.materials.lava.nodes = starterNodes();
  assert.deepEqual(validateScene(json).filter((p) => !p.warn), []);
});
