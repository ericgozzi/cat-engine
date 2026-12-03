// 🪜 Stairs (a plugin: docs/plugins.md; it needs the Walking network): a scene's stairs: { at: [x, z] (their foot),
// turn, level, shape ("straight", "L", "U", "spiral"), width, length, length2, side, gap, angle, rise, to (up to that
// floor), steps, landing (false: none), walk (false: no walking line), railing, railingColor, color, material }.
// Their steps (each a block from the floor up), a landing on to the floor up there, their railings, a line up their
// middle in the walking network (its foot and its top joined to the floors' paths), and the stairwells: the floors
// they go up through stay open there (the wells hook).
// It imports nothing of the engine: the floors (levels, the rooms' and slabs' outlines) come from the engine's api
// (plugin-api.js: a global, the floors area), what it builds with from build's api.

const KEY = Symbol.for("cat-engine.api");
/** The engine's floors (levelsOf, levelOf, levelY, floorHeight, floorOutlines, insidePolygon): asked when used. */
function floors() {
  const f = globalThis[KEY]?.floors;
  if (!f) throw new Error("the Stairs plugin needs the Cat engine's api (its floors): load it through the engine");
  return f;
}

const unit = (d) => { const l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };
const SHAPES = ["straight", "L", "U", "spiral"];
const STAIRS_COLOR = "#C9A27A";

/** How high stairs go: their own rise, else up to the floor they say (to), else to the floor above (or a floor's height). */
export function stairsRise(json, st) {
  const F = floors();
  if (st.rise > 0) return st.rise;
  const to = st.to != null && F.levelsOf(json).find((l) => l.id === st.to);
  if (to) return Math.max(0.3, (to.y ?? 0) - F.levelY(json, st.level));
  return F.floorHeight(json, st.level);
}
/** How many steps: their own, else about 18 cm each. */
export const stairsSteps = (json, st) => (st.steps > 0 ? Math.round(st.steps) : Math.max(3, Math.round(stairsRise(json, st) / 0.18)));

/**
 * Stairs, as they're built, in their own numbers (their foot at 0, 0 going up along z; turned and placed by turn and
 * at): { treads: [{ x0, x1, z0, z1, top }] (each a block up from the floor: a step, a landing), wedges: [{ a0, a1, r0,
 * r1, top }] (a spiral's, round 0, 0: angles round from +z), path: [[x, z, y]] (up the middle, a little before the foot
 * to a little past the top: where people walk), edges: [[[x, z, y]…]] (along their sides, at the steps' tops: railings),
 * pole: { r, h } (a spiral's), topEdge, landing, foot, top }. shape: "straight" (length long), "L" (a run, a landing, a
 * run turning to its side: "left" or "right", length2 long), "U" (a run, a landing, a run coming back beside it, gap
 * apart), "spiral" (round a pole, angle degrees, width wide).
 */
