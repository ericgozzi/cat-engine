// A scene's timeline (scene-format.md, "The timeline"): an authored sequence played on top of the living scene.
// { length (seconds), loop (default true; false: it plays once and stays at its end, or with end: "still" goes back
//   to how it was), tracks: [
//   { target: "cast:0" | "cast:1" | "local:<name or number>", from: [x, z] (the cast: where they start), clips: [
//       { at, go: [x, z] | [x, z, y] | "<spot, place or walking point>", as: "walk" | "run" | "swim" | "bike" | "climb", face },
//       { at, act: "read", for: seconds, pose, face, props } ] },     people: where they go, what they do, when
//   { target: "<a named thing>", prop: "x" | "y" | "z" | "turnX" | "turnY" | "turnZ" | "scale" | "show", keys: [[t, value], …] },
//   { target: "camera", keys: [[t, { at: [x, y, z], look: [x, y, z] }], …] } ] }
// People's clips become a routine (the steps the walker follows: walk there, stay and do something) timed to the
// clips: they wait for a clip's moment, walking takes as long as walking that far takes. A thing's keys are its
// value at those moments (turns in degrees, x / y / z in metres in its own group's numbers), eased in between.
// The camera's keys are for whoever shows the scene (timelineCamera). No three.js here.
import { go, stay, SPEED } from "./kit.js";
import { resolveScene } from "./data.js";

/** What a thing's key can change, and how. */
export const TIMELINE_PROPS = {
  x: { label: "x (m)", path: ["position", "x"] }, y: { label: "y: up (m)", path: ["position", "y"] }, z: { label: "z (m)", path: ["position", "z"] },
  turnX: { label: "turn x (°)", path: ["rotation", "x"], deg: true }, turnY: { label: "turn round (°)", path: ["rotation", "y"], deg: true },
  turnZ: { label: "turn z (°)", path: ["rotation", "z"], deg: true }, scale: { label: "size (×)", path: ["scale"] }, show: { label: "shown (1 / 0)", path: ["visible"] },
  power: { label: "power (a light's)", path: ["intensity"] },
};
const DEG = Math.PI / 180;

/** The timeline's own time at the scene's time t (looping, or held at its end). */
export function timelineTime(tl, t) {
  const L = tl?.length || 10;
  return tl?.loop === false ? Math.min(Math.max(t, 0), L) : ((t % L) + L) % L;
}
export const trackFor = (tl, target) => (tl?.tracks || []).find((tr) => tr.target === target) || null;
/** A local's track: by their name, else by their number (local:2). */
export const localTrack = (tl, l, i) => (l?.name && trackFor(tl, `local:${l.name}`)) || trackFor(tl, `local:${i}`);

// ── values between keys (numbers, or lists / objects of numbers: the camera's) ──
const smooth = (f) => f * f * (3 - 2 * f);
function mix(a, b, f) {
  if (typeof a === "number") return a + (b - a) * f;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, b?.[i] ?? x, f));
  if (a && typeof a === "object") return Object.fromEntries(Object.entries(a).map(([k, x]) => [k, mix(x, b?.[k] ?? x, f)]));
  return f < 0.5 ? a : b;
}
/** A key track's value at time t: [[t, v], …] (before the first: the first; after the last: the last). */
export function valueAt(keys, t) {
  const ks = [...(keys || [])].sort((a, b) => a[0] - b[0]);
  if (!ks.length) return undefined;
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) { const [t0, v0] = ks[i - 1], [t1, v1] = ks[i]; return mix(v0, v1, t1 > t0 ? smooth((t - t0) / (t1 - t0)) : 1); }
  }
  return ks.at(-1)[1];
}
/** The timeline's camera at the scene's time t: { at: [x, y, z], look: [x, y, z], fov? }, or null (it has none). */
export function timelineCamera(tl, t) {
  const tr = trackFor(tl, "camera");
  return tr?.keys?.length ? valueAt(tr.keys, timelineTime(tl, t)) : null;
}

// ── people: clips → steps ──
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where a "go" points: [x, z] / [x, z, y], or a spot's, a place's or a walking point's name (data: resolveScene's). */
export function clipTarget(to, data) {
  if (Array.isArray(to)) return { x: to[0], z: to[1], y: to[2] || 0 };
  if (typeof to !== "string" || !data) return null;
  const sp = data.spots?.[to];
  if (sp) return { x: sp.x, z: sp.z, y: sp.y || 0, face: sp.rot, pose: sp.pose !== "stand" ? sp.pose : null };
  const pl = data.places?.[to];
  if (pl) return { x: pl.x, z: pl.z, y: pl.y || 0, face: pl.turn || null };
  const nd = data.nodes?.[to];
  return nd ? { x: nd[0], z: nd[1], y: 0 } : null;
}
/**
 * A person's track → { steps (the walker's), spans: [[start, end], …] each clip's, in the timeline's seconds }.
 * start: [x, z, y?] where they are at 0. A clip that comes before the last one is done starts as soon as it can.
 */
