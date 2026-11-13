// What the editor can do, as lists: Shift A's (what can be added here, at the 3D cursor) and F3's (everything, found
// by typing: the views, editing, the modes, adding, opening a file). Also copying and deleting all that's picked
// (several: one step).
import { floorsOf, addFloor } from "./actions.js";
import * as A from "./actions.js";
import { nextTick } from "vue";
import { state, undo, redo, select, picked, pickMany, batch, open, hidePicked, hideOthers, showAll, status, tlOf } from "./store.js";
import { view } from "./viewapi.js";
import { LIBRARY } from "@engine/index.js";
import { removeItem, copyItem, removePart, copyPart, removeLocal, copyLocal, removeWall, removeRoom, removeGroup, copyGroup, removeStep, removeNode, removePlacePoint, removeSpot, removePlace,
  removeClip, removeTlKey, removeTrack, removeRoof, removeStairs, removeSlab, removeRoad, removeFence, removeLight, copyLight, addCamera, copyCamera, removeCamera, cameraFromView, addLight, keyCamera, mirrorPart, editMesh, addAt, NEW_SHAPES, NEW_MESHES, sharedMeshes, targetName, keyThing,
  parentPicked, unparentPicked, isMark } from "./actions.js";

export const COPY = { item: copyItem, part: copyPart, local: copyLocal, group: copyGroup, light: copyLight, camera: (_, s) => copyCamera(s.i ?? 0) };
export const REMOVE = { item: removeItem, part: removePart, local: removeLocal, wall: removeWall, room: removeRoom, group: removeGroup, route: (_, s) => removeStep(s.key, s.j), node: removeNode,
  place: (_, s) => (s.k !== undefined ? removePlacePoint(s.name, s.owner, s.k) : removePlace(s.name)), spot: removeSpot,
  clip: (_, s) => removeClip(s.t, s.i), tkey: (_, s) => removeTlKey(s.t, s.i), track: (_, s) => removeTrack(s.t), roof: removeRoof, stairs: removeStairs, slab: removeSlab, road: removeRoad, fence: removeFence, link: (_, s) => A.unlinkNodes(s.a, s.b),
  column: (_, s) => A.removeArch("column", s.i), beam: (_, s) => A.removeArch("beam", s.i), terrace: (_, s) => A.removeArch("terrace", s.i), pool: (_, s) => A.removeArch("pool", s.i), bed: (_, s) => A.removeArch("bed", s.i), light: removeLight, camera: (_, s) => removeCamera(s.i ?? 0) };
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
const ORDER = { item: 0, local: 1, part: 2, group: 3, spot: 4, place: 4, node: 4 };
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
const GROUPS = { nature: "🌳 Nature", furniture: "🪑 Furniture", home: "🏠 Home", lights: "💡 Lights", people: "🙂 People", made: "🧩 Made" };
const tool = (t) => () => { select(null); state.placing = null; state.draft = null; state.tool = t; };
/** [{ group, emoji, label, hint, run }]: what this file and mode can have added. */
export function addItems() {
  const s = state.scene, doc = state.doc;
  if (!s || (doc !== "scene" && doc !== "asset")) return [];
  // (a new part goes in the group that's picked)
  const into = state.sel?.kind === "group" ? state.sel.name : null;
  const add = (what, from = null) => () => addAt(what, view.vp?.cursor || { x: 0, y: 0, z: 0 }, from);
  if (doc === "scene" && state.mode === "walls") return [
    { group: "🏛 Architecture", emoji: "🧱", label: "Walls", hint: "click by click", run: tool("wall") },
    { group: "🏛 Architecture", emoji: "⬜", label: "A room", hint: "two corners", run: tool("room") },
    { group: "🏛 Architecture", emoji: "⬠", label: "A room of any shape", hint: "corner by corner", run: tool("roomPoly") },
    { group: "🏛 Architecture", emoji: "🪣", label: "A room from the walls", hint: "click inside them", run: tool("roomFill") },
    { group: "🏛 Architecture", emoji: "🚪", label: "A door", hint: "click on a wall", run: tool("door") },
    { group: "🏛 Architecture", emoji: "🪟", label: "A window", hint: "click on a wall", run: tool("window") },
    { group: "🏛 Architecture", emoji: "🌉", label: "An arch", hint: "click on a wall", run: tool("arch") },
    { group: "🏛 Architecture", emoji: "🏠", label: "A roof", hint: "two corners", run: tool("roof") },
    { group: "🏛 Architecture", emoji: "⛺", label: "A roof of any shape", hint: "corner by corner", run: tool("roofPoly") },
    { group: "🏛 Architecture", emoji: "🏡", label: "A roof over the top floor", hint: "it follows the outside walls", run: () => A.addAutoRoof() },
    { group: "🏛 Architecture", emoji: "🪜", label: "Stairs", hint: "click their foot", run: tool("stairs") },
    { group: "🏛 Architecture", emoji: "⬛", label: "A floor (no room)", hint: "a landing, a terrace: two corners", run: tool("slab") },
    { group: "🏛 Architecture", emoji: "🚧", label: "A railing, a fence, a hedge, a garden wall", hint: "point by point", run: tool("fence") },
    { group: "🏛 Architecture", emoji: "🏛", label: "A column", hint: "click where it stands", run: tool("column") },
    { group: "🏛 Architecture", emoji: "➖", label: "A beam", hint: "two clicks", run: tool("beam") },
    { group: "🏛 Architecture", emoji: "🪵", label: "A terrace", hint: "corner by corner", run: tool("terrace") },
    { group: "🏛 Architecture", emoji: "🏊", label: "A pool", hint: "corner by corner", run: tool("pool") },
    { group: "🏛 Architecture", emoji: "🌷", label: "A garden bed", hint: "corner by corner", run: tool("bed") },
    { group: "🏛 Architecture", emoji: "📏", label: "The tape measure", hint: "two clicks: it stays on the plan", run: tool("measure") },
    { group: "🏛 Architecture", emoji: "⇋", label: "Mirror it all, left–right", hint: "walls, rooms, things, paths", run: () => A.mirrorScene("x") },
    { group: "🏛 Architecture", emoji: "⇅", label: "Mirror it all, front–back", hint: "walls, rooms, things, paths", run: () => A.mirrorScene("z") },
    { group: "🏛 Architecture", emoji: "🛣", label: "A road", hint: "point by point: a walkway, a path, a road, a street", run: tool("road") },
  ];
  if (doc === "scene" && state.mode === "paths") return [
    { group: "🚶 Paths", emoji: "•", label: "A walking point", run: add("@node") },
    { group: "🚶 Paths", emoji: "🪑", label: "A spot", hint: "where someone stays", run: add("@spot") },
    { group: "🚶 Paths", emoji: "📍", label: "A place", hint: "a point the app uses", run: add("@place") },
    { group: "🚶 Paths", emoji: "＋", label: "Walking points, click by click", run: tool("node") },
  ];
  const shapes = [
    ...NEW_SHAPES.map((x) => ({ group: `🧩 Shapes${into ? ` → ${into}` : ""}`, emoji: x.emoji, label: x.label, run: add(`@shape:${x.id}`, into) })),
    ...[...NEW_MESHES, ...sharedMeshes()].map((x) => ({ group: `🔷 Meshes${into ? ` → ${into}` : ""}`, emoji: x.emoji, label: x.label, hint: x.hint, run: add(`@shape:${x.id}`, into) })),
  ];
  if (doc === "asset") return shapes;
  const c = () => view.vp?.cursor || { x: 0, y: 0, z: 0 };
  return [
    { group: "🎬 Stage", emoji: "📷", label: "A camera", hint: "where the view is", run: () => addCamera(view.vp?.cameraPose()) },
    { group: "🎬 Stage", emoji: "💡", label: "A light", hint: "a bulb, 2 m over the cursor", run: () => { const p = c(); addLight("point", [p.x, p.y + 2, p.z]); } },
    { group: "🎬 Stage", emoji: "🔦", label: "A spot light", hint: "shining down on the cursor", run: () => { const p = c(); addLight("spot", [p.x + 1, p.y + 3, p.z + 1], [p.x, p.y, p.z]); } },
    { group: "🙂 Someone", emoji: "🧍", label: "A local", hint: "someone who lives there", run: add("@local") },
    ...shapes,
    ...LIBRARY.filter((a) => !a.wear).map((a) => ({ group: GROUPS[a.group || "made"] || "🧩 Made", emoji: a.emoji, label: a.label, run: add(a.id) })),
  ];
}

