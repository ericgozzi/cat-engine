// What you can do to a scene, each one undoable and saved at once (store.js change()).
import { state, change, select, status } from "./store.js";
import { LIBRARY_BY_ID, paramsOf } from "@engine/index.js";

const layout = (s) => (s.layout ??= []);
/** A name nothing in the layout has yet: "chair2", "chair3"… */
export function freeName(base) {
  const names = new Set((state.scene.layout || []).map((it) => it.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}
const label = (it) => it.name || it.asset;
// what a thing carries that the rest of the scene (or the app) counts on
const carries = (it) => Object.keys({ ...it.spots, ...it.nodes, ...it.places });

/** Put a thing from the library at x, y, z (in the room there, if the scene has rooms). */
export function placeAsset(id, { x, y, z }) {
  const a = LIBRARY_BY_ID[id];
  if (!a) return;
  const item = { asset: id, name: freeName(id), x, z };
  if (y) item.y = y;
  const room = roomAt(x, z);
  if (room) item.room = room;
  let i;
  change(`placed ${a.label}`, (s) => { i = layout(s).push(item) - 1; });
  select({ kind: "item", i });
}
export function roomAt(x, z) {
  for (const [id, r] of Object.entries(state.scene.rooms || {})) {
    const [rx, rz, w, d] = r.rect;
    if (x >= rx && x <= rx + w && z >= rz && z <= rz + d) return id;
  }
  return null;
}
/** Moved with the gizmo: its numbers (a setting at 0 is left out). */
export function moveItem(i, { x, y, z, turn }) {
  change(`moved ${label(state.scene.layout[i])}`, (s) => {
    const it = s.layout[i];
    it.x = x; it.z = z;
    if (y) it.y = y; else delete it.y;
    if (turn) it.turn = turn; else delete it.turn;
  });
}
/** Change some of a thing's settings: { name, room, x, y, z, turn, asset } (undefined / "" / 0 for y, turn: left out). */
export function setItem(i, patch, what) {
  change(what || `changed ${label(state.scene.layout[i])}`, (s) => {
    const it = s.layout[i];
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || ((k === "y" || k === "turn") && !v)) delete it[k];
      else it[k] = v;
    }
  });
}
/** One of its asset's settings (colours, size…); back to the default = left out. */
export function setParam(i, key, value) {
  const it = state.scene.layout[i], a = LIBRARY_BY_ID[it.asset];
  const def = a ? paramsOf(a, {})[key] : undefined;
  change(`${label(it)}: ${key}`, (s) => {
    const t = s.layout[i];
    const p = { ...t.p };
    if (value === def || value === undefined) delete p[key]; else p[key] = value;
    if (Object.keys(p).length) t.p = p; else delete t.p;
  });
}
export function copyItem(i) {
  const it = structuredClone(state.scene.layout[i]);
  if (carries(it).length) return status(`${label(it)} carries ${carries(it).join(", ")}: copy something else`, false);
  it.name = freeName(it.asset);
  it.x = Math.round((it.x + 0.5) * 100) / 100;
  let j;
  change(`copied ${label(state.scene.layout[i])}`, (s) => { j = layout(s).push(it) - 1; });
  select({ kind: "item", i: j });
}
export function removeItem(i) {
  const it = state.scene.layout[i];
  const c = carries(it);
  if (c.length) return status(`${label(it)} carries ${c.join(", ")} (people and the app count on them): move it instead`, false);
  select(null);
  change(`deleted ${label(it)}`, (s) => { s.layout.splice(i, 1); });
}
/** A top-level setting of the scene (label, emoji, about…). */
export function setSceneProp(key, value) {
  change(`scene ${key}`, (s) => { if (value === "" || value === undefined) delete s[key]; else s[key] = value; });
}
