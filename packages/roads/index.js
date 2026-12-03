// 🛣 Roads, a plugin of the Cat engine (roadmap phase 18; the engine's docs/plugins.md): a scene's roads (scene-format:
// roads) and which side cars keep to (driveOn). A road is a ribbon along a rounded line, as wide as it says at each
// point, lying on the ground (an island's hills too), on its floor, or at the heights its points say. A walkway is
// paved, a path gravel, a small road asphalt with a dashed line down its middle, a street the same with kerbs. Its
// lanes are walking lines in the scene's walking network (paths, below): who uses each (walk, run, cycle, drive), which
// way a car's lane goes, where people cross. It imports nothing of the engine: what it uses comes in the api the core
// hands it (THREE, the kit, floors, the ground), so the core's api is the only thing it depends on.

// ── Kinds, lines, lanes ──────────────────────────────────────────────────────
export const ROAD_KINDS = {
  walkway: { icon: "footprints", label: "Walkway", width: 1, color: "#D9D4CC" },
  path: { icon: "leaf", label: "Path", width: 1.3, color: "#C8B48C" },
  road: { icon: "road", label: "Small road", width: 3.2, color: "#5A5E66" },
  street: { icon: "building-2", label: "Street", width: 5, color: "#4F535A" },
};
export const roadKind = (r) => ROAD_KINDS[r?.kind] || ROAD_KINDS.walkway;

/** A road's line, its corners rounded: [{ x, z, y (or undefined: on the ground), w (its width there) }]. */
export function roadLine(r) {
  const base = roadKind(r).width;
  let pts = (r.points || []).map((p, k) => ({ x: p[0], z: p[1], y: p[2], w: r.widths?.[k] ?? r.width ?? base }));
  if (pts.length < 2) return pts;
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y == null || b.y == null ? undefined : a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t });
  for (let it = 0; it < 2; it++) {   // (Chaikin, twice: a corner gets round, the ends stay where they are)
    const out = [pts[0]];
    for (let k = 0; k < pts.length - 1; k++) {
      if (k > 0) out.push(mix(pts[k], pts[k + 1], 0.25));
      if (k < pts.length - 2) out.push(mix(pts[k], pts[k + 1], 0.75));
    }
    out.push(pts.at(-1));
    pts = out;
  }
  return pts;
}

// Lanes: the walking lines along a road, each with who uses it and how (walk, run, cycle, drive) and, a car's lane,
// which way (way: "on" along its points, "back" against them). at: where across it is, -1 (its left edge) … 1 (its
// right), from the middle; kerb: on the kerb, just past that edge. With no lanes of its own, a road has its kind's: a
// walkway or a path one in the middle; a small road two, one each way; a street those two and a sidewalk on each kerb.
// Which side cars keep to: the scene's (or the world's) driveOn, "right" or "left".
export const LANE_USES = ["walk", "run", "cycle", "drive"];
const PEOPLE = ["walk", "run", "cycle"], CARS = ["drive", "cycle"], FEET = ["walk", "run"];
export function roadLanes(r, driveOn = "right") {
  if (Array.isArray(r?.lanes) && r.lanes.length) return r.lanes;
  const s = driveOn === "left" ? -1 : 1;
  if (r?.kind === "road") return [{ at: -0.5 * s, use: CARS, way: "back" }, { at: 0.5 * s, use: CARS, way: "on" }];
  if (r?.kind === "street") return [{ at: -1, kerb: true, use: FEET }, { at: -0.5 * s, use: CARS, way: "back" }, { at: 0.5 * s, use: CARS, way: "on" }, { at: 1, kerb: true, use: FEET }];
  return [{ at: 0, use: PEOPLE }];
}
const KERB_W = 0.22, KERB_H = 0.12;
const sideways = (line) => line.map((p, k) => {   // (at each point: the corners' halfway)
  const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  return { x: -dz / l, z: dx / l };
});
/** Each lane's line: [[{ x, z, y }]] (y undefined: on the ground), one a lane, its points every other one of the road's. */
export function laneLines(r, driveOn) {
  const line = roadLine(r), n = line.length, normals = sideways(line);
  const keep = line.map((_, k) => k).filter((k) => k === 0 || k === n - 1 || k % 2 === 0);
  return roadLanes(r, driveOn).map((lane) => keep.map((k) => {
    const p = line[k], { x: nx, z: nz } = normals[k], at = lane.at ?? 0;
    const off = lane.kerb ? Math.sign(at || 1) * (p.w / 2 + KERB_W / 2) : at * (p.w / 2);
    return { x: p.x + nx * off, z: p.z + nz * off, y: p.y == null ? undefined : p.y + (lane.kerb ? KERB_H : 0) };
  }));
}
/** How long a road is (m, along its rounded line). */
export function roadLength(r) {
  const line = roadLine(r);
  let n = 0;
  for (let k = 1; k < line.length; k++) n += Math.hypot(line[k].x - line[k - 1].x, line[k].z - line[k - 1].z);
  return n;
}
const walksOn = (lane) => (lane.use || PEOPLE).includes("walk");
/** Where people cross it (m along it): its own (crossings), else, with sidewalks either side, one at each end. */
export function roadCrossings(r, driveOn) {
  if (Array.isArray(r?.crossings)) return r.crossings;
  return roadLanes(r, driveOn).filter(walksOn).length >= 2 ? [0, Math.round(roadLength(r) * 100) / 100] : [];
}

