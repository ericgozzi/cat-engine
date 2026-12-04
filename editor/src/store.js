// What the editor knows: the project, its scenes, assets, materials and characters, the file being edited (a working
// copy: a scene, an asset of the library, a material or a character), what's selected, and the undo / redo lists. Every change goes
// through change(): it's undoable and saved at once (only the top-level settings that changed), and the viewport
// rebuilds from the new copy. An asset or a character being edited is also the engine's at once (register): scenes
// opened next show it as it is now (a cast member's look too).
import { reactive, markRaw, nextTick } from "vue";
import { ownedKind } from "@engine/core/plugins.js";
import * as api from "./api.js";
import { register, LIBRARY_BY_ID, MATERIALS, MOVE_LIST, MOVES } from "@engine/registry.js";
import { defaultAnimation, STILL } from "@engine/scene/animations.js";
import { camerasOf } from "@engine/scene/lighting.js";
import { badgeOf, upgradeBadge } from "@engine/core/badge.js";
import { view } from "./viewapi.js";
import { savedShape } from "./camshapes.js";
import { defaultWorkspace, applyWorkspace } from "./workspaces.js";

export const state = reactive({
  config: null,
  lens: null,          // a plugin's other way of showing the file (the scene with setups on): { id, label, …its info }, or null
  scenes: [],
  // (each file: layer "starter" (the engine's starter pack: changing it makes your copy) | "yours" (the project's))
  assets: [],          // the asset library's files: [{ id, file, layer, data }] (data: editable here)
  characters: [],      // the characters' files: [{ id, file, layer }]
  materials: [],       // the materials' files: [{ id, file, layer }]
  moves: [],           // the animations' files: [{ id, file, layer }]
  scripts: [],         // the scripts (scripts/): [{ id, file, layer, badge, label, code }] (code: a .js, else a graph)
  file: null,          // the file being edited ("scenes/house.json", "engine/content/assets/stool.json", "characters/cat.json")
  doc: "scene",        // what it is: "scene" | "asset" | "material" | "character" | "move" (an animation) | "script" (:puzzle:: a graph; a .js: { id, code })
  refCat: { pose: "stand", inside: false },   // an asset: the cat by it (a pose of REF_POSES; inside: in its middle, to sit on it, else beside it)
  bottom: "library",   // a scene: what's under the view: "library" (things to place) | "timeline" (its timeline)
  tl: { t: 0, cam: false, auto: false, view: "keys", focus: null, open: [] },   // (open: the targets whose rows are unfolded)   // (focus: { from, to }: the part Play loops, kept per file in this browser: focus.js)   // (view: "keys", a lane per track | "graph", the number tracks as curves)   // the timeline: where the playhead is (s), seen through a camera (true: the live one; a camera's name: that one), :circle-dot: auto key (a move keys it)
  camShape: savedShape(),   // the screen the cameras are seen on (camshapes.js; remembered on this computer)
  anim: null,          // an asset: which of its animations is shown and edited (null: still)
  scene: null,         // its working copy (plain JSON)
  tabs: [],            // the files open in tabs: [{ file, doc, label, badge, snap }] (snap: the tab put away; null: not read yet, or the one in front)
  tab: 0,              // the tab in front (its index)
  look: false,         // Look: the scene as its page shows it (no helpers; only here)
  version: 0,          // bumped on every change (the viewport rebuilds)
  sel: null,           // { kind: "item" | "part" | "local" | "wall", i } | { kind: "place" | "spot" | "group", name } | { kind: "room", id } | { kind: "route", key, j }
  hidden: [],          // hidden in the view (H; not saved): "item:3", "part:5", "local:1", "group:legs", "spot:sofa0"
  // :lightbulb: the lights, previewed (not saved): night 0 (as the file has it) … 1 (the sun a moon, the sky dark, the lamps on);
  // off: the lights switched off in the view ("sun", "sky", "light:2" its own, "item:3" a placed thing's lamps, "part:5")
  lit: { night: 0, off: [] },
  skyFocus: "sun",     // the Sun & sky key's screen (SkyScope.vue): "sun" | "sky" | "fog" | "night" (not saved)
  locked: [],          // :lock: not picked in the view (a click goes through it, a box leaves it out; the outliner still picks it; not saved): the same keys
  multi: [],           // picked too (Shift-click, a box, A), besides sel (the active one): MULTI kinds only
  placing: null,       // an asset id while placing one (click in the viewport); "@local": a new local; "@shape:box": a new part
  placeInto: null,     // a new part goes in this group; a new walking point ("@node") is linked from this one
  linking: null,       // a walking point's name: the next one clicked gets linked to it
  mesh: null,          // :pencil: a mesh part's shape being edited: { part, emode: "point" | "face", sel: [numbers], sym, xray }
  playing: false,      // :play: the scene runs (locals, motions); stopped while editing
  walls: "cutaway",    // :brick-wall: the walls in the view: "up" (all full height), "cutaway" (each as it says) or "down" (all cut); only here, not in the file
  floorShow: {},       // :building: how a floor is shown in the view, by its id: "on" (all of it), "ghost" (faint), "off" (hidden) (not saved); not there: as usual (above the one worked on hidden, below it ghosted)
  level: null,         // :building: the floor being worked on (its id in the scene's levels; null: the ground floor): drawn on, and what's above it cut away
  mode: "things",      // "things" (what's in the scene) | "walls" (its plan: rooms, walls, doors, windows) | "paths" (network, spots, places, routes) | "lights" (only the lights, with their helpers)
  tool: null,          // drawing in walls mode: "wall" | "room"; in paths mode: "node" (walking points, linked one by one) | "link"
  draft: null,         // the first point of what's being drawn ([x, z]); an outline or a painted area: its points so far ([[x, z], …])
  // :mountain: ground mode's brush (sculpting its heights): raise | lower | smooth | flatten, how wide (m), how strong (0 … 1)
  brush: { kind: "raise", radius: 0.8, strength: 0.5 },
  status: { ok: true, text: "Loading…" },
  error: null,         // a problem with the file (from the server's check), or a failed save
  undo: [], redo: [],  // what each step was ("moved sofa"): the scenes themselves are kept outside (U, R)
  show: { paths: true, spots: true, places: false, grid: true, roofs: true, stage: true, furniture: true, walls: true, outdoor: true, dims: true },   // (the last four: :landmark: Architecture's layers)   // (stage: the camera, the sun, the lights)
  roomWalls: true,     // walls mode's ＋ Room: its walls too
  // :magnet: snapping (moving with G or the arrows; kept in the browser): on (Shift Tab; Ctrl while moving: the other way,
  // Shift: free), to: "increment" (by 5 cm, 15°, ×0.1 from where it was) | "grid" (onto the 5 cm grid) | "surface" (onto
  // what's under the mouse: set down on a table, a shelf) | "corner" (onto the nearest corner of what's under the mouse)
  page: null,          // over the work (the file stays open under it): "browse" (:folder-open: the browser) | "settings" (:settings: the editor's own) | "play" (:play: the scene alive)
  browse: { kind: "scene", group: null },   // :folder-open: what the browser shows: a kind ("recent" | "scene" | "asset" | "material" | "character" | "move") and one of its groups
  badgePick: null,     // the badge picker, open (pickBadge): { value (the badge now), title, kind, done(badge | null) }
  recent: (() => { try { return JSON.parse(localStorage.getItem("editor-recent")) || []; } catch { return []; } })(),   // the files opened last, newest first
  // the editor's own settings (kept in the browser): theme "dark" (Pro gray) | "light" (Storybook) | "auto" (as the
  // computer), hints: the key hints in the status bar. (look 2: Pro gray came; settings from before it start on it)
  settings: (() => {
    const d = { theme: "dark", hints: true, look: 2 };
    try { const s = JSON.parse(localStorage.getItem("editor-settings")) || {}; return { ...d, ...s, ...(s.look ? {} : { theme: "dark", look: 2 }) }; } catch { return d; }
  })(),
  // :magnet: drawing the plan: onto a grid this fine (m), round by this many degrees (remembered on this computer)
  planSnap: (() => { try { const c = JSON.parse(localStorage.getItem("editor-plan-snap")) || {}; return { grid: c.grid > 0 ? c.grid : 0.05, angle: c.angle > 0 ? c.angle : 15 }; } catch { return { grid: 0.05, angle: 15 }; } })(),
  snap: (() => {
    try { const c = JSON.parse(localStorage.getItem("editor-snap")) || {}; return { on: c.on !== false, to: ["increment", "grid", "surface", "corner"].includes(c.to) ? c.to : "increment" }; } catch { return { on: true, to: "increment" }; }
  })(),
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
  const plugins = await import("./plugins.js");
  plugins.applyPluginChoice(state.config.plugins);   // (the plugins the project uses: before a scene is built)
  await plugins.loadPluginsInUse();                   // (…loaded, their frontends too: an off one never downloads)
  await refreshScenes();
  api.listen({
    onChange: onFileChanged,
    onHello: () => say("Connected"),
    onDown: () => say("The server stopped: run npm run editor again", false),
  });
  // the tabs open last time (only the one in front is read now)
  const saved = savedTabs();
  if (saved.files.length) state.tabs = saved.files.map(tabFor);
  const wanted = new URLSearchParams(location.search).get("scene") || saved.at || localStorage.getItem("editor-scene");
  if (state.assets.some((a) => a.data && a.file === wanted) || state.characters.some((c) => c.file === wanted) || state.materials.some((m) => m.file === wanted) || state.moves.some((m) => m.file === wanted)) return open(wanted).catch(() => open("scenes/house.json"));
  const first = state.scenes.find((s) => s.file === wanted) || state.scenes.find((s) => s.id === "house") || state.scenes[0];
  if (first) await open(first.file);
}
// (yours, or the starter pack's)
// the plugins' kinds of file (plugins.js puts them here: docs/plugins.md, the doc slot): a file in one's folder is one
export const docKinds = [];
const docKindAt = (file) => docKinds.find((k) => inFolder(k.folder, file))?.id || null;
const docHooks = (doc) => docKinds.find((k) => k.id === doc)?.entry || null;
let editorOf = () => null;   // (the editor's api, for the kinds' hooks: plugins.js sets it)
export const setEditorOf = (fn) => { editorOf = fn; };
const inFolder = (kind, file) => [state.config?.content?.[kind], state.config?.starter?.[kind]].some((d) => d && file.startsWith(`${d}/`));
/** Every file of the editor's lists (scenes, assets, …): { file, layer, … } by its file. */
export const fileInfo = (file) => [state.scenes, state.assets, state.materials, state.characters, state.moves].flat().find((x) => x.file === file) || null;
/** An animation's file, by its id (yours, else the starter pack's). */
export const moveFile = (id) => state.moves.find((m) => m.id === id)?.file || `${state.config?.content?.moves}/${id}.json`;
/** Is it the starter pack's (in a project: changing it makes your copy)? */
export const isStarter = (file) => !state.config?.solo && fileInfo(file)?.layer === "starter";
/** A file's path to show: the starter pack's as "starter pack › content/…" (the engine may be far from the project). */
export const shownPath = (file) => String(file || "").replace(/^(?:\.\.\/)+(?:.*\/)?(content\/)/, "starter pack › $1");
/** The cast (engine.config.json): the characters the app is about (their looks are the app's default ones). */
export const isCast = (id) => !!state.config?.cast?.some((c) => c.id === id);
// an asset or a character edited here is the engine's at once (the scenes use it, the palettes show its name)
function toLibrary() {
  const d = state.scene;
  if (!d?.id) return;
  if (state.doc === "asset") register({ assets: [clone(d)] });
  if (state.doc === "material") register({ materials: [clone(d)] });
  docHooks(state.doc)?.live?.(clone(d), editorOf());   // (a plugin's kind of file: registered as it is now, so what shows it follows)
}
/** A new asset or character (a file of its own, listed in its folder's index.js), opened. badge: { emoji } | { icon } | none. */
export async function newItem(kind, id, badge, label) {
  const { file } = await api.newItem(kind, id, badge, label);
  await refreshScenes();
  await open(file);
  toLibrary();
}
export const newAsset = (id, badge, label) => newItem("asset", id, badge, label);
/** ＋ New: asks for its name and a badge (an emoji, an icon, or none: its kind's icon), then makes it (a file of its own) and opens it. */
export async function askNew(kind) {
  const label = prompt({ scene: "A new scene: its name (The beach, Grandma's kitchen…)", asset: "A new asset: its name (a stool, a lamp…)", material: "A new material: its name (Cherry wood, Blue velvet…)", character: "A new character: their name (Grandma, the baker…)", move: "A new animation: its name (Cheer, Jump…)", script: "A new script: its name (Greet, The evening, Coming home…)" }[kind])?.trim();
  if (!label) return;
  const id = label.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^a-z]+/, "");
  const badge = await pickBadge(null, `A badge for ${label}: an emoji or an icon`, kind);
  if (badge === null) return;   // (closed: nothing made)
  try { await newItem(kind, id, badgeOf({ badge }) || undefined, label); } catch (e) { say(`Couldn't make it: ${e.message}`, false); }
}
/**
 * The badge picker (BadgePicker.vue), open for a thing (its badge now; kind: "scene"…, for the none case) → the badge
 * picked: { emoji } | { icon } | {} (none), or null (closed without one).
 */
