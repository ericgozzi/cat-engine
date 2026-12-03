// 🛣 Roads' frontend (the engine's docs/plugins.md, "The editor's side"): what the roads plugin puts in the editor. The
// road tool in the Plan's tools (point by point; its hint picks the kind), its Shift A entry, its rows in the outliner,
// its part of the inspector when a road is picked, its section of the World page (roads between the scenes). Picking
// one, moving it, dragging its points (up and down too) and deleting it come with its engine part's items
// (fields.roads.items): the editor does those by itself.
import { KINDS, kindOf, drawing } from "./state.js";

export default {
  id: "roads",
  contributes: {
    tool: [{
      id: "road", label: "A road: a walkway, a path, a small road, a street", icon: "road", mode: "walls",
      tip: "A road (a walkway, a path, a small road, a street): click point by point, Enter (or the last point again) to finish",
      hint: () => import("./RoadHint.vue"),
      done: (ed, points) => ed.add("road", { kind: drawing.value, points }, `a ${KINDS[drawing.value].label.toLowerCase()}`),
    }],
    menu: [{ in: "add", mode: "walls", group: ":landmark: Architecture", label: "A road", icon: "road", tip: "point by point: a walkway, a path, a road, a street", run: (ed) => ed.useTool("road") }],
    outliner: [{
      id: "roads", section: "Roads", icon: "road", under: "plan",
      rows: (scene) => (scene.roads || []).map((r, i) => ({ icon: kindOf(r).icon, label: `road ${i + 1}`, note: `${kindOf(r).label.toLowerCase()} · ${r.points?.length || 0} points`, sel: { kind: "road", i } })),
    }],
    inspector: [{ kinds: ["road"], component: () => import("./RoadProps.vue") }],
    world: [{ field: "roads", title: "Roads", icon: "road", component: () => import("./RoadsBetween.vue") }],
  },
};