// ── Checks ───────────────────────────────────────────────────────────────────
/** Problems with a scene's roads: two points at least, a kind there is, a width for each point if any; its lanes. */
function check(roads, json, { err, isNum, isPt, onLevel }) {
  if (!Array.isArray(roads)) return err("roads", "should be a list of roads");
  roads.forEach((r, i) => {
    if (!Array.isArray(r?.points) || r.points.length < 2 || !r.points.every((p) => isPt(p, [2, 3]))) err(`roads[${i}].points`, "should be two points or more: [x, z] or [x, z, y]");
    if (r?.kind !== undefined && !ROAD_KINDS[r.kind]) err(`roads[${i}].kind`, Object.keys(ROAD_KINDS).join(", "));
    if (r?.width !== undefined && !(isNum(r.width) && r.width > 0)) err(`roads[${i}].width`, "should be a number above 0 (m)");
    if (r?.widths !== undefined && (!Array.isArray(r.widths) || r.widths.length !== (r.points || []).length || !r.widths.every((w) => isNum(w) && w > 0))) err(`roads[${i}].widths`, "one width (m) for each point");
    onLevel(`roads[${i}]`, r);
    if (r?.lanes !== undefined) {
      if (!Array.isArray(r.lanes)) err(`roads[${i}].lanes`, "a list of lanes: [{ at, use, way }]");
      else r.lanes.forEach((l, j) => {
        if (l?.at !== undefined && !(isNum(l.at) && Math.abs(l.at) <= 1)) err(`roads[${i}].lanes[${j}].at`, "from -1 (its left edge) to 1 (its right one)");
        if (!Array.isArray(l?.use) || !l.use.length || !l.use.every((u) => LANE_USES.includes(u))) err(`roads[${i}].lanes[${j}].use`, `who uses it: ${LANE_USES.join(", ")}`);
        if (l?.way !== undefined && !["on", "back"].includes(l.way)) err(`roads[${i}].lanes[${j}].way`, "on (along its points) or back");
      });
    }
    if (r?.crossings !== undefined && (!Array.isArray(r.crossings) || !r.crossings.every((d) => isNum(d) && d >= 0))) err(`roads[${i}].crossings`, "where people cross it: metres along it");
  });
}
function checkDriveOn(v, json, { err }) { if (!["right", "left"].includes(v)) err("driveOn", "right or left: which side cars keep to"); }

// ── Its part of the walking network ──────────────────────────────────────────
/**
 * Each lane a walking line ("road0_3" for a road with one, "road2l1_3": lane 1 of road 2), its edges saying who uses it
 * ([a, b, { use, oneWay }]: a car's lane one way); people cross a street where it says; at each end, a car can turn
 * round onto the lane going back. Each lane's ends are loose: the core joins them to what they meet.
 */
