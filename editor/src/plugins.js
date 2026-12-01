// The plugins' frontends in the editor (docs/plugins.md, "The editor's side"): each plugin package with an
// editor/index.js ({ id, contributes: { slot: entries } }) is found by itself (packages/*/editor/index.js), checked
// (slots.js) and its entries kept here; the editor's frame shows them in their slots. Its components load only when
// their slot first shows (a project that never opens a panel never downloads it).
import { reactive, markRaw, defineAsyncComponent } from "vue";
import { state, change, select, picked, status, open } from "./store.js";
import { view } from "./viewapi.js";
import { PANELS } from "./panels.js";
import { WORKSPACES } from "./workspaces.js";
import { contributionProblems, entriesOf, placeAmong, isFor } from "./slots.js";
import * as A from "./actions.js";   // (only called, never at load: the plugins' api reaches the editor's edits through here)
import { levelsOf } from "@engine/scene/data.js";

/** What a plugin's frontend gets (@cat-engine/editor-api's useEditor(), a button's run(ed)): the only way in. */
export const editorApi = Object.freeze({
  get doc() { return state.doc; },
  get file() { return state.file; },
  get scene() { return state.scene; },
  change: (what, fn) => change(what, fn),
  get picked() { return picked(); },
  select: (s) => select(s),
  get playhead() { return state.tl.t; },
  set playhead(t) { state.playing = false; state.tl.t = Math.max(0, Number(t) || 0); },
  status: (text, ok = true) => status(text, ok),
  get view() { return view.vp || null; },
  open: (file) => open(file),
  /** a new thing of a kind the plugin owns (core/plugins.js: a field's items), on the floor in view → its index */
  add: (kind, item, what) => A.addOwned(kind, item, what),
  /** the file's floors: [{ id, label, ground }] (one: the ground floor) */
  get floors() { return levelsOf(state.scene || {}).map((l) => ({ id: l.id, label: l.label, ground: !!l.ground })); },
  /** something onto another floor (where it is on the plan stays) */
  moveToFloor: (sel, id) => A.moveToFloor(sel, id),
  /** a tool of the view in use (a plugin's: its id), or none */
  useTool: (id) => { state.draft = null; state.tool = id || null; },
  /** what the tool in use has drawn so far: [[x, z]…] (point by point), or null */
  get draft() { return Array.isArray(state.draft) ? state.draft : null; },
});

export const reg = reactive({ plugins: [], entries: [], problems: [] });
const comps = new Map();
/** A contributed component (its component, or another of its loaders: a tool's hint), loaded when first shown. */
export const componentOf = (e, key = "component") => {
  const k = `${key}`, m = comps.get(e) || new Map();
  comps.set(e, m);
  if (!m.has(k)) m.set(k, markRaw(defineAsyncComponent(e[key])));
  return m.get(k);
};

/** Registers a plugin's frontend: its entries go in their slots (its problems: said, and it's left out). */
export function registerEditorPlugin(p) {
  const problems = contributionProblems(p);
  if (reg.plugins.some((x) => x.id === p?.id)) problems.push(`there's a plugin "${p.id}" already`);
  if (problems.length) { reg.problems.push({ plugin: p?.id ?? "?", problems }); console.warn(`plugin ${p?.id}: ${problems.join("; ")}`); return false; }
  const entries = entriesOf(p);
  reg.plugins.push({ id: p.id, label: p.label || p.id });
  reg.entries.push(...entries.map((x) => markRaw(x)));
  // the panels and workspaces join the editor's own tables (they're looked up by id everywhere)
  for (const { slot, plugin, entry: e } of entries) {
    if (slot === "panel") PANELS[e.id] = { title: e.title, icon: e.icon, home: e.home || "right", for: (d) => !e.docs || e.docs.includes(d), plugin, entry: e };
    if (slot === "workspace") WORKSPACES[e.doc] = placeAmong(WORKSPACES[e.doc] || [], [{ id: e.id, label: e.label, icon: e.icon, tip: e.tip || e.label, set: e.set || {}, after: e.after, before: e.before, plugin }]);
  }
  return true;
}

/** A slot's entries for the file in front: [{ slot, plugin, entry }]. */
export const slotEntries = (slot, filter = () => true) => reg.entries.filter((x) => x.slot === slot && isFor(x.entry, state.doc, editorApi) && filter(x.entry));
/** A menu's buttons ("top-bar", "search"…). F3's search also has every other menu's buttons. */
export const menuEntries = (menu) => slotEntries("menu", (e) => menu === "search" || e.in === menu);
/** Runs a button: its run(ed); what goes wrong is said, not thrown. */
export async function runEntry(x) {
  try { await x.entry.run(editorApi); } catch (err) { status(`${x.plugin}: ${err.message}`, false); console.error(err); }
}
/** A plugin's tool by its id (state.tool), or null. */
export const toolEntry = (id) => (id ? reg.entries.find((x) => x.slot === "tool" && x.entry.id === id)?.entry || null : null);
/** The inspector's part for what's picked (a plugin's kinds), or null. */
export const inspectorFor = (kind) => (kind ? slotEntries("inspector", (e) => e.kinds?.includes(kind))[0] || null : null);

// every plugin package's frontend, found where it is (in order of their ids, so where things go doesn't depend on
// which loaded first)
const found = import.meta.glob("../../packages/*/editor/index.js", { eager: true });
for (const k of Object.keys(found).sort()) registerEditorPlugin(found[k].default);
if (import.meta.env.DEV) window.__plugins = { reg, registerEditorPlugin };   // (to check by hand)
