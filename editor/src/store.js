// What the editor knows: the project, its scenes and assets, the file being edited (a working copy: a scene, or an
// asset of the library), what's selected, and the undo / redo lists. Every change goes through change(): it's undoable
// and saved at once (only the top-level settings that changed), and the viewport rebuilds from the new copy. An asset
// being edited is also the library's at once (register): scenes opened next show it as it is now.
import { reactive, markRaw } from "vue";
import * as api from "./api.js";
import { register, LIBRARY_BY_ID } from "@engine/registry.js";

export const state = reactive({
  config: null,
  scenes: [],
  assets: [],          // the asset library's files: [{ id, file, data }] (data: editable here)
  file: null,          // the file being edited ("scenes/house.json", "engine/content/assets/stool.json")
  doc: "scene",        // what it is: "scene" | "asset"
  scene: null,         // its working copy (plain JSON)
  version: 0,          // bumped on every change (the viewport rebuilds)
  sel: null,           // { kind: "item" | "part" | "local" | "wall", i } | { kind: "place" | "spot" | "group", name } | { kind: "room", id } | { kind: "route", key, j }
  placing: null,       // an asset id while placing one (click in the viewport); "@local": a new local; "@shape:box": a new part
  placeInto: null,     // a new part goes in this group; a new walking point ("@node") is linked from this one
  linking: null,       // a walking point's name: the next one clicked gets linked to it
  mesh: null,          // ✏️ a mesh part's shape being edited: { part, emode: "point" | "face", sel: [numbers], sym, xray }
  playing: false,      // ▶ the scene runs (locals, motions); stopped while editing
  mode: "things",      // "things" (what's in the scene) | "walls" (its plan: rooms, walls, doors, windows)
  tool: null,          // drawing in walls mode: "wall" | "room"
  draft: null,         // the first point of what's being drawn ([x, z])
  status: { ok: true, text: "Loading…" },
  error: null,         // a problem with the file (from the server's check), or a failed save
  undo: [], redo: [],  // what each step was ("moved sofa"): the scenes themselves are kept outside (U, R)
  show: { paths: true, spots: true, places: false, grid: true },
});
const MAX_UNDO = 100;
const U = [], R = [];   // the scene before each step (plain copies: not reactive, so they cost nothing)
let lastSaved = "";   // the file as we last wrote it (the watcher's echo of our own save is ignored)

// a plain deep copy (scenes are JSON; Vue's proxies, even nested in a plain object, are read through)
export const clone = (x) => JSON.parse(JSON.stringify(x));
const say = (text, ok = true) => { state.status = { ok, text }; };

export async function start() {
  state.config = markRaw(await api.getConfig());
  await refreshScenes();
  api.listen({
    onChange: onFileChanged,
    onHello: () => say("Connected"),
    onDown: () => say("The server stopped: run npm run editor again", false),
  });
  const wanted = new URLSearchParams(location.search).get("scene") || localStorage.getItem("editor-scene");
  if (state.assets.some((a) => a.data && a.file === wanted)) return open(wanted);
  const first = state.scenes.find((s) => s.file === wanted) || state.scenes.find((s) => s.id === "house") || state.scenes[0];
  if (first) await open(first.file);
}
const isAssetFile = (file) => !!state.config?.content?.assets && file.startsWith(`${state.config.content.assets}/`);
// an asset edited here is the library's at once (the scenes use it, the palettes show its name and emoji)
const toLibrary = () => { if (state.doc === "asset" && state.scene?.id) register({ assets: [clone(state.scene)] }); };
/** A new asset (a file with no parts yet, listed in the library's index.js), opened. */
export async function newAsset(id, emoji, label) {
  const { file } = await api.newAsset(id, emoji, label);
  await refreshScenes();
  await open(file);
  toLibrary();
}
export async function refreshScenes() {
  const [list, assets] = await Promise.all([api.getScenes(), api.getAssets().catch(() => [])]);
  const name = (a) => LIBRARY_BY_ID[a.id]?.label || a.id;
  state.assets = assets.sort((a, b) => name(a).localeCompare(name(b)));
  // the scenes/ folder's own first (the house), then the islands
  state.scenes = list.sort((a, b) => a.file.split("/").length - b.file.split("/").length || a.label.localeCompare(b.label));
}