function paths(json) {
  const nodes = {}, edges = [], uses = {}, ends = [];
  const driveOn = json.driveOn === "left" ? "left" : "right";
  (json.roads || []).forEach((r, i) => {
    if ((r.points || []).length < 2) return;
    const lanes = roadLanes(r, driveOn), lines = laneLines(r, driveOn), name = (j, k) => (lanes.length === 1 ? `road${i}_${k}` : `road${i}l${j}_${k}`);
    const mine = (n) => n.startsWith(`road${i}_`) || n.startsWith(`road${i}l`);
    lines.forEach((pts, j) => {
      const lane = lanes[j], use = lane.use || PEOPLE, meta = { use, ...(lane.way ? { oneWay: true } : {}) };
      pts.forEach((p, k) => {
        const n = name(j, k);
        nodes[n] = p.y == null ? [p.x, p.z] : [p.x, p.z, p.y];
        uses[n] = use;
        if (k) edges.push(lane.way === "back" ? [n, name(j, k - 1), meta] : [name(j, k - 1), n, meta]);
      });
      ends.push({ n: name(j, 0), skip: mine }, { n: name(j, pts.length - 1), skip: mine });
    });
    // at each end, a car (or a bike) can turn round: from where a lane ends onto the lane going back
    const last = lines[0].length - 1;
    lanes.forEach((a, j) => lanes.forEach((b, q) => {
      if (j === q || !a.way || !b.way || a.way === b.way) return;
      const both = (a.use || PEOPLE).filter((u) => (b.use || PEOPLE).includes(u));
      if (!both.length) return;
      const end = a.way === "on" ? last : 0;   // (where a's way ends: b starts there, going back)
      edges.push([name(j, end), name(q, end), { use: both, oneWay: true, turn: true }]);
    }));
    // the crossings: from the leftmost lane people walk on to the rightmost, at the point nearest each
    const walk = lanes.map((_, j) => j).filter((j) => walksOn(lanes[j])).sort((a, b) => (lanes[a].at ?? 0) - (lanes[b].at ?? 0));
    if (walk.length >= 2) {
      const mid = lines[walk[0]], along = [0];
      for (let k = 1; k < mid.length; k++) along.push(along[k - 1] + Math.hypot(mid[k].x - mid[k - 1].x, mid[k].z - mid[k - 1].z));
      for (const d of roadCrossings(r, driveOn)) {
        const k = along.reduce((b, v, q) => (Math.abs(v - d) < Math.abs(along[b] - d) ? q : b), 0);
        edges.push([name(walk[0], k), name(walk.at(-1), k), { use: FEET, crossing: true }]);
      }
    }
  });
  return { nodes, edges, uses, ends };
}

// ── Built ────────────────────────────────────────────────────────────────────
const LIFT = 0.025;   // (over the ground: no flicker)

/** A strip along the line: at each point, from offset a to offset b sideways (a function of the point), at heights y0
 *  and y1 (y1 different: an upright face, a kerb's side). u along it in metres. */
