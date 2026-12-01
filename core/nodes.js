// Node materials (docs/roadmap.md phase 12): a material can be a graph of boxes, read left to right, that ends in its
// Output (colour, roughness, metal, glow, see-through, puff). The graph is plain data in the material's file; here
// it's checked and compiled to three's TSL (a node material) for WebGPURenderer, its WebGL 2 backend too. Where
// node materials can't be drawn (the old WebGLRenderer: phones, ?renderer=webgl, a page without three/webgpu) the
// material is drawn as it is without its graph: its colour, finish, pattern.
//
//   "nodes": {
//     "boxes": [
//       { "id": "noise1", "kind": "noise", "at": [0, 0], "size": 0.3 },
//       { "id": "mix1", "kind": "mix", "at": [240, 0], "a": "#2E7D32", "b": "#A5D6A7" },
//       { "id": "out", "kind": "output", "at": [480, 0] }
//     ],
//     "links": [{ "from": "noise1", "out": "value", "to": "mix1", "in": "t" }, { "from": "mix1", "out": "color", "to": "out", "in": "color" }]
//   }
// A box's input that nothing is joined to takes its own value (the box's setting of the same name, else its default).
// Types: "float" (a number), "color" ("#RRGGBB"), "vec3" (a point or a direction); joined across types they convert
// (a number → a grey; a colour → its brightness).
import { nodeMaterialsOK } from "./renderer.js";

/** The groups of boxes, in the palette's order. */
export const NODE_GROUPS = { input: "In", pattern: "Patterns", maths: "Maths", output: "Out" };
const P = (T) => T.positionWorld;   // (where a pattern is laid: the world's metres, unless joined)
/**
 * The boxes: { label, icon, group, ins: { name: { type, d (default: a value, or (T) => a node), label, min, max } },
 * outs: { name: type }, opts: { name: { options | type, d } } (settings that aren't inputs), make(T, input, box, base) → { out: node } }.
 */
