// A scene file as data (the format: engine/docs/scene-format.md): what's where, without building anything. Rooms,
// spots and places (gathered from the scene and from every layout item, moved and turned with it), the walking
// network and a way to walk it, and a check that a file makes sense. No three.js here: an app can read a scene
// before the 3D has loaded, and the dev server checks the files with it.
import { lookProblems, LOOK_PROPS } from "./look.js";
import { filterProblems, FILTER_PROPS } from "./filters.js";
import { isEase, EASES, markerProblems } from "./keys.js";
import { pluginList, fieldOwner, knownOwner, service, providerOf, usesPlugin, provideFloors } from "../core/plugins.js";
import "../plugins.js";   // (the plugins the engine comes with: their fields are scene settings)
import { nodesProblems } from "../core/nodes.js";

export const FORMAT = 1;

/** Where a point of a layout item ends up in the scene: [x, z] in its own numbers → the scene's, as its group is placed. */
export function placer(item) {
  const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t);
  return { turn: t, lift: item.y || 0, at: (x, z) => [item.x + x * c + z * s, item.z - x * s + z * c] };
}
// the scene's numbers → a layout item's own (placer's reverse)
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
function unplace(item, x, z) {
  const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t), dx = x - item.x, dz = z - item.z;
  return [r3(dx * c - dz * s), r3(dx * s + dz * c)];
}
const xz = (from, to, x, z) => { const [wx, wz] = from ? placer(from).at(x, z) : [x, z]; return to ? unplace(to, wx, wz) : [r3(wx), r3(wz)]; };
const turnOf = (it) => it?.turn || 0;
// a place's point ([x, z] | [x, y, z] | { at, … }) from one frame to another
function reframePoint(v, from, to) {
  const o = Array.isArray(v) ? { at: v } : v || {}, at = o.at || [0, 0];
  const [x, z] = xz(from, to, at[0], at[at.length - 1]), y = r3((at.length === 3 ? at[1] : 0) + (from?.y || 0) - (to?.y || 0));
  const next = !y ? [x, z] : [x, y, z];
  return Array.isArray(v) ? next : { ...o, at: next };
}
const REFRAME = {
  // (a spot's y is the scene's, on a thing too: see spot())
  spots: (v, from, to) => {
    const sp = { ...v, at: xz(from, to, ...(v.at || [0, 0])) };
    if (v.face !== undefined && v.face !== null) sp.face = r3(v.face + turnOf(from) - turnOf(to));
    return sp;
  },
  nodes: (v, from, to) => xz(from, to, v[0], v[1]),
  places: (v, from, to) => {
    // (a plain [x, z] keeps its plain form unless it would turn: then { at, turn }, so it faces the way it did)
    const turn = r3(turnOf(from) - turnOf(to));
    if (Array.isArray(v)) return turn ? { at: reframePoint(v, from, to), turn } : reframePoint(v, from, to);
    const out = { ...v };
    if (v.at || !v.points) out.at = reframePoint(v.at || [0, 0], from, to);
    if (v.points) out.points = v.points.map((p) => reframePoint(p, from, to));
    const t = r3((v.turn || 0) + turnOf(from) - turnOf(to));
    if (t) out.turn = t; else delete out.turn;
    return Object.keys(out).length === 1 && out.at ? out.at : out;   // (just where: plain again)
  },
};
/**
 * A spot, a walking point or a place (key: "spots" | "nodes" | "places", v: its value) moved from one frame to another
 * (from, to: a layout item, or null: the scene's own), staying where it is in the scene: a layout item's own carry
 * them in its numbers, so they move and turn with it (the editor's Ctrl P / Alt P).
 */
export const reframe = (key, v, from, to) => REFRAME[key](v, from || null, to || null);

// Who goes along the walking network's edges (an edge's meta.use; none: people): the core's words for how someone goes
// (character's how), shared with the plugins that add to it (a road's lanes).
export const LANE_USES = ["walk", "run", "cycle", "drive"];

// ── 🧱 Walls that join, rooms of any shape ──────────────────────────────────────────────────────────────
/** How thick a wall is: its own (t), else an outside one 20 cm, an inside one 12. */
export const wallThickness = (w) => (w?.t > 0 ? w.t : w?.kind === "ext" ? 0.2 : 0.12);
const v2 = (p, q) => [q[0] - p[0], q[1] - p[1]];
const unit = (d) => { const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };
const leftOf = (d) => [-d[1], d[0]];   // (its left, going along d, seen from above: x right, z down)
const cross = (p, q) => p[0] * q[1] - p[1] * q[0];
const sameAt = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.011;
/** Is p on wall o, not at its ends (a T: a wall that ends against another's side)? */
function onWall(p, o) {
  const d = v2(o.a, o.b), l = Math.hypot(d[0], d[1]);
  if (l < 1e-6) return false;
  const t = ((p[0] - o.a[0]) * d[0] + (p[1] - o.a[1]) * d[1]) / (l * l);
  return t > 0.001 && t < 0.999 && Math.abs(cross(v2(o.a, p), d)) / l < 0.011;
}
/**
 * How each wall's ends meet the others on its floor: [{ a: { l, r }, b: { l, r } }], one a wall: how far its left side
 * (l: left going from a to b) and its right side (r) reach past that end (m; less than 0: they stop short of it). Two
 * walls at a corner: mitred, each side to the other's; a wall ending against another's side (a T): cut to that side's
 * face; three or more at a point: each reaching past it by half the thickest of the others (they overlap there).
 */
