// What the editor can do, as lists: Shift A's (what can be added here, at the 3D cursor) and F3's (everything, found
// by typing: the views, editing, the modes, adding, opening a file). Also copying and deleting all that's picked
// (several: one step).
import { floorsOf, addFloor } from "./actions.js";
import * as A from "./actions.js";
import { nextTick } from "vue";
import { state, undo, redo, select, picked, pickMany, batch, open, hidePicked, hideOthers, showAll, status, tlOf } from "./store.js";
import { view } from "./viewapi.js";
import { menuEntries, runEntry, docEntry, hasPeople } from "./plugins.js";
import { ownedKinds } from "@engine/core/plugins.js";
import { LIBRARY } from "@engine/index.js";
import { badgeOf } from "@engine/core/badge.js";
import { KIND_ICON } from "./icons.js";
import { CAM_SHAPES } from "./camshapes.js";
import { MATERIALS } from "@engine/registry.js";
import { removeItem, copyItem, removePart, copyPart, removeLocal, copyLocal, removeWall, removeRoom, removeGroup, copyGroup, removeStep, removeNode, removePlacePoint, removeSpot, removePlace,
  removeClip, removeTlKey, removeTrack, removeMarker, removeRoof, removeStairs, removeSlab, removeRoad, removeOwned, removeLight, copyLight, addCamera, copyCamera, removeCamera, cameraFromView, addLight, keyCamera, mirrorPart, editMesh, addAt, NEW_SHAPES, NEW_MESHES, sharedMeshes, targetName, keyThing,
  parentPicked, unparentPicked, isMark } from "./actions.js";

export const COPY = { item: copyItem, part: copyPart, local: copyLocal, group: copyGroup, light: copyLight, camera: (_, s) => copyCamera(s.i ?? 0) };
export const REMOVE = { item: removeItem, part: removePart, local: removeLocal, wall: removeWall, room: removeRoom, group: removeGroup, route: (_, s) => removeStep(s.key, s.j), node: removeNode,
  place: (_, s) => (s.k !== undefined ? removePlacePoint(s.name, s.owner, s.k) : removePlace(s.name)), spot: removeSpot,
  clip: (_, s) => removeClip(s.t, s.i), tkey: (_, s) => removeTlKey(s.t, s.i), marker: (_, s) => removeMarker(s.i), track: (_, s) => removeTrack(s.t), roof: removeRoof, stairs: removeStairs, slab: removeSlab, road: removeRoad, link: (_, s) => A.unlinkNodes(s.a, s.b),
  column: (_, s) => A.removeArch("column", s.i), beam: (_, s) => A.removeArch("beam", s.i), terrace: (_, s) => A.removeArch("terrace", s.i), pool: (_, s) => A.removeArch("pool", s.i), bed: (_, s) => A.removeArch("bed", s.i), light: removeLight, camera: (_, s) => removeCamera(s.i ?? 0) };
// (what plugins put in scenes: deleted by what their kind says: core/plugins.js)
for (const K of ownedKinds()) REMOVE[K.kind] ??= (_, s) => removeOwned(s);
const key = (sel) => sel.i ?? sel.id ?? sel.name;

/** All that's picked, copied (several: one step); the copies are picked. */
export function copyPicked() {
  const list = picked().filter((s) => COPY[s.kind]);
  if (list.length < 2) return list.length && COPY[list[0].kind](key(list[0]));
  const made = [];
  batch(() => (made.length === 1 ? "copied 1 thing" : `copied ${made.length} things`), () => {
    for (const s of list) { const was = state.sel; COPY[s.kind](key(s)); if (state.sel !== was) made.push(state.sel); }
  });
  pickMany(made);
}
/** …and the copies follow the mouse (G). */
export function copyAndMove() {
  copyPicked();
  nextTick(() => view.vp?.transform("g"));   // (the copies, built)
}
// (deleted from the end, so the numbers before still hold)
const ORDER = { item: 0, local: 1, part: 2, group: 3, spot: 4, place: 4, node: 4, tkey: 5 };   // (keys: the last index first, so the others keep theirs)
export function removePicked() {
  const list = picked().filter((s) => REMOVE[s.kind]);
  if (list.length < 2) return list.length && REMOVE[list[0].kind](key(list[0]), list[0]);
  list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || (b.i ?? 0) - (a.i ?? 0));
  batch(`deleted ${list.length} things`, () => { for (const s of list) REMOVE[s.kind](key(s), s); });
}