export const pickBadge = (thing = null, title = "Pick a badge", kind = "") => new Promise((done) => {
  state.badgePick?.done(null);
  state.badgePick = { value: badgeOf(thing), title, kind, done: (b) => { state.badgePick = null; done(b); } };
});
/** An animation deleted (its file and its lines in index.js; git has it back): gone from the lists, idle opened. */
export async function deleteMove(id) {
  await api.deleteItem("move", id);
  const i = MOVE_LIST.findIndex((m) => m.id === id);
  if (i >= 0) MOVE_LIST.splice(i, 1);
  delete MOVES[id];
  state.version++;
  await refreshScenes();
  await open(state.moves.find((m) => m.id === "idle")?.file || state.moves[0].file);
  status(`Deleted the animation ${id} (anyone who did it now stands about)`);
}
/** A scene deleted (its file; git has it back, if it was in git): gone from the lists; if it was open, another one opened. */
export async function deleteScene(file) {
  await api.deleteScene(file);
  state.recent = state.recent.filter((f) => f !== file);
  try { localStorage.setItem("editor-recent", JSON.stringify(state.recent)); } catch {}
  await refreshScenes();
  if (state.file === file) {
    const next = state.scenes[0];
    if (next) await open(next.file); else { dropLens(); state.file = null; state.scene = null; state.version++; }
  }
  say(`Deleted the scene ${file}`);
}
export async function refreshScenes() {
  const [list, assets, characters, materials, moves, scripts] = await Promise.all([api.getScenes(), api.getAssets().catch(() => []), api.getCharacters().catch(() => []), api.getMaterials().catch(() => []), api.getMoves().catch(() => []), api.getScripts().catch(() => [])]);
  state.scripts = scripts.sort((a, b) => a.label.localeCompare(b.label) || a.code - b.code);
  state.characters = characters;
  state.moves = moves;
  state.materials = materials.sort((a, b) => (MATERIALS[a.id]?.label || a.id).localeCompare(MATERIALS[b.id]?.label || b.id));
  const name = (a) => LIBRARY_BY_ID[a.id]?.label || a.id;
  state.assets = assets.sort((a, b) => name(a).localeCompare(name(b)));
  // the scenes/ folder's own first (the house), then the islands
  state.scenes = list.sort((a, b) => a.file.split("/").length - b.file.split("/").length || a.label.localeCompare(b.label));
}

