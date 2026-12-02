<script setup>
// The 3D view (viewport.js), kept in step with the store: it rebuilds when the scene changes, follows the selection,
// and turns clicks into picking, moving and placing. Over it, a header strip (the mode; snapping, :play:, :circle-dot:, :eye: what's
// shown), and down its left side a tool column (move / turn / size, the mode's tools); the keys for what you can do
// now go to the status bar at the bottom of the window.
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from "vue";
import { state, select, clone, tlOf, pickFrom, pickMany, unpick, batch, isPicked } from "../store.js";
import { moveItem, nodeNear, addNodeFrom, movePart, moveLocal, movePlace, moveSpot, moveGroup, moveStep, movePlacePoint, moveNode, linkNodes, moveWall, moveWallEnd, moveRoom, addWall, addRoom,
  meshPick, meshMoved, setMesh, REF_POSES, setClip, paintPart, addAt, targetName, keyThing, setCamera, setMainCamera, setLighting, setLight, addLight, addLightAt, keyCamera, cameraFromView, addOpeningAt, moveOpening, addRoof, moveRoof, addStairs, moveStairs, addCamera } from "../actions.js";
import { keyValues } from "../commands.js";
import * as A from "../actions.js";
import { defaultLook, timelineTime, withCast as castIn, resolveScene, animationLength } from "@engine/index.js";
import { loadFocus, saveFocus, startIn, pastFocus, cleanFocus } from "../focus.js";
import { ROAD_KINDS } from "@engine/scene/data.js";
import { ownedKind, ownedKinds } from "@engine/core/plugins.js";
import { slotEntries, toolEntry, componentOf, docEntry, hasPeople } from "../plugins.js";
import { view } from "../viewapi.js";
import { createOutline } from "@engine/workshops/outline.js";
import { createViewport } from "../viewport.js";
import { plainLabel } from "../icons.js";
import { shapeOf, keepShape } from "../camshapes.js";

const el = ref(null);
const failed = ref(null);
let vp = null, shownFile = null;
const frame = () => vp?.frame();
// the numpad, like Blender's: 1 front, 3 right, 7 top (Ctrl: back, left, bottom), 5 flat :arrow-left-right: perspective, 4 6 8 2 turn, . frame
const NUMPAD = { Numpad1: ["front", "back"], Numpad3: ["right", "left"], Numpad7: ["top", "bottom"] };
const TURNS = { Numpad4: [-15, 0], Numpad6: [15, 0], Numpad8: [0, -15], Numpad2: [0, 15] };
const modal = ref(null);   // G / R / S going on: { op, axis, typed, text, axes }
const gizmo = ref("translate");
const setGizmo = (m) => { gizmo.value = m; vp?.setGizmo(m); };
// :magnet: snapping: on / off (Shift Tab), and onto what
const SNAP_TO = { increment: ["ruler", "By steps", "5 cm, 15°, ×0.1 from where it was"], grid: ["grid", "Onto the grid", "every 5 cm"],
  surface: ["align-end-horizontal", "Onto a surface", "what's under the mouse: set down on a table, a shelf, the floor"], corner: ["triangle-right", "Onto a corner", "the nearest corner of what's under the mouse"] };
const snapMenu = ref(false), showMenu = ref(false), catMenu = ref(false), floorMenu = ref(false);
// :building: the scene's floors (lowest first), and the one being worked on (state.level; null: the ground floor)
const floors = computed(() => (state.version, state.doc === "scene" && state.scene ? A.floorsOf(state.scene) : []));
const floorNow = computed(() => floors.value.find((f) => f.id === state.level) || floors.value.find((f) => f.ground) || floors.value[0]);
const pickFloor = (f) => { state.level = f.ground ? null : f.id; };
const floorNum = (id, key, v, min = -Infinity) => { const n = Number(v); if (v === "" && key === "h") return A.setFloor(id, { h: undefined }); if (Number.isFinite(n) && n > min) A.setFloor(id, { [key]: n }); };
const view3 = view;
watch(() => state.snap, (c) => { vp?.setSnap(c); try { localStorage.setItem("editor-snap", JSON.stringify(c)); } catch {} }, { deep: true });
const keys = (e) => {
  // (a row just clicked keeps the focus: its keys are the view's still, but Space is the button's)
  if (e.target.matches?.("input, select, textarea") || (e.key === " " && e.target.matches?.("button")) || docEntry(state.doc)?.view || state.doc === "script") return;   // (a plugin's kind of file with its own view: its own keys)
  if (NUMPAD[e.code]) { e.preventDefault(); vp?.view(NUMPAD[e.code][e.ctrlKey || e.metaKey ? 1 : 0]); return; }
  if (e.code === "Numpad5") { vp?.toggleOrtho(); return; }
  // Numpad 0 (or 0, with no numpad): through the live camera (and back); Ctrl Numpad 0: the picked camera, the main
  // one, through it; Ctrl Alt Numpad 0: the picked camera (or a new one) where the view is. Esc: back from a camera.
  if (e.key === "Escape" && state.tl.cam && state.doc === "scene" && !state.tool && !state.placing && !state.linking) { e.preventDefault(); e.stopImmediatePropagation(); state.tl.cam = false; return; }
  if ((e.code === "Numpad0" || (e.code === "Digit0" && !((e.ctrlKey || e.metaKey) && !e.altKey))) && state.doc === "scene" && !e.shiftKey) {   // (Ctrl 0 on the main keys: the app's zoom)
    e.preventDefault();
    const picked = state.sel?.kind === "camera" ? state.sel.i ?? 0 : null;
    if ((e.ctrlKey || e.metaKey) && e.altKey) cameraFromView(vp?.cameraPose());
    else if ((e.ctrlKey || e.metaKey) && picked !== null) { setMainCamera(picked); state.tl.cam = true; }
    else if (vp?.cameraNow()) state.tl.cam = !state.tl.cam;
    return;
  }
  if (TURNS[e.code]) { vp?.orbit(...TURNS[e.code]); return; }
  if (e.code === "NumpadDecimal") { frame(); return; }
  if (e.key === "Home") { vp?.frameAll(); return; }
  if (e.key === "Tab" && e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); state.snap.on = !state.snap.on; return; }
  if (e.ctrlKey || e.metaKey) return;
  if (["g", "r", "s"].includes(e.key) && !e.altKey && state.sel) { if (vp?.transform(e.key)) e.preventDefault(); return; }
  if (e.key === "f") frame();
  if (e.key === " ") {
    e.preventDefault();
    // (paused in a scene with a timeline: the playhead stays where it was)
    if (state.playing && tlOf() && vp) state.tl.t = Math.round(timelineTime(tlOf(), vp.time) * 100) / 100;
    state.playing = !state.playing;
  }
};