// ── I: keys at the playhead for what's picked, as it is now (where, its turn; its tilt and size too if they aren't plain) ──
/** A named thing's settings now (the view's), for its keys: those its timeline has tracks of, and the usual ones. */
export function keyValues(target) {
  const read = (p) => view.vp?.readProp(target, p) ?? 0;
  if (view.vp?.isLight(target)) return { x: read("x"), y: read("y"), z: read("z"), power: read("power") };
  const has = new Set((tlOf()?.tracks || []).filter((tr) => tr.target === target).map((tr) => tr.prop));
  const out = {};
  for (const p of ["x", "y", "z", "turnY"]) out[p] = read(p);
  for (const p of ["turnX", "turnZ"]) if (has.has(p) || read(p) !== 0) out[p] = read(p);
  if (has.has("scale") || read("scale") !== 1) out.scale = read("scale");
  for (const p of has) if (!(p in out) && p !== "show") out[p] = read(p);
  return out;
}
export function keyPicked() {
  if (state.sel?.kind === "camera") { const c = view.vp?.cameraNow(state.sel.i ?? 0); return keyCamera(c?.name, c, state.tl.t); }
  const names = [...new Set(picked().map((s) => targetName(s)))];
  if (!names.length || names.includes(null)) return status(names.length ? "Only named things can have keys: give it a name first (Name, on the right)" : "Pick something to key first", false);
  const at = state.tl.t;
  if (names.length === 1) return keyThing(names[0], keyValues(names[0]), at);
  batch(`keyed ${names.length} things at ${at} s`, () => { for (const n of names) keyThing(n, keyValues(n), at); });
}

// ── Shift A: what can be added here, at the 3D cursor ──
const GROUPS = { nature: ":tree: Nature", furniture: ":armchair: Furniture", home: ":house: Home", lights: ":lightbulb: Lights", people: ":smile: People", made: ":puzzle: Made" };
const tool = (t) => () => { select(null); state.placing = null; state.draft = null; state.tool = t; };
/** [{ group, icon | badge, label, hint, run }]: what this file and mode can have added (the plugins' too: menu "add", in
 *  the mode they say). */