// ── Tabs: each open file keeps its own selection, undo, mode, playhead, floor and camera while another is in front ──
// (the rest of the editor reads state.sel, state.scene… as before: switching puts the tab in front's away and brings
// the other's back)
const PER_TAB = ["file", "doc", "scene", "sel", "multi", "hidden", "locked", "undo", "redo", "tl", "anim", "mesh", "level", "floorShow", "mode",
  "tool", "draft", "bottom", "lit", "walls", "refCat", "placing", "placeInto", "linking", "playing",
  "error", "look"];
const tabsKey = () => `editor-tabs:${state.config?.solo ? "engine" : state.config?.name || "project"}`;
function keepTabs() {
  try { localStorage.setItem(tabsKey(), JSON.stringify({ files: state.tabs.map((t) => t.file), at: state.tab })); } catch {}
}
const tabLabel = (file) => file.split("/").pop().replace(/\.(json|js)$/, "");
/** A tab for a file not read yet: its name and badge as the lists and the library have them. */
function tabFor(file) {
  const info = fileInfo(file) || state.scripts.find((x) => x.file === file), id = info?.id;
  const known = info?.data || LIBRARY_BY_ID[id] || MATERIALS[id] || MOVES[id] || info || {};
  const doc = inFolder("scripts", file) ? "script" : inFolder("assets", file) ? "asset" : inFolder("materials", file) ? "material" : docKindAt(file) || "scene";
  return { file, doc, label: known.label || id || tabLabel(file), badge: badgeOf(known), snap: null };
}
/** The tab in front, put away: everything it was showing, and where the camera was. */
function putAway() {
  const t = state.tabs[state.tab];
  if (!t || t.file !== state.file) return;
  if (lens) setLens(null);   // (a tab keeps the file as it is: the lens is put down)
  const fields = {};
  for (const k of PER_TAB) fields[k] = state[k];
  t.label = state.scene?.label || state.scene?.id || t.label;
  t.badge = state.scene ? badgeOf(state.scene) : t.badge;
  t.snap = markRaw({ fields, U: U.slice(), R: R.slice(), lastSaved, kind: docHooks(state.doc)?.tabState?.get(), cam: view.vp?.cameraPose?.() || null });
}
/** A tab put away, in front again (its file read again if it changed meanwhile). */
async function bringBack(t) {
  const { fields, cam } = t.snap;
  for (const k of PER_TAB) state[k] = fields[k];
  U.length = 0; U.push(...t.snap.U); R.length = 0; R.push(...t.snap.R);
  lastSaved = t.snap.lastSaved;
  docHooks(state.doc)?.tabState?.set(t.snap.kind);   // (a plugin's kind of file: where it was)
  t.snap = null;
  if (state.doc !== "script") {
    const disk = await api.readFile(state.file).catch(() => null);
    if (disk && JSON.stringify(disk) !== lastSaved) {
      lastSaved = JSON.stringify(disk); state.scene = disk;
      if (!stillThere(state.sel, disk)) state.sel = null;
      state.multi = state.multi.filter((m) => stillThere(m, disk));
    }
  }
  toLibrary();
  remember(state.file);
  state.version++;
  say(`${t.label || state.file} · as you left it`);
  if (cam) { await nextTick(); view.vp?.setCameraPose?.(cam); }
}
/** Tab i in front. */
export async function switchTab(i) {
  if (i === state.tab || !state.tabs[i]) return;
  putAway();
  state.tab = i;
  const t = state.tabs[i];
  if (t.snap) await bringBack(t); else await load(t.file);
  keepTabs();
}
/** Tab i closed (everything is saved already); the one next to it comes in front. */
export async function closeTab(i) {
  if (!state.tabs[i] || state.tabs.length === 1) return;
  if (i === state.tab) {
    const next = i < state.tabs.length - 1 ? i + 1 : i - 1;
    const t = state.tabs[next];
    state.tab = next;
    if (t.snap) await bringBack(t); else await load(t.file);
  }
  state.tabs.splice(i, 1);
  if (i < state.tab) state.tab--;
  keepTabs();
}
/** A tab moved from i to j (dragged). */
export function moveTab(i, j) {
  if (i === j || !state.tabs[i] || !state.tabs[j]) return;
  const front = state.tabs[state.tab];
  const [t] = state.tabs.splice(i, 1);
  state.tabs.splice(j, 0, t);
  state.tab = state.tabs.indexOf(front);
  keepTabs();
}
/** The next tab in front (by -1: the one before): Ctrl Tab, Ctrl Shift Tab. */
export const cycleTab = (by = 1) => state.tabs.length > 1 && switchTab((state.tab + by + state.tabs.length) % state.tabs.length);
/** The tabs open last time in this project (their files, if they're still there), not read until they're in front. */
function savedTabs() {
  try {
    const t = JSON.parse(localStorage.getItem(tabsKey()));
    const known = (f) => fileInfo(f) || state.scripts.some((x) => x.file === f);
    return { files: (t?.files || []).filter(known), at: t?.files?.[t.at] };
  } catch { return { files: [] }; }
}
/** A file in a tab: its own tab if it has one, else a new tab next to the one in front. */
export async function open(file) {
  const at = state.tabs.findIndex((t) => t.file === file);
  if (at >= 0 && at !== state.tab) return switchTab(at);
  if (at < 0) {
    putAway();
    const i = state.tabs.length ? state.tab + 1 : 0;
    state.tabs.splice(i, 0, tabFor(file));
    state.tab = i;
  }
  await load(file);
  keepTabs();
}
function remember(file) {
  state.recent = [file, ...state.recent.filter((f) => f !== file)].slice(0, 16);
  try { localStorage.setItem("editor-scene", file); localStorage.setItem("editor-recent", JSON.stringify(state.recent)); } catch {}
  history.replaceState(null, "", `?scene=${encodeURIComponent(file)}`);
}
/** A file read and shown in the tab in front, as it is on disk, with nothing picked and nothing to undo. */
async function load(file) {
  const script = inFolder("scripts", file), code = script && file.endsWith(".js");
  const json = code ? { id: file.split("/").pop().replace(/\.js$/, ""), code: await api.readText(file) } : await api.readFile(file);
  dropLens();
  state.file = file;
  state.doc = script ? "script" : inFolder("assets", file) ? "asset" : inFolder("materials", file) ? "material" : docKindAt(file) || "scene";
  state.scene = json;
  state.mode = "things";
  state.playing = false;   // (a kind of file shown alive: its opened hook)
  state.mesh = null;
  docHooks(state.doc)?.opened?.(editorOf());   // (a plugin's kind of file: from its start)
  state.tl.t = 0;
  state.anim = state.doc === "asset" && defaultAnimation(json) !== STILL ? defaultAnimation(json) : null;
  if (state.doc === "asset") state.bottom = state.anim ? "timeline" : "library";
  lastSaved = JSON.stringify(json);
  state.sel = null; state.multi = []; state.hidden = []; state.locked = [];
  state.lit.off = [];
  if (typeof json?.look?.dark === "number") state.lit.night = json.look.dark;   // (a scene that opens dark: previewed so)
  state.placing = null;
  state.tool = null; state.draft = null;
  state.undo = []; state.redo = []; U.length = 0; R.length = 0;
  state.error = null;
  state.level = null; state.floorShow = {};
  state.look = false;
  applyWorkspace(defaultWorkspace(state.doc, json));
  const t = state.tabs[state.tab];
  if (t) Object.assign(t, { file, doc: state.doc, label: json?.label || json?.id || t.label, badge: badgeOf(json) });
  state.version++;
  remember(file);
  toLibrary();   // (a new one, or one made from code: the engine has it now)
  say(`Opened ${shownPath(file)}`);
}

