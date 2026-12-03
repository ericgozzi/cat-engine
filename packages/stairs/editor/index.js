// 🪜 Stairs' frontend (the engine's docs/plugins.md, "The editor's side"): what the Stairs plugin puts in the editor. Their
// tool in the Plan's tools (one click: their foot; they go up the floor above), their Shift A entry, their rows in the
// outliner, their part of the inspector when they're picked (their plan and side, step by step, and everything they
// say). Picking them, moving and turning them (onto the floor's edge up there: items.snap), mirroring them, deleting
// them and moving them to another floor come with their engine part's items (fields.stairs.items): the editor does
// those by itself.
import { stairsRise, stairsSteps } from "../index.js";

/** New stairs at their foot, on the floor in view: up to the floor above if there's one (they follow it), 3 m long. */
function addStairs(ed, [at]) {
  const above = ed.floors.find((f) => f.y > ed.floor.y + 0.01 && ed.floors.length > 1);
  ed.add("stairs", { at, width: 0.9, length: 3, ...(above ? { to: above.id } : {}) }, "stairs");
}
const r2 = (x) => Math.round(x * 100) / 100;

export default {
  id: "stairs",
  contributes: {
    tool: [{
      id: "stairs", label: "Stairs", icon: "stairs", mode: "walls", once: true,
      tip: "Stairs: click where their foot is (they go up away from it: turn them with R)",
      done: addStairs,
    }],
    menu: [{ in: "add", mode: "walls", group: ":landmark: Architecture", label: "Stairs", icon: "stairs", tip: "click their foot", run: (ed) => ed.useTool("stairs") }],
    outliner: [{
      id: "stairs", section: "Stairs", icon: "stairs", under: "plan",
      rows: (scene) => (scene.stairs || []).map((st, i) => ({ icon: "stairs", label: `stairs ${i + 1}`, note: `${stairsSteps(scene, st)} steps · ${r2(stairsRise(scene, st))} m up`, sel: { kind: "stairs", i } })),
    }],
    inspector: [{ kinds: ["stairs"], component: () => import("./StairsProps.vue") }],
  },
};
