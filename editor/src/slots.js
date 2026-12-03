// The editor's slots (docs/plugins.md, "The editor's side"): the named places in its frame a plugin's frontend fills, what
// an entry of each needs, and where entries go among the editor's own (after, before). Plain JS (no Vue): the editor's
// registry (plugins.js) keeps them, test/slots.test.mjs checks them.

/** The menus a button can go in. */
export const MENUS = ["top-bar", "add", "context", "search", "file", "view-header"];

const str = (v) => typeof v === "string" && v.length > 0;
const fn = (v) => typeof v === "function";
const id = (v) => typeof v === "string" && /^[a-z][a-z0-9-]*$/.test(v);
/** Each slot: what an entry must have (→ a problem, or null), and whether the editor shows it yet. */
export const SLOTS = {
  doc: { shown: true, need: (e) => (!id(e.id) ? "id" : !str(e.label) ? "label" : !str(e.icon) ? "icon" : !str(e.folder) ? "folder (its content folder: moves…)" : !fn(e.view) && !fn(e.asScene) ? "view: () => import(…), or asScene(json) (shown in the editor's 3D view)" : ["inspector", "outliner", "library"].find((k) => e[k] !== undefined && !fn(e[k])) ? "inspector, outliner, library: () => import(…)" : null) },
  workspace: { shown: true, need: (e) => (!str(e.doc) ? "doc (the kind of file: scene, asset…)" : !id(e.id) ? "id" : !str(e.label) ? "label" : !str(e.icon) ? "icon" : null) },
  panel: { shown: true, need: (e) => (!id(e.id) ? "id" : !str(e.title) ? "title" : !str(e.icon) ? "icon" : !fn(e.component) ? "component: () => import(…)" : e.home && !["left", "right", "bottom"].includes(e.home) ? "home: left, right or bottom" : null) },
  inspector: { shown: true, need: (e) => (!fn(e.component) ? "component: () => import(…)" : !(Array.isArray(e.kinds) && e.kinds.every(str)) && !(e.rail && id(e.rail.id) && str(e.rail.icon) && str(e.rail.title)) ? "kinds: [picked kinds], or rail: { id, icon, title }" : null) },
  outliner: { shown: true, need: (e) => (!id(e.id) ? "id" : !str(e.section) ? "section" : !str(e.icon) ? "icon" : (e.under === "top" ? !fn(e.groups) : !fn(e.rows)) ? (e.under === "top" ? "groups(scene) → [{ id, label, rows: [{ icon, label, note?, sel }], add? }]" : "rows(scene) → [{ icon, label, note?, sel }]") : null) },
  tool: { shown: true, need: (e) => (!id(e.id) ? "id" : !str(e.label) ? "label" : !str(e.icon) ? "icon" : !str(e.mode) ? "mode (the view's: walls, things, ground…)" : !fn(e.done) && !fn(e.click) && !fn(e.pick) && !fn(e.run) ? "done(editor, points), click(editor, point), pick(editor, sel) or run(editor)" : e.hint !== undefined && !fn(e.hint) ? "hint: () => import(…)" : null) },
  menu: { shown: true, need: (e) => (!MENUS.includes(e.in) ? `in: ${MENUS.join(", ")}` : !str(e.label) && !(e.in === "search" && fn(e.label)) ? "label (search: or label(editor))" : !str(e.icon) ? "icon" : !fn(e.run) ? "run(editor)" : null) },
  status: { shown: true, need: (e) => (!fn(e.component) ? "component: () => import(…)" : null) },
  world: { shown: true, need: (e) => (!str(e.field) ? "field (its engine part's field whose items say world: true)" : !str(e.title) ? "title" : !str(e.icon) ? "icon" : !fn(e.component) ? "component: () => import(…)" : null) },
  viewport: { shown: true, need: (e) => (!fn(e.draw) ? "draw(view)" : e.kinds !== undefined && !(Array.isArray(e.kinds) && e.kinds.every(str)) ? "kinds: [the picked kinds it has]" : e.handle !== undefined && !fn(e.handle) ? "handle(sel, view)" : e.moved !== undefined && !fn(e.moved) ? "moved(sel, where)" : e.remove !== undefined && !fn(e.remove) ? "remove(sel)" : e.pick !== undefined && !fn(e.pick) ? "pick(sel) → true: used" : e.hint !== undefined && !(fn(e.hint) && fn(e.hinting)) ? "hint: () => import(…), with hinting(editor)" : e.puts !== undefined && !Object.values(e.puts).every((p) => fn(p?.put)) ? "puts: { kind: { put(at, into), floor? } }" : e.shows !== undefined && !(Array.isArray(e.shows) && e.shows.every((o) => str(o.key) && str(o.icon) && str(o.label))) ? "shows: [{ key, icon, label }]" : null) },
  settings: { shown: false, need: (e) => (!str(e.title) ? "title" : !fn(e.component) ? "component: () => import(…)" : null) },
  help: { shown: false, need: (e) => (!id(e.id) ? "id" : !str(e.title) ? "title" : !fn(e.component) ? "component: () => import(…)" : null) },
};

/** Problems with a plugin's frontend ({ id, contributes }): ["panel[0]: needs title", …]. */
export function contributionProblems(p) {
  if (!p || !id(p.id)) return ["an id: lowercase letters, numbers and -"];
  const out = [];
  for (const [slot, v] of Object.entries(p.contributes || {})) {
    if (!SLOTS[slot]) { out.push(`${slot}: not a slot (${Object.keys(SLOTS).join(", ")})`); continue; }
    const list = Array.isArray(v) ? v : [v];
    list.forEach((e, k) => { const need = e && typeof e === "object" ? SLOTS[slot].need(e) : "an object"; if (need) out.push(`${slot}[${k}]: needs ${need}`); });
    if (["doc", "workspace", "panel", "tool"].includes(slot)) {
      const ids = list.map((e) => e?.id), twice = ids.find((x, k) => ids.indexOf(x) !== k);
      if (twice) out.push(`${slot}: "${twice}" twice`);
    }
  }
  return out;
}
/** A plugin's entries, slot by slot, each knowing its plugin: [{ slot, plugin, entry }]. */
export const entriesOf = (p) => Object.entries(p.contributes || {}).flatMap(([slot, v]) => (Array.isArray(v) ? v : [v]).map((entry) => ({ slot, plugin: p.id, entry })));

/**
 * Entries put among a list (the editor's own, with ids): each after the one its `after` names, or before its `before`'s,
 * else at the end; several after the same one stay in the order they came. → a new list.
 */
export function placeAmong(list, entries, idOf = (x) => x.id) {
  const out = [...list], lastAfter = new Map();
  for (const e of entries) {
    const at = e.after != null ? out.findIndex((x) => idOf(x) === (lastAfter.get(e.after) ?? e.after)) : -1;
    const before = e.after == null && e.before != null ? out.findIndex((x) => idOf(x) === e.before) : -1;
    if (at >= 0) { out.splice(at + 1, 0, e); lastAfter.set(e.after, idOf(e)); }
    else if (before >= 0) out.splice(before, 0, e);
    else out.push(e);
  }
  return out;
}
/** Is an entry for the file in front? (docs: ["scene"]; when(editor) → true; neither: always) */
export const isFor = (e, doc, editor) => (!e.docs || e.docs.includes(doc)) && (!e.when || !!e.when(editor));