export function personSteps(track, { start = [0, 0], length = 10, loop = true, data = null } = {}) {
  const home = { x: start[0], z: start[1], y: start[2] || 0 };
  let c = 0, pos = { ...home }, face = track?.face ?? null, seat = null;
  const steps = [stay(0.001, pos.x, pos.z, "idle", face, "stand", pos.y)], spans = [];
  const clips = [...(track?.clips || [])].map((k, i) => ({ k, i })).sort((a, b) => a.k.at - b.k.at);
  for (const { k, i } of clips) {
    const wait = k.at - c;
    if (wait > 0.005) { steps.push(stay(wait, pos.x, pos.z, "idle", face, seat || "stand", pos.y)); c = k.at; }
    const from = c;
    if (k.go !== undefined) {
      const p = clipTarget(k.go, data);
      if (!p) { spans[i] = [from, from]; continue; }
      const as = SPEED[k.as] ? k.as : "walk";
      steps.push(go(p.x, p.z, as, p.y, k.face ?? null));
      c += dist(pos, p) / SPEED[as];
      pos = p;
      face = k.face ?? p.face ?? null;
      seat = p.pose || null;   // (a spot to sit on: what they do there, sitting)
    } else {
      const d = Math.max(0.1, k.for ?? 2);
      if (k.face != null) face = k.face;
      steps.push(stay(d, pos.x, pos.z, k.act || "idle", face, k.pose || seat || "stand", pos.y, k.props || null));
      c += d;
    }
    spans[i] = [from, c];
  }
  if (loop) {   // back where they started, in time for the next round
    const back = dist(pos, home) / SPEED.walk, rest = length - c - back;
    if (rest > 0.005) steps.push(stay(rest, pos.x, pos.z, "idle", face, seat || "stand", pos.y));
    if (back > 0.005) steps.push(go(home.x, home.z, "walk", home.y));
  } else steps.push(stay(1e9, pos.x, pos.z, "idle", face, seat || "stand", pos.y));
  return { steps, spans };
}
/** The cast's start on a scene: its track's from, else the middle (like a new island's). */
export const castStart = (track, n) => track?.from || [n ? 0.35 : -0.35, 0.5];
/** A person's routine from the scene's timeline (null: they have no track). */
export function timelineRoutine(json, track, start) {
  if (!json?.timeline || !track) return null;
  const tl = json.timeline;
  return personSteps(track, { start, length: tl.length || 10, loop: tl.loop !== false, data: resolveScene(json) }).steps;
}

// ── things: their keys, every frame ──
/** How a thing was built, before keys moved it: what a "scale" key multiplies, what going back to still restores. */
export function restOf(o) {
  return (o.userData.rest ??= { position: o.position.clone(), rotation: o.rotation.clone(), scale: o.scale.clone(), visible: o.visible, intensity: o.intensity });
}
/**
 * The thing tracks of a timeline (a scene's, or an asset's animation: the same keys): find(name) → the object.
 * → { apply(tt): each track's value at that moment (the timeline's seconds) set on its thing, reset(): back as they
 * were built, count }. scale is times its own size (a part is a shape stretched to its size).
 */
export function thingTracks(tl, find) {
  const tracks = (tl?.tracks || []).filter((tr) => tr.prop && TIMELINE_PROPS[tr.prop] && tr.keys?.length).map((tr) => ({ tr, o: find(tr.target) })).filter((x) => x.o);
  for (const { o } of tracks) restOf(o);
  return {
    count: tracks.length,
    apply(tt) {
      for (const { tr, o } of tracks) {
        const P = TIMELINE_PROPS[tr.prop], v = valueAt(tr.keys, tt);
        if (tr.prop === "scale") o.scale.copy(restOf(o).scale).multiplyScalar(v);
        else if (tr.prop === "show") o.visible = v >= 0.5;
        else if (tr.prop === "power") { if (o.isLight || o.userData.probe) o.intensity = Math.max(0, v) * (o.userData.lampPower ?? 1); }   // (times the look's lamps)
        else o[P.path[0]][P.path[1]] = P.deg ? v * DEG : v;
      }
    },
    reset() {
      for (const { o } of tracks) { const r = restOf(o); o.position.copy(r.position); o.rotation.copy(r.rotation); o.scale.copy(r.scale); o.visible = r.visible; if (o.isLight || o.userData.probe) o.intensity = r.intensity; }
    },
  };
}
/**
 * Plays a scene's thing tracks: find(name) → the object (loadScene's find). → tick(dt): its own clock (from when the
 * scene was built), each track's value at that moment set on its thing. Once (loop: false), at its end it stays,
 * or with end: "still" everything goes back to how it was built.
 */
export function timelinePlayer(tl, find) {
  const things = thingTracks(tl, find), L = tl?.length || 10;
  let t = 0;
  function apply() {
    if (tl?.loop === false && tl.end === "still" && t > L) return things.reset();
    things.apply(timelineTime(tl, t));
  }
  return { tick(dt) { t += dt; apply(); }, get time() { return t; }, count: things.count };
}