onMounted(() => {
  addEventListener("keydown", keys);
  vp = createViewport(el.value, {
    onPick: (sel, e) => {
      if (state.doc === "material") return;   // (the shapes it's shown on aren't the file's)
      // painting with a material (picked in the library): the part clicked is made of it
      if (state.placing?.startsWith("@mat:")) { if (sel?.kind === "part") { paintPart(sel.i, state.placing.slice(5)); state.sel = sel; } return; }
      // linking: the walking point clicked next gets linked to the picked one
      // (a place can be a point of the network too)
      const point = sel?.kind === "node" || (sel?.kind === "place" && sel.k === undefined);
      // the :link: tool (paths mode): each point clicked is linked to the one before
      if (state.tool === "link") {
        if (!point) return;
        if (state.draftNode && state.draftNode !== sel.name) linkNodes(state.draftNode, sel.name);
        const at = resolveScene(state.scene).nodes[sel.name] || resolveScene(state.scene).places[sel.name] && [resolveScene(state.scene).places[sel.name].x, resolveScene(state.scene).places[sel.name].z];
        state.draftNode = sel.name; state.draft = at ? [at[0], at[1]] : null;
        return;
      }
      if (state.linking && point) { const from = state.linking; state.linking = null; if (from !== sel.name) linkNodes(from, sel.name); select(nodeOrPlace(from)); return; }
      if (!sel && (e?.shiftKey || e?.ctrlKey)) return;   // (Shift-click on nothing: what's picked stays)
      pickFrom(e, sel);
    },
    // a box dragged: what's in it picked (Shift: as well, Ctrl: not any more)
    onBox: (list, how) => (how === "remove" ? unpick(list) : pickMany(list, how === "add")),
    onBatch: (what, fn) => batch(what, fn),
    onModal: (m) => { modal.value = m; },
    // right-click: on something not picked, that's picked first; then the menu
    onMenu: (at, sel) => { if (sel && !isPicked(sel)) select(sel); view.menu?.(at); },
    onMoved: (sel, c) => {
      // :circle-dot: auto key: a named thing moved is keyed at the playhead (where it stands otherwise doesn't change); the camera too
      const at = [c.x, c.y, c.z];
      if (sel.kind === "camera" && state.tl.auto && tlOf()) { const now = view.vp.cameraNow(sel.i ?? 0); return keyCamera(now.name, { ...now, [sel.look ? "look" : "at"]: at }, state.tl.t); }
      const name = state.tl.auto && tlOf() && targetName(sel);
      if (name && sel.kind === "light") { const k = keyValues(name); return keyThing(name, { ...k, x: c.x, y: c.y, z: c.z }, state.tl.t); }
      if (name) return keyThing(name, keyValues(name), state.tl.t);
      if (sel.kind === "camera") return setCamera(sel.i ?? 0, { [sel.look ? "look" : "at"]: at }, sel.look ? "where the camera looks" : "moved the camera");
      if (sel.kind === "sun") return setLighting("sun", { [sel.look ? "look" : "at"]: at }, sel.look ? "where the sun shines" : "moved the sun");
      if (sel.kind === "light") return setLight(sel.i, { [sel.look ? "look" : "at"]: at }, sel.look ? "where the light shines" : undefined);
      if (sel.kind === "item") moveItem(sel.i, c);
      else if (sel.kind === "part") movePart(sel.i, c);
      else if (sel.kind === "group") moveGroup(sel.name, c);
      else if (sel.kind === "route") moveStep(sel.key, sel.j, c);
      else if (sel.kind === "local") moveLocal(sel.i, c);
      else if (sel.kind === "place" && sel.k !== undefined) movePlacePoint(sel.name, sel.owner, sel.k, c);
      else if (sel.kind === "place") movePlace(sel.name, c);
      else if (sel.kind === "node") moveNode(sel.name, c);
      else if (sel.kind === "spot") moveSpot(sel.name, c);
      else if (sel.kind === "wall" && sel.end) moveWallEnd(sel.i, sel.end, [c.x, c.z]);
      else if (sel.kind === "wall" && sel.opening !== undefined) moveOpening(sel.i, sel.opening, [c.x, c.z]);
      else if (sel.kind === "roof") moveRoof(sel.i, c.x, c.z);
      else if (sel.kind === "slab") A.moveSlab(sel.i, c.x, c.z);
      else if (["column", "beam", "terrace", "pool", "bed"].includes(sel.kind)) A.moveArch(sel.kind, sel.i, c);
      else if (ownedKind(sel.kind)?.points && sel.k !== undefined) A.moveOwnedPoint(sel, c);   // (a plugin's thing: core/plugins.js)
      else if (ownedKind(sel.kind)?.points) A.moveOwned(sel, c.dx, c.dz);
      else if (sel.kind === "road" && sel.k !== undefined) A.moveRoadPoint(sel.i, sel.k, c);
      else if (sel.kind === "road") A.moveRoad(sel.i, c.dx, c.dz);
      else if (sel.kind === "stairs") moveStairs(sel.i, c);
      else if (sel.kind === "wall") moveWall(sel.i, c.dx, c.dz);
      else if (sel.kind === "room" && sel.k !== undefined) A.moveRoomPoint(sel.id, sel.k, c);
      else if (sel.kind === "room" && sel.edge) A.moveRoomEdge(sel.id, sel.edge, c);
      else if (sel.kind === "room") moveRoom(sel.id, c.x, c.z);
      else if (sel.kind === "clip") setClip(sel.t, sel.i, { go: [c.x, c.z], face: Math.abs(c.turn) > 0.01 ? c.turn : undefined }, "moved where they go");
    },
    // drawing: a wall goes on from where the last one ended (Esc stops); a room is two corners
    onDraw: (p) => {
      if (state.tool === "stairs") { addStairs(p); state.tool = null; return; }   // (one click: their foot)
      // the ground's outline, a painted area: point by point; on the first point again (or Enter): done
      // :paint-bucket: a room from the walls round where it's clicked; ⬠ a room point by point, done on the first point again (or Enter)
      if (state.tool === "roomFill") { A.roomFromWalls(p); return; }
      if (state.tool === "walkcheck") {   // (:compass: from a walking point to another: the way, there and back)
        const n = A.nodeAt(p);
        if (!n) return;
        const W = state.walkCheck;
        if (!W.from || W.to) { W.from = n; W.to = null; walkResult.value = null; vp?.setWalk(null); return; }
        W.to = n;
        showWalk();
        return;
      }
      if (state.tool === "column") { A.addColumn(p); return; }   // (:landmark: one click: it goes on)
      if (state.tool === "beam") { if (!state.draft) state.draft = p; else { A.addBeam(state.draft, p); state.draft = null; } return; }
      if (state.tool === "measure") { if (!state.draft) state.draft = p; else { A.addDim(state.draft, p); state.draft = null; } return; }   // (:ruler: two clicks: kept)
      if (state.tool === "roomPoly" || state.tool === "roofPoly" || ["terrace", "pool", "bed"].includes(state.tool)) {
        const pts = Array.isArray(state.draft?.[0]) ? state.draft : [];
        if (pts.length >= 3 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 0.2) { A.finishShape(); return; }
        state.draft = [...pts, p];
        return;
      }
      // :road: a road, :construction: a fence: point by point; on the last one again (or Enter): done
      if (state.tool === "road" || toolEntry(state.tool)) {
        const pts = Array.isArray(state.draft?.[0]) ? state.draft : [];
        if (pts.length >= 2 && Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]) < 0.2) { A.finishShape(); return; }
        state.draft = [...pts, p];
        return;
      }
      if (state.tool === "outline" || state.tool === "paint") {
        const pts = Array.isArray(state.draft?.[0]) ? state.draft : [];
        if (pts.length >= 3 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 0.2) { A.finishShape(); return; }
        state.draft = [...pts, p];
        return;
      }
      if (!state.draft && state.tool !== "node") { state.draft = p; return; }
      if (state.tool === "node") {   // walking points click by click, each linked to the last (onto one that's there: linked to it)
        const there = nodeNear(p, 0.15), name = there || addNodeFrom(p, state.draftNode);
        if (there && state.draftNode && there !== state.draftNode) linkNodes(state.draftNode, there);
        const at = resolveScene(state.scene).nodes[name];
        state.draftNode = name; state.draft = at ? [at[0], at[1]] : p;
        return;
      }
      if (state.tool === "wall") { addWall(state.draft, p); state.draft = p; }
      else if (state.tool === "room") { addRoom(state.draft, p, state.roomWalls); state.draft = null; }
      else if (state.tool === "roof") { addRoof(state.draft, p); state.draft = null; state.tool = null; }
      else if (state.tool === "slab") { A.addSlab(state.draft, p); state.draft = null; state.tool = null; }
    },
    // the door or window tool, clicked on a wall (it goes on: Esc stops)
    onOpening: (i, type, along) => addOpeningAt(i, type, along),
    // :mountain: a stroke of the brush, done: the ground's heights now (one step to undo)
    onSculpt: (relief) => A.setRelief(relief),
    onPlace: (at) => addAt(state.placing, at, state.placeInto),
    // :pencil: editing a mesh's shape: points or faces picked, points moved
    onMeshPick: (ids, add, box) => meshPick(ids, add, box),
    onMeshMoved: (pts, what) => meshMoved(pts, what),
  });
  vp.setShow(shown.value);
  vp.setHidden(state.hidden);
  vp.setLocked(state.locked);
  vp.setLit(state.lit);
  vp.setSnap(state.snap);
  view.vp = vp;
  if (import.meta.env.DEV) window.__vp = vp;   // (for poking at it from the console)
});
onBeforeUnmount(() => { removeEventListener("keydown", keys); vp?.dispose(); });