export async function open(file) {
  const json = await api.readFile(file);
  state.file = file;
  state.doc = isAssetFile(file) ? "asset" : "scene";
  state.scene = json;
  state.mode = "things";
  state.playing = false;
  state.mesh = null;
  lastSaved = JSON.stringify(json);
  state.sel = null;
  state.placing = null;
  state.tool = null; state.draft = null;
  state.undo = []; state.redo = []; U.length = 0; R.length = 0;
  state.error = null;
  state.version++;
  try { localStorage.setItem("editor-scene", file); } catch {}
  history.replaceState(null, "", `?scene=${encodeURIComponent(file)}`);
  say(`Opened ${file}`);
}

/**
 * Change the scene: fn(scene) changes the working copy; what = for the status line and the undo list.
 * → the save's promise.
 */
export function change(what, fn) {
  const before = clone(state.scene);
  fn(state.scene);
  if (JSON.stringify(before) === JSON.stringify(state.scene)) return Promise.resolve();
  U.push(before); state.undo.push(what);
  toLibrary();
  if (U.length > MAX_UNDO) { U.shift(); state.undo.shift(); }
  R.length = 0; state.redo = [];
  state.version++;
  return write(before, state.scene, what);
}
export function undo() { return step([U, state.undo], [R, state.redo], "Undone"); }
export function redo() { return step([R, state.redo], [U, state.undo], "Redone"); }
function step([fromScenes, fromWhat], [toScenes, toWhat], word) {
  const scene = fromScenes.pop(), what = fromWhat.pop();
  if (!scene) return Promise.resolve();
  toScenes.push(clone(state.scene)); toWhat.push(what);
  const before = clone(state.scene);
  state.scene = scene;
  if (!stillThere(state.sel, state.scene)) state.sel = null;
  toLibrary();
  state.version++;
  return write(before, clone(state.scene), `${word}: ${what}`);
}

// save the top-level settings that differ between a and b (taken out: null)
async function write(a, b, what) {
  const props = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) props[k] = b[k] === undefined ? null : b[k];
  }
  if (!Object.keys(props).length) return;
  const file = state.file;
  lastSaved = JSON.stringify(b);
  say(`Saving… ${what}`);
  try {
    await api.save(file, props);
    if (state.file === file) { say(`Saved · ${what}`); state.error = null; }
  } catch (e) {
    say("Not saved", false);
    state.error = `Couldn't save ${file}: ${e.message}`;
  }
}

// a file was saved (by us, or in a text editor): the scene on screen follows it; a mistake shows
async function onFileChanged({ file, error }) {
  if (file === state.file) {
    if (error) { state.error = error; say("The file has a mistake", false); return; }
    const json = await api.readFile(file).catch(() => null);
    if (!json) return;
    state.error = null;
    if (JSON.stringify(json) === lastSaved) return;   // our own save, coming back
    lastSaved = JSON.stringify(json);
    state.scene = json;
    if (!stillThere(state.sel, json)) state.sel = null;
    toLibrary();
    state.version++;
    say(`Reloaded: ${file} changed`);
  } else if (/\.json$/.test(file) && state.config?.scenes.some((d) => file.startsWith(`${d}/`))) {
    refreshScenes();
  }
}

// is what's picked still in the scene (after an undo, or a change on disk)?
function stillThere(sel, s) {
  if (!sel) return true;
  if (sel.kind === "item") return !!s.layout?.[sel.i];
  if (sel.kind === "part") return !!s.parts?.[sel.i];
  if (sel.kind === "local") return !!s.locals?.[sel.i];
  if (sel.kind === "wall") return !!s.walls?.[sel.i];
  if (sel.kind === "room") return !!s.rooms?.[sel.id];
  if (sel.kind === "group") return !!s.groups?.[sel.name];
  if (sel.kind === "node") return s.paths?.nodes?.[sel.name] !== undefined || (s.layout || []).some((it) => it.nodes?.[sel.name] !== undefined);
  if (sel.kind === "place" && sel.k !== undefined) {
    const pts = (sel.owner === null || sel.owner === undefined ? s.places : s.layout?.[sel.owner]?.places)?.[sel.name]?.points;
    if (pts && sel.k >= pts.length) sel.k = pts.length - 1;
    return !!pts?.length;
  }
  if (sel.kind === "route") {
    const list = sel.key.startsWith("local:") ? s.locals?.[Number(sel.key.slice(6))]?.steps : s[sel.key];
    if (list && sel.j >= list.length) sel.j = list.length - 1;
    return !!list?.length;
  }
  return true;
}
export const select = (sel) => {
  if (state.mesh && !(sel?.kind === "part" && sel.i === state.mesh.part)) state.mesh = null;   // (something else: the shape's done)
  state.sel = sel; state.placing = null; state.placeInto = null; state.linking = null;
};
export const status = say;
