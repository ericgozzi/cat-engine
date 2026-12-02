// 🚧 Fences, a plugin of the Cat engine (roadmap phase 18; engine/docs/plugins.md): a scene's fences (scene-format:
// fences): lines of railing, fence, hedge or garden wall, point by point, on the ground (an island's hills too), on
// their floor, or at the heights their points say; a gate is a gap in one with a leaf that opens like a door
// (world.door(name)). It imports nothing: what it uses of the engine comes in its api (THREE, the kit, floors, the
// ground), so the core's api is the only thing it depends on.

export const FENCE_KINDS = {
  railing: { icon: "fence", label: "Railing", height: 1, color: "#5C5F66" },
  fence: { icon: "fence", label: "Fence", height: 1, color: "#F2EFE8" },
  hedge: { icon: "shrub", label: "Hedge", height: 1.2, color: "#4E7D3E" },
  wall: { icon: "brick-wall", label: "Garden wall", height: 1.1, color: "#C9B79C" },
};
export const fenceKind = (f) => FENCE_KINDS[f?.kind] || FENCE_KINDS.railing;

/** Problems with a scene's fences: two points or more, a kind there is; their gates somewhere along them. */
function check(fences, json, { err, isNum, isPt, onLevel }) {
  if (!Array.isArray(fences)) return err("fences", "a list of fences");
  fences.forEach((f, i) => {
    const p = `fences[${i}]`;
    if (!Array.isArray(f?.points) || f.points.length < 2 || !f.points.every((q) => isPt(q, [2, 3]))) err(`${p}.points`, "two points or more: [x, z] or [x, z, y]");
    if (f?.kind !== undefined && !FENCE_KINDS[f.kind]) err(`${p}.kind`, "railing, fence, hedge or wall");
    if (f?.height !== undefined && !(isNum(f.height) && f.height > 0)) err(`${p}.height`, "how high it is (m)");
    onLevel(p, f);
    (f?.gates || []).forEach((g, j) => {
      if (!isNum(g?.at) || g.at < 0) err(`${p}.gates[${j}].at`, "where it is: m along the fence");
      if (g?.width !== undefined && !(isNum(g.width) && g.width > 0.2)) err(`${p}.gates[${j}].width`, "how wide (m)");
      if (g?.open !== undefined && !(isNum(g.open) && g.open >= 0 && g.open <= 1)) err(`${p}.gates[${j}].open`, "0 (shut) … 1 (open)");
      if (g?.auto !== undefined && typeof g.auto !== "boolean") err(`${p}.gates[${j}].auto`, "true: it opens when someone comes by");
      if (g?.name !== undefined && (typeof g.name !== "string" || !/^[\w-]+$/.test(g.name))) err(`${p}.gates[${j}].name`, "letters, numbers, _ and -");
    });
  });
}

/** One stretch of fence (not a railing) from a to b (Vector3s at its feet), of that kind, height and colour. */
function stretch({ THREE, kit }, group, a, b, kind, height, m) {
  const len = a.distanceTo(b);
  if (len < 0.01) return;
  const turn = Math.atan2(b.x - a.x, b.z - a.z), at = (t) => a.clone().lerp(b, t);
  const g = new THREE.Group();
  group.add(g);
  if (kind === "hedge" || kind === "wall") {   // (a block along it: a hedge a little bumpy, a wall with a cap)
    const w = kind === "hedge" ? 0.6 : 0.25, steps = Math.max(1, Math.round(len / 0.7));
    for (let q = 0; q < steps; q++) {
      const p = at((q + 0.5) / steps), h = kind === "hedge" ? height * (0.94 + 0.06 * Math.sin(q * 2.3 + a.x)) : height;
      const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, len / steps + (kind === "hedge" ? 0.08 : 0.002)), m);
      piece.position.set(p.x, p.y + h / 2, p.z);
      piece.rotation.y = turn;
      piece.castShadow = piece.receiveShadow = true;
      g.add(piece);
    }
    if (kind === "wall") {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.05, len + 0.06), kit.mat("#A89A85"));
      const p = at(0.5);
      cap.position.set(p.x, p.y + height + 0.025, p.z);
      cap.rotation.y = turn;
      g.add(cap);
    }
    return;
  }
  // a picket fence: two rails, a picket every 15 cm, a post every 2 m
  for (const y of [0.3, height - 0.15]) {
    const p = at(0.5), r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, len), m);
    r.position.set(p.x, p.y + y, p.z);
    r.rotation.y = turn;
    g.add(r);
  }
  const n = Math.max(1, Math.round(len / 0.15));
  for (let q = 0; q <= n; q++) {
    const p = at(q / n), post = q === 0 || q === n || q % 13 === 0;
    const pk = new THREE.Mesh(new THREE.BoxGeometry(post ? 0.08 : 0.025, post ? height + 0.05 : height, post ? 0.08 : 0.08), m);
    pk.position.set(p.x, p.y + (post ? height + 0.05 : height) / 2, p.z);
    pk.rotation.y = turn;
    pk.castShadow = true;
    g.add(pk);
  }
}

