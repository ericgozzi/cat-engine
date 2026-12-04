// The plugins' frontends in the editor (docs/plugins.md, "The editor's side"): each plugin package with an
// editor/index.js ({ id, contributes: { slot: entries } }) is found by itself (packages/*/editor/index.js), checked
// (slots.js) and its entries kept here; the editor's frame shows them in their slots. Its components load only when
// their slot first shows (a project that never opens a panel never downloads it).
import { reactive, markRaw, defineAsyncComponent } from "vue";
import { state, change, batch, select, picked, status, open, docKinds, moveFile, deleteMove, setEditorOf, setLens, fileNow } from "./store.js";
import { createRenderer } from "@engine/core/renderer.js";
import { createMover } from "@engine/workshops/edit3d.js";
import { badgeText } from "@engine/core/badge.js";
import { view } from "./viewapi.js";
import { PANELS, showPanel } from "./panels.js";
import { WORKSPACES } from "./workspaces.js";
import { contributionProblems, entriesOf, placeAmong, isFor } from "./slots.js";
import * as A from "./actions.js";   // (only called, never at load: the plugins' api reaches the editor's edits through here)
import { levelsOf, resolveScene } from "@engine/scene/data.js";
import { setPluginsOn, service, loadPlugins } from "@engine/core/plugins.js";

/** What a plugin's frontend gets (@cat-engine/editor-api's useEditor(), a button's run(ed)): the only way in. */
export const editorApi = Object.freeze({
  get doc() { return state.doc; },
  get file() { return state.file; },
  get scene() { return state.scene; },
  /** the file as it is on disk (with a lens: underneath what's shown; none: ed.scene) */
  get file0() { return fileNow(); },
  change: (what, fn) => change(what, fn),
  /** the file shown another way, its edits written back by you (setups): { id, label, …info } as it's shown now, or
   *  null; set it to { id, label, info, get(file) → shown, put(shown, file) → file } (null: as it is). What's picked is
   *  let go; undo, redo and saving go by the file itself. Opening another file or tab puts it down. */
  get lens() { return state.lens; },
  set lens(l) { setLens(l); },
  /** a panel shown (in front where it is, else in its dock): a plugin's own by its id */
  showPanel: (id) => showPanel(id),
  /** several edits as one undo step: what (or a function giving it), fn() makes them */
  batch: (what, fn) => batch(what, fn),
  /** a scene file's resolved data (engine/scene/data.js resolveScene: spots, places, the network with every plugin's lines) */
  resolve: (json) => resolveScene(json),
  get picked() { return picked(); },
  /** what was picked last (the inspector's): { kind, … }, or null */
  get sel() { return state.sel; },
  /** what the view waits for: the next thing picked goes to the plugin's viewport pick (:link: a walking point's name), or null */
  get linking() { return state.linking; },
  set linking(name) { state.linking = name || null; },
  /** the next click in the view puts a new one of a kind there (its viewport entry's puts[what]), from something (into); null: none */
  placeFrom: (what, from = null) => { state.tool = null; state.placing = what ? `@${what}` : null; state.placeInto = what ? from : null; },
  /** the new kind being put now ("spot"…), what it comes from */
  get placing() { return state.placing?.startsWith("@") ? state.placing.slice(1) : null; },
  get placeInto() { return state.placeInto; },
  /** the view's mode (a workspace's: things, walls, a plugin's…) */
  get mode() { return state.mode; },
  set mode(m) { state.mode = m; },
  /** the tool in use (its id), or none */
  get tool() { return state.tool; },
  /** what's shown over the view ({ key: on }: a viewport entry's shows) */
  get show() { return state.show; },
  /** what the plugins draw over the view, drawn again (their own state changed) */
  redraw: () => view.vp?.redraw?.(),
  select: (s) => select(s),
  get playhead() { return state.tl.t; },
  set playhead(t) { state.playing = false; state.tl.t = Math.max(0, Number(t) || 0); },
  status: (text, ok = true) => status(text, ok),
  get view() { return view.vp || null; },
  open: (file) => open(file),
  /** a new thing of a kind the plugin owns (core/plugins.js: a field's items), on the floor in view → its index */
  add: (kind, item, what) => A.addOwned(kind, item, what),
  /** the file's floors: [{ id, label, ground }] (one: the ground floor) */
  get floors() { return levelsOf(state.scene || {}).map((l) => ({ id: l.id, label: l.label, y: l.y ?? 0, ground: (l.y ?? 0) === 0 })); },
  /** the floor in view (the one things drawn go on): { id, label, y } */
  get floor() { const v = A.floorView(), l = levelsOf(state.scene || {}).find((x) => x.id === v.level); return { id: v.level, label: l?.label || v.level, y: v.y }; },
  /** something onto another floor (where it is on the plan stays) */
  moveToFloor: (sel, id) => A.moveToFloor(sel, id),
  /** a tool of the view in use (a plugin's: its id), or none */
  useTool: (id) => { state.draft = null; state.tool = id || null; },
  /** what the tool in use has drawn so far: [[x, z]…] (point by point), or null */
  get draft() { return Array.isArray(state.draft) ? state.draft : null; },
  set draft(d) { state.draft = d || null; },
  /** the view running (people moving, things turning) or still */
  get playing() { return state.playing; },
  set playing(on) { state.playing = !!on; },
  /** the project's cast (engine.config.json): [{ id, label, look? }] */
  get cast() { return state.config?.cast || []; },
  /** the files of a content folder ("characters", "moves"…): [{ id, file }] */
  files: (kind) => ({ characters: state.characters, moves: state.moves, assets: state.assets, materials: state.materials }[kind] || []).map((f) => ({ id: f.id, file: f.file })),
  /** goes up at every change of the file (to read it again in a computed) */
  get version() { return state.version; },
  /** the open file's own settings: a top-level one (undefined: out), its badge */
  setProp: (key, value) => A.setSceneProp(key, value),
  setBadge: (badge) => A.setBadge(badge),
  /** a file of a content folder ("moves"…) by its id; one deleted (its kind: "move"…) */
  fileOf: (kind, id) => (kind === "moves" ? moveFile(id) : `${state.config?.content?.[kind]}/${id}.json`),
  deleteFile: (kind, id) => (kind === "move" ? deleteMove(id) : Promise.reject(new Error(`deleting a ${kind} isn't the api's yet`))),
  /** the engine's view tools, for a kind of file's own view (a renderer; the move-and-turn handles) */
  engine: Object.freeze({ createRenderer, createMover, badgeText }),
});