export function wallJoins(json) {
  const walls = json?.walls || [];
  return walls.map((w, i) => {
    const out = {};
    const here = (o) => (o.level ?? null) === (w.level ?? null);
    for (const end of ["a", "b"]) {
      const p = w[end], d = unit(v2(p, end === "a" ? w.b : w.a)), hw = wallThickness(w) / 2, nd = leftOf(d);
      const meet = walls.filter((o, j) => j !== i && here(o) && (sameAt(o.a, p) || sameAt(o.b, p)));
      let plus = 0, minus = 0;   // (how far past the end: the side to d's left, and to its right)
      if (meet.length === 1) {
        const o = meet[0], e = unit(v2(p, sameAt(o.a, p) ? o.b : o.a)), ho = wallThickness(o) / 2, ne = leftOf(e);
        const side = (sg) => {   // (this side of the wall, and the other's side it meets: its left, its right)
          const P1 = [p[0] + sg * hw * nd[0], p[1] + sg * hw * nd[1]], P2 = [p[0] - sg * ho * ne[0], p[1] - sg * ho * ne[1]], k = cross(d, e);
          if (Math.abs(k) < 1e-6) return 0;   // (straight on: they just meet)
          const along = cross(v2(P1, P2), e) / k;
          return Math.max(-3 * Math.max(hw, ho), Math.min(3 * Math.max(hw, ho), -along));
        };
        plus = side(1); minus = side(-1);
      } else if (meet.length > 1) {
        plus = minus = Math.max(...meet.map((o) => wallThickness(o))) / 2;
      } else {
        const host = walls.find((o, j) => j !== i && here(o) && onWall(p, o));
        if (host) {
          const f = unit(v2(host.a, host.b)), nf = leftOf(f), sg = Math.sign(d[0] * nf[0] + d[1] * nf[1]) || 1, ho = wallThickness(host) / 2;
          const Q = [p[0] + sg * ho * nf[0], p[1] + sg * ho * nf[1]];   // (the face of the other wall on our side)
          const side = (s2) => { const P1 = [p[0] + s2 * hw * nd[0], p[1] + s2 * hw * nd[1]], k = cross(d, f); return Math.abs(k) < 1e-6 ? 0 : -cross(v2(P1, Q), f) / k; };
          plus = side(1); minus = side(-1);
        }
      }
      // (going along d from a, its left is the wall's left; from b, the wall's right)
      out[end] = end === "a" ? { l: plus, r: minus } : { l: minus, r: plus };
    }
    return out;
  });
}

/**
 * A room's outline fitted to its walls (as it's built: its floor flush with them, whatever its own numbers say): each
 * edge that runs along a wall of its floor (parallel, within near metres, beside it for a good part) is moved onto
 * that wall's middle line; the corners are where the edges meet again. → { pts (the floor's outline: under the walls to
 * their middle), slab (the outline out to the walls' outer faces: what the floor stands on), fitted (any edge moved) }.
 * An outline it would spoil (half as big, or twice) stays as it was.
 */