// ── a lens: the file shown another way by a plugin (setups: the scene with some on, the one being edited), what's
// done to it written back into the file by the plugin (put). Undo, redo and saving go by the file itself. ──
let lens = null, base = null;   // (base: the file, while a lens shows it)
/** The file as it is (with a lens: underneath what's shown). */
export const fileNow = () => (lens ? base : state.scene);
const viewOf = (file) => (lens && file ? lens.get(clone(file)) : file);
function dropLens() { lens = null; base = null; state.lens = null; }
/**
 * Shows the file through a lens ({ id, label, info, get(file) → shown, put(shown, file) → file }), or as it is (null).
 * What's picked is let go (the lists aren't the same).
 */
export function setLens(l) {
  const file = fileNow();
  lens = l || null;
  base = lens ? file : null;
  state.lens = lens ? { id: lens.id, label: lens.label || lens.id, ...(lens.info || {}) } : null;
  state.scene = viewOf(file);
  state.sel = null; state.multi = [];
  toLibrary();
  state.version++;
}
/** After an edit of what's shown: the file it makes (the lens's put), shown again → the file. */
function settle() {
  if (!lens) return state.scene;
  base = lens.put(clone(state.scene), clone(base));
  state.scene = viewOf(base);
  return base;
}

/**
 * Change the scene: fn(scene) changes the working copy; what = for the status line and the undo list.
 * → the save's promise.
 */