/** Build the scene's fences in root → { doors, tickDoors(dt) } (its gates, as the rooms' doors are). */
function build(root, json, api) {
  const { THREE, kit, floorY, groundAt } = api;
  const doors = [];
  (json.fences || []).forEach((f, index) => {
    if ((f.points || []).length < 2) return;
    const kind = f.kind in FENCE_KINDS ? f.kind : "railing", K = FENCE_KINDS[kind], height = f.height > 0 ? f.height : K.height;
    const m = kit.mat(f.color || K.color), y0 = floorY(f.level);
    const pts = f.points.map(([x, z, y]) => new THREE.Vector3(x, y ?? groundAt(x, z) ?? y0, z));
    const g = new THREE.Group();
    g.name = `fence${index}`;
    g.userData.fence = index;
    api.own(g, "fence", index);   // (the editor picks it, moves it, drags its points: its field's items say how)
    if (f.level != null) g.userData.level = f.level;
    root.add(g);
    // where along it each point is (m), and a point d along it
    const along = [0];
    for (let k = 1; k < pts.length; k++) along.push(along[k - 1] + pts[k].distanceTo(pts[k - 1]));
    const pointAt = (d) => {
      const k = Math.max(1, along.findIndex((v) => v >= d)), t = (d - along[k - 1]) / ((along[k] - along[k - 1]) || 1);
      return pts[k - 1].clone().lerp(pts[k], Math.max(0, Math.min(1, t)));
    };
    // the gaps the gates leave, in order: [from, to] (m along it)
    const gates = (f.gates || []).map((gt, j) => ({ ...gt, j, from: Math.max(0, gt.at - (gt.width ?? 1) / 2), to: Math.min(along.at(-1), gt.at + (gt.width ?? 1) / 2) })).sort((a, b) => a.from - b.from);
    // the line, cut where the gates are: each run of it a list of points
    const runs = [];
    let cur = 0;
    for (const gt of [...gates, { from: along.at(-1), to: along.at(-1) }]) {
      if (gt.from - cur > 0.02) runs.push([pointAt(cur), ...pts.filter((_, k) => along[k] > cur + 1e-6 && along[k] < gt.from - 1e-6), pointAt(gt.from)]);
      cur = gt.to;
    }
    for (const run of runs) {
      if (kind === "railing") kit.railingAlong(g, run, { height, color: f.color || K.color });
      else for (let k = 1; k < run.length; k++) stretch(api, g, run[k - 1], run[k], kind, height, m);
    }
    // the gates: a leaf hinged at the gap's start, turning a quarter round when open (to its swing side)
    for (const gt of gates) {
      const a = pointAt(gt.from), b = pointAt(gt.to), w = a.distanceTo(b);
      if (w < 0.1) continue;
      const pivot = new THREE.Group();
      pivot.position.copy(a);
      pivot.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2;   // (its local +x along the gap)
      g.add(pivot);
      const leafH = kind === "hedge" || kind === "wall" ? Math.min(height, 1.1) : height;
      const lm = kit.mat(gt.color || (kind === "railing" || kind === "fence" ? K.color : "#8A6A4A"));
      kit.box(pivot, w - 0.04, leafH, 0.04, "#8A6A4A", w / 2, 0.02, 0, { r: 0.004, m: lm });
      const swing = gt.swing === "right" ? -1 : 1;
      const d = { name: gt.name || `fence${index}.${gt.j}`, kind: "gate", at: a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 1, 0)), auto: !!gt.auto, rest: gt.open ?? 0, cur: 0, want: 0, apply: (x) => { pivot.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2 + swing * x * (Math.PI / 2); } };
      d.want = d.cur = d.rest;
      d.apply(d.cur);
      doors.push(d);
    }
  });
  function tickDoors(dt) {
    for (const d of doors) {
      if (Math.abs(d.want - d.cur) < 1e-4) continue;
      d.cur += (d.want - d.cur) * Math.min(1, dt * 5);
      if (Math.abs(d.want - d.cur) < 0.002) d.cur = d.want;
      d.apply(d.cur);
    }
  }
  return { doors, tickDoors };
}

/** The plugin (a plain object: the core's definePlugin checks it when it's registered). */
// (its items: things the editor can pick in the Plan; their points dragged, moved, mirrored, copied to another floor)
const items = { kind: "fence", points: true, level: true, plan: true, layer: "outdoor", standOn: false, doors: (f, i) => (f.gates || []).map((g, j) => g.name || `fence${i}.${j}`) };
export default { id: "fences", label: "Fences", fields: { fences: { check, items } }, build };