export function addItems() {
  const own = ownAddItems();
  if (!state.scene) return own;
  const plug = menuEntries("add").filter((x) => !x.entry.mode || x.entry.mode === state.mode).map((x) => ({ group: x.entry.group || `:puzzle: ${x.plugin}`, icon: x.entry.icon, label: x.entry.label, hint: x.entry.tip || "", run: () => runEntry(x) }));
  return [...own, ...plug];
}
function ownAddItems() {
  const s = state.scene, doc = state.doc;
  if (!s || (doc !== "scene" && doc !== "asset")) return [];
  // (a new part goes in the group that's picked)
  const into = state.sel?.kind === "group" ? state.sel.name : null;
  const add = (what, from = null) => () => addAt(what, view.vp?.cursor || { x: 0, y: 0, z: 0 }, from);
  if (doc === "scene" && state.mode === "walls") return [
    { group: ":landmark: Architecture", icon: "brick-wall", label: "Walls", hint: "click by click", run: tool("wall") },
    { group: ":landmark: Architecture", icon: "square", label: "A room", hint: "two corners", run: tool("room") },
    { group: ":landmark: Architecture", icon: "pentagon", label: "A room of any shape", hint: "corner by corner", run: tool("roomPoly") },
    { group: ":landmark: Architecture", icon: "paint-bucket", label: "A room from the walls", hint: "click inside them", run: tool("roomFill") },
    { group: ":landmark: Architecture", icon: "door-open", label: "A door", hint: "click on a wall", run: tool("door") },
    { group: ":landmark: Architecture", icon: "app-window", label: "A window", hint: "click on a wall", run: tool("window") },
    { group: ":landmark: Architecture", icon: "frame", label: "An arch", hint: "click on a wall", run: tool("arch") },
    { group: ":landmark: Architecture", icon: "house", label: "A roof", hint: "two corners", run: tool("roof") },
    { group: ":landmark: Architecture", icon: "tent", label: "A roof of any shape", hint: "corner by corner", run: tool("roofPoly") },
    { group: ":landmark: Architecture", icon: "house", label: "A roof over the top floor", hint: "it follows the outside walls", run: () => A.addAutoRoof() },
    { group: ":landmark: Architecture", icon: "stairs", label: "Stairs", hint: "click their foot", run: tool("stairs") },
    { group: ":landmark: Architecture", icon: "square-dashed", label: "A floor (no room)", hint: "a landing, a terrace: two corners", run: tool("slab") },
    { group: ":landmark: Architecture", icon: "landmark", label: "A column", hint: "click where it stands", run: tool("column") },
    { group: ":landmark: Architecture", icon: "minus", label: "A beam", hint: "two clicks", run: tool("beam") },
    { group: ":landmark: Architecture", icon: "rectangle", label: "A terrace", hint: "corner by corner", run: tool("terrace") },
    { group: ":landmark: Architecture", icon: "pool", label: "A pool", hint: "corner by corner", run: tool("pool") },
    { group: ":landmark: Architecture", icon: "flower", label: "A garden bed", hint: "corner by corner", run: tool("bed") },
    { group: ":landmark: Architecture", icon: "ruler", label: "The tape measure", hint: "two clicks: it stays on the plan", run: tool("measure") },
    { group: ":landmark: Architecture", icon: "move-horizontal", label: "Mirror it all, left–right", hint: "walls, rooms, things, paths", run: () => A.mirrorScene("x") },
    { group: ":landmark: Architecture", icon: "move-vertical", label: "Mirror it all, front–back", hint: "walls, rooms, things, paths", run: () => A.mirrorScene("z") },
    { group: ":landmark: Architecture", icon: "road", label: "A road", hint: "point by point: a walkway, a path, a road, a street", run: tool("road") },
  ];
  if (doc === "scene" && state.mode === "paths") return [
    { group: ":footprints: Paths", icon: "dot", label: "A walking point", run: add("@node") },
    { group: ":footprints: Paths", icon: "armchair", label: "A spot", hint: "where someone stays", run: add("@spot") },
    { group: ":footprints: Paths", icon: "map-pin", label: "A place", hint: "a point the app uses", run: add("@place") },
    { group: ":footprints: Paths", icon: "plus", label: "Walking points, click by click", run: tool("node") },
  ];
  const shapes = [
    ...NEW_SHAPES.map((x) => ({ group: `:puzzle: Shapes${into ? ` :arrow-right: ${into}` : ""}`, badge: badgeOf(x), label: x.label, run: add(`@shape:${x.id}`, into) })),
    ...[...NEW_MESHES, ...sharedMeshes()].map((x) => ({ group: `:shapes: Meshes${into ? ` :arrow-right: ${into}` : ""}`, badge: badgeOf(x), label: x.label, hint: x.hint, run: add(`@shape:${x.id}`, into) })),
  ];
  if (doc === "asset") return shapes;
  const c = () => view.vp?.cursor || { x: 0, y: 0, z: 0 };
  return [
    { group: ":clapperboard: Stage", icon: "camera", label: "A camera", hint: "where the view is", run: () => addCamera(view.vp?.cameraPose()) },
    { group: ":clapperboard: Stage", icon: "lightbulb", label: "A light", hint: "a bulb, 2 m over the cursor", run: () => { const p = c(); addLight("point", [p.x, p.y + 2, p.z]); } },
    { group: ":clapperboard: Stage", icon: "spotlight", label: "A spot light", hint: "shining down on the cursor", run: () => { const p = c(); addLight("spot", [p.x + 1, p.y + 3, p.z + 1], [p.x, p.y, p.z]); } },
    { group: ":clapperboard: Stage", icon: "rectangle-horizontal", label: "A panel light", hint: "soft, on the ceiling over the cursor (a window, a screen)", run: () => { const p = c(); addLight("area", [p.x, p.y + 2.4, p.z], [p.x, p.y, p.z]); } },
    { group: ":clapperboard: Stage", icon: "box", label: "Bounce light", hint: "a room's light bouncing round, baked round the cursor", run: () => { const p = c(); addLight("probe", [p.x, p.y + 1.3, p.z]); } },
    ...(hasPeople() ? [{ group: ":smile: Someone", icon: "person", label: "A local", hint: "someone who lives there", run: add("@local") }] : []),
    ...shapes,
    ...LIBRARY.filter((a) => !a.wear).map((a) => ({ group: GROUPS[a.group || "made"] || ":puzzle: Made", badge: badgeOf(a) || { icon: "box" }, label: a.label, run: add(a.id) })),
  ];
}