export function stairsLayout(json, st) {
  const H = stairsRise(json, st), n = Math.max(2, stairsSteps(json, st)), h = H / n, W = st.width || 0.9;
  const L1 = st.length || 3, L2 = st.length2 || st.length || 2, side = st.side === "left" ? 1 : -1;   // (right, going up: −x)
  const out = { treads: [], wedges: [], path: [], edges: [], pole: null };
  const shape = SHAPES.includes(st.shape) ? st.shape : "straight";
  if (shape === "spiral") {
    const R = W + 0.12, r0 = 0.12, A = ((st.angle ?? 300) * Math.PI) / 180, s2 = side > 0 ? 1 : -1, rm = (R + r0) / 2;
    const at = (a, r) => [Math.sin(s2 * a) * r, Math.cos(s2 * a) * r];
    for (let k = 0; k < n; k++) out.wedges.push({ a0: (A * k) / n, a1: (A * (k + 1)) / n, r0, r1: R, top: h * (k + 1) });
    out.path.push([...at(-0.35 / rm, rm), 0]);
    for (let k = 0; k < n; k++) out.path.push([...at((A * (k + 0.5)) / n, rm), h * (k + 1)]);
    out.path.push([...at(A + 0.4 / rm, rm), H]);
    out.edges.push(Array.from({ length: n + 1 }, (_, k) => [...at((A * k) / n, R), h * Math.max(1, k)]));
    out.pole = { r: r0 * 0.8, h: H + 1 };
    const tA = [s2 * Math.cos(s2 * A), -s2 * Math.sin(s2 * A)];   // (the way round, at the last step)
    out.topEdge = { at: at(A, rm), dir: unit(tA), half: (R - r0) / 2 };
    return topLanding(json, st, out, H);
  }
  if (shape === "straight") {
    for (let k = 0; k < n; k++) out.treads.push({ x0: -W / 2, x1: W / 2, z0: (L1 * k) / n, z1: (L1 * (k + 1)) / n, top: h * (k + 1) });
    out.path = [[0, -0.3, 0], [0, 0, h], [0, L1, H], [0, L1 + 0.4, H]];
    out.topEdge = { at: [0, L1], dir: [0, 1], half: W / 2 };
    out.edges = [[[W / 2, 0, h], [W / 2, L1, H]], [[-W / 2, 0, h], [-W / 2, L1, H]]];
  } else {
    // a run, a landing (a step of its own), a run: the steps shared as the runs' lengths are
    const n1 = Math.max(1, Math.min(n - 2, Math.round(((n - 1) * L1) / (L1 + L2)))), n2 = n - 1 - n1, yL = h * (n1 + 1);
    for (let k = 0; k < n1; k++) out.treads.push({ x0: -W / 2, x1: W / 2, z0: (L1 * k) / n1, z1: (L1 * (k + 1)) / n1, top: h * (k + 1) });
    if (shape === "L") {
      out.treads.push({ x0: -W / 2, x1: W / 2, z0: L1, z1: L1 + W, top: yL });
      const xs = (side * W) / 2;   // (the second run, from the landing's side, along x)
      for (let j = 0; j < n2; j++) {
        const a = xs + (side * L2 * j) / n2, b = xs + (side * L2 * (j + 1)) / n2;
        out.treads.push({ x0: Math.min(a, b), x1: Math.max(a, b), z0: L1, z1: L1 + W, top: h * (n1 + 2 + j) });
      }
      const zc = L1 + W / 2, xe = xs + side * L2;
      out.topEdge = { at: [xe, zc], dir: [side, 0], half: W / 2 };
      out.path = [[0, -0.3, 0], [0, 0, h], [0, L1, h * n1], [0, zc, yL], [xs, zc, yL], [xe, zc, H], [xe + side * 0.4, zc, H]];
      out.edges = [
        [[-side * W / 2, 0, h], [-side * W / 2, L1, h * n1], [-side * W / 2, L1 + W, yL], [xe, L1 + W, H]],   // (outside the turn)
        [[side * W / 2, 0, h], [side * W / 2, L1, yL], [xe, L1, H]],                                         // (inside it)
      ];
    } else {
      const gap = st.gap ?? 0.1, x2 = side * (W + gap), xa = Math.min(-W / 2, x2 - W / 2), xb = Math.max(W / 2, x2 + W / 2);
      out.treads.push({ x0: xa, x1: xb, z0: L1, z1: L1 + W, top: yL });
      for (let j = 0; j < n2; j++) out.treads.push({ x0: x2 - W / 2, x1: x2 + W / 2, z0: L1 - (L2 * (j + 1)) / n2, z1: L1 - (L2 * j) / n2, top: h * (n1 + 2 + j) });
      const zc = L1 + W / 2;
      out.topEdge = { at: [x2, L1 - L2], dir: [0, -1], half: W / 2 };
      out.path = [[0, -0.3, 0], [0, 0, h], [0, L1, h * n1], [0, zc, yL], [x2, zc, yL], [x2, L1, h * (n1 + 1)], [x2, L1 - L2, H], [x2, L1 - L2 - 0.4, H]];
      out.edges = [
        [[-side * W / 2, 0, h], [-side * W / 2, L1, h * n1], [-side * W / 2, L1 + W, yL], [x2 + side * W / 2, L1 + W, yL], [x2 + side * W / 2, L1 - L2, H]],
        [[side * W / 2, 0, h], [side * W / 2, L1, yL]],
        [[x2 - side * W / 2, L1, yL], [x2 - side * W / 2, L1 - L2, H]],
      ];
    }
  }
  return topLanding(json, st, out, H);
}
/**
 * The stairs' top, joined to the floor up there: where the last step ends (topEdge), a landing (out.landing: { pts (in
 * the stairs' numbers), top, thick, level }) on to the nearest floor of the floor they reach (rooms' and slabs'
 * outlines, within 1.5 m straight on; none there: 0.9 m long), unless the floor is right there or there's none up
 * there (landing: false: none). The walking line goes on to the floor.
 */