watch(() => state.version, () => {
  if (!vp || !state.scene || state.doc === "script") return;   // (a script: nothing to show in 3D)
  // (the same file edited: what changed set in place when it can be, the sun, a camera, a light, a thing moved; else built again)
  if (shownFile === state.file && state.doc === "scene") {
    const json = seeking() ? forView(clone(state.scene)) : clone(state.scene);
    let done = false;
    try { done = vp.edit(json, showing(true)); } catch (e) { console.warn("viewport: an edit in place", e); }
    if (done) { failed.value = null; return vp.select(state.sel, state.multi); }
  }
  if (shownFile === state.file && seeking()) return seekNow();   // (paused in the timeline: that moment, as it is now)
  try {
    vp.show(clone(state.scene), showing(shownFile === state.file));   // (a plain copy: the engine keeps parts of it)
    failed.value = null;
  } catch (e) {
    failed.value = `Couldn't build the scene: ${e.message}`;
  }
  shownFile = state.file;
  vp.select(state.sel, state.multi);
});
watch(() => [state.sel, state.multi], () => vp?.select(state.sel, state.multi), { deep: true });
// (a file opened: its ground floor, store.js's load(); a tab back in front: its own floor)
// :compass: the walk checked: its way drawn, what it found said in the hint line
const walkResult = ref(null);
function showWalk() {
  const W = state.walkCheck;
  if (!W.from || !W.to) { walkResult.value = null; vp?.setWalk(null); return; }
  const r = A.checkWalk(W.from, W.to, W.by);
  walkResult.value = r;
  vp?.setWalk(r.there ? r.there.map((n) => r.nodes[n]) : null, r.there ? [] : [r.nodes[W.from], r.nodes[W.to]]);
}
watch(() => [state.walkCheck.by, state.version], () => { if (state.tool === "walkcheck") showWalk(); });
watch(() => state.tool, (t) => { if (t !== "walkcheck") { vp?.setWalk(null); walkResult.value = null; state.walkCheck.from = state.walkCheck.to = null; } });
// :stethoscope: the whole network: what's cut off, the one-way links with no way back
function checkNetwork() {
  walkResult.value = null;
  const r = A.checkNetwork(state.walkCheck.by);
  vp?.setWalk(null, [...r.alone.map((n) => r.nodes[n]), ...r.noWayBack.map(([, b]) => r.nodes[b])]);
  const bits = [];
  if (r.alone.length) bits.push(`${r.alone.length} point${r.alone.length > 1 ? "s" : ""} cut off (${r.alone.slice(0, 4).join(", ")}${r.alone.length > 4 ? "…" : ""})`);
  if (r.noWayBack.length) bits.push(`${r.noWayBack.length} one-way link${r.noWayBack.length > 1 ? "s" : ""} with no way back (${r.noWayBack.slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")})`);
  networkResult.value = bits.length ? `:warning: ${bits.join(" · ")}: red rings` : ":check: Every point can be reached, and every one-way link has a way back";
}
const networkResult = ref("");
// (the mode first: changing it puts the tool down; then the tool, then the check)
view.walkCheck = () => { state.mode = "paths"; nextTick(() => { state.tool = "walkcheck"; }); };
view.checkNetwork = () => { state.mode = "paths"; nextTick(() => { state.tool = "walkcheck"; nextTick(checkNetwork); }); };
watch(() => [state.walls, state.version], () => vp?.setWalls(state.walls));
watch(() => ({ ...state.planSnap }), (s) => { vp?.setPlanSnap(s); try { localStorage.setItem("editor-plan-snap", JSON.stringify(s)); } catch {} }, { immediate: true });   // (:brick-wall: a new scene: shown the same way)
const toggleLinkUse = (u) => { const now = state.linkUse || ["walk", "run", "cycle"], next = now.includes(u) ? now.filter((x) => x !== u) : [...now, u]; if (next.length) state.linkUse = next; };
const LAYERS = [["furniture", "armchair", "the furniture"], ["walls", "brick-wall", "the walls"], ["roofs", "house", "the roofs"], ["outdoor", "tree", "outdoors: columns, terraces, pools, beds, fences, roads"], ["paths", "footprints", "the paths"], ["dims", "ruler", "the measurements"]];
const WALLS = [["up", "arrow-up", "Walls up: every wall full height"], ["cutaway", "square-dashed", "Cutaway: each wall as it says (the ones in the way lower)"], ["down", "scissors", "Walls down: every wall cut, like a plan"]];
// Look: the scene as its page shows it (the editor's helpers out of the way; only here, not saved)
const look = computed({ get: () => state.look, set: (v) => { state.look = v; } });
const shown = computed(() => (look.value && state.doc === "scene" ? { ...state.show, paths: false, spots: false, places: false, grid: false, stage: false, dims: false, look: true } : { ...state.show, look: false }));
const interior = computed(() => (state.version, state.doc === "scene" && !!(state.scene?.walls?.length)));   // (another scene: its ground floor)
watch(() => [state.level, state.version, state.file, JSON.stringify(state.floorShow)], () => { if (vp && state.doc === "scene" && state.scene) vp.setFloor({ ...A.floorView(state.level, state.scene), show: state.floorShow }); });
watch(() => state.mesh, (m) => vp?.setMeshEdit(m ? clone(m) : null), { deep: true });
// a turned or cut-out mesh being edited: its outline, drawn in a panel over the view (engine/workshops/outline.js)
const outlineEl = ref(null);
const outlined = computed(() => {
  const p = state.mesh && state.scene?.parts?.[state.mesh.part], md = p && state.scene.meshes?.[p.mesh];
  return md && md.kind !== "poly" ? { name: p.mesh, md } : null;
});
let outline = null;
watch(() => outlined.value && `${outlined.value.name}/${outlined.value.md.kind}`, async (k) => {
  outline = null;
  if (!k) return;
  await nextTick();
  const { name, md } = outlined.value;
  outline = createOutline(outlineEl.value, {
    points: md.points, closed: md.kind === "extrude", axis: md.kind === "lathe", curve: !!md.curve,
    onChange: (pts, done) => {
      const now = state.scene.meshes?.[name];
      if (!now) return;
      const next = { ...now, points: pts.map((p) => p.map((v, k) => (k < 2 ? Math.round(v * 1000) / 1000 : v))) };
      if (done) setMesh(name, next, "its outline"); else vp?.liveMesh(next);
    },
  });
});
// (undone, or changed elsewhere: the outline follows)
watch(() => outlined.value && JSON.stringify([outlined.value.md.points, outlined.value.md.curve]), () => { if (outline && outlined.value) outline.set(outlined.value.md.points, !!outlined.value.md.curve); });
watch(() => state.placing, (p) => vp?.setPlacing(p === "@node" || p === "@spot" ? "floor" : !!p && !p.startsWith("@mat:")));
watch(shown, (s) => vp?.setShow(s), { deep: true });
watch(() => state.hidden, (h) => vp?.setHidden(h), { deep: true });
watch(() => state.locked, (l) => vp?.setLocked(l), { deep: true });
watch(() => state.lit, (l) => vp?.setLit(clone(l)), { deep: true });
// lights mode: a new light where the 3D cursor is (a bulb 2 m over it; a spot shining down on it)
const newLight = (type) => addLightAt(type, vp?.cursor);
watch(() => state.mode, (m) => {
  state.tool = null; state.draft = null; state.draftNode = null; state.placing = null;
  if (m !== "walls" && ["wall", "room", "roof", "stairs", "slab", "road", "column", "beam", "terrace", "pool", "bed", ...ownedKinds().filter((K) => K.plan).map((K) => K.kind)].includes(state.sel?.kind)) select(null);
  if (m === "paths" && ["item", "part", "local", "group"].includes(state.sel?.kind)) select(null);
  if (m === "lights" && !["light", "sun", "camera", "item", "part"].includes(state.sel?.kind)) select(null);
  if (m === "ground") select(null);   // (the panel shows the ground)
  if (m === "cameras" && state.sel?.kind !== "camera") select(null);
  vp?.setMode(m);
  if (m === "cameras") vp?.frameCameras();   // (they usually stand outside the scene)
});
watch(() => ({ ...state.brush }), (b) => vp?.setBrush(b));
watch(() => [state.tool, state.draft], ([t, d]) => vp?.setTool(t, d ? [...d] : null), { deep: true });
watch(() => state.draft, (d) => { if (!d) state.draftNode = null; });   // (Esc: the chain ends there)
const tool = (t) => { state.draft = null; state.draftNode = null; state.placing = null; state.tool = state.tool === t ? null : t; };
const placeNew = (what) => { state.tool = null; select(null); state.placing = state.placing === what ? null : what; };
// :play: Play: the locals and what moves on its own run, and the cast walk their steps; stopped, everything goes back to
// its first pose
// (a scene with a timeline: :play: goes on from the playhead; paused, it shows that moment)
// (an asset: the same, with the animation being shown)
watch(() => state.playing, (on) => {
  if (!vp || !state.scene) return;
  const scene = state.doc === "scene", from = on && timed() ? startIn(state.tl.focus, state.tl.t) : 0;
  if (!on && timed() && state.tl.t > 0) seekNow();
  else if (from > 0) vp.seek(forView(clone(state.scene)), from, showing(true));
  else vp.show(on && scene ? withCast(clone(state.scene)) : clone(state.scene), showing(true));
  vp.select(state.sel, state.multi);
  vp.setPlaying(on, from);
});
// the focus range (focus.js): kept per file (an asset's: per animation) in this browser; while :play:, past its end the
// timeline goes back to its start
const focusFile = () => (state.file ? [state.file, state.doc === "asset" ? state.anim : null] : null);
watch(focusFile, (k) => { state.tl.focus = k ? loadFocus(localStorage, k[0], k[1]) : null; }, { immediate: true });
watch(() => state.tl.focus, (f) => { const k = focusFile(); if (k) saveFocus(localStorage, k[0], k[1], f); }, { deep: true });
const tlLength = () => (state.doc === "asset" ? animationLength(tlOf()) : tlOf()?.length || 10);
let focusRaf = 0;
function focusLoop() {
  focusRaf = requestAnimationFrame(focusLoop);
  const f = state.tl.focus && cleanFocus(state.tl.focus, tlLength());
  if (!f || !state.playing || !vp || !timed()) return;
  if (!pastFocus(f, timelineTime({ ...tlOf(), length: tlLength() }, vp.time))) return;
  try { vp.seek(forView(clone(state.scene)), f.from, showing(true)); } catch {}
  vp.select(state.sel, state.multi);
  vp.setPlaying(true, f.from);
}
onMounted(() => { focusRaf = requestAnimationFrame(focusLoop); });
onBeforeUnmount(() => cancelAnimationFrame(focusRaf));
// the timeline's playhead, moved (paused): the scene at that moment
function seekNow() {
  try { vp.seek(forView(clone(state.scene)), state.tl.t, showing(true)); failed.value = null; } catch (e) { failed.value = `Couldn't build the scene: ${e.message}`; }
  vp.select(state.sel, state.multi);
}
// a timeline to play and seek: a scene's, or an asset's animation
const timed = () => (state.doc === "scene" || state.doc === "asset") && !!tlOf();
const forView = (json) => (state.doc === "scene" ? withCast(json) : json);
const seeking = () => timed() && state.tl.t > 0 && !state.playing;
watch(() => state.tl.t, () => {
  if (!vp || !state.scene || state.playing || !timed()) return;
  if (seeking()) seekNow(); else { vp.show(clone(state.scene), showing(true)); vp.select(state.sel, state.multi); }
});
watch(() => state.tl.cam, (on) => { vp?.setCamAspect(shapeOf(state.camShape).aspect); vp?.setFollowCamera(on); });
// the screen a camera is seen on (camshapes.js): as big as fits in the view, what's outside it dimmed
watch(() => state.camShape, (id) => { vp?.setCamAspect(shapeOf(id).aspect); keepShape(id); });
const viewSize = ref({ w: 1, h: 1 });
let sizer = null;
onMounted(() => { sizer = new ResizeObserver(() => { viewSize.value = { w: el.value?.clientWidth || 1, h: el.value?.clientHeight || 1 }; }); if (el.value) sizer.observe(el.value); });
onBeforeUnmount(() => sizer?.disconnect());
const screenBox = computed(() => {
  const a = shapeOf(state.camShape).aspect, { w, h } = viewSize.value;
  return a && state.tl.cam && state.doc === "scene" ? { width: `${Math.min(w, h * a)}px`, height: `${Math.min(h, w / a)}px` } : null;
});
watch(() => state.doc, (d) => { if (d !== "scene") state.tl.cam = false; });
// how the file is shown: a scene, an asset on its own, a character in a pose
const showing = (keepCamera) => ({ keepCamera, doc: state.doc, asScene: docEntry(state.doc)?.asScene || null, anim: state.anim,
  ref: { ...REF_POSES[state.refCat.pose], inside: state.refCat.inside } });
