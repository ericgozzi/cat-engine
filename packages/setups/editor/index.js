// Setups' frontend (the engine's docs/plugins.md, "The editor's side"): the Setups panel (each setup: its eye, to see
// it; its key, to edit it; what it adds, changes, hides, and who's in it), a word in the status line while one is
// shown, and a key by Rehearse that brings the panel. A setup is shown through the editor's lens (ed.lens): the scene
// with the setups on (applySetups); what you do to it is written back (recordEdit): into the setup being edited, else
// into the scene (and a setup's own things into their setup).
import { applySetups, recordEdit, labelOf, placeIn } from "../index.js";

let ed = null;
/** The setups shown now: { on: [names], editing: name | null } (none: as the file is). */
export function shown() {
  const l = ed?.lens;
  return l?.id === "setups" ? { on: [...(l.on || [])], editing: l.editing || null } : { on: [], editing: null };
}
// where the places are with the setups' changes (what a setup adds at a place goes there)
function placeOfFor(file, on) {
  let places = {};
  try { places = ed.resolve(applySetups(file, on, { adds: false })).places || {}; } catch {}
  return (name, point) => placeIn(places, name, point);
}
/** Shows the scene with these setups on (in order: the later wins), one of them being edited (or none): ed.lens. */
export function showSetups(on, editing = null) {
  const list = [...new Set(on)];
  if (editing && !list.includes(editing)) list.push(editing);
  if (!list.length) { ed.lens = null; return; }
  const file = ed.file0, names = list.map((n) => labelOf(file, n));
  ed.lens = {
    id: "setups",
    label: editing ? `Editing ${labelOf(file, editing)}` : `Showing ${names.join(" + ")}`,
    info: { on: list, editing },
    get: (f) => applySetups(f, list, { mark: true, placeOf: placeOfFor(f, list) }),
    put: (s, f) => recordEdit(s, f, { on: list, editing, placeOf: placeOfFor(f, list) }),
  };
}
export const toggleShown = (name) => { const { on, editing } = shown(); showSetups(on.includes(name) ? on.filter((n) => n !== name) : [...on, name], editing === name ? null : editing); };
export const toggleEditing = (name) => { const { on, editing } = shown(); showSetups(editing === name ? on : [...on.filter((n) => n !== name), name], editing === name ? null : name); };

export default {
  id: "setups",
  setup: (api) => { ed = api; },
  contributes: {
    panel: [{ id: "setups", title: "Setups", icon: "layers", home: "right", docs: ["scene"], component: () => import("./SetupsPanel.vue") }],
    menu: [
      { in: "top-bar", docs: ["scene"], label: "Setups", icon: "layers", tip: "The scene's setups: Christmas, yoga, a party… (see one, edit one)", run: (e) => e.showPanel("setups") },
      { in: "search", docs: ["scene"], label: "Show the scene as it is (no setup)", icon: "eye-off", when: (e) => e.lens?.id === "setups", run: () => showSetups([]) },
    ],
    status: [{ docs: ["scene"], component: () => import("./SetupsStatus.vue") }],
  },
};