function topLanding(json, st, out, H) {
  const F = floors(), E = out.topEdge, ahead = (d, side = 0) => [E.at[0] + E.dir[0] * d - E.dir[1] * side, E.at[1] + E.dir[1] * d + E.dir[0] * side];
  const top = F.levelY(json, st.level) + H, level = F.levelsOf(json).find((l) => Math.abs((l.y ?? 0) - top) < 0.05);
  const outlines = (level || top < 0.05 ? F.floorOutlines(json, level?.id ?? null) : []).map((o) => o.map((p) => sceneToStairs(st, p)));
  const onFloor = (d) => [0, -E.half * 0.8, E.half * 0.8].some((sd) => { const [x, z] = ahead(d, sd); return outlines.some((o) => F.insidePolygon(o, x, z)); });
  let d = 0, found = false;
  if (st.landing !== false && outlines.length && !onFloor(0.12)) {   // (no floor up there: nothing to join)
    for (let k = 0.15; k <= 1.5 + 1e-9; k += 0.05) if (onFloor(k)) { d = k + 0.05; found = true; break; }
    if (!found) d = 0.9;
    const a = ahead(0, -E.half), b = ahead(0, E.half), c = ahead(d, E.half), e = ahead(d, -E.half);
    out.landing = { pts: [a, b, c, e], top: H, thick: 0.3, level: level?.id ?? null };   // (level: the floor it's on)
  }
  const go = found ? d + 0.25 : d ? d - 0.3 : 0.4, end = ahead(go);
  out.path[out.path.length - 1] = [end[0], end[1], H];
  out.foot = out.path[0]; out.top = out.path.at(-1);
  return out;
}
/** A point in the scene's x, z in the stairs' own numbers. */
function sceneToStairs(st, [X, Z]) {
  const t = st.turn || 0, c = Math.cos(t), sn = Math.sin(t), dx = X - st.at[0], dz = Z - st.at[1];
  return [dx * c - dz * sn, dx * sn + dz * c];
}
/** A point of the stairs (in their own numbers) where it is in the scene: [x, z, y]. */
export function stairsToScene(json, st, [x, z, y]) {
  const t = st.turn || 0, c = Math.cos(t), sn = Math.sin(t);
  return [st.at[0] + x * c + z * sn, st.at[1] - x * sn + z * c, floors().levelY(json, st.level) + y];
}

/**
 * The stairwells through a floor at height y: where stairs go up under it (their steps below it, a little wider), as
 * convex outlines in the scene's x, z: the floor, its slab and the ceiling under it leave them open (the wells hook).
 */
export function stairwellsAt(json, y) {
  const wells = [];
  for (const st of json.stairs || []) {
    if (!Array.isArray(st.at)) continue;
    const base = floors().levelY(json, st.level), H = stairsRise(json, st), rel = y - base;
    if (rel < 0.3 || rel > H + 0.05) continue;
    const L = stairsLayout(json, st), m = 0.02, toScene = (pts) => pts.map(([x, z]) => stairsToScene(json, st, [x, z, 0]).slice(0, 2));
    // the steps under it, a run at a time (side by side, the same width: one outline)
    const under = L.treads.filter((t) => t.top < rel - 0.01).map((t) => ({ ...t }));
    const runs = [];
    for (const t of under) {
      const r = runs.at(-1);
      if (r && Math.abs(r.x0 - t.x0) < 1e-6 && Math.abs(r.x1 - t.x1) < 1e-6 && (Math.abs(r.z1 - t.z0) < 1e-6 || Math.abs(r.z0 - t.z1) < 1e-6)) { r.z0 = Math.min(r.z0, t.z0); r.z1 = Math.max(r.z1, t.z1); }
      else if (r && Math.abs(r.z0 - t.z0) < 1e-6 && Math.abs(r.z1 - t.z1) < 1e-6 && (Math.abs(r.x1 - t.x0) < 1e-6 || Math.abs(r.x0 - t.x1) < 1e-6)) { r.x0 = Math.min(r.x0, t.x0); r.x1 = Math.max(r.x1, t.x1); }
      else runs.push(t);
    }
    for (const r of runs) wells.push(toScene([[r.x0 - m, r.z0 - m], [r.x1 + m, r.z0 - m], [r.x1 + m, r.z1 + m], [r.x0 - m, r.z1 + m]]));
    // a spiral's: slices round its pole (60° at most: each one convex)
    const wd = L.wedges.filter((w) => w.top < rel - 0.01);
    if (wd.length) {
      const s2 = st.side === "left" ? 1 : -1, R = wd[0].r1 + m, a0 = wd[0].a0 - 0.02, a1 = wd.at(-1).a1, k = Math.max(1, Math.ceil((a1 - a0) / (Math.PI / 3)));
      for (let j = 0; j < k; j++) {
        const from = a0 + ((a1 - a0) * j) / k, to = a0 + ((a1 - a0) * (j + 1)) / k, pts = [[0, 0]];
        for (let q = 0; q <= 6; q++) { const a = from + ((to - from) * q) / 6, r = R / Math.cos((to - from) / 12); pts.push([Math.sin(s2 * a) * r, Math.cos(s2 * a) * r]); }
        wells.push(toScene(pts));
      }
    }
  }
  return wells;
}