function strip(THREE, line, normals, a, b, y0 = 0, y1 = y0) {
  const pos = [], uv = [], idx = [];
  let along = 0;
  line.forEach((p, k) => {
    if (k) along += Math.hypot(p.x - line[k - 1].x, p.z - line[k - 1].z);
    const n = normals[k], oa = a(p), ob = b(p);
    pos.push(p.x + n.x * oa, p.Y + y0, p.z + n.z * oa, p.x + n.x * ob, p.Y + y1, p.z + n.z * ob);
    uv.push(oa, along, ob, along);
    if (k) { const i = (k - 1) * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Build the scene's roads in root: a group each (api.own: the editor picks it, drags its points). */
function build(root, json, api) {
  const { THREE, kit, floorY, groundAt } = api;
  (json.roads || []).forEach((r, index) => {
    if ((r.points || []).length < 2) return;
    const kind = roadKind(r), y0 = floorY(r.level);
    const line = roadLine(r).map((p) => ({ ...p, Y: (p.y ?? groundAt(p.x, p.z) ?? y0) + LIFT }));
    const normals = sideways(line);
    const g = new THREE.Group();
    g.name = `road${index}`;
    g.userData.road = index;
    api.own(g, "road", index);
    if (r.level != null) g.userData.level = r.level;
    root.add(g);
    const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o; };
    // the surface: paving, gravel or asphalt
    let m;
    if (r.kind === "walkway" || !r.kind) {
      const tex = kit.floorTexture(r.color || kind.color, true);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1.6, 1.6);
      m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
    } else m = new THREE.MeshStandardMaterial({ color: r.color || kind.color, roughness: r.kind === "path" ? 1 : 0.85 });
    mesh(strip(THREE, line, normals, (p) => -p.w / 2, (p) => p.w / 2), m);
    // a small road, a street: a dashed white line down the middle
    if (r.kind === "road" || r.kind === "street") {
      const dash = new THREE.MeshStandardMaterial({ color: "#F2F0EA", roughness: 0.7 }), DASH = 1, GAP = 1.2;
      let along = 0;
      for (let k = 1; k < line.length; k++) {
        const p = line[k - 1], q = line[k], len = Math.hypot(q.x - p.x, q.z - p.z);
        for (let s = Math.ceil(along / (DASH + GAP)) * (DASH + GAP) - along; s < len; s += DASH + GAP) {
          const t0 = s / len, t1 = Math.min(1, (s + DASH) / len), mid = (t0 + t1) / 2;
          const d = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.004, (t1 - t0) * len), dash);
          d.position.set(p.x + (q.x - p.x) * mid, p.Y + (q.Y - p.Y) * mid + 0.003, p.z + (q.z - p.z) * mid);
          d.rotation.y = Math.atan2(q.x - p.x, q.z - p.z);
          g.add(d);
        }
        along += len;
      }
    }
    // where people cross: a zebra crossing, white stripes across it, a stripe's width along it
    const crossings = roadCrossings(r, json.driveOn);
    if (crossings.length) {
      const along = [0];
      for (let k = 1; k < line.length; k++) along.push(along[k - 1] + Math.hypot(line[k].x - line[k - 1].x, line[k].z - line[k - 1].z));
      const zebra = new THREE.MeshStandardMaterial({ color: "#F4F2EC", roughness: 0.7 });
      for (const d0 of crossings) {
        const d = Math.min(Math.max(d0, 1.2), along.at(-1) - 1.2);   // (one at an end: just inside it)
        const k = Math.max(1, along.findIndex((v) => v >= d)), t = (d - along[k - 1]) / ((along[k] - along[k - 1]) || 1);
        const p = line[k - 1], q = line[k], x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, Y = p.Y + (q.Y - p.Y) * t, w = p.w + (q.w - p.w) * t;
        const turn = Math.atan2(q.x - p.x, q.z - p.z), n = normals[k];
        for (let o = -w / 2 + 0.35; o <= w / 2 - 0.3; o += 0.9) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.004, 2.2), zebra);
          st.position.set(x + n.x * o, Y + 0.004, z + n.z * o);
          st.rotation.y = turn;
          g.add(st);
        }
      }
    }
    // a street: kerbs either side (their top and their face to the road)
    if (r.kind === "street") {
      const kerb = new THREE.MeshStandardMaterial({ color: "#BDB8AE", roughness: 0.9 }), K = 0.22, H = 0.12;
      for (const s of [1, -1]) {
        mesh(strip(THREE, line, normals, (p) => (s * p.w) / 2, (p) => s * (p.w / 2 + K), H), kerb);
        mesh(strip(THREE, line, normals, (p) => (s * p.w) / 2, (p) => (s * p.w) / 2, 0, H), kerb).material.side = THREE.DoubleSide;
      }
    }
  });
}

// ── The plugin ───────────────────────────────────────────────────────────────
// Its items: things the editor can pick in the Plan; their points dragged (up and down too: a road climbs), moved,
// mirrored (its lanes change sides), copied to another floor; in a world file too, between the scenes.
const items = {
  kind: "road", points: true, lift: true, level: true, plan: true, layer: "outdoor", world: true,
  mirror(r) { for (const l of r.lanes || []) l.at = -(l.at ?? 0); },
};
export default {
  id: "roads", label: "Roads", needs: ["walking"],   // (its lanes are the walking network's lines)
  fields: { roads: { check, items }, driveOn: { check: checkDriveOn } },
  build, paths,
};