export const NODE_KINDS = {
  base: { label: "Its own", icon: "palette", group: "input", note: "the material's own colour (pattern and all), roughness, metal",
    outs: { color: "color", rough: "float", metal: "float" },
    make: (T) => ({ color: T.materialColor, rough: T.materialRoughness, metal: T.materialMetalness }) },
  color: { label: "Colour", icon: "pipette", group: "input", ins: { color: { type: "color", d: "#E8743B", fixed: true } }, outs: { color: "color" },
    make: (T, I) => ({ color: I("color") }) },
  number: { label: "Number", icon: "hash", group: "input", ins: { value: { type: "float", d: 0.5, fixed: true } }, outs: { value: "float" },
    make: (T, I) => ({ value: I("value") }) },
  time: { label: "Time", icon: "clock", group: "input", note: "seconds, going on", ins: { speed: { type: "float", d: 1 } }, outs: { value: "float" },
    make: (T, I) => ({ value: T.time.mul(I("speed")) }) },
  position: { label: "Where", icon: "move-3d", group: "input", note: "a point's place: in the world, or on the thing (moves with it)",
    opts: { space: { options: ["world", "thing"], d: "world" } }, outs: { point: "vec3", x: "float", y: "float", z: "float" },
    make: (T, I, b) => { const p = b.space === "thing" ? T.positionLocal : T.positionWorld; return { point: p, x: p.x, y: p.y, z: p.z }; } },
  normal: { label: "Facing", icon: "arrow-up-right", group: "input", note: "the way the surface faces (up: 1 on top, -1 underneath)", outs: { dir: "vec3", up: "float" },
    make: (T) => ({ dir: T.normalWorld, up: T.normalWorld.y }) },
  fresnel: { label: "Rim", icon: "circle-dashed", group: "input", note: "1 at the edges seen side-on, 0 facing you (fresnel)", ins: { power: { type: "float", d: 2, min: 0.1, max: 8 } }, outs: { value: "float" },
    make: (T, I) => ({ value: T.float(1).sub(T.normalView.dot(T.positionViewDirection).abs()).pow(I("power")) }) },
  noise: { label: "Noise", icon: "sparkles", group: "pattern", note: "soft blobs (smooth) or cells, 0 … 1",
    ins: { point: { type: "vec3", d: P }, size: { type: "float", d: 0.3, min: 0.01, max: 10, label: "size (m)" } },
    opts: { style: { options: ["smooth", "cells"], d: "smooth" } }, outs: { value: "float" },
    make: (T, I, b) => { const q = I("point").div(I("size")); return { value: b.style === "cells" ? T.mx_worley_noise_float(q) : T.mx_noise_float(q).mul(0.5).add(0.5) }; } },
  stripes: { label: "Stripes", icon: "equal", group: "pattern", note: "0 … 1 across, then again",
    ins: { point: { type: "vec3", d: P }, size: { type: "float", d: 0.2, min: 0.01, max: 10, label: "size (m)" }, sharp: { type: "float", d: 0.8, min: 0, max: 1 } },
    opts: { along: { options: ["x", "y", "z"], d: "x" } }, outs: { value: "float" },
    make: (T, I, b) => {
      const w = T.sin(I("point")[b.along || "x"].div(I("size")).mul(T.PI2)).mul(0.5).add(0.5), s = T.float(0.5).sub(I("sharp").mul(0.49));
      return { value: T.smoothstep(T.float(0.5).sub(s), T.float(0.5).add(s), w) };
    } },
  checker: { label: "Checks", icon: "grid-3x3", group: "pattern", note: "squares (cubes) of 0 and 1",
    ins: { point: { type: "vec3", d: P }, size: { type: "float", d: 0.25, min: 0.01, max: 10, label: "size (m)" } }, outs: { value: "float" },
    make: (T, I) => { const q = T.floor(I("point").div(I("size"))); return { value: T.mod(q.x.add(q.y).add(q.z), 2).abs() }; } },
  gradient: { label: "Gradient", icon: "blend", group: "pattern", note: "from one colour to another as t goes 0 → 1",
    ins: { t: { type: "float", d: 0.5, min: 0, max: 1 }, from: { type: "color", d: "#1B2340" }, to: { type: "color", d: "#F2C49A" } }, outs: { color: "color" },
    make: (T, I) => ({ color: T.mix(I("from"), I("to"), I("t").clamp(0, 1)) }) },
  math: { label: "Maths", icon: "calculator", group: "maths", note: "a with b",
    ins: { a: { type: "float", d: 0.5 }, b: { type: "float", d: 0.5 } },
    opts: { op: { options: ["add", "subtract", "multiply", "divide", "power", "min", "max", "step", "invert", "sine", "absolute", "fraction"], d: "multiply" } },
    outs: { value: "float" },
    make: (T, I, b) => {
      const a = I("a"), c = I("b");
      const v = { add: () => a.add(c), subtract: () => a.sub(c), multiply: () => a.mul(c), divide: () => a.div(c), power: () => a.abs().pow(c), min: () => T.min(a, c), max: () => T.max(a, c),
        step: () => T.step(c, a), invert: () => T.float(1).sub(a), sine: () => T.sin(a.mul(T.PI2)).mul(0.5).add(0.5), absolute: () => a.abs(), fraction: () => T.fract(a) }[b.op || "multiply"] || (() => a.mul(c));
      return { value: v() };
    } },
  mix: { label: "Mix", icon: "combine", group: "maths", note: "a, b as t goes 0 → 1",
    ins: { a: { type: "color", d: "#2E7D32" }, b: { type: "color", d: "#A5D6A7" }, t: { type: "float", d: 0.5, min: 0, max: 1 } }, outs: { color: "color" },
    make: (T, I) => ({ color: T.mix(I("a"), I("b"), I("t").clamp(0, 1)) }) },
  remap: { label: "Range", icon: "move-horizontal", group: "maths", note: "a value from [from … to] to 0 … 1, smoothly",
    ins: { value: { type: "float", d: 0.5 }, from: { type: "float", d: 0.3 }, to: { type: "float", d: 0.7 } }, outs: { value: "float" },
    make: (T, I) => ({ value: T.smoothstep(I("from"), I("to"), I("value")) }) },
  output: { label: "Output", icon: "log-out", group: "output", note: "what the material is: each one not joined, as the material says",
    ins: { color: { type: "color" }, rough: { type: "float" }, metal: { type: "float" }, glow: { type: "color" }, opacity: { type: "float", label: "solid" }, puff: { type: "float" } },
    outs: {}, make: () => ({}) },
};
/** The output's inputs → the node material's settings. */
const OUTPUT_TO = { color: "colorNode", rough: "roughnessNode", metal: "metalnessNode", glow: "emissiveNode", opacity: "opacityNode" };