/**
 * The stairs' walking lines (the paths hook): one up each one's middle ("stairs0_3"), its foot and its top loose ends
 * the Walking network joins to the nearest point on the floor there (within 1.2 m across, about that height).
 * walk: false: none (the paths drawn are enough).
 */
export function paths(json) {
  const nodes = {}, edges = [], ends = [];
  (json.stairs || []).forEach((st, i) => {
    if (st.walk === false || !Array.isArray(st.at)) return;
    const pts = stairsLayout(json, st).path.map((p) => stairsToScene(json, st, p));
    const mine = pts.map((p, k) => { const n = `stairs${i}_${k}`; nodes[n] = [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000, Math.round(p[2] * 1000) / 1000]; if (k) edges.push([`stairs${i}_${k - 1}`, n]); return n; });
    const skip = (name) => name.startsWith(`stairs${i}_`);
    ends.push({ n: mine[0], skip, flat: 0.45 }, { n: mine.at(-1), skip, flat: 0.45 });
  });
  return { nodes, edges, ends };
}

/**
 * Stairs being moved (the editor's snap: items.snap): their top step's edge onto the edge of the floor they go up to,
 * when it's within 35 cm straight on (the floor on past it), so the two meet. st: them where they'd be (at, turn).
 * → how far to shift them, [dx, dz], or null (nothing near).
 */
export function snapToFloor(json, st) {
  if (!Array.isArray(st?.at)) return null;
  const F = floors(), E = stairsLayout(json, { ...st, landing: false }).topEdge;
  if (!E) return null;
  const t = st.turn || 0, c = Math.cos(t), sn = Math.sin(t), rot = ([x, z]) => [x * c + z * sn, -x * sn + z * c];
  const e = rot(E.at), at = [st.at[0] + e[0], st.at[1] + e[1]], dir = rot(E.dir);
  const top = F.levelY(json, st.level) + stairsRise(json, st), lvl = F.levelsOf(json).find((l) => Math.abs((l.y ?? 0) - top) < 0.05);
  if (!lvl && top > 0.05) return null;
  let best = null;
  for (const pts of F.floorOutlines(json, lvl?.id ?? null)) for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[(k + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 0.3) continue;
    const u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-u[1], u[0]], dn = dir[0] * n[0] + dir[1] * n[1];
    if (Math.abs(dn) < 0.985) continue;   // (the floor's edge across the way up: within 10°)
    const shift = -((at[0] - p[0]) * n[0] + (at[1] - p[1]) * n[1]) / dn;
    if (Math.abs(shift) > SNAP || (best !== null && Math.abs(shift) >= Math.abs(best))) continue;
    const m = [at[0] + dir[0] * shift, at[1] + dir[1] * shift], along = (m[0] - p[0]) * u[0] + (m[1] - p[1]) * u[1];
    if (along < -E.half * 0.5 || along > len + E.half * 0.5) continue;   // (beside the edge, not past its end)
    if (!F.insidePolygon(pts, m[0] + dir[0] * 0.1, m[1] + dir[1] * 0.1)) continue;   // (the floor on past it)
    best = shift;
  }
  return best === null ? null : [dir[0] * best, dir[1] * best];
}
const SNAP = 0.35;

