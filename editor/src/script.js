// Boxes and arrows, edited (ScriptGraph.vue draws them): a script's (the open file, :puzzle: Scripts: each change through
// the store's change(), undoable, saved at once) or a world's story (:earth: World's :clapperboard: Story: its own change). The format
// and what each box does: engine/scene/script.js. makeEditor({ get, change }) → the edits, on the graph get() gives.
import { state, change } from "./store.js";
import { ownedKinds } from "@engine/core/plugins.js";
import * as api from "./api.js";
import { SCRIPT_NODES, outsOf, insOf, resolveScene, camerasOf, MOVE_LIST, ANIMALS } from "@engine/index.js";

const lists = (s) => { s.nodes ??= []; s.links ??= []; return s; };
const r = (v) => Math.round(v);
const label = (type) => `:${SCRIPT_NODES[type]?.icon || "dot"}: ${SCRIPT_NODES[type]?.label || type}`;
const sameLink = (a, b) => a.from === b.from && a.to === b.to && (a.out ?? "next") === (b.out ?? "next") && (a.in ?? "in") === (b.in ?? "in");
/** About how tall a box is drawn (its title, its settings, its ways out' names): where the next one down goes. */
export function heightOf(type) {
  const def = SCRIPT_NODES[type];
  if (!def) return 60;
  const fields = def.fields.filter((f) => !f.more);
  return 36 + fields.reduce((h, f) => h + (f.kind === "bool" ? 22 : 42), fields.length ? 16 : 0) + ((def.outs?.length || 1) > 1 ? 16 : 0) + (def.fields.some((f) => f.more) ? 18 : 0);
}
/** The gap between a box and the next one down. */
export const GAP = 50;

/** The edits, on a graph: get() → { nodes, links }; change(what, fn(graph)): makes the change (and saves it). */
export function makeEditor({ get, change }) {
  return {
    addNode: (type, at, after) => addNode(change, type, at, after),
    moveNodes: (where) => moveNodes(change, where),
    setField: (id, key, value) => setFields(change, get, id, { [key]: value }),
    setFields: (id, patch) => setFields(change, get, id, patch),
    link: (from, to, out, into) => link(change, from, to, out, into),
    remove: (what) => remove(change, what),
    get,
  };
}
/** A script's edits: the open file (:puzzle: Scripts). */
export const scriptEditor = makeEditor({ get: () => state.scene, change });

/** A box's id: its type and a number no other box has ("walk3"). */
function freshId(s, type) {
  const ids = new Set(s.nodes.map((n) => n.id));
  let i = 1;
  while (ids.has(`${type}${i}`)) i++;
  return `${type}${i}`;
}

/** A new box at [x, y] (its fields' defaults written in, to change); after: { id, out } a box it's joined from. → its id */
function addNode(change, type, at, after = null) {
  let id = null;
  change(`added ${label(type)}`, (doc) => {
    const s = lists(doc);
    id = freshId(s, type);
    const node = { id, type, at: [r(at[0]), r(at[1])] };
    for (const f of SCRIPT_NODES[type].fields) if (f.default !== undefined) node[f.key] = f.default;
    const prev = s.nodes.find((n) => n.id === after?.id);
    // (someone's box after someone's box: the same someone)
    if (prev?.who && SCRIPT_NODES[type].fields.some((f) => f.key === "who")) node.who = prev.who;
    s.nodes.push(node);
    if (prev && insOf(node).length) {
      const out = after.out ?? outsOf(prev)[0]?.id;
      if (out) s.links.push({ from: prev.id, to: id, ...(out !== "next" ? { out } : {}), ...(insOf(node)[0] !== "in" ? { in: insOf(node)[0] } : {}) });
    }
  });
  return id;
}
/** Boxes moved: { id: [x, y] } */
function moveNodes(change, where) {
  change(Object.keys(where).length > 1 ? "moved boxes" : "moved a box", (doc) => {
    for (const n of lists(doc).nodes) if (where[n.id]) n.at = where[n.id].map(r);
  });
}
/** A box's settings: undefined or "" takes one out (its default then). Fewer ways in or out: the arrows by the ones gone go too. */
function setFields(change, get, id, patch) {
  const key = Object.keys(patch)[0];
  change(`${SCRIPT_NODES[lists(get()).nodes.find((x) => x.id === id)?.type]?.fields.find((f) => f.key === key)?.label || key} of ${id}`, (doc) => {
    const s = lists(doc), n = s.nodes.find((x) => x.id === id);
    if (!n) return;
    for (const [k, value] of Object.entries(patch)) { if (value === undefined || value === "") delete n[k]; else n[k] = value; }
    const ins = insOf(n), outs = outsOf(n).map((o) => o.id);
    s.links = s.links.filter((l) => (l.to !== id || ins.includes(l.in ?? "in")) && (l.from !== id || outs.includes(l.out ?? outs[0])));
  });
}
/** An arrow from a box (out: which way) to another (in: which way). One arrow per pair of ways. */
function link(change, from, to, out = "next", into = "in") {
  if (from === to) return;
  change("joined two boxes", (doc) => {
    const s = lists(doc), n = s.nodes.find((x) => x.id === to);
    if (!n || !insOf(n).length) return;   // (nothing goes into a when)
    const l = { from, to, ...(out && out !== "next" ? { out } : {}), ...(into && into !== "in" ? { in: into } : {}) };
    if (!s.links.some((x) => sameLink(x, l))) s.links.push(l);
  });
}
/** Boxes and arrows taken out (a box: its arrows too). links: [{ from, to, out, in }] */
function remove(change, { nodes = [], links = [] }) {
  if (!nodes.length && !links.length) return;
  change(nodes.length ? (nodes.length > 1 ? `took out ${nodes.length} boxes` : `took out ${nodes[0]}`) : "took out an arrow", (doc) => {
    const s = lists(doc), gone = new Set(nodes);
    s.nodes = s.nodes.filter((n) => !gone.has(n.id));
    s.links = s.links.filter((l) => !gone.has(l.from) && !gone.has(l.to) && !links.some((x) => sameLink(x, l)));
  });
}
/** The script's name and emoji. */
export function setInfo(patch) {
  change(Object.keys(patch).join(", "), (doc) => { for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete doc[k]; else doc[k] = v; } });
}

