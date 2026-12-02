// Scene stats: a plugin that's only a button (docs/plugins.md). By Rehearse, for a scene: what it holds, said in the
// status line. The smallest a plugin can be: copy this folder to start one.

const count = (x) => (Array.isArray(x) ? x.length : x && typeof x === "object" ? Object.keys(x).length : 0);
const LIST = [["walls", "wall"], ["rooms", "room"], ["layout", "thing", "things"], ["parts", "part"], ["locals", "person", "people"], ["lights", "light"], ["cameras", "camera"], ["fences", "fence"], ["roads", "road"]];

/** What a scene holds: "3 walls · 2 rooms · 14 things", the ones it has. */
export function stats(scene) {
  const said = LIST.map(([k, one, many]) => [count(scene?.[k]), one, many || `${one}s`]).filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return said.length ? said.join(" · ") : "nothing yet";
}

export default {
  id: "scene-stats",
  contributes: {
    menu: [{ in: "top-bar", docs: ["scene"], label: "Stats", icon: "chart-no-axes-column", tip: "What this scene holds, in the status line", run: (ed) => ed.status(`${ed.scene?.label || "This scene"}: ${stats(ed.scene)}`) }],
  },
};
