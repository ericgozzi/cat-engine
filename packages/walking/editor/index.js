// The walking network's part in the editor (docs/plugins.md): the Paths workspace (its mode: "paths") and its tools (•
// walking points, :compass: a walk checked, :link: links, a new spot or place); what it draws over the view, the handles
// and moves of its points, spots and places, the clicks the view waits for (a point to link to, where a new one goes);
// their inspectors; its outliner section; its words in Shift A and the search; the paths' map open big (the status
// slot: shows nothing else). Its actions are provided (walking) for the core's forwarders.
import * as A from "./actions.js";
import { draw, handle, moved } from "./view.js";
import { TOOLS, startWalkCheck } from "./tools.js";
import { groups, note, useApi } from "./outliner.js";

let ed;
const isPoint = (sel) => sel?.kind === "node" || (sel?.kind === "place" && sel.k === undefined);
const pointSel = (name) => (ed.resolve(ed.scene).placeNodes.includes(name) ? { kind: "place", name } : { kind: "node", name });
// Link: click one (a point's inspector): the point clicked next is linked to it
function pick(sel) {
  if (!ed.linking || !isPoint(sel)) return false;
  const from = ed.linking;
  ed.linking = null;
  if (from !== sel.name) A.linkNodes(from, sel.name);
  ed.select(pointSel(from));
  return true;
}
const put = (what) => (e) => { e.select(null); e.placeFrom(what); };

export default {
  id: "walking",
  setup: (api) => { ed = api; A.useEd(api); useApi(api); },
  provides: { walking: A },
  contributes: {
    workspace: [{ doc: "scene", id: "paths", label: "Paths", icon: "footprints", tip: "Where people walk and stay: the walking network, the spots, the places, the routes", set: { mode: "paths", look: false }, after: "ground" }],
    viewport: [{
      kinds: ["spot", "place", "node", "link"], draw, handle, moved, pick,
      remove: (s) => (s.kind === "link" ? A.unlinkNodes(s.a, s.b) : s.kind === "node" ? A.removeNode(s.name) : s.kind === "spot" ? A.removeSpot(s.name) : s.k !== undefined ? A.removePlacePoint(s.name, s.owner, s.k) : A.removePlace(s.name)),
      puts: { node: { floor: true, put: (at, into) => A.addNode([at.x, at.z, at.y], into) }, spot: { floor: true, put: (at, into) => A.addSpot([at.x, at.z, at.y], into) }, place: { put: (at) => A.addPlace(at) } },
      hint: () => import("./ViewHint.vue"), hinting: (e) => !!e.linking || ["node", "spot", "place"].includes(e.placing),
      shows: [{ key: "paths", icon: "footprints", label: "Paths" }, { key: "spots", icon: "armchair", label: "Spots" }, { key: "places", icon: "map-pin", label: "Places" }], showsAll: "paths",
    }],
    tool: TOOLS,
    inspector: [
      { kinds: ["node"], component: () => import("./NodeProps.vue") },
      { kinds: ["link"], component: () => import("./LinkProps.vue") },
      { kinds: ["spot", "place"], component: () => import("./SpotProps.vue") },
    ],
    outliner: [{ id: "paths", section: "Paths", icon: "footprints", under: "top", groups, note }],
    menu: [
      { in: "add", mode: "paths", group: ":footprints: Paths", icon: "dot", label: "A walking point", run: put("node") },
      { in: "add", mode: "paths", group: ":footprints: Paths", icon: "armchair", label: "A spot", tip: "where someone stays", run: put("spot") },
      { in: "add", mode: "paths", group: ":footprints: Paths", icon: "map-pin", label: "A place", tip: "a point the app uses", run: put("place") },
      { in: "add", mode: "paths", group: ":footprints: Paths", icon: "plus", label: "Walking points, click by click", run: (e) => { e.mode = "paths"; setTimeout(() => e.useTool("node")); } },
      { in: "search", group: ":clapperboard: Scene", icon: "footprints", label: "Paths mode: where they walk", when: (e) => e.doc === "scene" && e.mode !== "paths", run: (e) => { e.mode = "paths"; } },
      { in: "search", group: ":footprints: Paths", icon: "compass", label: "Check a walk (from a point to another, there and back)", when: (e) => e.doc === "scene", run: (e) => startWalkCheck(e) },
      { in: "search", group: ":footprints: Paths", icon: "stethoscope", label: "Check the whole network (points cut off, no way back)", when: (e) => e.doc === "scene", run: (e) => startWalkCheck(e, true) },
      ...[["paths", "footprints", "the paths"], ["spots", "armchair", "the spots"], ["places", "map-pin", "the places"]].map(([k, icon, what]) => (
        { in: "search", group: ":eye: View", icon, label: (e) => `${e.show[k] ? "Hide" : "Show"} ${what}`, when: (e) => e.doc === "scene", run: (e) => { e.show[k] = !e.show[k]; } })),
    ],
    status: [{ component: () => import("./MapHost.vue") }],
  },
};