// ── F3: everything ──
const vp = () => view.vp;
const has = () => !!state.sel && state.sel.kind !== "scene";
/** [{ group, emoji, label, keys, run }] that can be done now. */
export function allCommands() {
  const scene = state.doc === "scene", spatial = state.doc !== "move";
  const list = [
    ["👁 View", "⬆", "Look from the top", "Numpad 7", () => vp()?.view("top"), spatial],
    ["👁 View", "⏺", "Look from the front", "Numpad 1", () => vp()?.view("front"), spatial],
    ["👁 View", "➡", "Look from the right", "Numpad 3", () => vp()?.view("right"), spatial],
    ["👁 View", "⏺", "Look from the back", "Ctrl Numpad 1", () => vp()?.view("back"), spatial],
    ["👁 View", "⬅", "Look from the left", "Ctrl Numpad 3", () => vp()?.view("left"), spatial],
    ["👁 View", "⬇", "Look from below", "Ctrl Numpad 7", () => vp()?.view("bottom"), spatial],
    ["👁 View", "▦", "Flat ↔ in perspective", "Numpad 5", () => vp()?.toggleOrtho(), spatial],
    ["👁 View", "⛶", "Frame what's picked", "F · Numpad .", () => vp()?.frame(), spatial],
    ["👁 View", "⛶", "Frame all of it", "Home", () => vp()?.frameAll(), spatial],
    ["👁 View", "🎯", "Cursor back to the middle", "Shift C", () => vp()?.cursorHome(), spatial],
    ["👁 View", "🎯", "Cursor to what's picked", "", () => vp()?.cursorToPicked(), spatial && has()],
    ["👁 View", "◡", "Hide what's picked", "H", hidePicked, spatial && has()],
    ["👁 View", "◡", "Hide everything else", "Shift H", () => hideOthers(vp()?.everything() || []), spatial && has()],
    ["👁 View", "👁", "Show everything hidden", "Alt H", showAll, state.hidden.length],
    ["👁 View", "📷", state.tl.cam ? "Stop looking through the camera" : "Look through the camera", "Numpad 0", () => { state.tl.cam = !state.tl.cam; }, state.doc === "scene" && vp()?.cameraNow()],
    ["👁 View", "📷", state.sel?.kind === "camera" ? "This camera, from the view" : "A camera, from the view", "Ctrl Alt Numpad 0", () => cameraFromView(vp()?.cameraPose()), state.doc === "scene"],
    ["🧲 Snap", "🧲", `Snapping ${state.snap.on ? "off" : "on"}`, "Shift Tab", () => { state.snap.on = !state.snap.on; }, spatial],
    ["🧲 Snap", "⋯", "Snap by steps (5 cm, 15°)", "", () => { state.snap = { on: true, to: "increment" }; }, spatial],
    ["🧲 Snap", "#", "Snap onto the grid", "", () => { state.snap = { on: true, to: "grid" }; }, spatial],
    ["🧲 Snap", "▁", "Snap onto surfaces (set it down on a table)", "", () => { state.snap = { on: true, to: "surface" }; }, spatial],
    ["🧲 Snap", "◣", "Snap onto corners", "", () => { state.snap = { on: true, to: "corner" }; }, spatial],
    ["👁 View", "#", `${state.show.grid ? "Hide" : "Show"} the grid`, "", () => { state.show.grid = !state.show.grid; }, spatial],
    ["👁 View", "🚶", `${state.show.paths ? "Hide" : "Show"} the paths`, "", () => { state.show.paths = !state.show.paths; }, scene],
    ["👁 View", "🪑", `${state.show.spots ? "Hide" : "Show"} the spots`, "", () => { state.show.spots = !state.show.spots; }, scene],
    ["👁 View", "📍", `${state.show.places ? "Hide" : "Show"} the places`, "", () => { state.show.places = !state.show.places; }, scene],
    ["✏️ Edit", "↶", "Undo", "Ctrl Z", undo, state.undo.length],
    ["✏️ Edit", "↷", "Redo", "Ctrl Y", redo, state.redo.length],
    ["✏️ Edit", "▣", "Pick everything", "A", () => pickMany(vp()?.everything() || []), spatial && state.mode === "things"],
    ["✏️ Edit", "▢", "Pick nothing", "Alt A · Esc", () => select(null), has()],
    ["✏️ Edit", "✥", "Move it", "G", () => vp()?.transform("g"), spatial && has()],
    ["✏️ Edit", "⟳", "Turn it", "R", () => vp()?.transform("r"), spatial && has()],
    ["✏️ Edit", "⤢", "Size it", "S", () => vp()?.transform("s"), spatial && has()],
    ["✏️ Edit", "⧉", "Copy it", "Ctrl D", copyPicked, COPY[state.sel?.kind]],
    ["✏️ Edit", "⧉", "Copy it and move the copy", "Shift D", copyAndMove, spatial && COPY[state.sel?.kind]],
    ["✏️ Edit", "🗑", "Delete it", "Del", removePicked, REMOVE[state.sel?.kind]],
    ["✏️ Edit", "🔗", state.sel?.kind === "group" ? `Put the others in ${state.sel.name}` : "Put the others on it (the one picked last)", "Ctrl P", () => parentPicked(state.multi, state.sel),
      state.multi.length && (state.sel?.kind === "item" || state.sel?.kind === "group")],
    ["✏️ Edit", "⛓", "Take it off what it's on", "Alt P", () => unparentPicked(picked()),
      picked().some((p) => isMark(p) || (p.kind === "part" && state.scene?.parts?.[p.i]?.in) || (p.kind === "group" && state.scene?.groups?.[p.name]?.in))],
    ["✏️ Edit", "🪞", "Mirror it", "M", () => mirrorPart(state.sel.i), state.doc === "asset" && state.sel?.kind === "part"],
    ["✏️ Edit", "✏️", "Edit its shape", "Tab", () => editMesh(true), state.sel?.kind === "part" && state.scene?.parts?.[state.sel.i]?.shape === "mesh"],
    ["🎬 Scene", "◆", "Key it here (where it is now, at the playhead)", "I", keyPicked, spatial && has() && tlOf()],
    ["🎬 Scene", "⏺", `Auto key ${state.tl.auto ? "off" : "on"}: moving a named thing keys it`, "", () => { state.tl.auto = !state.tl.auto; }, spatial && tlOf()],
    ["🎬 Scene", "▶", state.playing ? "Stop" : "Play", "Space", () => { state.playing = !state.playing; }, spatial],
    ["🎬 Scene", "🪑", "Things mode", "", () => { state.mode = "things"; }, scene && state.mode !== "things"],
    ["🎬 Scene", "🏛", "Architecture: walls, rooms, floors, stairs, roofs, roads", "", () => { state.mode = "walls"; }, scene && state.mode !== "walls"],
    ["🎬 Scene", "🚶", "Paths mode: where they walk", "", () => { state.mode = "paths"; }, scene && state.mode !== "paths"],
    ["🎬 Scene", "🌍", "Ground mode", "", () => { state.mode = "ground"; }, scene && state.mode !== "ground"],
    ["🎬 Scene", "📷", "Cameras mode", "", () => { state.mode = "cameras"; }, scene && state.mode !== "cameras"],
    ["🎬 Scene", "💡", "Lights mode", "", () => { state.mode = "lights"; }, scene && state.mode !== "lights"],
    ...(scene ? floorsOf().map((f) => ["🏢 Floors", f.ground ? "🏠" : f.y > 0 ? "⬆" : "⬇", `Work on: ${f.label}`, `${f.y} m`, () => { state.level = f.ground ? null : f.id; }, true]) : []),
    ["🏢 Floors", "＋", "A floor above", "", () => addFloor("above"), scene],
    ["🏢 Floors", "＋", "A floor below", "", () => addFloor("below"), scene],
    ["🧱 Walls", "⬆", "Walls up (all full height)", "", () => { state.walls = "up"; }, scene && state.walls !== "up"],
    ["🧱 Walls", "⤵", "Walls: cutaway (each as it says)", "", () => { state.walls = "cutaway"; }, scene && state.walls !== "cutaway"],
    ["🧱 Walls", "✂", "Walls down (all cut, a plan)", "", () => { state.walls = "down"; }, scene && state.walls !== "down"],
    ["🚶 Paths", "🧭", "Check a walk (from a point to another, there and back)", "", () => view.walkCheck?.(), scene],
    ["🚶 Paths", "🩺", "Check the whole network (points cut off, no way back)", "", () => view.checkNetwork?.(), scene],
    ...[["furniture", "🪑", "the furniture"], ["walls", "🧱", "the walls"], ["roofs", "🏠", "the roofs"], ["outdoor", "🌳", "outdoors"], ["dims", "📏", "the measurements"]]
      .map(([k, ic, what]) => ["👁 View", ic, `${state.show[k] !== false ? "Hide" : "Show"} ${what}`, "", () => { state.show[k] = state.show[k] === false; }, scene]),
    ["🎬 Scene", "📚", "Show the library", "", () => { state.bottom = "library"; }, (scene || state.doc === "asset") && state.bottom !== "library"],
    ["🎬 Scene", "🎞", state.doc === "asset" ? "Show its animation" : "Show the timeline", "", () => { state.bottom = "timeline"; }, (scene || state.doc === "asset") && state.bottom !== "timeline"],
  ].filter((c) => c[5]).map(([group, emoji, label, keys, run]) => ({ group, emoji, label, keys, run }));
  const adds = addItems().map((a) => ({ ...a, group: "＋ Add", label: `Add: ${a.label}`, keys: a.group.replace(/^\S+ /, "") }));
  const opens = [
    ...state.scenes.map((s) => ({ emoji: s.emoji || "🎬", label: s.label, file: s.file, keys: "scene" })),
    ...state.assets.filter((a) => a.data).map((a) => ({ emoji: a.data.emoji || "🧩", label: a.data.label || a.id, file: a.file, keys: "asset" })),
    ...state.materials.map((m) => ({ emoji: "🎨", label: m.id, file: m.file, keys: "material" })),
    ...state.characters.map((c) => ({ emoji: "🙂", label: c.id, file: c.file, keys: "character" })),
  ].filter((o) => o.file !== state.file).map((o) => ({ group: "📂 Open", emoji: o.emoji, label: `Open: ${o.label}`, keys: o.keys, run: () => open(o.file) }));
  return [...list, ...adds, ...opens];
}

// ── right-click: what can be done with what's picked (or, nothing picked: adding, picking, the view) ──
const MENU_VIEW = new Set(["Frame what's picked", "Frame all of it", "Cursor to what's picked", "Hide what's picked", "Hide everything else", "Show everything hidden"]);
export function contextItems() {
  const cmds = allCommands();
  const all = [...cmds.filter((c) => (c.group === "✏️ Edit" && c.label !== "Undo" && c.label !== "Redo") || c.keys === "I"), ...cmds.filter((c) => MENU_VIEW.has(c.label))];
  const adding = addItems().length ? [{ group: "＋ Add", emoji: "＋", label: "Add (at the cursor)…", keys: "Shift A", run: () => view.add?.() }] : [];
  return [...all, ...adding].map((c) => ({ ...c, group: has() ? `${picked().length > 1 ? `${picked().length} picked` : "Picked"}: ${c.group.replace(/^\S+ /, "")}` : c.group }));
}