/** Does it have a graph (boxes, one of them its output)? */
export const hasNodes = (m) => Array.isArray(m?.nodes?.boxes) && m.nodes.boxes.some((b) => b.kind === "output");
/** A graph to start from: its own colour into the output. */
export const starterNodes = () => ({
  boxes: [{ id: "base", kind: "base", at: [0, 0] }, { id: "out", kind: "output", at: [320, 0] }],
  links: [{ from: "base", out: "color", to: "out", in: "color" }],
});
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

/** Problems with a material's graph (err(path, message)): unknown boxes, links to nothing, loops, no output. */
export function nodesProblems(g, err, at = "nodes") {
  if (g === undefined) return;
  if (!g || typeof g !== "object" || !Array.isArray(g.boxes)) return err(at, "should be { boxes: [ … ], links: [ … ] }");
  const ids = new Map();
  g.boxes.forEach((b, i) => {
    const K = NODE_KINDS[b?.kind];
    if (!K) return err(`${at}.boxes[${i}].kind`, `one of ${Object.keys(NODE_KINDS).join(", ")}`);
    if (typeof b.id !== "string" || !b.id) err(`${at}.boxes[${i}].id`, "missing");
    else if (ids.has(b.id)) err(`${at}.boxes[${i}].id`, `${b.id} twice`);
    ids.set(b.id, b);
    for (const [k, I] of Object.entries(K.ins || {})) {
      if (b[k] === undefined) continue;
      if (I.type === "color" ? !isHex(b[k]) : I.type === "float" ? typeof b[k] !== "number" : true) err(`${at}.boxes[${i}].${k}`, I.type === "color" ? "a colour: \"#RRGGBB\"" : I.type === "float" ? "a number" : "can only be joined");
    }
    for (const [k, O] of Object.entries(K.opts || {})) if (b[k] !== undefined && O.options && !O.options.includes(b[k])) err(`${at}.boxes[${i}].${k}`, O.options.join(", "));
  });
  if (!g.boxes.some((b) => b.kind === "output")) err(`${at}.boxes`, "no Output: the graph needs one");
  (g.links || []).forEach((l, i) => {
    const a = ids.get(l?.from), b = ids.get(l?.to);
    if (!a || !b) return err(`${at}.links[${i}]`, "joins a box that isn't there");
    if (!(l.out in (NODE_KINDS[a.kind].outs || {}))) err(`${at}.links[${i}].out`, `${a.id} has no ${l.out}`);
    if (!(l.in in (NODE_KINDS[b.kind].ins || {})) || NODE_KINDS[b.kind].ins[l.in].fixed) err(`${at}.links[${i}].in`, `${b.id} has no ${l.in} to join to`);
  });
  if (loopIn(g)) err(`${at}.links`, "it goes round in a loop");
}
function loopIn(g) {
  const next = new Map();
  for (const l of g.links || []) next.set(l.from, [...(next.get(l.from) || []), l.to]);
  const state = new Map();
  const visit = (id) => { if (state.get(id) === 1) return true; if (state.get(id) === 2) return false; state.set(id, 1); for (const n of next.get(id) || []) if (visit(n)) return true; state.set(id, 2); return false; };
  return [...new Set((g.boxes || []).map((b) => b.id))].some(visit);
}

