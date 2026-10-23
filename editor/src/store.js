// What the editor knows: the project, its scenes, assets, materials and characters, the file being edited (a working
// copy: a scene, an asset of the library, a material or a character), what's selected, and the undo / redo lists. Every change goes
// through change(): it's undoable and saved at once (only the top-level settings that changed), and the viewport
// rebuilds from the new copy. An asset or a character being edited is also the engine's at once (register): scenes
// opened next show it as it is now (a cast member's look too).
import { reactive, markRaw } from "vue";
import * as api from "./api.js";
import { register, LIBRARY_BY_ID, MATERIALS, MOVE_LIST, MOVES } from "@engine/registry.js";
import { defaultAnimation, STILL } from "@engine/scene/animations.js";
import { M } from "./moves.js";

export const state = reactive({
  config: null,
  scenes: [],
  assets: [],          // the asset library's files: [{ id, file, data }] (data: editable here)
  characters: [],      // the characters' files: [{ id, file }]
  materials: [],       // the materials' files: [{ id, file }]
  file: null,          // the file being edited ("scenes/house.json", "engine/content/assets/stool.json", "characters/cat.json")
  doc: "scene",        // what it is: "scene" | "asset" | "material" | "character" | "move" (an animation)
  charPose: "stand",   // a character: how it's shown (a pose of CHAR_POSES)
  bottom: "library",   // a scene: what's under the view: "library" (things to place) | "timeline" (its timeline)
  tl: { t: 0, cam: false },   // the timeline: where the playhead is (s), and whether ▶ plays through its camera
  anim: null,          // an asset: which of its animations is shown and edited (null: still)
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

/**
 * The timeline being edited: a scene's (timeline), or an asset's animation being shown (animations[state.anim]: the
 * same tracks and keys, of its named parts and groups). null: none.
 */
export const tlOf = (s = state.scene) => (!s ? null : state.doc === "asset" ? (state.anim && s.animations?.[state.anim]) || null : s.timeline || null);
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
  if (state.assets.some((a) => a.data && a.file === wanted) || state.characters.some((c) => c.file === wanted) || state.materials.some((m) => m.file === wanted) || (wanted && inFolder("moves", wanted))) return open(wanted).catch(() => open("scenes/house.json"));
  const first = state.scenes.find((s) => s.file === wanted) || state.scenes.find((s) => s.id === "house") || state.scenes[0];
  if (first) await open(first.file);
}
const inFolder = (kind, file) => !!state.config?.content?.[kind] && file.startsWith(`${state.config.content[kind]}/`);
/** The cast (engine.config.json): the characters the app is about (their looks are the app's default ones). */
export const isCast = (id) => !!state.config?.cast?.some((c) => c.id === id);
// an asset or a character edited here is the engine's at once (the scenes use it, the palettes show its name)
function toLibrary() {
  const d = state.scene;
  if (!d?.id) return;
  if (state.doc === "asset") register({ assets: [clone(d)] });
  if (state.doc === "material") register({ materials: [clone(d)] });
  if (state.doc === "character") register({ characters: [clone(d)], ...(isCast(d.id) ? { cast: { [d.id]: { look: clone(d.look || {}), ...(d.book ? { book: d.book } : {}) } } } : {}) });
  if (state.doc === "move") register({ moves: [{ ...clone(d), keys: [...(d.keys || [])].map(clone).sort((a, b) => a.at - b.at) }] });
}
/** A new asset or character (a file of its own, listed in its folder's index.js), opened. */
export async function newItem(kind, id, emoji, label) {
  const { file } = await api.newItem(kind, id, emoji, label);
  await refreshScenes();
  await open(file);
  toLibrary();
}
export const newAsset = (id, emoji, label) => newItem("asset", id, emoji, label);
/** An animation deleted (its file and its lines in index.js; git has it back): gone from the lists, idle opened. */
export async function deleteMove(id) {
  await api.deleteItem("move", id);
  const i = MOVE_LIST.findIndex((m) => m.id === id);
  if (i >= 0) MOVE_LIST.splice(i, 1);
  delete MOVES[id];
  state.version++;
  await open(`${state.config.content.moves}/idle.json`);
  status(`Deleted the animation ${id} (anyone who did it now stands about)`);
}
export async function refreshScenes() {
  const [list, assets, characters, materials] = await Promise.all([api.getScenes(), api.getAssets().catch(() => []), api.getCharacters().catch(() => []), api.getMaterials().catch(() => [])]);
  state.characters = characters;
  state.materials = materials.sort((a, b) => (MATERIALS[a.id]?.label || a.id).localeCompare(MATERIALS[b.id]?.label || b.id));
  const name = (a) => LIBRARY_BY_ID[a.id]?.label || a.id;
  state.assets = assets.sort((a, b) => name(a).localeCompare(name(b)));
  // the scenes/ folder's own first (the house), then the islands
  state.scenes = list.sort((a, b) => a.file.split("/").length - b.file.split("/").length || a.label.localeCompare(b.label));
}

export async function open(file) {
  const json = await api.readFile(file);
  state.file = file;
  state.doc = inFolder("assets", file) ? "asset" : inFolder("materials", file) ? "material" : inFolder("characters", file) ? "character" : inFolder("moves", file) ? "move" : "scene";
  state.scene = json;
  state.mode = "things";
  state.playing = state.doc === "character";   // (someone: shown alive)
  state.mesh = null;
  M.key = null; M.t = 0; M.playing = true;
  state.tl.t = 0;
  state.anim = state.doc === "asset" && defaultAnimation(json) !== STILL ? defaultAnimation(json) : null;
  if (state.doc === "asset") state.bottom = state.anim ? "timeline" : "library";
  lastSaved = JSON.stringify(json);
  state.sel = null;
  state.placing = null;
  state.tool = null; state.draft = null;
  state.undo = []; state.redo = []; U.length = 0; R.length = 0;
  state.error = null;
  state.version++;
  try { localStorage.setItem("editor-scene", file); } catch {}
  history.replaceState(null, "", `?scene=${encodeURIComponent(file)}`);
  toLibrary();   // (a new one, or one made from code: the engine has it now)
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
  } else if (!error && /\.json$/.test(file) && inFolder("materials", file)) {
    // a material changed elsewhere (a text editor): what's made of it follows
    const m = await api.readFile(file).catch(() => null);
    if (m?.id) { register({ materials: [m] }); state.version++; }
  }
}

// is what's picked still in the scene (after an undo, or a change on disk)?
function stillThere(sel, s) {
  if (state.doc === "move" && M.key !== null && !s.keys?.[M.key]) M.key = null;   // (an animation's key: undone)
  if (!sel) return true;
  if (sel.kind === "item") return !!s.layout?.[sel.i];
  if (sel.kind === "part") return !!s.parts?.[sel.i];
  if (sel.kind === "local") return !!s.locals?.[sel.i];
  if (sel.kind === "wall") return !!s.walls?.[sel.i];
  if (sel.kind === "room") return !!s.rooms?.[sel.id];
  if (sel.kind === "group") return !!s.groups?.[sel.name];
  if (state.doc === "asset" && state.anim && !s.animations?.[state.anim]) state.anim = null;   // (an animation: undone)
  if (sel.kind === "track") return !!tlOf(s)?.tracks?.[sel.t];
  if (sel.kind === "clip") return !!tlOf(s)?.tracks?.[sel.t]?.clips?.[sel.i];
  if (sel.kind === "tkey") return !!tlOf(s)?.tracks?.[sel.t]?.keys?.[sel.i];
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
