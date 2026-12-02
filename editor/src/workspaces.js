// Workspaces: the tabs under the top bar, one set per kind of file, each a way of working on it (Blender's Layout,
// Modeling…). A workspace is what it sets: the view's mode, what's under the view (the library or the timeline), Look.
// The one in use is the first whose settings are all as the editor is now, so a mode picked another way (the command
// search) moves the tab too. No state of its own: a tab keeps its mode, its panel and Look (store.js's PER_TAB).
import { reactive } from "vue";
import { state } from "./store.js";

export const WORKSPACES = reactive({   // (reactive: a plugin's workspaces join it: plugins.js)
  scene: [
    { id: "layout", label: "Layout", icon: "armchair", tip: "What's in the scene: place, move and change things (the library: the inspector's Library key)", set: { mode: "things", bottom: "library", look: false } },
    { id: "plan", label: "Plan", icon: "landmark", tip: "Its architecture: walls, rooms, doors, windows, floors, stairs, roofs, roads", set: { mode: "walls", look: false } },
    { id: "ground", label: "Ground", icon: "mountain", tip: "The ground: its shape or an outline you draw, its size, painted areas, hills and dips", set: { mode: "ground", look: false } },
    { id: "paths", label: "Paths", icon: "footprints", tip: "Where people walk and stay: the walking network, the spots, the places, the routes", set: { mode: "paths", look: false } },
    { id: "lights", label: "Lights", icon: "lightbulb", tip: "Only the lights: the sun, the sky, its own lights and the lamps; see it at night", set: { mode: "lights", look: false } },
    { id: "cameras", label: "Cameras", icon: "camera", tip: "Only the cameras: where each one stands, where it points, its type and zoom", set: { mode: "cameras", look: false } },
    { id: "animate", label: "Animate", icon: "film", tip: "The timeline under the view: keys, cameras' cuts, what moves when", set: { mode: "things", bottom: "timeline", look: false } },
    { id: "look", label: "Look", icon: "monitor", tip: "The scene as its page shows it: its sky, the light all round, fog and night (the inspector's Sun & sky key); no grid, paths or helpers", set: { mode: "things", look: true } },
  ],
  asset: [
    { id: "layout", label: "Layout", icon: "box", tip: "Its parts: shapes, groups, materials, with the library under the view", set: { mode: "things", bottom: "library" } },
    { id: "animate", label: "Animate", icon: "film", tip: "Its animations: the timeline under the view", set: { mode: "things", bottom: "timeline" } },
  ],
  material: [
    { id: "material", label: "Material", icon: "palette", tip: "Its colour, finish and pattern, on a ball, a cube, a pot, a board and a wall", set: { bottom: "library" } },
    { id: "nodes", label: "Nodes", icon: "workflow", tip: "Its graph: boxes joined left to right into its Output (noise, gradients, time, maths…), under its preview", set: { bottom: "nodes" } },
  ],
  character: [{ id: "character", label: "Character", icon: "cat", tip: "Their look: animal, clothes, colours; in a pose", set: {} }],
  move: [{ id: "move", label: "Animation", icon: "person", tip: "Its keys and curves", set: {} }],
  script: [{ id: "script", label: "Script", icon: "script", tip: "Its boxes and arrows, or its code", set: {} }],
});

/** The workspaces for the file in front. */
export const workspacesOf = (doc = state.doc) => (WORKSPACES[doc] || []).filter((w) => !w.off);   // (off: a plugin's, off in this project)
/** The one in use: the first whose settings all match the editor now. */
export function workspaceNow() {
  const list = workspacesOf();
  return list.find((w) => Object.entries(w.set).every(([k, v]) => state[k] === v)) || null;
}
/** A workspace used: its settings set (what's picked is let go if the mode doesn't show it: Viewport.vue does that). */
export function applyWorkspace(id, doc = state.doc) {
  const w = (WORKSPACES[doc] || []).find((x) => x.id === id);
  if (!w) return;
  for (const [k, v] of Object.entries(w.set)) state[k] = v;
}
/** The workspace a file opens in: an asset with an animation, Animate; else the first. */
export function defaultWorkspace(doc, json) {
  if (doc === "asset" && state.anim) return "animate";
  return WORKSPACES[doc]?.[0]?.id || null;
}