/** What the boxes' settings can be, from a scene (the one it's tried in): { who, where, thing, lamp, camera, move, animal, tappable }. */
export function scriptNames(scene) {
  let data = { spots: {}, places: {}, rooms: {} };
  try { if (scene) data = resolveScene(scene); } catch { /* (a scene half made: what's there) */ }
  const things = (scene?.layout || []).map((it) => it.name).filter(Boolean);
  const locals = (scene?.locals || []).map((l) => l.name).filter(Boolean);
  const cast = (state.config?.cast || []).map((c) => c.id);
  return {
    who: [...new Set([...cast, ...locals, ...ANIMALS.map((a) => a.id)])], animal: ANIMALS.map((a) => a.id), thing: things, move: MOVE_LIST.map((m) => m.id),
    lamp: [...new Set([...things, ...(scene?.lights || []).map((l) => l.name).filter(Boolean)])],
    camera: scene ? camerasOf(scene).map((c) => c.name).filter(Boolean) : [],
    model: (state.models || []).map((m) => m.file),   // (the glTF characters: an Appear box's model)
    where: [...new Set([...Object.keys(data.spots || {}), ...Object.keys(data.places || {}), ...Object.keys(data.rooms || {}), ...things])],
    tappable: [...new Set([...things, ...cast, ...locals])],
    // :door-open: the doors that open (a styled door, a window's shutters, a fence's gate), by their names
    door: [
      ...(scene?.walls || []).flatMap((w, i) => (w.openings || []).map((o, j) => ((o.type === "door" && o.style) || o.shutters ? o.name || `wall${i}.${j}` : null))),
      ...ownedKinds().filter((K) => K.doors).flatMap((K) => (scene?.[K.field] || []).flatMap((x, i) => K.doors(x, i))),   // (a plugin's: a fence's gates)
    ].filter(Boolean),
  };
}

/** A script written as code, from its text → its default export (a function: (world) → how it ended). */
export async function codeOf(text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  try { return (await import(/* @vite-ignore */ url)).default; } finally { URL.revokeObjectURL(url); }
}
/** A script by its file, as it is now (what :play: plays in the editor): a graph's JSON, or a .js's function. */
export const editorScript = async (file) => (file.endsWith(".js") ? codeOf(await api.readText(file)) : api.readFile(file));

// ── a script's inputs: what the one who plays it says (a world's story, in its :script: box), each with a default ──
const inputList = (doc) => (doc.inputs ??= []);
/** A new input (friend, friend2…). */
export function addInput(kind = "who") {
  change("a new input", (doc) => {
    const list = inputList(doc), base = { who: "friend", where: "place", text: "words", number: "count" }[kind] || kind;
    let name = base;
    for (let i = 2; list.some((x) => x.name === name); i++) name = `${base}${i}`;
    list.push({ name, kind, default: "" });
  });
}
/** An input changed: { kind, default } (a new name: renameInput). */
export function setInput(i, patch) {
  change(`input ${state.scene.inputs?.[i]?.name}`, (doc) => {
    const x = inputList(doc)[i];
    if (!x) return;
    for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete x[k]; else x[k] = v; }
  });
}
/** An input renamed: the boxes that use it ($old) say $new now. → false: not a name it can have */
export function renameInput(i, name) {
  if (!/^[A-Za-z_]\w*$/.test(name) || state.scene.inputs?.some((x, j) => j !== i && x.name === name)) return false;
  change(`input renamed ${name}`, (doc) => {
    const x = inputList(doc)[i], old = x?.name;
    if (!x || old === name) return;
    x.name = name;
    const re = new RegExp(`\\$${old}(?![A-Za-z0-9_])`, "g");
    for (const n of doc.nodes || []) for (const f of SCRIPT_NODES[n.type]?.fields || []) if (typeof n[f.key] === "string") n[f.key] = n[f.key].replace(re, () => `$${name}`);
  });
  return true;
}
export function dropInput(i) {
  change(`took out the input ${state.scene.inputs?.[i]?.name}`, (doc) => { inputList(doc).splice(i, 1); if (!doc.inputs.length) delete doc.inputs; });
}
/** The lists the boxes suggest, with the script's inputs in them ($friend, in the who lists). */
export function withInputs(names, inputs = []) {
  const out = { ...names };
  for (const i of inputs) {
    const k = i.kind || "text";
    out[k] = [`$${i.name}`, ...(out[k] || [])];
    if (k === "who") out.tappable = [`$${i.name}`, ...(out.tappable || [])];
    if (k === "thing") { out.where = [`$${i.name}`, ...(out.where || [])]; out.lamp = [`$${i.name}`, ...(out.lamp || [])]; }
  }
  return out;
}