setEditorOf(() => editorApi);   // (the kinds of file's hooks get the api too)
export const reg = reactive({ plugins: [], entries: [], problems: [], on: null });   // (on: the ids in use; null: all)

// ── which plugins the project uses (engine.config.json "plugins"; Settings → Plugins) ──
/** Every plugin package there is (packages/<id>/package.json saying catEngine): { id, label, icon, about, needs, engine, editor }. */
export const CATALOG = Object.entries(import.meta.glob("../../packages/*/package.json", { eager: true, import: "default" }))
  .map(([path, pkg]) => ({ path, pkg })).filter((x) => x.pkg?.catEngine)
  .map(({ path, pkg }) => { const c = pkg.catEngine, id = path.split("/").at(-2); return { id, label: c.label || id, icon: c.icon || "puzzle", about: c.about || pkg.description || "", needs: Array.isArray(c.needs) ? c.needs : [], engine: !!c.engine, editor: !!c.editor }; })
  .sort((a, b) => a.label.localeCompare(b.label));
/** Is a plugin in use: chosen (or all are), and what it needs too (catEngine.needs)? */
export const isOn = (id, seen = new Set()) => {
  if (seen.has(id)) return false;
  seen.add(id);
  const p = CATALOG.find((x) => x.id === id);
  return (!reg.on || reg.on.includes(id)) && (p?.needs || []).every((n) => CATALOG.some((x) => x.id === n) && isOn(n, seen));
};
/** What a plugin needs, all the way down; and every plugin that needs it, all the way up. */
export function needsOf(id, out = new Set()) { for (const n of CATALOG.find((x) => x.id === id)?.needs || []) if (!out.has(n)) { out.add(n); needsOf(n, out); } return out; }
export function neededBy(id, out = new Set()) { for (const p of CATALOG) if (p.needs.includes(id) && !out.has(p.id)) { out.add(p.id); neededBy(p.id, out); } return out; }
/** Is there someone to draw people (the people service: the Characters plugin, on)? The core's people controls (the
 *  People in the outliner, a local in the library, people's tracks, the cat by an asset, Rehearse's examples) show only
 *  then; the people in a file stay there either way. */
export const hasPeople = () => (reg.on, !!service("people"));
/** Is the walking network there (the walking service: its plugin, on)? The core's controls for it (the Paths
 *  workspace and mode, spots and places in Shift A, the outliner's Paths, its view toggles) show only then; the
 *  spots, places and paths in a file stay there either way. */