// (a plugin's kind of file shown here: shown again when what it shows changes, a character's pose)
watch(() => docEntry(state.doc)?.viewKey?.(), () => { if (vp && docEntry(state.doc)?.asScene) { vp.show(clone(state.scene), showing(true)); vp.setPlaying(state.playing); } });
// the cat by an asset, in another pose or place
watch(() => ({ ...state.refCat }), () => {
  if (!vp || state.doc !== "asset") return;
  if (seeking()) seekNow(); else { vp.show(clone(state.scene), showing(true)); vp.select(state.sel, state.multi); vp.setPlaying(state.playing); }
});
// the cast (engine.config.json), as the app shows them: their timeline track, else their steps (the second one: steps2,
// else the first's from halfway)
// (the engine's: engine/scene/player.js, as an exported page has them)
const withCast = (json) => castIn(json, (state.config?.cast || []).map((c) => ({ id: c.id, look: defaultLook(c.id) })));
defineExpose({ frame });
// a walking point by name: a place of the network is picked as the place
const nodeOrPlace = (name) => (resolveScene(state.scene).placeNodes.includes(name) ? { kind: "place", name } : { kind: "node", name });
</script>

<template>
  <div class="viewport">
    <!-- the header: what it is (not a scene: its workspaces are over it), the floor, snapping, play, auto key, what's shown -->
    <div class="vhead">
      <span v-if="state.doc === 'asset'" class="what"><Icon name="puzzle" /> {{ state.scene?.label }} <small>· the cat shows how big it is · blue: its front</small></span>
      <span v-else-if="state.doc === 'material'" class="what"><Badge :of="state.scene" kind="material" /> {{ state.scene?.label }} <small>· on a ball, a cube, a pot, a board and a wall · grid squares: 10 cm</small></span>
      <span v-else-if="state.doc !== 'scene'" class="what"><Badge :of="state.scene" :kind="state.doc" /> {{ state.scene?.label }} <small v-if="docEntry(state.doc)?.viewNote">· {{ plainLabel(docEntry(state.doc).viewNote()) }}</small></span>
      <!-- :eye: Architecture's layers: what's in the way, out of it (only here) -->
      <span v-if="state.doc === 'scene' && state.mode === 'walls'" class="grp layers" title="What's shown (only here): click to hide or show">
        <button v-for="[k, ic, tip] in LAYERS" :key="k" class="hb" :class="{ on: state.show[k] !== false }" :title="`${state.show[k] !== false ? 'Hide' : 'Show'} ${tip}`" @click="state.show[k] = state.show[k] === false"><Icon :name="ic" /></button>
      </span>
      <!-- :brick-wall: the walls in the view: all up, each as it says, all cut (only here: the file keeps each wall's own) -->
      <span v-if="interior" class="grp walls" title="The walls in the view (only here: each wall says how the app shows it)">
        <button v-for="[id, ic, tip] in WALLS" :key="id" class="hb" :class="{ on: state.walls === id }" :title="tip" @click="state.walls = id"><Icon :name="ic" /></button>
      </span>
      <!-- :building: the floor being worked on: what's drawn goes on it, what's above it is cut away -->
      <span v-if="state.doc === 'scene' && floorNow" class="grp drop" title="The floor you're working on: walls, rooms, roofs and stairs you draw go on it, and what's above it is cut away so you see into it">
        <button class="hb bd" @click="floorMenu = !floorMenu; snapMenu = false; showMenu = false"><Icon name="building" /> {{ floorNow.label }} <Icon name="chevron-down" :size="11" class="dd" /></button>
        <span v-if="floorMenu" class="dropmenu left floors" @mouseleave="floorMenu = false">
          <span class="mh">Floors · top to bottom</span>
          <button v-for="f in [...floors].reverse()" :key="f.id" class="two" :class="{ on: f.id === floorNow.id }" @click="pickFloor(f)">
            <span class="ic"><Icon :name="f.ground ? 'house' : f.y > 0 ? 'arrow-up' : 'arrow-down'" /></span><span><b>{{ f.label }}</b><br><small>at {{ f.y }} m · {{ f.count }} {{ f.count === 1 ? "thing" : "things" }} of the plan</small></span>
          </button>
          <button @click="A.addFloor('above')"><Icon name="plus" /> A floor above</button>
          <button @click="A.addFloor('below')"><Icon name="plus" /> A floor below</button>
          <button title="A new floor on top, with this floor's walls, rooms, landings and fences" @click="A.copyFloor(floorNow.id, 'above')"><Icon name="copy" /> Copy this floor above</button>
          <button title="A new floor under the others, with this floor's walls, rooms, landings and fences" @click="A.copyFloor(floorNow.id, 'below')"><Icon name="copy" /> Copy this floor below</button>
          <hr>
          <span class="mh">{{ floorNow.label }}</span>
          <label class="fl">Name<input :value="floorNow.label" @change="A.setFloor(floorNow.id, { label: $event.target.value.trim() || floorNow.label })"></label>
          <label class="fl" :title="floorNow.ground ? 'The ground floor is at 0' : 'Where its floor is, from the ground floor (m)'">Height<input type="number" step="0.05" :value="floorNow.y" :disabled="floorNow.ground" @change="floorNum(floorNow.id, 'y', $event.target.value)"> m</label>
          <label class="fl" title="How high its outside walls are (empty: as the scene's walls)">Walls<input type="number" step="0.05" min="0.5" :value="floorNow.h ?? ''" placeholder="usual" @change="floorNum(floorNow.id, 'h', $event.target.value, 0.4)"> m</label>
          <button v-if="!floorNow.ground" :disabled="floorNow.count > 0" :title="floorNow.count ? 'Move or delete what\'s on it first' : ''" @click="A.removeFloor(floorNow.id)"><Icon name="trash" /> Delete this floor</button>
        </span>
      </span>
      <span v-if="state.doc === 'asset' && hasPeople()" class="grp drop" title="The cat: how they stand, sit or lie by it, and where">
        <button class="hb bd" @click="catMenu = !catMenu; snapMenu = false; showMenu = false"><Icon name="cat" /> {{ plainLabel(REF_POSES[state.refCat.pose]?.label) }} <Icon name="chevron-down" :size="11" class="dd" /></button>
        <span v-if="catMenu" class="dropmenu left"@mouseleave="catMenu = false">
          <span class="mh">Where</span>
          <button :class="{ on: !state.refCat.inside }" @click="state.refCat.inside = false"><Icon name="arrow-left" /> Beside it</button>
          <button :class="{ on: state.refCat.inside }" title="In its middle, facing its front: to sit on it, lie in it" @click="state.refCat.inside = true">⊙ In its middle</button>
          <span class="mh">Pose</span>
          <button v-for="(p, id) in REF_POSES" :key="id" :class="{ on: state.refCat.pose === id }" @click="state.refCat.pose = id; catMenu = false">{{ p.label }}</button>
        </span>
      </span>
      <span v-if="state.doc === 'scene' && (state.mode === 'lights' || state.lit.night > 0)" class="night" title="See it by day or at night (only here: the file keeps its own light)">
        <span><Icon name="sun" /></span><input v-model.number="state.lit.night" type="range" min="0" max="1" step="0.05" aria-label="Day to night"><span><Icon name="moon" /></span>
        <button v-if="state.lit.night > 0" class="hb" title="Back to day" @click="state.lit.night = 0"><Icon name="x" /></button>
        <button v-if="state.lit.off.length" class="hb bd" title="Every light on again (only here)" @click="state.lit.off = []"><Icon name="lightbulb" /> All on</button>
      </span>
      <label v-if="state.tool === 'room' || state.tool === 'roomPoly'" class="opt" title="Inside walls round it too (not where there's one already)"><input v-model="state.roomWalls" type="checkbox"> with walls</label>
      <span class="sp" />
      <span v-if="!docEntry(state.doc)?.asScene && state.doc !== 'material'" class="grp drop" title="Snapping (Shift Tab: on / off · while moving: Ctrl the other way, Shift free)">
        <button class="hb" :class="{ on: state.snap.on }" aria-label="Snapping on or off" @click="state.snap.on = !state.snap.on"><Icon name="magnet" /></button>
        <button class="hb bd" @click="snapMenu = !snapMenu; showMenu = false"><Icon :name="SNAP_TO[state.snap.to][0]" /> {{ SNAP_TO[state.snap.to][1] }} <Icon name="chevron-down" :size="11" class="dd" /></button>
        <span v-if="snapMenu" class="dropmenu right" @mouseleave="snapMenu = false">
          <label><input v-model="state.snap.on" type="checkbox"> Snapping <kbd>Shift Tab</kbd></label>
          <span class="mh">Onto</span>
          <button v-for="(t, k) in SNAP_TO" :key="k" class="two" :class="{ on: state.snap.to === k }" @click="state.snap.to = k; state.snap.on = true; snapMenu = false">
            <span class="ic"><Icon :name="t[0]" /></span><span><b>{{ t[1] }}</b><br><small>{{ t[2] }}</small></span>
          </button>
          <span class="mh">While moving</span>
          <span class="note"><kbd>Ctrl</kbd> the other way · <kbd>Shift</kbd> free</span>
          <template v-if="state.mode === 'walls'">
            <span class="mh">Drawing the plan</span>
            <label class="fl">Grid<select :value="state.planSnap.grid" @change="state.planSnap.grid = Number($event.target.value)"><option v-for="g in [0.01, 0.05, 0.1, 0.25, 0.5]" :key="g" :value="g">{{ g * 100 }} cm</option></select></label>
            <label class="fl">Turns by<select :value="state.planSnap.angle" @change="state.planSnap.angle = Number($event.target.value)"><option v-for="a in [5, 15, 30, 45, 90]" :key="a" :value="a">{{ a }}°</option></select></label>
          </template>
        </span>
      </span>
      <span class="sepv" />
      <button class="hb bd" :class="{ on: state.playing }" title="Run the scene: the locals, what moves on its own (Space)" @click="state.playing = !state.playing"><Icon :name="state.playing ? 'pause' : 'play'" /> {{ state.playing ? "Stop" : "Play" }}</button>
      <button v-if="tlOf() && (state.doc === 'scene' || state.doc === 'asset')" class="hb rec" :class="{ on: state.tl.auto }" title="Auto key: moving a named thing keys it at the playhead (I keys what's picked by hand)" aria-label="Auto key" @click="state.tl.auto = !state.tl.auto"><Icon name="circle-dot" /></button>
      <span class="sepv" />
      <span class="grp drop">
        <button class="hb bd" title="What's shown in the view, and framing" @click="showMenu = !showMenu; snapMenu = false"><Icon name="eye" /> <Icon name="chevron-down" :size="11" class="dd" /></button>
        <span v-if="showMenu" class="dropmenu right" @mouseleave="showMenu = false">
          <template v-if="state.doc === 'scene' && state.mode !== 'paths'">
            <label><input v-model="state.show.paths" type="checkbox"> <Icon name="footprints" /> Paths</label>
            <label><input v-model="state.show.spots" type="checkbox"> <Icon name="armchair" /> Spots</label>
            <label><input v-model="state.show.places" type="checkbox"> <Icon name="map-pin" /> Places</label>
          </template>
          <label v-if="state.doc === 'scene' && state.mode === 'things'" title="The cameras, the sun, the lights"><input v-model="state.show.stage" type="checkbox"> <Icon name="clapperboard" /> Stage</label>
          <label v-if="state.scene?.roofs" title="Hidden: look in from above"><input v-model="state.show.roofs" type="checkbox"> <Icon name="house" /> Roofs</label>
          <template v-if="state.doc === 'scene'">
            <label><input v-model="state.show.furniture" type="checkbox"> <Icon name="armchair" /> Furniture</label>
            <label><input v-model="state.show.walls" type="checkbox"> <Icon name="brick-wall" /> Walls</label>
            <label title="Columns, beams, terraces, pools, beds, fences, roads"><input v-model="state.show.outdoor" type="checkbox"> <Icon name="tree" /> Outdoors</label>
            <label><input v-model="state.show.dims" type="checkbox"> <Icon name="ruler" /> Measurements</label>
          </template>
          <label><input v-model="state.show.grid" type="checkbox"> # Grid</label>
          <hr>
          <button @click="frame(); showMenu = false"><Icon name="focus" /> Frame what's picked <kbd>F</kbd></button>
          <button @click="vp?.frameAll(); showMenu = false"><Icon name="focus" /> Frame all of it <kbd>Home</kbd></button>
          <button v-if="state.hidden.length" @click="state.hidden = []; showMenu = false"><Icon name="eye" /> Show all hidden <kbd>Alt H</kbd></button>
        </span>
      </span>
    </div>

    <div class="stage" :class="{ look: look && state.doc === 'scene' }">
      <div ref="el" class="canvas" />
      <div v-if="screenBox" class="camscreen" aria-hidden="true"><i :style="screenBox"><b>{{ shapeOf(state.camShape).label }}</b></i></div>
      <!-- the tool column: move / turn / size what's picked, the mode's tools -->
      <div class="toolcol">
        <template v-if="state.doc === 'scene' && state.mode === 'walls'">
          <button :class="{ on: state.tool === 'wall' }" title="Draw walls: click where one starts, then where it ends; it goes on from there (Esc stops)" @click="tool('wall')"><Icon name="brick-wall" /></button>
          <button :class="{ on: state.tool === 'room' }" title="Draw a room: click two opposite corners" @click="tool('room')"><Icon name="square" /></button>
          <button :class="{ on: state.tool === 'door' }" title="Doors: click on a wall where one goes (Esc stops)" @click="tool('door')"><Icon name="door-open" /></button>
          <button :class="{ on: state.tool === 'window' }" title="Windows: click on a wall where one goes (Esc stops)" @click="tool('window')"><Icon name="app-window" /></button>
          <button :class="{ on: state.tool === 'arch' }" title="Arches (an opening with a round top, no door): click on a wall where one goes (Esc stops)" @click="tool('arch')"><Icon name="frame" /></button>
          <button :class="{ on: state.tool === 'roofPoly' }" title="A roof of any shape: click its corners (round the walls), the first one again (or Enter) to close it" @click="tool('roofPoly')"><Icon name="tent" /></button>
          <button :class="{ on: state.tool === 'roof' }" title="A roof: click two opposite corners (over the outside walls)" @click="tool('roof')"><Icon name="house" /></button>
          <button :class="{ on: state.tool === 'measure' }" title="The tape measure: click where it starts and where it ends: the measurement stays on the plan (the outline lists them)" @click="tool('measure')"><Icon name="ruler" /></button>
          <button :class="{ on: state.tool === 'roomPoly' }" title="A room of any shape: click its corners one by one, the first one again (or Enter) to close it" @click="tool('roomPoly')"><Icon name="pentagon" /></button>
          <button :class="{ on: state.tool === 'roomFill' }" title="A room from the walls: click inside walls that close it off all round" @click="tool('roomFill')"><Icon name="paint-bucket" /></button>
          <button :class="{ on: state.tool === 'slab' }" title="A floor with no room (a landing, a terrace): click two opposite corners" @click="tool('slab')"><Icon name="square-dashed" /></button>
          <button :class="{ on: state.tool === 'column' }" title="Columns: click where each one stands (Esc stops)" @click="tool('column')"><Icon name="landmark" /></button>
          <button :class="{ on: state.tool === 'beam' }" title="A beam: click where it starts and where it ends (under the floor above)" @click="tool('beam')"><Icon name="minus" /></button>
          <button :class="{ on: state.tool === 'terrace' }" title="A terrace: click its corners, the first one again (or Enter) to close it" @click="tool('terrace')"><Icon name="rectangle" /></button>
          <button :class="{ on: state.tool === 'pool' }" title="A pool: click its corners, the first one again (or Enter) to close it" @click="tool('pool')"><Icon name="pool" /></button>
          <button :class="{ on: state.tool === 'bed' }" title="A garden bed: click its corners, the first one again (or Enter) to close it" @click="tool('bed')"><Icon name="flower" /></button>
          <!-- the plugins' tools for the plan (docs/plugins.md: tool) -->
          <button v-for="x in slotEntries('tool', (e) => e.mode === 'walls')" :key="x.entry.id" :class="{ on: state.tool === x.entry.id }" :title="x.entry.tip || x.entry.label" @click="tool(x.entry.id)"><Icon :name="x.entry.icon" /></button>
          <button :class="{ on: state.tool === 'road' }" title="A road (a walkway, a path, a small road, a street): click point by point, Enter (or the last point again) to finish" @click="tool('road')"><Icon name="road" /></button>
          <button :class="{ on: state.tool === 'stairs' }" title="Stairs: click where their foot is (then turn them: R)" @click="tool('stairs')"><Icon name="stairs" /></button>
        </template>
        <template v-else-if="state.doc === 'scene' && state.mode === 'ground'">
          <button :class="{ on: state.tool === 'outline' }" title="Draw its outline: click point by point; click the first one again (or Enter) to close it" @click="tool('outline')"><Icon name="pencil" /></button>
          <button :class="{ on: state.tool === 'paint' }" title="Paint an area (sand, a path, a pond…): click its outline point by point; the first one again (or Enter) closes it" @click="tool('paint')"><Icon name="paintbrush" /></button>
          <button :class="{ on: state.tool === 'sculpt' }" title="Sculpt: drag on the ground (raise, lower, smooth, flatten: on the right)" @click="tool('sculpt')"><Icon name="mountain" /></button>
        </template>
        <template v-else-if="state.doc === 'scene' && state.mode === 'cameras'">
          <button title="A camera where the view is now" @click="addCamera(vp?.cameraPose())"><Icon name="camera" /></button>
        </template>
        <template v-else-if="state.doc === 'scene' && state.mode === 'lights'">
          <button title="A light: a bulb 2 m over the 3D cursor (Shift right-click puts the cursor)" @click="newLight('point')"><Icon name="lightbulb" /></button>
          <button title="A spot light: shining down on the 3D cursor" @click="newLight('spot')"><Icon name="spotlight" /></button>
          <button title="A panel light: soft, on the ceiling over the 3D cursor (a window, a screen, a soft box)" @click="newLight('area')"><Icon name="rectangle-horizontal" /></button>
          <button title="Bounce light: the room's light bouncing round, baked round the 3D cursor" @click="newLight('probe')"><Icon name="box" /></button>
        </template>
        <template v-else-if="state.doc === 'scene' && state.mode === 'paths'">
          <button :class="{ on: state.tool === 'node' }" title="Walking points, click by click: each is linked to the one before (click one that's there to link to it; Esc ends a line)" @click="tool('node')"><Icon name="dot" /></button>
          <button :class="{ on: state.tool === 'walkcheck' }" title="Check a walk: click a walking point, then another: the way someone would go, there and back" @click="tool('walkcheck')"><Icon name="compass" /></button>
          <button :class="{ on: state.tool === 'link' }" title="Link: click a walking point (or a place), then the next one… (Esc ends)" @click="tool('link')"><Icon name="link" /></button>
          <button :class="{ on: state.placing === '@spot' }" title="A spot: where someone stays (click where; it comes from the nearest walking point)" @click="placeNew('@spot')"><Icon name="armchair" /></button>
          <button :class="{ on: state.placing === '@place' }" title="A place: a named point the app puts things at (click where: on the floor or on something)" @click="placeNew('@place')"><Icon name="map-pin" /></button>
        </template>
      </div>
      <!-- the view's floating toolbar (the one glass thing): move, turn, size what's picked; add at the 3D cursor -->
      <div v-if="(state.sel && state.sel.kind !== 'scene') || state.doc === 'scene' || state.doc === 'asset'" class="glassbar" role="toolbar" aria-label="Move, turn, size, add">
        <template v-if="state.sel && state.sel.kind !== 'scene'">
          <button :class="{ on: gizmo === 'translate' }" title="Arrows: move (G)" aria-label="Move (G)" @click="setGizmo('translate')"><Icon name="move" :size="17" /></button>
          <button :class="{ on: gizmo === 'rotate' }" title="Rings: turn (R)" aria-label="Turn (R)" @click="setGizmo('rotate')"><Icon name="rotate-cw" :size="17" /></button>
          <button :class="{ on: gizmo === 'scale' }" title="Handles: size, parts and groups (S)" aria-label="Size (S)" @click="setGizmo('scale')"><Icon name="scaling" :size="17" /></button>
          <i v-if="state.doc === 'scene' || state.doc === 'asset'" />
        </template>
        <button v-if="state.doc === 'scene' || state.doc === 'asset'" title="Add something at the 3D cursor (Shift A)" aria-label="Add (Shift A)" @click="view3.add?.()"><Icon name="plus" :size="18" /></button>
      </div>
      <div v-if="outlined" class="outline">
        <b>{{ outlined.md.kind === "lathe" ? "Its outline: spun round the dashed line" : "Its outline, seen from the front" }}</b>
        <canvas :key="`${outlined.name}/${outlined.md.kind}`" ref="outlineEl" />
        <small>Drag a point · click the line: a new one · double-click: corner or round · right-click: delete it · <kbd>Shift</kbd> free</small>
      </div>
      <p v-if="modal" class="live">{{ modal.op }} <b>{{ modal.text }}</b>{{ modal.typed ? ` (typed ${modal.typed})` : "" }}</p>
      <p v-if="state.tl.cam && state.doc === 'scene'" class="through"><Icon name="camera" /> Through {{ typeof state.tl.cam === "string" ? state.tl.cam : "the camera" }} (at the playhead, as keyed) <button class="back" title="Back to the editor's view (Esc, or 0)" @click="state.tl.cam = false"><Icon name="undo-2" :size="13" /> Back</button></p>
      <pre v-if="state.error || failed" class="error">{{ state.error || failed }}</pre>
    </div>

    <!-- the keys for what you can do now: in the status bar -->
    <Teleport defer to="#hints">
      <span v-if="modal" class="hint-line"><kbd v-for="a in modal.axes" :key="a" :class="{ on: modal.axis === a }">{{ a.toUpperCase() }}</kbd> along one · type a number · {{ modal.snap ? `snapping ${SNAP_TO[modal.snap][1].toLowerCase()} · ` : "" }}<kbd>Ctrl</kbd> {{ modal.snap ? "no snapping" : "snap" }} · <kbd>Shift</kbd> free · click / <kbd>Enter</kbd> done · right-click / <kbd>Esc</kbd> back</span>
      <span v-else-if="state.mesh?.emode === 'sculpt' && !outlined" class="hint-line"><Icon name="paintbrush" /> Sculpting: drag on it ({{ state.mesh.brush }}) · <kbd>Alt</kbd>-drag or middle-drag turns the view · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> pick again · <kbd>Tab</kbd> done</span>
      <span v-else-if="state.mesh && !outlined" class="hint-line"><Icon name="pencil" /> Its shape: click {{ state.mesh.emode }}s (<kbd>Shift</kbd> more, drag a box) · drag the arrows (<kbd>G</kbd> <kbd>R</kbd> <kbd>S</kbd>) · <kbd>E</kbd> extrude · <kbd>Tab</kbd> done</span>
      <span v-else-if="state.mesh" class="hint-line"><Icon name="pencil" /> Its shape: draw its outline on the right · <kbd>Tab</kbd> done</span>
      <span v-else-if="state.tool === 'outline' || state.tool === 'paint'" class="hint-line">{{ state.draft?.length ? `${state.draft.length} point${state.draft.length === 1 ? "" : "s"}: click the next one · the first one again or ` : `Click the first point of ${state.tool === "outline" ? "the ground's outline" : "the painted area"} · then the next ones · ` }}<kbd>Enter</kbd> closes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'sculpt'" class="hint-line"><Icon name="mountain" /> Drag on the ground: {{ state.brush.kind }} ({{ state.brush.radius }} m wide) · settings on the right · middle-drag turns the view · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'wall'" class="hint-line">{{ state.draft ? "Click where the wall ends (it goes on from there)" : "Click where the wall starts" }} · snaps to the walls' ends and by 15° (<kbd>Shift</kbd>: any way) · <kbd>Esc</kbd> {{ state.draft ? "ends it" : "stops" }}</span>
      <span v-else-if="state.tool === 'node'" class="hint-line"><span class="linkset" title="The links you draw now"><button class="hb" :class="{ on: !state.linkOneWay }" title="Both ways" @click="state.linkOneWay = false"><Icon name="arrow-left-right" /></button><button class="hb" :class="{ on: state.linkOneWay }" title="One way: from the point before to the next" @click="state.linkOneWay = true"><Icon name="arrow-right" /></button><button v-for="[u, ic] in [['walk', 'footprints'], ['run', 'rabbit'], ['cycle', 'bike'], ['drive', 'car']]" :key="u" class="hb" :class="{ on: (state.linkUse || ['walk', 'run', 'cycle']).includes(u) }" :title="`For ${u === 'drive' ? 'cars' : u === 'cycle' ? 'bikes' : u === 'walk' ? 'walking' : 'running'}`" @click="toggleLinkUse(u)"><Icon :name="ic" /></button></span> {{ state.draftNode ? `Click where the next walking point goes (linked to ${state.draftNode}), or an existing one to link to it` : "Click where the first walking point goes (or an existing one, to go on from it)" }} · <kbd>Esc</kbd> {{ state.draftNode ? "ends the line" : "stops" }}</span>
      <span v-else-if="state.tool === 'walkcheck'" class="hint-line walkcheck">
        <button v-for="[u, ic] in [['walk', 'footprints'], ['run', 'rabbit'], ['cycle', 'bike'], ['drive', 'car']]" :key="u" class="hb" :class="{ on: state.walkCheck.by === u }" :title="`Going by ${u}`" @click="state.walkCheck.by = u"><Icon :name="ic" /></button>
        <template v-if="walkResult">
          <b v-if="walkResult.there"><Icon name="check" /> {{ state.walkCheck.from }} <Icon name="arrow-right" /> {{ state.walkCheck.to }}: {{ walkResult.length.toFixed(1) }} m, {{ walkResult.there.length }} points</b>
          <b v-else class="bad"><Icon name="x" /> No way from {{ state.walkCheck.from }} to {{ state.walkCheck.to }}</b>
          · back: <b :class="{ bad: !walkResult.back }">{{ walkResult.back ? "yes" : "no way back (a one-way link?)" }}</b>
        </template>
        <span v-else-if="networkResult">{{ networkResult }}</span>
        <span v-else>{{ state.walkCheck.from ? `From ${state.walkCheck.from}: click where to` : "Click the walking point to start from" }}</span>
        · <button class="hb" title="Check the whole network: points cut off, one-way links with no way back" @click="checkNetwork"><Icon name="stethoscope" /> Check it all</button>
      </span>
      <span v-else-if="state.tool === 'link'" class="hint-line"><span class="linkset" title="The links you draw now"><button class="hb" :class="{ on: !state.linkOneWay }" title="Both ways" @click="state.linkOneWay = false"><Icon name="arrow-left-right" /></button><button class="hb" :class="{ on: state.linkOneWay }" title="One way: from the point before to the next" @click="state.linkOneWay = true"><Icon name="arrow-right" /></button><button v-for="[u, ic] in [['walk', 'footprints'], ['run', 'rabbit'], ['cycle', 'bike'], ['drive', 'car']]" :key="u" class="hb" :class="{ on: (state.linkUse || ['walk', 'run', 'cycle']).includes(u) }" :title="`For ${u === 'drive' ? 'cars' : u === 'cycle' ? 'bikes' : u === 'walk' ? 'walking' : 'running'}`" @click="toggleLinkUse(u)"><Icon :name="ic" /></button></span> {{ state.draftNode ? `Click the point to link ${state.draftNode} to` : "Click a walking point (or a place) to link from" }} · <kbd>Esc</kbd> {{ state.draftNode ? "ends" : "stops" }}</span>
      <span v-else-if="state.tool === 'room'" class="hint-line">{{ state.draft ? "Click the opposite corner" : "Click one corner of the room" }}{{ state.roomWalls ? " (its walls too)" : "" }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'column'" class="hint-line">Click where a column stands · it goes up to the floor above · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'beam'" class="hint-line">{{ state.draft ? "Click where it ends" : "Click where the beam starts" }} · it sits under the floor above · <kbd>Esc</kbd> stops</span>
      <span v-else-if="['terrace', 'pool', 'bed'].includes(state.tool)" class="hint-line">{{ state.draft?.length ? `${state.draft.length} corner${state.draft.length === 1 ? "" : "s"}: click the next one · the first one again or ` : `Click a corner of the ${state.tool === "bed" ? "garden bed" : state.tool} · then the next ones · ` }}<kbd>Enter</kbd> closes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'roofPoly'" class="hint-line">{{ state.draft?.length ? `${state.draft.length} corner${state.draft.length === 1 ? "" : "s"}: click the next one · the first one again or ` : "Click a corner of the roof (round the outside walls) · then the next ones · " }}<kbd>Enter</kbd> closes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'roomPoly'" class="hint-line">{{ state.draft?.length ? `${state.draft.length} corner${state.draft.length === 1 ? "" : "s"}: click the next one · the first one again or ` : "Click a corner of the room · then the next ones · " }}<kbd>Enter</kbd> closes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'measure'" class="hint-line">{{ state.draft ? "Click where it ends" : "Click where it starts" }} · it stays on the plan (the outline lists them) · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'roomFill'" class="hint-line">Click inside walls that close it off all round: the room is made from them · <kbd>Esc</kbd> stops</span>
      <span v-else-if="toolEntry(state.tool)" class="hint-line">
        <component :is="componentOf(toolEntry(state.tool), 'hint')" v-if="toolEntry(state.tool).hint" />
        {{ state.draft?.length ? `${state.draft.length} point${state.draft.length === 1 ? "" : "s"}: click the next one · the last one again or ` : "Click where it starts · then the next points · " }}<kbd>Enter</kbd> finishes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'road'" class="hint-line">
        <select v-model="state.roadKind" class="kindpick" title="What it is"><option v-for="(k, id) in ROAD_KINDS" :key="id" :value="id">{{ k.label }}</option></select>
        {{ state.draft?.length ? `${state.draft.length} point${state.draft.length === 1 ? "" : "s"}: click the next one · the last one again or ` : "Click where it starts · then the next points · " }}<kbd>Enter</kbd> finishes it · <kbd>Esc</kbd> {{ state.draft ? "drops it" : "stops" }}</span>
      <span v-else-if="state.tool === 'slab'" class="hint-line">{{ state.draft ? "Click the opposite corner" : "Click one corner of the floor (a landing, a terrace)" }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'roof'" class="hint-line">{{ state.draft ? "Click the opposite corner" : "Click one corner of the roof (over the outside walls)" }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'stairs'" class="hint-line">Click where the foot of the stairs is (they go up away from it: turn them with <kbd>R</kbd>) · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.tool === 'door' || state.tool === 'window' || state.tool === 'arch'" class="hint-line">Click on a wall where the {{ state.tool }} goes · drag it along the wall afterwards · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.linking" class="hint-line">Click the walking point (or place) to link {{ state.linking }} to · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.placing === '@spot'" class="hint-line">Click where the spot goes{{ state.placeInto ? ` (they come from ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.placing === '@place'" class="hint-line">Click where the place goes (on the floor or on something) · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.placing === '@node'" class="hint-line">Click where the walking point goes{{ state.placeInto ? ` (linked to ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.placing?.startsWith('@mat:')" class="hint-line"><Icon name="palette" /> Click a part: it's made of {{ state.placing.slice(5) }} · <kbd>Esc</kbd> stops</span>
      <span v-else-if="state.placing" class="hint-line">Click where it goes{{ state.placeInto ? ` (in ${state.placeInto})` : "" }} · <kbd>Esc</kbd> to stop</span>
      <template v-else-if="state.settings.hints">
        <span v-if="state.sel && state.sel.kind !== 'scene'" class="hint-line"><kbd>G</kbd> move · <kbd>R</kbd> turn{{ state.sel.kind === "part" || state.sel.kind === "group" ? " · S size" : "" }} · <kbd>Shift</kbd>-click / drag a box: more · <kbd>Ctrl</kbd> <kbd>P</kbd> onto the last one picked · <kbd>Alt</kbd> <kbd>P</kbd> off</span>
        <span v-else-if="state.doc === 'scene' || state.doc === 'asset'" class="hint-line"><kbd>Shift</kbd> <kbd>A</kbd> add at the cursor (<kbd>Shift</kbd>-right-click puts it) · <kbd>F3</kbd> find anything to do · middle-drag turns the view</span>
      </template>
    </Teleport>
  </div>
</template>

<style scoped>
.viewport { position: relative; overflow: hidden; display: flex; flex-direction: column; min-height: 0; padding: 0 8px 8px; }
/* the header strip */
.vhead { position: relative; z-index: 6; display: flex; align-items: center; gap: 4px; height: 42px; flex: none; padding: 0 2px; container-type: inline-size; overflow: clip visible; background: none; }   /* (cut at its sides when narrow; its menus hang below it, over the view) */
.modes { display: flex; align-self: stretch; }
.modes button { display: flex; align-items: center; gap: 6px; flex: none; border: 0; border-right: 1px solid var(--line); background: none; padding: 0 12px; font-weight: 600; color: var(--ink-2); cursor: pointer; white-space: nowrap; }
/* (a narrow view: the modes as icons only; their names in the tooltips) */
@container (max-width: 1180px) { .modes .t { display: none; } .modes button { padding: 0 9px; } }
.modes button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.what { padding: 0 10px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.what small { color: var(--ink-2); font-weight: 400; }
.night { display: flex; gap: 4px; align-items: center; margin-left: 10px; }
.night input { width: 90px; }
.opt { display: flex; gap: 4px; align-items: center; margin-left: 8px; color: var(--ink-2); }
.sp { flex: 1; }
.grp { display: inline-flex; gap: 2px; }
.drop { position: relative; }
.hb { display: inline-flex; flex: none; align-items: center; gap: 5px; height: 28px; min-width: 28px; padding: 0 9px; border: 0; border-radius: 8px; background: none; color: var(--ink); font-weight: 500; cursor: pointer; white-space: nowrap; }
.hb.bd { background: var(--key); box-shadow: var(--key-shadow); }
.hb.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.hb.rec { color: var(--red); }
.hb.rec.on { background: var(--key-down); box-shadow: var(--key-down-shadow); color: var(--active); }
.dd { color: var(--ink-3); font-size: 10px; }
.sepv { width: 1px; height: 16px; background: var(--line); margin: 0 4px; }
.dropmenu.right { right: 0; top: calc(100% + 4px); }
.dropmenu.left { left: 0; top: calc(100% + 4px); }
.dropmenu.floors { min-width: 260px; }
.dropmenu .fl { cursor: default; }
.dropmenu .fl input { width: 0; flex: 1; min-width: 60px; font: inherit; padding: 2px 6px; border: 1px solid var(--line-2); border-radius: 3px; background: var(--panel-2); color: var(--ink); }
.dropmenu .fl input:disabled { opacity: 0.5; }
.dropmenu button:disabled { opacity: 0.45; cursor: default; }
.dropmenu .two { align-items: flex-start; }
.dropmenu .two b { font-weight: 600; }
.dropmenu .ic { width: 16px; text-align: center; }
.dropmenu .note { padding: 2px 8px 6px; color: var(--ink-2); }
.dropmenu input[type=checkbox] { accent-color: var(--accent); }
/* the scene, and what floats over it */
.stage.look { background: #F4EFE6; }   /* (the page's: a project page made by `cat-engine new`) */
/* the stage: a window set into the device */
.stage { position: relative; flex: 1; min-height: 0; overflow: hidden; border-radius: 11px; background: radial-gradient(circle at 50% 40%, var(--stage-2), var(--stage)); box-shadow: inset 0 3px 10px rgba(0,0,0,.45), inset 0 0 0 1px rgba(0,0,0,.25); }
.canvas { position: absolute; inset: 0; }
.canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
/* the mode's tools: a column of keys */
.toolcol { position: absolute; left: 10px; top: 10px; display: flex; flex-direction: column; gap: 4px; padding: 5px; border-radius: 12px; background: var(--float); box-shadow: var(--module-shadow); }
.toolcol:empty { display: none; }
.toolcol button { width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 14px; cursor: pointer; }
.toolcol button:hover { filter: brightness(1.1); }
.toolcol button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.toolcol i { height: 1px; background: var(--line); margin: 2px 3px; }
/* the floating toolbar: glass, at the bottom of the view */
.glassbar { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 4; display: flex; align-items: center; gap: 4px; padding: 6px; border-radius: 14px;
  background: var(--glass); backdrop-filter: blur(16px) saturate(130%); -webkit-backdrop-filter: blur(16px) saturate(130%); border: 1px solid var(--glass-line); box-shadow: 0 10px 26px rgba(0,0,0,.3); }
.glassbar button { display: grid; place-items: center; width: 36px; height: 34px; border: 0; border-radius: 9px; background: none; color: var(--ink); cursor: pointer; }
.glassbar button:hover { background: rgba(255,255,255,.1); }
.glassbar button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.glassbar i { width: 1px; height: 20px; background: var(--glass-line); margin: 0 2px; }
.outline { position: absolute; right: 12px; top: 12px; width: 300px; display: grid; gap: 6px; padding: 10px; background: var(--panel);
  border: 1px solid var(--line-2); border-radius: 4px; box-shadow: var(--shadow); font-size: 12px; }
.outline canvas { width: 100%; height: 300px; border: 1px solid var(--line); border-radius: 3px; background: #FFFDF8; cursor: crosshair; }
.outline small { color: var(--ink-2); }
/* G / R / S going on: how far, by the mouse */
.live { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); margin: 0; padding: 4px 12px; border-radius: 4px; background: var(--hot); color: var(--hot-ink); font-weight: 600; white-space: nowrap; }
.through { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); margin: 0; padding: 4px 12px; border-radius: 4px; background: var(--accent); color: var(--accent-ink); font-size: 12px; font-weight: 600; }
.through { display: flex; align-items: center; gap: 8px; z-index: 5; }
.camscreen { position: absolute; inset: 0; z-index: 2; display: grid; place-items: center; overflow: hidden; border-radius: inherit; pointer-events: none; }
.camscreen i { position: relative; box-shadow: 0 0 0 1.5px var(--active), 0 0 0 9999px rgba(10, 10, 12, .72); }
.camscreen b { position: absolute; left: 8px; bottom: 6px; color: var(--active); font: 700 9.5px var(--mono); letter-spacing: .06em; text-transform: uppercase; text-shadow: 0 0 4px #000; }
.through .back { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 11px; font-weight: 600; cursor: pointer; }
.hint-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hint-line kbd.on { background: var(--yellow); color: #1F2433; }   /* (G / R / S: the axis it's going along) */
.hint-line kbd + kbd { margin-left: 2px; }
.error { position: absolute; left: 12px; right: 12px; bottom: 12px; max-height: 40%; overflow: auto; margin: 0; padding: 10px 12px; background: #FFF1EF;
  color: #B3261E; border: 2px solid #D33A2C; border-radius: 4px; font: 12px/1.45 var(--mono); white-space: pre-wrap; }
.linkset { display: inline-flex; gap: 2px; align-items: center; margin-right: 8px; }
.grp.layers .hb:not(.on) { opacity: 0.35; }
.hint-line.walkcheck { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.hint-line .bad { color: #D33A2C; }
</style>
