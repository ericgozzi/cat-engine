// 🚧 Fences' frontend (docs/plugins.md, "The editor's side"): what the fences plugin puts in the editor. The fence tool in
// the Plan's tools (point by point; its hint picks the kind), its Shift A entry, its rows in the outliner, its part of the
// inspector when a fence is picked. Picking one, moving it, dragging its points and deleting it come with its engine
// part's items (fields.fences.items): the editor does those by itself.
import { KINDS, kindOf, drawing } from "./state.js";

const gates = (f) => (f.gates?.length ? ` · ${f.gates.length} gate${f.gates.length > 1 ? "s" : ""}` : "");

export default {
  id: "fences",
  contributes: {
    tool: [{
      id: "fence", label: "A railing, a fence, a hedge or a garden wall", icon: "construction", mode: "walls",
      tip: "A railing, a fence, a hedge or a garden wall: click point by point, Enter (or the last point again) to finish",
      hint: () => import("./FenceHint.vue"),
      done: (ed, points) => ed.add("fence", { kind: drawing.value, points }, `a ${KINDS[drawing.value].label.toLowerCase()}`),
    }],
    menu: [{ in: "add", mode: "walls", group: ":landmark: Architecture", label: "A railing, a fence, a hedge, a garden wall", icon: "construction", tip: "point by point", run: (ed) => ed.useTool("fence") }],
    outliner: [{
      id: "fences", section: "Railings & fences", icon: "fence", under: "plan",
      rows: (scene) => (scene.fences || []).map((f, i) => ({ icon: kindOf(f).icon, label: `${kindOf(f).label.toLowerCase()} ${i + 1}`, note: `${f.points?.length || 0} points${gates(f)}`, sel: { kind: "fence", i } })),
    }],
    inspector: [{ kinds: ["fence"], component: () => import("./FenceProps.vue") }],
  },
};