export function fitRoomToWalls(pts, walls = [], level = null, near = 0.6) {
  const n = pts.length, here = walls.filter((w) => (w.level ?? null) === (level ?? null) && w.a && w.b);
  if (n < 3 || !here.length) return { pts, slab: pts, fitted: false };
  const ccw = signedArea(pts) > 0;
  // each edge: a line (a point on it, its way) and how far its slab goes past it (the wall's half thickness, or 0)
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % n], u = unit(v2(p, q)), len = Math.hypot(q[0] - p[0], q[1] - p[1]), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let best = null;
    for (const w of here) {
      const f = unit(v2(w.a, w.b)), wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      if (Math.abs(cross(u, f)) > 0.087 || wl < 0.05) continue;   // (more than 5° apart: not along it)
      const d = cross(f, v2(w.a, mid));
      if (Math.abs(d) > near) continue;
      // (beside each other for a good part: the edge's ends along the wall)
      const t0 = (p[0] - w.a[0]) * f[0] + (p[1] - w.a[1]) * f[1], t1 = (q[0] - w.a[0]) * f[0] + (q[1] - w.a[1]) * f[1];
      const overlap = Math.min(Math.max(t0, t1), wl) - Math.max(Math.min(t0, t1), 0);
      if (overlap < 0.3 * len) continue;   // (beside a good part of the edge: a short bit of wall doesn't pull it)
      if (!best || Math.abs(d) < Math.abs(best.d)) best = { d, w, f };
    }
    if (!best) return { at: p, u, face: 0 };
    const same = best.f[0] * u[0] + best.f[1] * u[1] >= 0, fu = same ? best.f : [-best.f[0], -best.f[1]];   // (the wall's way, as the edge goes)
    return { at: best.w.a, u: fu, face: wallThickness(best.w) / 2, moved: Math.abs(best.d) > 1e-4 };
  });
  // a line moved out (away from the room) by its face: the outer side of an edge (the room's inside: left when ccw)
  const outward = (L) => { const nl = leftOf(L.u), sg = ccw ? -1 : 1; return { at: [L.at[0] + sg * nl[0] * L.face, L.at[1] + sg * nl[1] * L.face], u: L.u }; };
  const meet = (A, B, fallback) => { const k = cross(A.u, B.u); if (Math.abs(k) < 1e-6) return fallback; const t = cross(v2(A.at, B.at), B.u) / k; return [A.at[0] + A.u[0] * t, A.at[1] + A.u[1] * t]; };
  const corners = (ls) => ls.map((L, i) => meet(ls[(i - 1 + n) % n], L, pts[i]));
  const fitted = lines.some((L) => L.face > 0);
  if (!fitted) return { pts, slab: pts, fitted: false };
  const P = corners(lines), Q = corners(lines.map(outward));
  const a0 = Math.abs(signedArea(pts)), a1 = Math.abs(signedArea(P));
  if (!(a1 > a0 * 0.5 && a1 < a0 * 2) || P.some((c) => !Number.isFinite(c[0]) || !Number.isFinite(c[1]))) return { pts, slab: pts, fitted: false };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { pts: P.map(([x, z]) => [r3(x), r3(z)]), slab: Q.map(([x, z]) => [r3(x), r3(z)]), fitted: true };
}
/** A room's outline: its points ([[x, z]…]), or its rect's four corners. */
export function roomPoints(r) {
  if (Array.isArray(r?.points) && r.points.length >= 3) return r.points;
  const [x, z, w, d] = r.rect;
  return [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
}
/** How big an outline is (m², always more than 0). */
export function polygonArea(pts) {
  let a = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
const signedArea = (pts) => { let a = 0; for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/** Is x, z inside the outline? */
export function insidePolygon(pts, x, z) {
  let inside = false;
  for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) {
    const [xi, zi] = pts[k], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/** Where an outline's middle is (its centroid). */
export function polygonMiddle(pts) {
  let A = 0, cx = 0, cz = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length], c = p[0] * q[1] - q[0] * p[1]; A += c; cx += (p[0] + q[0]) * c; cz += (p[1] + q[1]) * c; }
  if (Math.abs(A) < 1e-9) return [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
  return [cx / (3 * A), cz / (3 * A)];
}
/**
 * The smallest area closed off by walls around x, z (the walls on that floor: the lines down their middles, cut where one
 * ends against another): its outline [[x, z]…], or null (no walls all round it).
 */
export function roomAround(json, x, z, level = null) {
  const walls = (json?.walls || []).filter((w) => (w.level ?? null) === (level ?? null));
  const key = (p) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`, at = {};
  const node = (p) => { const k = key(p); at[k] ??= [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]; return k; };
  const next = {};
  const link = (p, q) => { const a = node(p), b = node(q); if (a === b) return; (next[a] ??= new Set()).add(b); (next[b] ??= new Set()).add(a); };
  for (const w of walls) {   // (each wall cut where another ends on it)
    const d = v2(w.a, w.b), l2 = d[0] * d[0] + d[1] * d[1];
    const cuts = walls.flatMap((o) => [o.a, o.b]).filter((p) => onWall(p, w)).map((p) => ((p[0] - w.a[0]) * d[0] + (p[1] - w.a[1]) * d[1]) / l2);
    const ts = [0, ...cuts.sort((m, n) => m - n), 1];
    for (let k = 1; k < ts.length; k++) link([w.a[0] + d[0] * ts[k - 1], w.a[1] + d[1] * ts[k - 1]], [w.a[0] + d[0] * ts[k], w.a[1] + d[1] * ts[k]]);
  }
  // each face of the plan: from an edge, at each corner the next edge round to the right
  const ang = (a, b) => Math.atan2(at[b][1] - at[a][1], at[b][0] - at[a][0]);
  const round = Object.fromEntries(Object.entries(next).map(([a, set]) => [a, [...set].sort((p, q) => ang(a, p) - ang(a, q))]));
  const seen = new Set(), faces = [];
  for (const a of Object.keys(round)) for (const b of round[a]) {
    if (seen.has(`${a}>${b}`)) continue;
    const loop = [];
    let u = a, v = b, guard = 0;
    while (!seen.has(`${u}>${v}`) && guard++ < 1000) {
      seen.add(`${u}>${v}`);
      loop.push(at[u]);
      const list = round[v], k = list.indexOf(u), w = list[(k - 1 + list.length) % list.length];
      u = v; v = w;
    }
    if (loop.length >= 3) faces.push(loop);
  }
  // (the ones going round one way are the rooms; the other way, the outside of a group of them)
  // (a wall that ends in the open is gone round both ways: no spike out and back; nor a point on a straight side)
  const clean = (f) => {
    let pts = f, changed = true;
    while (changed && pts.length > 3) {
      changed = false;
      for (let k = 0; k < pts.length; k++) {
        const p = pts[(k - 1 + pts.length) % pts.length], q = pts[k], r = pts[(k + 1) % pts.length];
        if (sameAt(p, r) || Math.abs(cross(v2(p, q), v2(q, r))) < 1e-6) { pts = pts.filter((_, j) => j !== k); changed = true; break; }
      }
    }
    return pts.filter((p, k) => !sameAt(p, pts[(k + 1) % pts.length]));
  };
  const inner = faces.map(clean).filter((f) => f.length >= 3 && signedArea(f) > 1e-6);
  if (x === OUTSIDE) return inner;
  const around = inner.filter((f) => insidePolygon(f, x, z)).sort((p, q) => polygonArea(p) - polygonArea(q));
  return around[0] || null;
}
const OUTSIDE = Symbol("all of them");
/** 🏠 The line round a floor's outside walls (where a roof goes on): the biggest area they close off, or null. */
export function outsideOutline(json, level = null) {
  const ext = { walls: (json?.walls || []).filter((w) => w.kind === "ext") };
  const faces = roomAround(ext, OUTSIDE, 0, level) || [];
  return faces.sort((p, q) => polygonArea(q) - polygonArea(p))[0] || null;
}

// ── Floors (levels) ──────────────────────────────────────────────────────────
// A scene can have floors, one above the other: levels: [{ id, label, y, h }] (y: where its floor is, h: how high its
// walls are, else wallStyle's). Walls, rooms, slabs, stairs and roofs say which one they're on (level: id); without
// one they're on the ground floor (y 0). A scene without levels has just that one.
export const GROUND_LEVEL = { id: "ground", label: "Ground floor", y: 0 };
/** The scene's floors, lowest first: its own, or just the ground floor. */
export function levelsOf(json) {
  const list = Array.isArray(json?.levels) && json.levels.length ? json.levels : [GROUND_LEVEL];
  return [...list].sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
}
/** A floor by its id; no id (or one that isn't there): the ground floor (the one at y 0, else the lowest). */
export function levelOf(json, id) {
  const list = levelsOf(json);
  return (id != null && list.find((l) => l.id === id)) || list.find((l) => (l.y ?? 0) === 0) || list[0];
}
/** Where a thing on that floor stands: its floor's y (a thing with no level: the ground floor's, 0). */
export const levelY = (json, id) => (id == null ? 0 : levelOf(json, id).y ?? 0);
const floorAbove = (json, y) => levelsOf(json).find((l) => (l.y ?? 0) > y + 0.01) || null;
/** How high a floor's walls go: its own (h), else up to the floor above, else the scene's (wallStyle.extH, 2.6 m). */
export function floorHeight(json, id) {
  const l = levelOf(json, id), y = levelY(json, id);
  if (l.h > 0) return l.h;
  const next = floorAbove(json, y);
  return next ? (next.y ?? 0) - y : json?.wallStyle?.extH ?? 2.6;
}
/** How high a wall is: its own height (h), else up to the floor it says (to), else as high as its floor's walls. */
export function wallHeight(json, w) {
  if (w.h > 0) return w.h;
  const to = w.to != null && levelsOf(json).find((l) => l.id === w.to);
  if (to) return Math.max(0.3, (to.y ?? 0) - levelY(json, w.level));
  return floorHeight(json, w.level);
}
/** The floors of a floor (level id) as outlines in the scene's x, z: its rooms' (fitted to their walls: out to their outer faces) and its slabs'. */
export function floorOutlines(json, level) {
  const here = (x) => (x.level ?? null) === (level ?? null) || (level != null && x.level == null && levelOf(json, null).id === level);
  const rooms = Object.values(json.rooms || {}).filter((r) => r && (r.rect || r.points) && here(r)).map((r) => fitRoomToWalls(roomPoints(r), json.walls || [], r.level ?? null).slab);
  const slabs = (json.slabs || []).filter((x) => Array.isArray(x.rect) && here(x)).map((x) => roomPoints(x));
  return [...rooms, ...slabs];
}
/**
 * Everything a scene says is where, in the scene's numbers:
 * { rooms: { id: { id, label, x, z, w, d, floor, tiles, material } }, spots: { name: { x, z, y, rot, face, pose, node, … } },
 *   nodes: { name: [x, z] }, edges: [[a, b]], places: { name: { x, y, z, turn, points: [{ x, y, z, … }], … } },
 *   placeNodes: [names], center: { x, z }, size: { w, d } }
 * A place can be a point of the walking network too: linked (an edge names it) or a spot's node, it's in nodes
 * (placeNodes says which).
 */
const NO_WALKING = Object.freeze({ spots: {}, nodes: {}, edges: [], places: {}, placeNodes: [], ends: [] });
export function resolveScene(json) {
  const rooms = {};
  for (const [id, r] of Object.entries(json.rooms || {})) {
    // (a room of any shape: its outline's box, for what wants one)
    const [x, z, w, d] = Array.isArray(r.points) && r.points.length >= 3 ? (() => { const xs = r.points.map((p) => p[0]), zs = r.points.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs); return [x0, z0, Math.max(...xs) - x0, Math.max(...zs) - z0]; })() : r.rect;
    rooms[id] = { id, label: r.label || id, x, z, w, d, floor: r.floor, tiles: !!r.tiles, material: r.material, level: r.level ?? null, y: levelY(json, r.level), ...(r.points ? { points: r.points } : {}) };
  }
  // 🚶 spots, places, the walking network: the Walking network plugin's (packages/walking), with what the others add
  // (their paths hooks: 🛣 roads' lanes, 🪜 the stairs' lines…); off: none
  const walking = service("walking");
  const walk = walking ? walking.resolve(json, { placer, paths: (j) => pluginList().filter((p) => p.paths && usesPlugin(j, p)).map((p) => p.paths(j) || {}) }) : NO_WALKING;
  const [cx, cz] = json.view?.center || [0, 0], [w, d] = json.view?.size || [0, 0];
  return { rooms, ...walk, center: { x: cx, z: cz }, size: { w, d } };
}

// 🚶 Stays and routes along the walking network: the Walking network plugin's (packages/walking). Off: nobody walks a
// route (they stand where they are), a stay keeps its spot's name.
/** Steps written out → { list: steps that name their spots, spots } (the plugin's splitStays; off: as they are). */
export const splitStays = (list, spots = {}, prefix = "") => service("walking")?.splitStays(list, spots, prefix) ?? { list: list || [], spots: { ...spots } };
/** Where a route moves someone from one spot to another with nothing between: [{ i, from, to, path }] (off: none). */
export const stayGaps = (list, data) => service("walking")?.stayGaps(list, data) ?? [];
/** A route walked along the walking network (off: as it is). */
export const walkRoute = (list, data) => service("walking")?.walkRoute(list, data) ?? list;

/** Which room a point is in (rooms from resolveScene), or null. */
export const roomAt = (rooms, x, z) => Object.values(rooms).find((r) => (r.points ? insidePolygon(r.points, x, z) : x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d))?.id ?? null;

/** The walking network (nodes, edges from resolveScene) → { route(from, to, { strict, by }), nearest(x, z, by) } (the
 *  plugin's; off: no way anywhere: route gives null strict, [] else; nearest null). */
export const walkGraph = (nodes, edges) => service("walking")?.walkGraph(nodes, edges) ?? NO_GRAPH;
const NO_GRAPH = Object.freeze({ route: (a, b, { strict = false } = {}) => (strict ? null : []), nearest: () => null });

/** An older scene file brought up to this format (format 1 is the first: nothing to do yet). */
export function upgradeScene(json) {
  return json.format ? json : { format: FORMAT, ...json };
}

// ── Checking a file ─────────────────────────────────────────────────────────
const KNOWN = new Set(["format", "id", "emoji", "badge", "label", "about", "view", "ground", "levels", "columns", "beams", "terraces", "pools", "beds", "dims", "rooms", "slabs", "walls", "wallStyle", "roofs", "camera", "cameras", "lighting", "lights", "look", "layout",
  "groups", "parts", "meshes", "assets", "materials", "locals", "steps", "steps2", "solo", "props", "motions", "timeline",
  "build", "routine"]);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isPt = (v, n = [2]) => Array.isArray(v) && n.includes(v.length) && v.every(isNum);

/**
 * Problems with a scene: [{ path, message, warn? }] (warn = it still works). assetIds: the ids the library has (to
 * check the layout's), characterIds: the characters there are (a local's look "@grandma"), if you have them.
 */
export function validateScene(json, { assetIds = null, characterIds = null } = {}) {
  const out = [];
  const err = (path, message) => out.push({ path, message });
  const warn = (path, message) => out.push({ path, message, warn: true });
  if (!json || typeof json !== "object" || Array.isArray(json)) return [{ path: "", message: "a scene is a { … } object" }];
  if (json.format !== FORMAT) err("format", `should be ${FORMAT}`);
  if (typeof json.id !== "string" || !json.id) err("id", "missing");
  for (const k of Object.keys(json)) {
    if (KNOWN.has(k) || fieldOwner(k)) continue;
    const p = knownOwner(k);   // (a plugin's that's off in this project: said, and kept as it is)
    if (p) warn(k, `needs the ${p.label || p.id} plugin, off in this project (engine.config.json "plugins"): kept as it is, not shown`);
    else warn(k, "not a scene setting (left over?)");
  }
  // the floors: each with its own id and a height; what's on one names it
  const levelIds = new Set();
  if (json.levels !== undefined) {
    if (!Array.isArray(json.levels)) err("levels", "should be a list of floors: [{ id, label, y }]");
    else json.levels.forEach((l, i) => {
      if (typeof l?.id !== "string" || !l.id) err(`levels[${i}].id`, "missing");
      else if (levelIds.has(l.id)) err(`levels[${i}].id`, `"${l.id}" twice`);
      else levelIds.add(l.id);
      if (l?.y !== undefined && !isNum(l.y)) err(`levels[${i}].y`, "should be a number: where its floor is (m)");
      if (l?.h !== undefined && !(isNum(l.h) && l.h > 0)) err(`levels[${i}].h`, "should be a number above 0: how high its walls are");
    });
  }
  const onLevel = (path, x) => { if (x?.level != null && !levelIds.has(x.level)) err(`${path}.level`, `no floor called "${x.level}" (levels)`); };
  for (const [id, r] of Object.entries(json.rooms || {})) onLevel(`rooms.${id}`, r);
  // a wall up to a floor: one that's there
  (json.walls || []).forEach((x, i) => { if (x?.to != null && !levelIds.has(x.to)) err(`walls[${i}].to`, `no floor called "${x.to}" (levels)`); });
  (json.walls || []).forEach((w, i) => { if (w?.t !== undefined && !(isNum(w.t) && w.t > 0.01)) err(`walls[${i}].t`, "how thick it is (m)"); });
  (json.walls || []).forEach((w, i) => { if (w?.h !== undefined && !(isNum(w.h) && w.h > 0)) err(`walls[${i}].h`, "should be a number above 0: how high it is (m)"); });
  // people with nobody to draw them (the Character plugin off): said, kept in the file
  if ((json.locals?.length || json.steps?.length) && !service("people")) { const p = providerOf("people"); warn(json.locals?.length ? "locals" : "steps", `people: they need the ${p?.label || "Character"} plugin${p ? ", off in this project (engine.config.json \"plugins\")" : ""}: kept as they are, not shown`); }
  // the plugins' fields (🛣 roads, 🚧 fences…): each plugin checks its own
  const helpers = { err, warn, isNum, isPt, onLevel };
  for (const p of pluginList()) for (const [k, f] of Object.entries(p.fields)) if (json[k] !== undefined) f.check(json[k], json, helpers);
  // 🏗 columns (where), beams (from a to b), terraces, pools, beds (an outline each)
  (json.columns || []).forEach((c, i) => { if (!isPt(c?.at)) err(`columns[${i}].at`, "where it is: [x, z]"); if (c?.shape !== undefined && !["round", "square"].includes(c.shape)) err(`columns[${i}].shape`, "round or square"); onLevel(`columns[${i}]`, c); });
  (json.beams || []).forEach((b, i) => { if (!isPt(b?.a) || !isPt(b?.b)) err(`beams[${i}]`, "a and b: [x, z]"); onLevel(`beams[${i}]`, b); });
  for (const k of ["terraces", "pools", "beds"]) (json[k] || []).forEach((t, i) => {
    if (!Array.isArray(t?.points) || t.points.length < 3 || !t.points.every((p) => isPt(p))) err(`${k}[${i}].points`, "its outline: three points or more, [x, z]");
    if (t?.height !== undefined && !(isNum(t.height) && t.height > 0)) err(`${k}[${i}].height`, "how high (m)");
    onLevel(`${k}[${i}]`, t);
  });
  if (json.ground?.flatten !== undefined && typeof json.ground.flatten !== "boolean") err("ground.flatten", "false: the ground as drawn, not flattened under what's built");
  // 📏 measurements kept on the plan: from a to b ([x, z]), on a floor
  if (json.dims !== undefined && (!Array.isArray(json.dims) || !json.dims.every((d) => isPt(d?.a) && isPt(d?.b)))) err("dims", "measurements: [{ a: [x, z], b: [x, z] }]");
  for (const [k, list] of [["slabs", json.slabs], ["walls", json.walls], ["roofs", json.roofs]]) (list || []).forEach((x, i) => onLevel(`${k}[${i}]`, x));
  for (const [id, r] of Object.entries(json.rooms || {})) {
    // its walls' colour or material (the sides of the walls that look into it), skirting, a ceiling, its floor's pattern
    if (r.wall !== undefined && (typeof r.wall !== "object" || r.wall === null)) err(`rooms.${id}.wall`, "its walls: { color, material }");
    for (const k of ["skirting", "ceiling"]) if (r[k] !== undefined && typeof r[k] !== "boolean" && typeof r[k] !== "string") err(`rooms.${id}.${k}`, "true, or its colour");
    if (r.pattern !== undefined && !["planks", "herringbone", "tiles", "bigTiles", "carpet"].includes(r.pattern)) err(`rooms.${id}.pattern`, "planks, herringbone, tiles, bigTiles or carpet");
    if (r.points !== undefined) {   // (a room of any shape: its outline)
      if (!Array.isArray(r.points) || r.points.length < 3 || !r.points.every((p) => isPt(p))) err(`rooms.${id}.points`, "its outline: three points or more, [x, z]");
    } else if (!isPt(r.rect, [4]) || r.rect[2] <= 0 || r.rect[3] <= 0) err(`rooms.${id}.rect`, "should be [x, z, width, depth] (or its outline: points)");
  }
  (json.slabs || []).forEach((s, i) => { if (!isPt(s.rect, [4])) err(`slabs[${i}].rect`, "should be [x, z, width, depth]"); });
  const is3 = (v) => isPt(v, [3]);
  const camProblems = (c, p) => {
    if (!is3(c.at) || !is3(c.look)) err(p, "at and look should be [x, y, z]");
    if (c.fov !== undefined && !(isNum(c.fov) && c.fov > 1 && c.fov < 170)) err(`${p}.fov`, "degrees, between 1 and 170");
    // (its other settings: scene/lighting.js CAMERA_SETTINGS)
    for (const [k, lo, hi] of [["zoom", 0.01, 100], ["roll", -180, 180], ["shiftX", -2, 2], ["shiftY", -2, 2], ["exposure", 0, 20], ["shake", 0, 1], ["shakeSpeed", 0, 20], ["near", 0.001, 100], ["far", 1, 100000]])
      if (c[k] !== undefined && !(isNum(c[k]) && c[k] >= lo && c[k] <= hi)) err(`${p}.${k}`, `a number, ${lo} … ${hi}`);
    if (c.near !== undefined && c.far !== undefined && c.near >= c.far) err(`${p}.near`, "nearer than far");
    filterProblems(c.filters, err, `${p}.filters`);   // (scene/filters.js)
  };
  if (json.camera) camProblems(json.camera, "camera");
  const camNames = new Set();
  (json.cameras || []).forEach((c, i) => {
    camProblems(c, `cameras[${i}]`);
    if (typeof c.name !== "string" || !c.name) err(`cameras[${i}].name`, "missing (its track and the cuts find it by it)");
    else if (camNames.has(c.name)) err(`cameras[${i}].name`, `${c.name} twice`);
    camNames.add(c.name);
  });
  if (json.camera && json.cameras) warn("camera", "an older file's camera, besides cameras: left out");
  for (const k of ["at", "look"]) if (json.lighting?.sun?.[k] !== undefined && !is3(json.lighting.sun[k])) err(`lighting.sun.${k}`, "should be [x, y, z]");
  const place = json.lighting?.place;
  if (place !== undefined) {
    if (!place || typeof place !== "object") err("lighting.place", "{ lat, lon, north }");
    else for (const [k, lim] of [["lat", 90], ["lon", 180], ["north", 360]]) if (place[k] !== undefined && !(isNum(place[k]) && Math.abs(place[k]) <= lim)) err(`lighting.place.${k}`, `degrees, −${lim} … ${lim}`);
  }
  (json.lights || []).forEach((l, i) => {
    if (!is3(l.at)) err(`lights[${i}].at`, "should be [x, y, z]");
    if (l.type !== undefined && !["point", "spot", "area", "probe"].includes(l.type)) err(`lights[${i}].type`, "point, spot, area or probe");
    if (l.look !== undefined && !is3(l.look)) err(`lights[${i}].look`, "should be [x, y, z]");
    for (const k of ["width", "height"]) if (l[k] !== undefined && !(isNum(l[k]) && l[k] > 0)) err(`lights[${i}].${k}`, "metres, more than 0");
    if (l.size !== undefined && !(is3(l.size) && l.size.every((x) => x > 0))) err(`lights[${i}].size`, "the room it lights: [width, height, depth] in metres");
    if (l.power !== undefined && !(isNum(l.power) && l.power >= 0)) err(`lights[${i}].power`, "a number, 0 or more");
    if (l.shadow && l.type === "probe") warn(`lights[${i}].shadow`, "a probe casts no shadows");
  });
  (json.roofs || []).forEach((r, i) => {
    if (r.points !== undefined) { if (!Array.isArray(r.points) || r.points.length < 3 || !r.points.every((p) => isPt(p))) err(`roofs[${i}].points`, "its outline: three points or more, [x, z]"); }
    else if (!r.auto && (!isPt(r.rect, [4]) || r.rect[2] <= 0 || r.rect[3] <= 0)) err(`roofs[${i}].rect`, "should be [x, z, width, depth] (or its outline: points, or auto: true)");
    if (r.style !== undefined && !["gable", "hip", "flat", "shed"].includes(r.style)) err(`roofs[${i}].style`, "gable, hip, flat or shed");
    if (r.pitch !== undefined && !(isNum(r.pitch) && r.pitch > 0 && r.pitch < 80)) err(`roofs[${i}].pitch`, "how steep, in degrees (1 … 79)");
    for (const k of ["windows", "dormers", "chimneys"]) (r[k] || []).forEach((x, j) => { if (!isPt(x?.at)) err(`roofs[${i}].${k}[${j}].at`, "where it is: [x, z]"); });
  });
  (json.walls || []).forEach((w, i) => {
    if (!isPt(w.a) || !isPt(w.b)) return err(`walls[${i}]`, "a and b should be [x, z]");
    if (w.kind !== "ext" && w.kind !== "int") err(`walls[${i}].kind`, "ext or int");
    if (w.show !== undefined && !["auto", "full", "cutaway", "cut"].includes(w.show)) err(`walls[${i}].show`, "auto, full, cutaway or cut");
    if (w.cutH !== undefined && !(isNum(w.cutH) && w.cutH >= 0)) err(`walls[${i}].cutH`, "should be a number: where it's cut (m)");
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    (w.openings || []).forEach((o, j) => {
      const p = `walls[${i}].openings[${j}]`;
      if (!isNum(o.from) || !isNum(o.to) || o.to <= o.from) err(p, "to should be after from");
      else if (o.from < -0.01 || o.to > len + 0.01) err(p, `goes past the wall's ends (it's ${len.toFixed(2)} m long)`);
      if (!["door", "window", "arch"].includes(o.type)) err(`${p}.type`, "door, window or arch");
      // a door's style (none: just a gap), its hinge end, the side it swings to, how far open, opening by itself; a window's
      if (o.type === "door" && o.style !== undefined && !["single", "double", "sliding", "garage"].includes(o.style)) err(`${p}.style`, "single, double, sliding or garage (none: just a gap)");
      if (o.type === "window" && o.style !== undefined && !["plain", "french", "round"].includes(o.style)) err(`${p}.style`, "plain, french or round");
      if (o.hinge !== undefined && !["a", "b"].includes(o.hinge)) err(`${p}.hinge`, "a or b: the end of the wall it's hinged on");
      if (o.swing !== undefined && !["left", "right"].includes(o.swing)) err(`${p}.swing`, "left or right: the side of the wall it opens to");
      if (o.open !== undefined && !(isNum(o.open) && o.open >= 0 && o.open <= 1)) err(`${p}.open`, "0 (shut) … 1 (open)");
      if (o.auto !== undefined && typeof o.auto !== "boolean") err(`${p}.auto`, "true: it opens when someone comes by");
      if (o.name !== undefined && (typeof o.name !== "string" || !/^[\w-]+$/.test(o.name))) err(`${p}.name`, "letters, numbers, _ and -");
      if (o.shutters !== undefined && typeof o.shutters !== "boolean" && typeof o.shutters !== "string") err(`${p}.shutters`, "true, or their colour");
    });
  });
  const data = (() => { try { return resolveScene(json); } catch (e) { err("", `can't read it: ${e.message}`); return null; } })();
  (json.layout || []).forEach((it, i) => {
    const p = `layout[${i}]`;
    if (typeof it.asset !== "string") err(`${p}.asset`, "missing");
    else if (assetIds && !assetIds.has(it.asset) && !json.assets?.[it.asset]) err(`${p}.asset`, `no asset called ${it.asset}`);
    if (!isNum(it.x ?? 0) || !isNum(it.z ?? 0)) err(p, "x and z should be numbers");
  });
  // its own parts, in groups (a group in a group: never in itself, however far up)
  const groups = json.groups || {};
  (json.parts || []).forEach((p, i) => { if (p.in && !groups[p.in]) err(`parts[${i}].in`, `no group called ${p.in}`); });
  for (const [g, d] of Object.entries(groups)) {
    if (d.in && !groups[d.in]) { err(`groups.${g}.in`, `no group called ${d.in}`); continue; }
    for (let n = d.in, k = 0; n; n = groups[n]?.in, k++) if (n === g || k > 50) { err(`groups.${g}.in`, "it ends up in itself"); break; }
  }
  // what moves on its own: by name (a part, a group, a local, what a local holds, a placed thing)
  const held = (json.locals || []).flatMap((l) => [...Object.keys(l.groups || {}), ...(l.parts || []).map((p) => p.name)]);
  const known = new Set([...Object.keys(groups), ...(json.parts || []).map((p) => p.name), ...(json.locals || []).map((l) => l.name), ...held, ...(json.layout || []).map((it) => it.name)].filter(Boolean));
  (json.motions || []).forEach((m, i) => { for (const n of [].concat(m.what ?? [])) if (!known.has(n)) warn(`motions[${i}].what`, `nothing called ${n}`); });
  // routes: { go: [x, z] } or { stay: seconds, spot: "<a spot's name>" } (spots: the walking network's; off, they stand
  // where they are: said once, kept)
  const walks = !!service("walking");
  if (!walks && ["steps", "steps2", "solo"].some((k) => json[k]?.length) || !walks && (json.locals || []).some((l) => l.steps?.length)) { const p = providerOf("walking"); warn("locals", `their routes need the ${p?.label || "Walking network"} plugin${p ? ", off in this project (engine.config.json \"plugins\")" : ""}: they stand where they are`); }
  const checkSteps = (list, path) => (Array.isArray(list) ? list : []).forEach((st, j) => {
    if (st.go !== undefined ? !isPt(st.go) : !isNum(st.stay) || typeof st.spot !== "string") return err(`${path}[${j}]`, "a step is { go: [x, z] } or { stay: seconds, spot: \"<a spot>\" }");
    if (st.stay !== undefined && data && walks && !data.spots[st.spot]) err(`${path}[${j}].spot`, `no spot called ${st.spot}`);
  });
  // (from one spot to the next: along the walking network, or a go of their own)
  const checkWays = (list, path) => data && Array.isArray(list) && stayGaps(list, data).forEach((g) => {
    if (!g.path) err(`${path}[${g.i}]`, `no way from ${g.from} to ${g.to}: link their walking points (or put a go step between)`);
  });
  for (const k of ["steps", "steps2", "solo"]) checkWays(json[k], k);
  (json.locals || []).forEach((l, i) => checkWays(l.steps, `locals[${i}].steps`));
  for (const k of ["steps", "steps2", "solo"]) checkSteps(json[k], k);
  (json.locals || []).forEach((l, i) => {
    checkSteps(l.steps, `locals[${i}].steps`);
    if (typeof l.look === "string" && (!l.look.startsWith("@") || (characterIds && !characterIds.has(l.look.slice(1))))) err(`locals[${i}].look`, `no character called ${l.look.replace(/^@/, "")} (a look is "@name", a number or { animal, … })`);
  });
  lookProblems(json.look, err);
  for (const [id, m] of Object.entries(json.materials || {})) if (m?.nodes !== undefined) nodesProblems(m.nodes, err, `materials.${id}.nodes`);   // (its own materials' graphs)
  timelineProblems(json.timeline, err, new Set([...(json.cameras || []).map((c) => c.name), ...(json.camera ? ["camera"] : [])]));
  markerProblems(json.timeline, err);
  const names = (json.layout || []).map((it) => it.name).filter(Boolean);
  names.forEach((n, i) => { if (names.indexOf(n) !== i) warn(`layout`, `two things called ${n}`); });
  // a plugin's look at the whole scene (🚶 the walking network's: its spots and points, from the placed things too)
  const whole = { err, warn, isNum, isPt, onLevel, data };
  for (const p of pluginList()) p.check?.(json, whole);
  return out;
}

// a timeline's tracks and keys (engine/scene/timeline.js plays them; its TIMELINE_PROPS: the same names)
const TL_PROPS = ["x", "y", "z", "turnX", "turnY", "turnZ", "scale", "show", "power"];
/** Problems with a timeline (validateScene's). */
function timelineProblems(tl, err, cameras = new Set()) {
  if (tl === null || tl === undefined) return;
  if (typeof tl !== "object" || Array.isArray(tl)) return err("timeline", "should be { length, loop, tracks: […] } (or null)");
  if (!(tl.length > 0)) err("timeline.length", "should be a number of seconds");
  (tl.tracks || []).forEach((tr, i) => {
    const p = `timeline.tracks[${i}]`;
    if (typeof tr.target !== "string") return err(`${p}.target`, "missing");
    const person = /^(cast|local):/.test(tr.target);
    if (person) (tr.clips || []).forEach((k, j) => { if (typeof k.at !== "number" || (k.go === undefined && k.act === undefined)) err(`${p}.clips[${j}]`, "a clip is { at, go } or { at, act, for }"); });
    else if (tr.target === "look") { if (!LOOK_PROPS[tr.prop]) err(`${p}.prop`, `one of ${Object.keys(LOOK_PROPS).join(", ")}`); }
    else if (tr.target === "cuts") (tr.keys || []).forEach((k, j) => { if (!cameras.has(k?.[1])) err(`${p}.keys[${j}]`, `a cut is [seconds, a camera's name] (${[...cameras].join(", ") || "no cameras"})`); });
    else if (cameras.has(tr.target) && tr.prop !== undefined) { if (!FILTER_PROPS[tr.prop]) err(`${p}.prop`, `a camera's track keys where it is (no prop), or one of its filters' numbers: ${Object.keys(FILTER_PROPS).slice(0, 3).join(", ")}…`); }
    else if (tr.target !== "camera" && !cameras.has(tr.target) && !TL_PROPS.includes(tr.prop)) err(`${p}.prop`, `one of ${TL_PROPS.join(", ")}`);
    if (!person) (tr.keys || []).forEach((k, j) => {
      if (!Array.isArray(k) || typeof k[0] !== "number") err(`${p}.keys[${j}]`, "a key is [seconds, value] or [seconds, value, ease]");
      else if (!isEase(k[2])) err(`${p}.keys[${j}][2]`, `an ease is one of ${Object.keys(EASES).join(", ")}, or a bezier [x1, y1, x2, y2]`);
    });
  });
}

// (the floors, for plugins: plugin-api.js's floors area, core/plugins.js)
provideFloors({ levelsOf, levelOf, levelY, floorHeight, floorOutlines, insidePolygon });
