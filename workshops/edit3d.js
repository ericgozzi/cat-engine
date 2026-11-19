// Moving and turning things with the mouse in the workshops: three.js's TransformControls (the arrows and the ring),
// snapping (5 cm / 15°, hold Shift for free, Ctrl: the other way), and saving through engine/server.mjs (POST /__set) with an undo list.
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";

/**
 * createMover({ camera, dom, scene, orbit, onStart(obj), onDrag(obj), onCommit(obj), step }) → mover
 * mover.attach(obj, { move, turn, lift, tilt, size }) shows the gizmo on obj; which handles it shows: move (x, z),
 * lift (y), turn (round y), tilt (round x and z too), size (the "scale" mode: stretch it, key S); rings: "xz" = just
 * those turning rings (a joint that only bends one way).
 * When a drag ends, onCommit(obj) is called (to save). The orbit camera is paused while dragging.
 * step = the snap for moving (0.05 = 5 cm), turnStep = for turning (degrees), space: "world" or "local" (the object's own axes),
 * keys: false = W / G / R / S don't switch the gizmo (the editor has them move, turn and size instead).
 */
export function createMover({ camera, dom, scene, orbit, onStart, onDrag, onCommit, step = 0.05, turnStep = 15, space = "world", keys: modeKeys = true }) {
  const tc = new TransformControls(camera, dom);
  tc.setSpace(space);
  const helper = tc.getHelper();
  helper.userData.overlay = true;
  scene.add(helper);
  let snap = true, snapMove = true, mode = "translate", allow = { move: true, lift: true, turn: true }, endedAt = 0;
  const free = { move: true, lift: true, turn: true, tilt: false, size: false, rings: null };
  const held = { shift: false, ctrl: false };
  const applySnap = () => {
    const on = snap !== held.ctrl && !held.shift;
    tc.setTranslationSnap(on && snapMove ? step : null);
    tc.setRotationSnap(on ? THREE.MathUtils.degToRad(turnStep) : null);
  };
  const handles = () => {
    if (mode === "rotate" && allow.rings) Object.assign(tc, { showX: allow.rings.includes("x"), showY: allow.rings.includes("y"), showZ: allow.rings.includes("z") });
    else if (mode === "rotate") Object.assign(tc, { showX: allow.tilt, showY: allow.turn, showZ: allow.tilt });
    else if (mode === "scale") Object.assign(tc, { showX: allow.size, showY: allow.size, showZ: allow.size });
    else Object.assign(tc, { showX: allow.move, showY: allow.lift, showZ: allow.move });
  };
  tc.addEventListener("dragging-changed", (e) => {
    if (orbit) orbit.enabled = !e.value;
    if (e.value && tc.object) onStart?.(tc.object);
    if (!e.value) { endedAt = performance.now(); if (tc.object) onCommit?.(tc.object); }
  });
  tc.addEventListener("objectChange", () => tc.object && onDrag?.(tc.object));
  const keys = (e) => {
    if (e.target.matches?.("input, select, textarea")) return;
    if (e.key === "Shift" || e.key === "Control") { held[e.key === "Shift" ? "shift" : "ctrl"] = true; applySnap(); }
    if (!tc.object || !modeKeys) return;
    if (e.key === "w" || e.key === "g") api.setMode("translate");
    if (e.key === "r") api.setMode("rotate");
    if (e.key === "s" && allow.size && !e.ctrlKey && !e.metaKey) api.setMode("scale");
  };
  const keyUp = (e) => { if (e.key === "Shift" || e.key === "Control") { held[e.key === "Shift" ? "shift" : "ctrl"] = false; applySnap(); } };
  addEventListener("keydown", keys);
  addEventListener("keyup", keyUp);
  applySnap();

  const api = {
    attach(obj, can = {}) {
      allow = { ...free, ...can };
      if (mode === "scale" && !allow.size) { mode = "translate"; tc.setMode(mode); }
      tc.attach(obj); handles();
    },
    detach() { tc.detach(); },
    get object() { return tc.object; },
    setMode(m) { mode = m; tc.setMode(m); handles(); },
    get mode() { return mode; },
    /** What the attached one may do: { move, lift, turn, tilt, size, rings }. */
    get allow() { return allow; },
    /** Snapping on (Shift held: off)? */
    get snapping() { return snap; },
    /** The handle being dragged: "X", "Y", "Z", "XY", "XZ", "YZ", "XYZ"… (null: none). */
    get axis() { return tc.axis; },
    /** The view's camera changed (perspective :arrow-left-right: orthographic). */
    setCamera(c) { tc.camera = c; },
    /** Snapping on or off; move: false = moving isn't snapped by steps (only turning: the caller snaps moves its own way). */
    setSnap(on, { move = true } = {}) { snap = on; snapMove = move; applySnap(); },
    /** true while dragging, and just after (so the click that ends a drag doesn't select something else) */
    busy: () => tc.dragging || tc.axis !== null || performance.now() - endedAt < 250,
    dispose() { removeEventListener("keydown", keys); removeEventListener("keyup", keyUp); tc.detach(); helper.parent?.remove(helper); tc.dispose(); },
  };
  return api;
}

/** Save settings into an item file: POST /__set { file, props } (engine/server.mjs). more: { header, atEnd } (see there). */
export async function saveProps(file, props, more = {}) {
  const r = await fetch("/__set", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file, props, ...more }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `saving failed (${r.status})`);
}

/** An undo list of { file, props } (what to write back). */
export function createUndo(onChange) {
  const stack = [];
  return {
    push(entry) { stack.push(entry); if (stack.length > 50) stack.shift(); onChange?.(stack.length); },
    async undo() {
      const e = stack.pop();
      onChange?.(stack.length);
      if (e) await saveProps(e.file, e.props);
      return e;
    },
    get size() { return stack.length; },
  };
}