// ── F3: everything ──
const vp = () => view.vp;
const has = () => !!state.sel && state.sel.kind !== "scene";
/** [{ group, icon | badge, label, keys, run }] that can be done now. */
export function allCommands() {
  const scene = state.doc === "scene", spatial = !docEntry(state.doc)?.view;   // (a plugin's kind of file with a view of its own: not the 3D view's)
  const list = [
    [":eye: View", "arrow-up", "Look from the top", "Numpad 7", () => vp()?.view("top"), spatial],
    [":eye: View", "circle-dot", "Look from the front", "Numpad 1", () => vp()?.view("front"), spatial],
    [":eye: View", "arrow-right", "Look from the right", "Numpad 3", () => vp()?.view("right"), spatial],
    [":eye: View", "circle-dot", "Look from the back", "Ctrl Numpad 1", () => vp()?.view("back"), spatial],
    [":eye: View", "arrow-left", "Look from the left", "Ctrl Numpad 3", () => vp()?.view("left"), spatial],
    [":eye: View", "arrow-down", "Look from below", "Ctrl Numpad 7", () => vp()?.view("bottom"), spatial],
    [":eye: View", "box", "Flat or in perspective", "Numpad 5", () => vp()?.toggleOrtho(), spatial],
    [":eye: View", "focus", "Frame what's picked", "F · Numpad .", () => vp()?.frame(), spatial],
    [":eye: View", "focus", "Frame all of it", "Home", () => vp()?.frameAll(), spatial],
    [":eye: View", "target", "Cursor back to the middle", "Shift C", () => vp()?.cursorHome(), spatial],
    [":eye: View", "target", "Cursor to what's picked", "", () => vp()?.cursorToPicked(), spatial && has()],
    [":eye: View", "eye-off", "Hide what's picked", "H", hidePicked, spatial && has()],
    [":eye: View", "eye-off", "Hide everything else", "Shift H", () => hideOthers(vp()?.everything() || []), spatial && has()],
    [":eye: View", "eye", "Show everything hidden", "Alt H", showAll, state.hidden.length],
    [":eye: View", "camera", state.tl.cam ? "Stop looking through the camera" : "Look through the camera", "0", () => { state.tl.cam = !state.tl.cam; }, state.doc === "scene" && vp()?.cameraNow()],
    ...CAM_SHAPES.map((s) => [":eye: View", s.icon, `Cameras seen on: ${s.label}`, "", () => { state.camShape = s.id; }, state.doc === "scene" && state.camShape !== s.id]),
    [":eye: View", "camera", state.sel?.kind === "camera" ? "This camera, from the view" : "A camera, from the view", "Ctrl Alt 0", () => cameraFromView(vp()?.cameraPose()), state.doc === "scene"],
    [":magnet: Snap", "magnet", `Snapping ${state.snap.on ? "off" : "on"}`, "Shift Tab", () => { state.snap.on = !state.snap.on; }, spatial],
    [":magnet: Snap", "ellipsis", "Snap by steps (5 cm, 15°)", "", () => { state.snap = { on: true, to: "increment" }; }, spatial],
    [":magnet: Snap", "grid-3x3", "Snap onto the grid", "", () => { state.snap = { on: true, to: "grid" }; }, spatial],
    [":magnet: Snap", "align-end-horizontal", "Snap onto surfaces (set it down on a table)", "", () => { state.snap = { on: true, to: "surface" }; }, spatial],
    [":magnet: Snap", "triangle-right", "Snap onto corners", "", () => { state.snap = { on: true, to: "corner" }; }, spatial],
    [":eye: View", "grid-3x3", `${state.show.grid ? "Hide" : "Show"} the grid`, "", () => { state.show.grid = !state.show.grid; }, spatial],
    [":eye: View", "footprints", `${state.show.paths ? "Hide" : "Show"} the paths`, "", () => { state.show.paths = !state.show.paths; }, scene],
    [":eye: View", "armchair", `${state.show.spots ? "Hide" : "Show"} the spots`, "", () => { state.show.spots = !state.show.spots; }, scene],
    [":eye: View", "map-pin", `${state.show.places ? "Hide" : "Show"} the places`, "", () => { state.show.places = !state.show.places; }, scene],
    [":pencil: Edit", "undo", "Undo", "Ctrl Z", undo, state.undo.length],
    [":pencil: Edit", "redo", "Redo", "Ctrl Y", redo, state.redo.length],
    [":pencil: Edit", "group", "Pick everything", "A", () => pickMany(vp()?.everything() || []), spatial && state.mode === "things"],
    [":pencil: Edit", "square", "Pick nothing", "Alt A · Esc", () => select(null), has()],
    [":pencil: Edit", "move", "Move it", "G", () => vp()?.transform("g"), spatial && has()],
    [":pencil: Edit", "rotate-cw", "Turn it", "R", () => vp()?.transform("r"), spatial && has()],
    [":pencil: Edit", "scaling", "Size it", "S", () => vp()?.transform("s"), spatial && has()],
    [":pencil: Edit", "copy", "Copy it", "Ctrl D", copyPicked, COPY[state.sel?.kind]],
    [":pencil: Edit", "copy", "Copy it and move the copy", "Shift D", copyAndMove, spatial && COPY[state.sel?.kind]],
    [":pencil: Edit", "trash", "Delete it", "Del", removePicked, REMOVE[state.sel?.kind]],
    [":pencil: Edit", "link", state.sel?.kind === "group" ? `Put the others in ${state.sel.name}` : "Put the others on it (the one picked last)", "Ctrl P", () => parentPicked(state.multi, state.sel),
      state.multi.length && (state.sel?.kind === "item" || state.sel?.kind === "group")],
    [":pencil: Edit", "unlink", "Take it off what it's on", "Alt P", () => unparentPicked(picked()),
      picked().some((p) => isMark(p) || (p.kind === "part" && state.scene?.parts?.[p.i]?.in) || (p.kind === "group" && state.scene?.groups?.[p.name]?.in))],
    [":pencil: Edit", "flip-horizontal-2", "Mirror it", "M", () => mirrorPart(state.sel.i), state.doc === "asset" && state.sel?.kind === "part"],
    [":pencil: Edit", "pencil", "Edit its shape", "Tab", () => editMesh(true), state.sel?.kind === "part" && state.scene?.parts?.[state.sel.i]?.shape === "mesh"],
    [":clapperboard: Scene", "diamond", "Key it here (where it is now, at the playhead)", "I", keyPicked, spatial && has() && tlOf()],
    [":clapperboard: Scene", "circle-dot", `Auto key ${state.tl.auto ? "off" : "on"}: moving a named thing keys it`, "", () => { state.tl.auto = !state.tl.auto; }, spatial && tlOf()],
    [":clapperboard: Scene", "play", state.playing ? "Stop" : "Play", "Space", () => { state.playing = !state.playing; }, spatial],
    [":clapperboard: Scene", "armchair", "Things mode", "", () => { state.mode = "things"; }, scene && state.mode !== "things"],
    [":clapperboard: Scene", "landmark", "Architecture: walls, rooms, floors, stairs, roofs, roads", "", () => { state.mode = "walls"; }, scene && state.mode !== "walls"],
    [":clapperboard: Scene", "footprints", "Paths mode: where they walk", "", () => { state.mode = "paths"; }, scene && state.mode !== "paths"],
    [":clapperboard: Scene", "earth", "Ground mode", "", () => { state.mode = "ground"; }, scene && state.mode !== "ground"],
    [":clapperboard: Scene", "camera", "Cameras mode", "", () => { state.mode = "cameras"; }, scene && state.mode !== "cameras"],
    [":clapperboard: Scene", "lightbulb", "Lights mode", "", () => { state.mode = "lights"; }, scene && state.mode !== "lights"],
    ...(scene ? floorsOf().map((f) => [":building: Floors", f.ground ? "house" : f.y > 0 ? "arrow-up" : "arrow-down", `Work on: ${f.label}`, `${f.y} m`, () => { state.level = f.ground ? null : f.id; }, true]) : []),
    [":building: Floors", "plus", "A floor above", "", () => addFloor("above"), scene],
    [":building: Floors", "plus", "A floor below", "", () => addFloor("below"), scene],
    [":brick-wall: Walls", "arrow-up", "Walls up (all full height)", "", () => { state.walls = "up"; }, scene && state.walls !== "up"],
    [":brick-wall: Walls", "square-dashed", "Walls: cutaway (each as it says)", "", () => { state.walls = "cutaway"; }, scene && state.walls !== "cutaway"],
    [":brick-wall: Walls", "scissors", "Walls down (all cut, a plan)", "", () => { state.walls = "down"; }, scene && state.walls !== "down"],
    [":footprints: Paths", "compass", "Check a walk (from a point to another, there and back)", "", () => view.walkCheck?.(), scene],
    [":footprints: Paths", "stethoscope", "Check the whole network (points cut off, no way back)", "", () => view.checkNetwork?.(), scene],
    ...[["furniture", "armchair", "the furniture"], ["walls", "brick-wall", "the walls"], ["roofs", "house", "the roofs"], ["outdoor", "tree", "outdoors"], ["dims", "ruler", "the measurements"]]
      .map(([k, ic, what]) => [":eye: View", ic, `${state.show[k] !== false ? "Hide" : "Show"} ${what}`, "", () => { state.show[k] = state.show[k] === false; }, scene]),
    [":clapperboard: Scene", "library", "Show the library", "", () => { state.bottom = "library"; }, (scene || state.doc === "asset") && state.bottom !== "library"],
    [":clapperboard: Scene", "film", state.doc === "asset" ? "Show its animation" : "Show the timeline", "", () => { state.bottom = "timeline"; }, (scene || state.doc === "asset") && state.bottom !== "timeline"],
  ].filter((c) => c[5]).map(([group, icon, label, keys, run]) => ({ group, icon, label, keys, run }));
  const adds = addItems().map((a) => ({ ...a, group: ":plus: Add", label: `Add: ${a.label}`, keys: a.group.replace(/^\S+ /, "") }));
  const opens = [
    ...state.scenes.map((s) => ({ badge: badgeOf(s) || { icon: KIND_ICON.scene }, label: s.label, file: s.file, keys: "scene" })),
    ...state.assets.filter((a) => a.data).map((a) => ({ badge: badgeOf(a.data) || { icon: KIND_ICON.asset }, label: a.data.label || a.id, file: a.file, keys: "asset" })),
    ...state.materials.map((m) => ({ badge: badgeOf(MATERIALS[m.id]) || { icon: KIND_ICON.material }, label: m.id, file: m.file, keys: "material" })),
    ...state.characters.map((c) => ({ badge: { icon: KIND_ICON.character }, label: c.id, file: c.file, keys: "character" })),
  ].filter((o) => o.file !== state.file).map((o) => ({ group: ":folder-open: Open", badge: o.badge, label: `Open: ${o.label}`, keys: o.keys, run: () => open(o.file) }));
  // (every plugin's buttons, whatever menu they're in: docs/plugins.md; the add menu's come with the adds)
  const plugged = menuEntries("search").filter((x) => x.entry.in !== "add").map((x) => ({ group: `:puzzle: ${x.plugin}`, icon: x.entry.icon, label: x.entry.label, keys: x.entry.keys || "", run: () => runEntry(x) }));
  return [...list, ...plugged, ...adds, ...opens];
}

// ── right-click: what can be done with what's picked (or, nothing picked: adding, picking, the view) ──
const MENU_VIEW = new Set(["Frame what's picked", "Frame all of it", "Cursor to what's picked", "Hide what's picked", "Hide everything else", "Show everything hidden"]);
export function contextItems() {
  const cmds = allCommands();
  const all = [...cmds.filter((c) => (c.group === ":pencil: Edit" && c.label !== "Undo" && c.label !== "Redo") || c.keys === "I"), ...cmds.filter((c) => MENU_VIEW.has(c.label))];
  const adding = addItems().length ? [{ group: ":plus: Add", icon: "plus", label: "Add (at the cursor)…", keys: "Shift A", run: () => view.add?.() }] : [];
  return [...all, ...adding].map((c) => ({ ...c, group: has() ? `${picked().length > 1 ? `${picked().length} picked` : "Picked"}: ${c.group.replace(/^\S+ /, "")}` : c.group }));
}