/** A number being dragged (scrub.js): its changes are one step (the first one's undo), saved as they come. */
export const scrub = { on: false, stepped: false };
export function change(what, fn) {
  if (batching) { fn(state.scene); return Promise.resolve(); }   // (inside batch(): one step for all of them)
  const before = clone(fileNow());
  fn(state.scene);
  upgradeBadge(state.scene);   // (an older file's emoji: its badge from now on, saved with this change)
  const after = settle();
  if (JSON.stringify(before) === JSON.stringify(after)) return Promise.resolve();
  if (scrub.on && scrub.stepped) { toLibrary(); state.version++; return write(before, after, what); }   // (the drag's step is there)
  scrub.stepped = scrub.on;
  U.push(before); state.undo.push(what);
  toLibrary();
  if (U.length > MAX_UNDO) { U.shift(); state.undo.shift(); }
  R.length = 0; state.redo = [];
  state.version++;
  return write(before, after, what);
}
/** Several changes as one step (one undo, one save): fn() calls change() as often as it likes; what: or () => what (after). */
let batching = false;
export function batch(what, fn) {
  if (batching) return void fn();
  const before = clone(fileNow());
  batching = true;
  try { fn(); } finally { batching = false; }
  const after = settle();
  if (JSON.stringify(before) === JSON.stringify(after)) return Promise.resolve();
  if (typeof what === "function") what = what();
  if (scrub.on && scrub.stepped) { toLibrary(); state.version++; return write(before, after, what); }   // (a drag: its one step)
  scrub.stepped = scrub.on;
  U.push(before); state.undo.push(what);
  toLibrary();
  if (U.length > MAX_UNDO) { U.shift(); state.undo.shift(); }
  R.length = 0; state.redo = [];
  state.version++;
  return write(before, after, what);
}
export function undo() { return step([U, state.undo], [R, state.redo], "Undone"); }
export function redo() { return step([R, state.redo], [U, state.undo], "Redone"); }
function step([fromScenes, fromWhat], [toScenes, toWhat], word) {
  const scene = fromScenes.pop(), what = fromWhat.pop();
  if (!scene) return Promise.resolve();
  toScenes.push(clone(fileNow())); toWhat.push(what);
  const before = clone(fileNow());
  if (lens) { base = scene; state.scene = viewOf(scene); } else state.scene = scene;
  if (!stillThere(state.sel, state.scene)) state.sel = null;
  state.multi = state.multi.filter((m) => stillThere(m, state.scene));
  toLibrary();
  state.version++;
  return write(before, clone(fileNow()), `${word}: ${what}`);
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
    const saved = await api.save(file, props);
    // (the starter pack's: it's your copy in the project now, and that's the one being edited)
    if (saved.file && saved.file !== file) { const t = state.tabs.find((x) => x.file === file); if (t) { t.file = saved.file; keepTabs(); } }
    if (saved.file && saved.file !== file && state.file === file) {
      state.file = saved.file;
      state.recent = [saved.file, ...state.recent.filter((f) => f !== file && f !== saved.file)].slice(0, 16);
      try { localStorage.setItem("editor-scene", saved.file); localStorage.setItem("editor-recent", JSON.stringify(state.recent)); } catch {}
      history.replaceState(null, "", `?scene=${encodeURIComponent(saved.file)}`);
      await refreshScenes();
      say(`Saved · ${what} · now yours: ${saved.file} (the starter pack's stays as it was)`);
      state.error = null;
    } else if (state.file === file) { say(`Saved · ${what}`); state.error = null; }
  } catch (e) {
    say("Not saved", false);
    state.error = `Couldn't save ${file}: ${e.message}`;
  }
}

