<script setup>
// The 3D view (viewport.js), kept in step with the store: it rebuilds when the scene changes, follows the selection,
// and turns clicks into picking, moving and placing.
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from "vue";
import { state, select, clone, tlOf, pickFrom, pickMany, unpick, batch, isPicked } from "../store.js";
import { moveItem, nodeNear, addNodeFrom, movePart, moveLocal, movePlace, moveSpot, moveGroup, moveStep, movePlacePoint, moveNode, linkNodes, moveWall, moveWallEnd, moveRoom, addWall, addRoom,
  meshPick, meshMoved, setMesh, CHAR_POSES, setClip, paintPart, addAt, targetName, keyThing, setCamera, setMainCamera, setLighting, setLight, keyCamera, cameraFromView, addOpeningAt, moveOpening, addRoof, moveRoof, addStairs, moveStairs } from "../actions.js";
import { keyValues } from "../commands.js";
import { defaultLook, timelineTime, withCast as castIn, resolveScene } from "@engine/index.js";
import { view } from "../viewapi.js";
import { createOutline } from "@engine/workshops/outline.js";
import { createViewport } from "../viewport.js";

const el = ref(null);
const failed = ref(null);
let vp = null, shownFile = null;
const frame = () => vp?.frame();
// the numpad, like Blender's: 1 front, 3 right, 7 top (Ctrl: back, left, bottom), 5 flat ↔ perspective, 4 6 8 2 turn, . frame
const NUMPAD = { Numpad1: ["front", "back"], Numpad3: ["right", "left"], Numpad7: ["top", "bottom"] };
const TURNS = { Numpad4: [-15, 0], Numpad6: [15, 0], Numpad8: [0, -15], Numpad2: [0, 15] };
const modal = ref(null);   // G / R / S going on: { op, axis, typed, text, axes }
const gizmo = ref("translate");
const setGizmo = (m) => { gizmo.value = m; vp?.setGizmo(m); };
const keys = (e) => {
  // (a row just clicked keeps the focus: its keys are the view's still, but Space is the button's)
  if (e.target.matches?.("input, select, textarea") || (e.key === " " && e.target.matches?.("button")) || state.doc === "move") return;
  if (NUMPAD[e.code]) { e.preventDefault(); vp?.view(NUMPAD[e.code][e.ctrlKey || e.metaKey ? 1 : 0]); return; }
  if (e.code === "Numpad5") { vp?.toggleOrtho(); return; }
  // Numpad 0: through the live camera (and back); Ctrl Numpad 0: the picked camera, the main one, through it;
  // Ctrl Alt Numpad 0: the picked camera (or a new one) where the view is
  if (e.code === "Numpad0" && state.doc === "scene") {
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
      // the 🔗 tool (paths mode): each point clicked is linked to the one before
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
      // ⏺ auto key: a named thing moved is keyed at the playhead (where it stands otherwise doesn't change); the camera too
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
      else if (sel.kind === "stairs") moveStairs(sel.i, c);
      else if (sel.kind === "wall") moveWall(sel.i, c.dx, c.dz);
      else if (sel.kind === "room") moveRoom(sel.id, c.x, c.z);
      else if (sel.kind === "clip") setClip(sel.t, sel.i, { go: [c.x, c.z], face: Math.abs(c.turn) > 0.01 ? c.turn : undefined }, "moved where they go");
    },
    // drawing: a wall goes on from where the last one ended (Esc stops); a room is two corners
    onDraw: (p) => {
      if (state.tool === "stairs") { addStairs(p); state.tool = null; return; }   // (one click: their foot)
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
    },
    // the door or window tool, clicked on a wall (it goes on: Esc stops)
    onOpening: (i, type, along) => addOpeningAt(i, type, along),
    onPlace: (at) => addAt(state.placing, at, state.placeInto),
    // ✏️ editing a mesh's shape: points or faces picked, points moved
    onMeshPick: (ids, add, box) => meshPick(ids, add, box),
    onMeshMoved: (pts, what) => meshMoved(pts, what),
  });
  vp.setShow(state.show);
  vp.setHidden(state.hidden);
  view.vp = vp;
  if (import.meta.env.DEV) window.__vp = vp;   // (for poking at it from the console)
});
onBeforeUnmount(() => { removeEventListener("keydown", keys); vp?.dispose(); });