/** The stairs field's check (helpers: err, warn, isNum, isPt, onLevel). */
export function check(list, json, { err, isNum, isPt, onLevel }) {
  if (!Array.isArray(list)) return err("stairs", "should be a list: [{ at: [x, z], … }]");
  const floorIds = new Set((Array.isArray(json.levels) ? json.levels : []).map((l) => l?.id));
  list.forEach((st, i) => {
    if (!st || typeof st !== "object") return err(`stairs[${i}]`, "should be { at: [x, z], … }");
    if (!isPt(st.at)) err(`stairs[${i}].at`, "should be [x, z]: the foot of the stairs");
    for (const k of ["width", "length", "length2", "rise", "steps", "angle"]) if (st[k] !== undefined && !(isNum(st[k]) && st[k] > 0)) err(`stairs[${i}].${k}`, "should be a number above 0");
    if (st.shape !== undefined && !SHAPES.includes(st.shape)) err(`stairs[${i}].shape`, "straight, L, U or spiral");
    if (st.side !== undefined && !["left", "right"].includes(st.side)) err(`stairs[${i}].side`, "left or right: the way they turn");
    if (st.railing !== undefined && !["both", "outside", "none"].includes(st.railing)) err(`stairs[${i}].railing`, "both, outside or none");
    if (st.to != null && !floorIds.has(st.to)) err(`stairs[${i}].to`, `no floor called "${st.to}" (levels)`);
    onLevel(`stairs[${i}]`, st);
  });
}

/** Their part of the 3D: each in a group (the editor's: own(g, "stairs", i); userData.level: its floor). */
export function build(root, json, api) {
  const { THREE, kit, floorY } = api;
  (json.stairs || []).forEach((st, index) => {
    if (!Array.isArray(st.at)) return;
    const g = new THREE.Group();
    g.position.set(st.at[0], floorY(st.level), st.at[1]);
    g.rotation.y = st.turn || 0;
    api.own(g, "stairs", index);   // (the editor picks them by it, moves and turns them: their field's items)
    g.userData.level = st.level ?? null;
    root.add(g);
    const sm = kit.material(st.material, st.color), color = st.color || STAIRS_COLOR, plain = () => sm || kit.mat(color);
    const S2 = stairsLayout(json, st);
    // each step (and landing) a block from the floor up: a solid flight; a spiral's, wedges round a pole
    for (const tr of S2.treads) kit.box(g, tr.x1 - tr.x0, tr.top, tr.z1 - tr.z0, color, (tr.x0 + tr.x1) / 2, 0, (tr.z0 + tr.z1) / 2, { r: 0.008, m: sm || undefined });
    for (const wd of S2.wedges) {
      const shape = new THREE.Shape(), sg = st.side === "left" ? 1 : -1;
      const pt = (a, r) => new THREE.Vector2(Math.sin(sg * a) * r, -Math.cos(sg * a) * r);   // (in the shape's plane: x, −z)
      const p0 = pt(wd.a0, wd.r0);
      shape.moveTo(p0.x, p0.y);
      for (let q = 0; q <= 6; q++) { const p = pt(wd.a0 + ((wd.a1 - wd.a0) * q) / 6, wd.r1); shape.lineTo(p.x, p.y); }
      const p1 = pt(wd.a1, wd.r0);
      shape.lineTo(p1.x, p1.y);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, wd.top - 0.07, 0);
      const m = new THREE.Mesh(geo, plain());
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    // its top landing (on to the floor up there), as thick as a floor's slab, shown with that floor
    if (S2.landing) {
      const L = S2.landing, shape = new THREE.Shape(L.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: L.thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, L.top - 0.002 - L.thick, 0);
      const ln = new THREE.Mesh(geo, plain());
      ln.castShadow = ln.receiveShadow = true;
      ln.name = "landing";
      ln.userData.level = L.level ?? null;
      g.add(ln);
    }
    if (S2.pole) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(S2.pole.r, S2.pole.r, S2.pole.h, 16), kit.mat("#8A8F98")); pole.position.y = S2.pole.h / 2; g.add(pole); }
    // its railings: along both sides, the outside only (the first edge: outside the turn), or none
    const which = st.railing ?? "both";
    if (which !== "none") (which === "outside" ? S2.edges.slice(0, 1) : S2.edges).forEach((e) => kit.railingAlong(g, e.map(([x, z, y]) => new THREE.Vector3(x, y, z)), { height: 0.9, color: st.railingColor || "#5C5F66" }));
  });
  return {};
}

export default {
  id: "stairs",
  label: "Stairs",
  needs: ["walking"],
  // (their items: placed (at: their foot, turn: which way), on a floor, picked in the Plan; snap: onto the floor up
  // there; copy: false: a floor copied above or below doesn't take them (they'd go up from the floor they reach))
  fields: { stairs: { check, items: { kind: "stairs", at: true, turn: true, level: true, plan: true, copy: false, snap: snapToFloor } } },
  build,
  paths,
  /** The floors they go up through: open there (rooms.js asks every plugin's wells for a floor's height). */
  wells: stairwellsAt,
};
