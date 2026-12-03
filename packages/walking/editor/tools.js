// The walking network's tools in the view (paths mode): • walking points click by click, each linked to the one before;
// :link: linking the points clicked one after another; :compass: checking a walk (a point, then another: the way there
// and back) or the whole network. And the view's buttons for a new spot or place (they're put where it's clicked).
import * as A from "./actions.js";
import { ui } from "./ui.js";

const isPoint = (sel) => sel?.kind === "node" || (sel?.kind === "place" && sel.k === undefined);   // (a place can be a point of the network too)
const atOf = (ed, name) => { const d = ed.resolve(ed.scene), n = d.nodes[name] || (d.places[name] && [d.places[name].x, d.places[name].z]); return n ? [n[0], n[1]] : null; };
/** the point the next one is linked to: none once the line was ended (Esc drops the draft) */
export const chainFrom = (ed) => (ed.draft ? ui.draftNode : null);
const hint = () => import("./ToolHint.vue");

// :compass: the walk checked: its way drawn in the view (view.js), what it found said in the hint line
export function showWalk(ed) {
  const W = ui.walk;
  ui.networkResult = null;
  ui.walkResult = W.from && W.to ? A.checkWalk(W.from, W.to, W.by) : null;
  ed.redraw();
}
export function checkNetwork(ed) {
  const r = A.checkNetwork(ui.walk.by);
  ui.walk.from = ui.walk.to = null;
  ui.walkResult = null;
  ui.networkResult = r;
  ed.redraw();
}
export const startWalkCheck = (ed, all) => { ed.mode = "paths"; setTimeout(() => { ed.useTool("walkcheck"); if (all) setTimeout(() => checkNetwork(ed)); }); };

export const TOOLS = [
  { id: "node", label: "Walking points", icon: "dot", mode: "paths", hint, tip: "Walking points, click by click: each is linked to the one before (click one that's there to link to it; Esc ends a line)",
    click(ed, p) {
      const from = chainFrom(ed), there = A.nodeNear(p, 0.15), name = there || A.addNodeFrom(p, from);
      if (there && from && there !== from) A.linkNodes(from, there);
      ui.draftNode = name;
      ed.draft = atOf(ed, name) || p;
    } },
  { id: "walkcheck", label: "Check a walk", icon: "compass", mode: "paths", hint, tip: "Check a walk: click a walking point, then another: the way someone would go, there and back",
    click(ed, p) {
      const n = A.nodeAt(p), W = ui.walk;
      if (!n) return;
      if (!W.from || W.to) { W.from = n; W.to = null; } else W.to = n;
      showWalk(ed);
    },
    off(ed) { ui.walk.from = ui.walk.to = null; ui.walkResult = ui.networkResult = null; ed.redraw(); } },
  { id: "link", label: "Link", icon: "link", mode: "paths", hint, tip: "Link: click a walking point (or a place), then the next one… (Esc ends)",
    pick(ed, sel) {
      if (!isPoint(sel)) return;
      const from = chainFrom(ed);
      if (from && from !== sel.name) A.linkNodes(from, sel.name);
      ui.draftNode = sel.name;
      ed.draft = atOf(ed, sel.name);
    } },
  { id: "new-spot", label: "A spot", icon: "armchair", mode: "paths", tip: "A spot: where someone stays (click where; it comes from the nearest walking point)",
    run: (ed) => { const on = ed.placing === "spot"; ed.select(null); ed.placeFrom(on ? null : "spot"); }, on: (ed) => ed.placing === "spot" },
  { id: "new-place", label: "A place", icon: "map-pin", mode: "paths", tip: "A place: a named point the app puts things at (click where: on the floor or on something)",
    run: (ed) => { const on = ed.placing === "place"; ed.select(null); ed.placeFrom(on ? null : "place"); }, on: (ed) => ed.placing === "place" },
];
