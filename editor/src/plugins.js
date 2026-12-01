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
});

export const reg = reactive({ plugins: [], entries: [], problems: [] });
const comps = new Map();
/** A contributed component, loaded when first shown. */
export const componentOf = (e) => {
  if (!comps.has(e)) comps.set(e, markRaw(defineAsyncComponent(e.component)));
  return comps.get(e);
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
/** The inspector's part for what's picked (a plugin's kinds), or null. */
export const inspectorFor = (kind) => (kind ? slotEntries("inspector", (e) => e.kinds?.includes(kind))[0] || null : null);

// every plugin package's frontend, found where it is (in order of their ids, so where things go doesn't depend on
// which loaded first)
const found = import.meta.glob("../../packages/*/editor/index.js", { eager: true });
for (const k of Object.keys(found).sort()) registerEditorPlugin(found[k].default);
if (import.meta.env.DEV) window.__plugins = { reg, registerEditorPlugin };   // (to check by hand)