/** A plugin's name, as its package says it ("Characters"). */
export const pluginLabel = (id) => CATALOG.find((p) => p.id === id)?.label || id;
/** The project's choice, in force: the engine's (what scenes build) and the editor's (what its slots show). */
export function applyPluginChoice(list) {
  reg.on = Array.isArray(list) ? [...list] : null;
  setPluginsOn(reg.on);
}
/** A plugin on or off for this project: saved in its engine.config.json, then the editor starts again with it (its tabs back). */
export async function setPluginOn(id, yes) {
  const all = CATALOG.map((p) => p.id), now = reg.on || all;
  // (on: what it needs comes on too; off: what needs it goes off too)
  const next = yes ? [...new Set([...now, id, ...needsOf(id)])] : now.filter((x) => x !== id && !neededBy(id).has(x));
  const list = all.every((x) => next.includes(x)) ? null : all.filter((x) => next.includes(x));   // (all of them: the setting goes, so a new plugin is on)
  const r = await fetch("/__plugins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plugins: list }) }).then((x) => x.json());
  if (r.error) { status(r.error, false); return false; }
  location.reload();
  return true;
}
const comps = new Map();
/** A contributed component (its component, or another of its loaders: a tool's hint), loaded when first shown. */
export const componentOf = (e, key = "component") => {
  const k = `${key}`, m = comps.get(e) || new Map();
  comps.set(e, m);
  if (!m.has(k)) m.set(k, markRaw(defineAsyncComponent(e[key])));
  return m.get(k);
};

const SERVICES = {};
/** What a plugin's frontend provides by name ("walking": its edits), when it's on; else null. */
export const editorService = (k) => (SERVICES[k] && isOn(SERVICES[k].plugin) ? SERVICES[k].v : null);
/** Registers a plugin's frontend: its entries go in their slots (its problems: said, and it's left out). */
export function registerEditorPlugin(p) {
  const problems = contributionProblems(p);
  if (reg.plugins.some((x) => x.id === p?.id)) problems.push(`there's a plugin "${p.id}" already`);
  if (problems.length) { reg.problems.push({ plugin: p?.id ?? "?", problems }); console.warn(`plugin ${p?.id}: ${problems.join("; ")}`); return false; }
  const entries = entriesOf(p);
  reg.plugins.push({ id: p.id, label: p.label || p.id });
  p.setup?.(editorApi);   // (its modules that aren't components get the editor's api: docs/plugins.md)
  for (const [k, v] of Object.entries(p.provides || {})) SERVICES[k] = { plugin: p.id, v };   // (what the editor asks it for by name)
  reg.entries.push(...entries.map((x) => markRaw(x)));
  // the panels and workspaces join the editor's own tables (they're looked up by id everywhere)
  for (const { slot, plugin, entry: e } of entries) {
    if (slot === "panel") PANELS[e.id] = { title: e.title, icon: e.icon, home: e.home || "right", for: (d) => isOn(plugin) && (!e.docs || e.docs.includes(d)), plugin, entry: e };
    if (slot === "doc") {   // (a kind of file: its folder, so a file there opens as it; its workspaces)
      docKinds.push({ id: e.id, folder: e.folder, plugin, entry: e });
      WORKSPACES[e.id] = (e.workspaces || [{ id: e.id, label: e.label, icon: e.icon }]).map((w) => ({ ...w, set: w.set || {}, plugin, get off() { return !isOn(plugin); } }));
    }
    if (slot === "workspace") WORKSPACES[e.doc] = placeAmong(WORKSPACES[e.doc] || [], [{ id: e.id, label: e.label, icon: e.icon, tip: e.tip || e.label, set: e.set || {}, after: e.after, before: e.before, plugin, get off() { return !isOn(plugin); } }]);
  }
  return true;
}

/** A slot's entries for the file in front: [{ slot, plugin, entry }]. */
export const slotEntries = (slot, filter = () => true) => reg.entries.filter((x) => x.slot === slot && isOn(x.plugin) && isFor(x.entry, state.doc, editorApi) && filter(x.entry));
/** A menu's buttons ("top-bar", "search"…). F3's search also has every other menu's buttons. */
export const menuEntries = (menu) => slotEntries("menu", (e) => menu === "search" || e.in === menu);
/** Runs a button: its run(ed); what goes wrong is said, not thrown. */
export async function runEntry(x) {
  try { await x.entry.run(editorApi); } catch (err) { status(`${x.plugin}: ${err.message}`, false); console.error(err); }
}
/** A plugin's kind of file by its id ("move"), in use, or null; known: on or off (a file of it with its plugin off). */
export const docEntry = (id) => reg.entries.find((x) => x.slot === "doc" && x.entry.id === id && isOn(x.plugin))?.entry || null;
export const docKnown = (id) => reg.entries.find((x) => x.slot === "doc" && x.entry.id === id) || null;
/** The plugins' kinds of file in use: [entry]. */
export const docEntries = () => reg.entries.filter((x) => x.slot === "doc" && isOn(x.plugin)).map((x) => x.entry);
/** The viewport entry that has a kind of picked thing (its kinds: ["spot", "node"…]), or null. */
export const viewEntryFor = (kind) => (kind ? slotEntries("viewport", (e) => e.kinds?.includes(kind))[0]?.entry || null : null);
/** A plugin's tool by its id (state.tool), or null. */
export const toolEntry = (id) => (id ? reg.entries.find((x) => x.slot === "tool" && x.entry.id === id && isOn(x.plugin))?.entry || null : null);
/** The inspector's part for what's picked (a plugin's kinds), or null. */
export const inspectorFor = (kind) => (kind ? slotEntries("inspector", (e) => e.kinds?.includes(kind))[0] || null : null);

// every plugin package's frontend, found where it is (in order of their ids, so where things go doesn't depend on
// which loaded first)
const found = import.meta.glob("../../packages/*/editor/index.js");
/** The plugins in use, loaded (their engine parts, their frontends), in order of their ids: an off one never loads. */
export async function loadPluginsInUse() {
  await loadPlugins();
  for (const k of Object.keys(found).sort()) {
    const id = k.split("/").at(-3);
    if (isOn(id) && !reg.plugins.some((p) => p.id === id)) registerEditorPlugin((await found[k]()).default);
  }
}
if (import.meta.env.DEV) window.__plugins = { reg, registerEditorPlugin };   // (to check by hand)