// a value of one type as another
function as(T, v, from, to) {
  if (from === to || (from !== "float" && to !== "float")) return v;   // (a colour and a point are both three numbers)
  if (to === "float") return T.luminance(v);
  return T.vec3(v, v, v);
}
const constant = (T, d, type) => (typeof d === "function" ? d(T) : type === "color" ? T.color(isHex(d) ? d : "#808080") : type === "vec3" ? T.vec3(...(Array.isArray(d) ? d : [0, 0, 0])) : T.float(typeof d === "number" ? d : 0));

/**
 * A graph → its output's TSL nodes: { colorNode, roughnessNode, metalnessNode, emissiveNode, opacityNode, positionNode }
 * (only what's joined to the output). T: three's TSL ("three/tsl"). A box that's wrong (unknown, in a loop) gives its
 * inputs' defaults.
 */
export function compileNodes(g, T) {
  const boxes = new Map((g?.boxes || []).map((b) => [b.id, b])), links = g?.links || [];
  const memo = new Map(), busy = new Set();
  function outsOf(box) {
    if (memo.has(box.id)) return memo.get(box.id);
    const K = NODE_KINDS[box.kind];
    if (!K || busy.has(box.id)) return {};
    busy.add(box.id);
    const input = (name) => inputOf(box, name);
    let out = {};
    try { out = K.make(T, input, box) || {}; } finally { busy.delete(box.id); }
    memo.set(box.id, out);
    return out;
  }
  function inputOf(box, name) {
    const I = NODE_KINDS[box.kind].ins[name];
    const l = !I.fixed && links.find((x) => x.to === box.id && x.in === name), from = l && boxes.get(l.from);
    if (from) {
      const v = outsOf(from)[l.out], t = NODE_KINDS[from.kind]?.outs?.[l.out];
      if (v && t) return as(T, v, t, I.type);
    }
    return constant(T, box[name] ?? I.d, I.type);
  }
  const out = (g?.boxes || []).find((b) => b.kind === "output"), result = {};
  if (!out) return result;
  for (const name of Object.keys(NODE_KINDS.output.ins)) {
    if (!links.some((l) => l.to === out.id && l.in === name && boxes.has(l.from))) continue;
    const v = inputOf(out, name);
    if (name === "puff") result.positionNode = T.positionLocal.add(T.normalLocal.mul(v));
    else result[OUTPUT_TO[name]] = v;
  }
  return result;
}

// ── as a three.js material (the part's, the floor's…) ──
let TSL = null, GPU = null;
/** three's TSL and WebGPU modules, when this page draws node materials (loaded with the engine: they're small next to three/webgpu). */
export const nodesReady = (async () => {
  if (!nodeMaterialsOK()) return false;
  try { [TSL, GPU] = await Promise.all([import("three/tsl"), import("three/webgpu")]); return true; } catch { TSL = GPU = null; return false; }
})();
await nodesReady;
/** For tests (and pages that bring their own): node materials made with these modules. */
export function useNodes({ tsl, webgpu } = {}) { TSL = tsl || null; GPU = webgpu || null; }
/** Can node materials be made here now? */
export const canNodes = () => !!(TSL && GPU);

const CLASSES = { standard: "MeshStandardNodeMaterial", physical: "MeshPhysicalNodeMaterial", toon: "MeshToonNodeMaterial" };
/**
 * A node material for a material with a graph: its finish as it says (type, settings: core/materials.js finishLook),
 * its graph's output on top. null: node materials can't be drawn here (it's drawn without its graph).
 */
export function nodeMaterial(m, type, o) {
  if (!canNodes() || !hasNodes(m)) return null;
  const C = GPU[CLASSES[type] || CLASSES.standard];
  const settings = { ...o };
  if (type === "toon") for (const k of ["roughness", "metalness", "roughnessMap", "sheen", "clearcoat"]) delete settings[k];
  const mat = new C(settings);
  const nodes = compileNodes(m.nodes, TSL);
  Object.assign(mat, nodes);
  if (nodes.opacityNode) mat.transparent = true;
  mat.userData.nodes = true;
  return mat;
}