watch(() => state.version, () => {
  if (!vp || !state.scene) return;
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
watch(() => state.show, (s) => vp?.setShow(s), { deep: true });
watch(() => state.hidden, (h) => vp?.setHidden(h), { deep: true });
watch(() => state.mode, (m) => {
  state.tool = null; state.draft = null; state.draftNode = null; state.placing = null;
  if (m !== "walls" && ["wall", "room", "roof", "stairs"].includes(state.sel?.kind)) select(null);
  if (m === "paths" && ["item", "part", "local", "group"].includes(state.sel?.kind)) select(null);
  vp?.setMode(m);
});
watch(() => [state.tool, state.draft], ([t, d]) => vp?.setTool(t, d ? [...d] : null), { deep: true });
watch(() => state.draft, (d) => { if (!d) state.draftNode = null; });   // (Esc: the chain ends there)
const tool = (t) => { state.draft = null; state.draftNode = null; state.placing = null; state.tool = state.tool === t ? null : t; };
const placeNew = (what) => { state.tool = null; select(null); state.placing = state.placing === what ? null : what; };
// ▶ Play: the locals and what moves on its own run, and the cast walk their steps; stopped, everything goes back to
// its first pose
// (a scene with a timeline: ▶ goes on from the playhead; paused, it shows that moment)
// (an asset: the same, with the animation being shown)
watch(() => state.playing, (on) => {
  if (!vp || !state.scene) return;
  const scene = state.doc === "scene", from = on && timed() ? state.tl.t : 0;
  if (!on && timed() && state.tl.t > 0) seekNow();
  else if (from > 0) vp.seek(forView(clone(state.scene)), from, showing(true));
  else vp.show(on && scene ? withCast(clone(state.scene)) : clone(state.scene), showing(true));
  vp.select(state.sel, state.multi);
  vp.setPlaying(on, from);
});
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
watch(() => state.tl.cam, (on) => vp?.setFollowCamera(on));
watch(() => state.doc, (d) => { if (d !== "scene") state.tl.cam = false; });
// how the file is shown: a scene, an asset on its own, a character in a pose
const showing = (keepCamera) => ({ keepCamera, doc: state.doc, pose: CHAR_POSES[state.charPose], anim: state.anim });
watch(() => state.charPose, () => { if (vp && state.doc === "character") { vp.show(clone(state.scene), showing(true)); vp.setPlaying(state.playing); } });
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
    <div ref="el" class="canvas" />
    <div class="tools">
      <span v-if="state.doc === 'scene'" class="seg">
        <button :class="{ on: state.mode === 'things' }" title="What's in the scene" @click="state.mode = 'things'">🪑 Things</button>
        <button :class="{ on: state.mode === 'walls' }" title="Its plan: rooms, walls, doors, windows" @click="state.mode = 'walls'">🧱 Walls</button>
        <button :class="{ on: state.mode === 'paths' }" title="Where people walk and stay: the walking network, the spots, the places, the routes" @click="state.mode = 'paths'">🚶 Paths</button>
      </span>
      <span v-else-if="state.doc === 'asset'" class="what">🧩 {{ state.scene?.label }} <small>· the 🐱 shows how big it is · blue: its front</small></span>
      <span v-else-if="state.doc === 'material'" class="what">{{ state.scene?.emoji }} {{ state.scene?.label }} <small>· on a ball, a cube, a pot, a board and a wall · grid squares: 10 cm</small></span>
      <span v-else class="what">{{ state.scene?.emoji }} {{ state.scene?.label }} <small>· {{ CHAR_POSES[state.charPose]?.label }}</small></span>
      <template v-if="state.mode === 'walls'">
        <button class="btn" :class="{ on: state.tool === 'wall' }" title="Draw walls: click where one starts, then where it ends; it goes on from there (Esc stops)" @click="tool('wall')">＋ Wall</button>
        <button class="btn" :class="{ on: state.tool === 'room' }" title="Draw a room: click two opposite corners" @click="tool('room')">＋ Room</button>
        <label v-if="state.tool === 'room'" title="Inside walls round it too (not where there's one already)"><input v-model="state.roomWalls" type="checkbox"> with walls</label>
        <button class="btn" :class="{ on: state.tool === 'door' }" title="Doors: click on a wall where one goes (Esc stops)" @click="tool('door')">＋ 🚪</button>
        <button class="btn" :class="{ on: state.tool === 'window' }" title="Windows: click on a wall where one goes (Esc stops)" @click="tool('window')">＋ 🪟</button>
        <button class="btn" :class="{ on: state.tool === 'roof' }" title="A roof: click two opposite corners (over the outside walls)" @click="tool('roof')">＋ 🏠 Roof</button>
        <button class="btn" :class="{ on: state.tool === 'stairs' }" title="Stairs: click where their foot is (then turn them: R)" @click="tool('stairs')">＋ 🪜</button>
      </template>
      <template v-if="state.mode === 'paths'">
        <button class="btn" :class="{ on: state.tool === 'node' }" title="Walking points, click by click: each is linked to the one before (click one that's there to link to it; Esc ends a line)" @click="tool('node')">＋ • Points</button>
        <button class="btn" :class="{ on: state.tool === 'link' }" title="Link: click a walking point (or a place), then the next one… (Esc ends)" @click="tool('link')">🔗 Link</button>
        <button class="btn" :class="{ on: state.placing === '@spot' }" title="A spot: where someone stays (click where; it comes from the nearest walking point)" @click="placeNew('@spot')">＋ 🪑 Spot</button>
        <button class="btn" :class="{ on: state.placing === '@place' }" title="A place: a named point the app puts things at (click where: on the floor or on something)" @click="placeNew('@place')">＋ 📍 Place</button>
      </template>
      <button class="btn" :class="{ on: state.playing }" title="Run the scene: the locals, what moves on its own (Space)" @click="state.playing = !state.playing">{{ state.playing ? "⏸ Stop" : "▶ Play" }}</button>
      <button class="btn" title="Look at what's picked, or at all of it (F or the numpad's . · Home: all of it)" @click="frame">⛶ Frame</button>
      <button v-if="tlOf() && (state.doc === 'scene' || state.doc === 'asset')" class="btn rec" :class="{ on: state.tl.auto }" title="Auto key: moving a named thing keys it at the playhead (I keys what's picked by hand)" @click="state.tl.auto = !state.tl.auto">⏺ Auto key</button>
      <span v-if="state.sel && state.sel.kind !== 'scene'" class="seg" title="What the arrows on it do (or G R S: with the mouse)">
        <button :class="{ on: gizmo === 'translate' }" title="Arrows: move" @click="setGizmo('translate')">✥</button>
        <button :class="{ on: gizmo === 'rotate' }" title="Rings: turn" @click="setGizmo('rotate')">⟳</button>
        <button :class="{ on: gizmo === 'scale' }" title="Handles: size (parts and groups)" @click="setGizmo('scale')">⤢</button>
      </span>
      <template v-if="state.doc === 'scene' && state.mode !== 'paths'">
        <label><input v-model="state.show.paths" type="checkbox"> Paths</label>
        <label><input v-model="state.show.spots" type="checkbox"> Spots</label>
        <label><input v-model="state.show.places" type="checkbox"> Places</label>
      </template>
      <label v-if="state.scene?.roofs" title="Hidden: look in from above"><input v-model="state.show.roofs" type="checkbox"> Roofs</label>
      <label v-if="state.doc === 'scene' && state.mode === 'things'" title="The camera, the sun, the lights"><input v-model="state.show.stage" type="checkbox"> Stage</label>
      <label><input v-model="state.show.grid" type="checkbox"> Grid</label>
    </div>
    <div v-if="outlined" class="outline">
      <b>{{ outlined.md.kind === "lathe" ? "🏺 Its outline: spun round the dashed line" : "💗 Its outline, seen from the front" }}</b>
      <canvas :key="`${outlined.name}/${outlined.md.kind}`" ref="outlineEl" />
      <small>Drag a point · click the line: a new one · double-click: corner ↔ round · right-click: delete it · <kbd>Shift</kbd> free</small>
    </div>
    <p v-if="modal" class="banner">{{ modal.op }} <b>{{ modal.text }}</b>{{ modal.typed ? ` (typed ${modal.typed})` : "" }} · <kbd v-for="a in modal.axes" :key="a" :class="{ on: modal.axis === a }">{{ a.toUpperCase() }}</kbd> along one · type a number · <kbd>Shift</kbd> free · click / <kbd>Enter</kbd> done · right-click / <kbd>Esc</kbd> back</p>
    <p v-else-if="state.mesh?.emode === 'sculpt' && !outlined" class="banner">🖌 Sculpting: drag on it ({{ state.mesh.brush }}) · <kbd>Alt</kbd>-drag or middle-drag turns the view · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> pick again · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.mesh && !outlined" class="banner">✏️ Its shape: click {{ state.mesh.emode }}s (<kbd>Shift</kbd> more, drag a box) · drag the arrows (<kbd>G</kbd> <kbd>R</kbd> <kbd>S</kbd>) · <kbd>E</kbd> extrude · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.mesh" class="banner">✏️ Its shape: draw its outline on the right · <kbd>Tab</kbd> done</p>
    <p v-else-if="state.tool === 'wall'" class="banner">{{ state.draft ? "Click where the wall ends (it goes on from there)" : "Click where the wall starts" }} · snaps to the walls' ends and by 15° (<kbd>Shift</kbd>: any way) · <kbd>Esc</kbd> {{ state.draft ? "ends it" : "stops" }}</p>
    <p v-else-if="state.tool === 'node'" class="banner">{{ state.draftNode ? `Click where the next walking point goes (linked to ${state.draftNode}), or an existing one to link to it` : "Click where the first walking point goes (or an existing one, to go on from it)" }} · <kbd>Esc</kbd> {{ state.draftNode ? "ends the line" : "stops" }}</p>
    <p v-else-if="state.tool === 'link'" class="banner">{{ state.draftNode ? `Click the point to link ${state.draftNode} to` : "Click a walking point (or a place) to link from" }} · <kbd>Esc</kbd> {{ state.draftNode ? "ends" : "stops" }}</p>
    <p v-else-if="state.tool === 'room'" class="banner">{{ state.draft ? "Click the opposite corner" : "Click one corner of the room" }}{{ state.roomWalls ? " (its walls too)" : "" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.tool === 'roof'" class="banner">{{ state.draft ? "Click the opposite corner" : "Click one corner of the roof (over the outside walls)" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.tool === 'stairs'" class="banner">Click where the foot of the stairs is (they go up away from it: turn them with <kbd>R</kbd>) · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.tool === 'door' || state.tool === 'window'" class="banner">Click on a wall where the {{ state.tool }} goes · drag it along the wall afterwards · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.linking" class="banner">Click the walking point (or place) to link {{ state.linking }} to · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing === '@spot'" class="banner">Click where the spot goes{{ state.placeInto ? ` (they come from ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing === '@place'" class="banner">Click where the place goes (on the floor or on something) · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing === '@node'" class="banner">Click where the walking point goes{{ state.placeInto ? ` (linked to ${state.placeInto})` : "" }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing?.startsWith('@mat:')" class="banner">🎨 Click a part: it's made of {{ state.placing.slice(5) }} · <kbd>Esc</kbd> stops</p>
    <p v-else-if="state.placing" class="banner">Click where it goes{{ state.placeInto ? ` (in ${state.placeInto})` : "" }} · <kbd>Esc</kbd> to stop</p>
    <p v-else-if="state.sel && state.sel.kind !== 'scene'" class="banner soft">{{ state.multi.length ? `${state.multi.length + 1} picked · ` : "" }}<kbd>G</kbd> move · <kbd>R</kbd> turn{{ state.sel.kind === "part" || state.sel.kind === "group" ? " · S size" : "" }} · or drag the arrows · <kbd>Shift</kbd>-click / drag a box: more · <kbd>Shift</kbd> no snapping</p>
    <p v-else-if="state.doc === 'scene' || state.doc === 'asset'" class="banner soft"><kbd>Shift</kbd> <kbd>A</kbd> add at the cursor (<kbd>Shift</kbd>-right-click puts it) · <kbd>F3</kbd> find anything to do · middle-drag turns the view</p>
    <p v-if="state.tl.cam && state.doc === 'scene'" class="through">📷 Through {{ typeof state.tl.cam === "string" ? state.tl.cam : "the camera" }} (at the playhead, as keyed) · <kbd>Numpad 0</kbd> back</p>
    <pre v-if="state.error || failed" class="error">{{ state.error || failed }}</pre>
  </div>
</template>

<style scoped>
.viewport { position: relative; overflow: hidden; background: radial-gradient(circle at 50% 40%, #FFFDF8, var(--bg)); }
.canvas { position: absolute; inset: 0; }
.canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.tools { position: absolute; top: 10px; left: 10px; display: flex; gap: 10px; align-items: center; background: rgba(255,255,255,.92);
  padding: 5px 10px; border-radius: 999px; box-shadow: 0 1px 4px rgba(0,0,0,.1); font-weight: 600; font-size: 12px; }
.tools label { display: flex; gap: 4px; align-items: center; cursor: pointer; }
.tools .btn { padding: 2px 9px; border-radius: 999px; }
.what small { color: var(--ink-2); font-weight: 500; }
.outline { position: absolute; right: 12px; top: 56px; width: 300px; display: grid; gap: 6px; padding: 10px; background: rgba(255,255,255,.96);
  border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,.15); font-size: 12px; }
.outline canvas { width: 100%; height: 300px; border: 1px solid var(--line); border-radius: 8px; background: #FFFDF8; cursor: crosshair; }
.outline small { color: var(--ink-2); }
.seg { display: inline-flex; background: var(--panel-2); border-radius: 999px; padding: 2px; }
.seg button { border: 0; background: none; padding: 2px 10px; border-radius: 999px; font-weight: 600; cursor: pointer; color: var(--ink-2); }
.seg button.on { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.tools { flex-wrap: wrap; right: 10px; width: max-content; max-width: calc(100% - 20px); }
.banner { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); white-space: nowrap; margin: 0; background: var(--accent); color: #FFF; padding: 5px 12px; border-radius: 999px; font-weight: 600; font-size: 12px; }
.banner.soft { background: rgba(255,255,255,.92); color: var(--ink-2); font-weight: 500; box-shadow: 0 1px 4px rgba(0,0,0,.1); }
.banner kbd { color: var(--ink); }
.banner kbd + kbd { margin-left: 3px; }
.through { position: absolute; top: 56px; left: 50%; transform: translateX(-50%); margin: 0; padding: 4px 12px; border-radius: 999px; background: var(--accent); color: #FFF; font-size: 12px; font-weight: 600; }
.through kbd { color: var(--ink); }
.tools .btn.rec.on { background: var(--red); color: #FFF; border-color: var(--red); }
.banner kbd.on { background: var(--yellow); }   /* (G / R / S: the axis it's going along) */
.error { position: absolute; left: 12px; right: 12px; bottom: 12px; max-height: 40%; overflow: auto; margin: 0; padding: 10px 12px; background: #FFF1EF;
  color: var(--red); border: 2px solid var(--red); border-radius: 10px; font: 12px/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; }
</style>