// a file was saved (by us, or in a text editor): the scene on screen follows it; a mistake shows
async function onFileChanged({ file, error }) {
  if (file === state.file) {
    if (error) { state.error = error; say("The file has a mistake", false); return; }
    const json = state.doc === "script" && file.endsWith(".js")
      ? await api.readText(file).then((code) => ({ id: state.scene.id, code }), () => null)
      : await api.readFile(file).catch(() => null);
    if (!json) return;
    state.error = null;
    if (JSON.stringify(json) === lastSaved) return;   // our own save, coming back
    lastSaved = JSON.stringify(json);
    if (lens) { base = json; state.scene = viewOf(json); } else state.scene = json;
    if (!stillThere(state.sel, state.scene)) state.sel = null;
    state.multi = state.multi.filter((m) => stillThere(m, state.scene));
    toLibrary();
    state.version++;
    say(`Reloaded: ${file} changed`);
  } else if (inFolder("scripts", file) || (/\.json$/.test(file) && state.config?.scenes.some((d) => file.startsWith(`${d}/`)))) {
    refreshScenes();
  } else if (!error && /\.json$/.test(file) && inFolder("materials", file)) {
    // a material changed elsewhere (a text editor): what's made of it follows
    const m = await api.readFile(file).catch(() => null);
    if (m?.id) { register({ materials: [m] }); state.version++; }
  }
}

// is what's picked still in the scene (after an undo, or a change on disk)?
function stillThere(sel, s) {
  docHooks(state.doc)?.fix?.(s);   // (a plugin's kind of file: what it had picked, still there?)
  if (!sel) return true;
  if (sel.kind === "item") return !!s.layout?.[sel.i];
  if (sel.kind === "part") return !!s.parts?.[sel.i];
  if (sel.kind === "local") return !!s.locals?.[sel.i];
  if (sel.kind === "wall") return !!s.walls?.[sel.i];
  if (sel.kind === "room") return !!s.rooms?.[sel.id];
  if (sel.kind === "roof") return !!s.roofs?.[sel.i];
  if (sel.kind === "slab") return !!s.slabs?.[sel.i];
  if (["column", "beam", "terrace", "pool", "bed"].includes(sel.kind)) return !!s[{ column: "columns", beam: "beams", terrace: "terraces", pool: "pools", bed: "beds" }[sel.kind]]?.[sel.i];
  if (sel.kind === "link") return (s.paths?.edges || []).some(([p, q]) => (p === sel.a && q === sel.b) || (p === sel.b && q === sel.a));
  const K = ownedKind(sel.kind);   // (a plugin's thing: core/plugins.js)
  if (K) { const x = s[K.field]?.[sel.i]; return !!x && (sel.k === undefined || !!x.points?.[sel.k]); }
  if (sel.kind === "camera") return !!camerasOf(s)[sel.i ?? 0];
  if (sel.kind === "light") return !!s.lights?.[sel.i];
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
  state.sel = sel; state.multi = []; state.placing = null; state.placeInto = null; state.linking = null;
};
// ── several picked at once (like Blender: the last one picked is the active one, its settings on the right) ──
/** What can be picked together: the scene's things. */
export const THINGS = ["item", "part", "local", "group"];
// (spots, places and walking points too: they move with the things, and Ctrl P puts them on the active one)
// (and a timeline's keys: picked together among themselves, never with things)
export const MULTI = [...THINGS, "spot", "place", "node", "tkey"];
const family = (s) => (s?.kind === "tkey" ? "keys" : "things");
const multiOk = (s) => !!s && MULTI.includes(s.kind) && s.k === undefined;   // (a place's one point: on its own)
export const sameSel = (a, b) => !!a && !!b && a.kind === b.kind && a.t === b.t && (a.i ?? a.name ?? a.id) === (b.i ?? b.name ?? b.id);   // (t: a key's track)
/** Everything picked: the active one first. */
export const picked = () => (state.sel ? [state.sel, ...state.multi] : [...state.multi]);
export const isPicked = (sel) => picked().some((p) => sameSel(p, sel));
/** Shift-click: in (and the active one) if it wasn't, out if it was the active one (the one before takes over). */
export function togglePick(sel) {
  if (!multiOk(sel) || !multiOk(state.sel) || family(sel) !== family(state.sel)) return select(sel);
  if (sameSel(sel, state.sel)) { const [next, ...rest] = state.multi; state.sel = next || null; state.multi = rest; return; }
  state.multi = [state.sel, ...state.multi.filter((m) => !sameSel(m, sel))];
  state.sel = sel;
}
/** Several at once (a box, A): add = to what's picked; the first is the active one (unless one's active already). */
export function pickMany(list, add = false) {
  list = list.filter(multiOk);
  const all = add ? [...picked().filter((p) => multiOk(p) && family(p) === family(list[0])), ...list] : list;
  const uniq = all.filter((s, k) => all.findIndex((t) => sameSel(s, t)) === k);
  if (state.mesh) state.mesh = null;
  state.sel = uniq[0] || null; state.multi = uniq.slice(1); state.placing = null; state.linking = null;
}
/** Out of what's picked (Ctrl + a box). */
export function unpick(list) {
  const rest = picked().filter((p) => !list.some((s) => sameSel(s, p)));
  state.sel = rest[0] || null; state.multi = rest.slice(1);
}
// ── hidden in the view (Blender's H): only here, never saved ──
const hideKey = (sel) => `${sel.kind}:${sel.i ?? sel.name}`;
export const isHidden = (sel) => state.hidden.includes(hideKey(sel));
export function toggleHidden(sel) {
  const k = hideKey(sel);
  state.hidden = state.hidden.includes(k) ? state.hidden.filter((h) => h !== k) : [...state.hidden, k];
  if (!isHidden(sel)) return;
  const rest = picked().filter((p) => !sameSel(p, sel));   // (hidden: not picked any more)
  if (rest.length !== picked().length) { state.sel = rest[0] || null; state.multi = rest.slice(1); }
}
/** H: what's picked, hidden (and let go of). */
export function hidePicked() {
  const list = picked().filter((s) => THINGS.includes(s.kind)).map(hideKey);
  if (!list.length) return;
  state.hidden = [...new Set([...state.hidden, ...list])];
  select(null);
}
/** Shift H: everything else hidden (all: the things in the view). */
export function hideOthers(all) {
  const keep = new Set(picked().map(hideKey));
  state.hidden = [...new Set([...state.hidden, ...all.map(hideKey).filter((k) => !keep.has(k))])];
}
/** Alt H: all shown again. */
export const showAll = () => { state.hidden = []; };
// ── :lock: locked (Blender's "disable selection"): only here, never saved ──
export const isLocked = (sel) => state.locked.includes(hideKey(sel));
export function toggleLocked(sel) {
  const k = hideKey(sel);
  state.locked = state.locked.includes(k) ? state.locked.filter((h) => h !== k) : [...state.locked, k];
}
// ── :lightbulb: a light on or off in the view (only here, never saved) ──
export const isLitOff = (key) => state.lit.off.includes(key);
/** Switch one light (its key) on or off; solo: only it on (again: all on). all: every light's key (for solo). */
export function toggleLit(key, solo = false, all = []) {
  const off = state.lit.off;
  if (!solo) { state.lit.off = off.includes(key) ? off.filter((k) => k !== key) : [...off, key]; return; }
  const only = !off.includes(key) && all.every((k) => k === key || off.includes(k));
  state.lit.off = only ? [] : all.filter((k) => k !== key);
}
/** A click on a row or in the view: Shift (or Ctrl) adds it, else it's the one picked. */
export const pickFrom = (e, sel) => (e?.shiftKey || e?.ctrlKey || e?.metaKey ? togglePick(sel) : select(sel));
export const status = say;
