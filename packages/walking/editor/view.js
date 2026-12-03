// The walking network over the 3D view (the viewport slot: docs/plugins.md): its links (navy; a road's lanes by who
// uses them), its points, the spots (green arrows, dotted to their walking point) and the places (yellow), on the
// floor shown; each picked by userData.pick. Where the handle of a picked point, spot or place goes; a move saved.
import * as A from "./actions.js";
import { ui } from "./ui.js";

const flat = (T, color) => new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });

/** Drawn over the view (v: the view's api for plugins). */
export function draw(v) {
  const T = v.THREE, data = v.data, Y = 0.03;
  if (!data) return;
  const { NAVY, GREEN, YELLOW, RED } = v.colors;
  drawWalk(v, RED);
  const dashed = (pts, color, y = Y, dash = 0.06) => {
    const l = new T.Line(new T.BufferGeometry().setFromPoints(pts.map(([x, z, h = 0]) => new T.Vector3(x, y + h, z))), new T.LineDashedMaterial({ color, dashSize: dash, gapSize: dash * 0.8, depthTest: false }));
    l.computeLineDistances();
    l.renderOrder = 5;
    v.add(l);
  };
  if (v.shows("paths") && v.shows("spots")) {   // each spot to its walking point: dotted
    for (const s of Object.values(data.spots)) { const n = data.nodes[s.node]; if (n && v.onFloor(s.y || 0)) dashed([[n[0], n[1], n[2] ?? 0], [s.x, s.z, s.y || 0]], GREEN, Y, 0.03); }
  }
  if (v.shows("paths")) {
    for (const [a, b, meta] of data.edges) {
      const A = data.nodes[a], B = data.nodes[b];
      if (A && B && !v.onFloor(A[2] ?? 0) && !v.onFloor(B[2] ?? 0)) continue;   // (:building: another floor's: a stair down from here still shows)
      if (!A || !B) continue;
      const g = new T.BufferGeometry().setFromPoints([new T.Vector3(A[0], Y + (A[2] ?? 0), A[1]), new T.Vector3(B[0], Y + (B[2] ?? 0), B[1])]);   // (at their heights: :building: a floor, a stair)
      const color = meta?.crossing ? YELLOW : meta?.use?.includes("drive") ? RED : meta?.use && !meta.use.includes("walk") ? GREEN : NAVY;   // (:road: who uses it)
      const picked = v.picked?.kind === "link" && ((v.picked.a === a && v.picked.b === b) || (v.picked.a === b && v.picked.b === a));
      const l = new T.Line(g, new T.LineBasicMaterial({ color: picked ? YELLOW : color, depthTest: false }));
      l.renderOrder = picked ? 7 : 5;
      if (v.mode === "paths") l.userData.pick = { kind: "link", a, b };   // (:link: click it)
      if (meta?.oneWay) {   // (one way: an arrow in its middle, from a to b)
        const hA = A[2] ?? 0, hB = B[2] ?? 0, len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const tip = new T.Mesh(new T.ConeGeometry(0.09, 0.26, 10), flat(T, color));
        tip.position.set((A[0] + B[0]) / 2, Y + (hA + hB) / 2 + 0.02, (A[1] + B[1]) / 2);
        tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(B[0] - A[0], hB - hA, B[1] - A[1]).normalize());
        tip.renderOrder = 6;
        tip.material.depthTest = false;
        if (len > 0.3) v.add(tip);
      }
      v.add(l);
    }
    for (const [name, [x, z, h = 0]] of Object.entries(data.nodes)) {
      if (!v.onFloor(h)) continue;
      if (v.hidden(data.placeNodes?.includes(name) ? "place" : "node", name)) continue;
      const m = new T.Mesh(new T.CircleGeometry(0.07, 16), flat(T, NAVY));
      m.rotation.x = -Math.PI / 2; m.position.set(x, Y + h, z); m.renderOrder = 6;
      m.userData.pick = data.placeNodes?.includes(name) ? { kind: "place", name } : { kind: "node", name };
      v.add(m);
    }
  }
  if (v.shows("spots")) {
    for (const [name, s] of Object.entries(data.spots)) {
      if (!v.onFloor(s.y || 0)) continue;   // (:building: another floor's)
      if (v.hidden("spot", name)) continue;
      const m = new T.Mesh(new T.ConeGeometry(0.09, 0.26, 3), flat(T, GREEN));
      m.rotation.set(Math.PI / 2, 0, 0);
      m.renderOrder = 6;
      m.userData.pick = { kind: "spot", name };
      const holder = new T.Group();
      holder.position.set(s.x, (s.y || 0) + Y + 0.01, s.z);
      holder.rotation.y = s.rot || 0;
      holder.add(m);
      v.add(holder);
    }
  }
  if (v.shows("places")) {
    // (each point by who has it: the same name can be on several things)
    const owners = [[null, v.scene.places || {}], ...(v.scene.layout || []).map((it, i) => [i, it.places || {}])];
    for (const [owner, places] of owners) for (const [name, pv] of Object.entries(places)) {
      if (v.hidden("place", name)) continue;
      const pts = pv?.points?.length ? pv.points.map((_, k) => ({ k, ...placePoint(v, { name, owner, k }) })) : [{ ...data.places[name], k: undefined }];
      for (const q of pts) {
        const m = new T.Mesh(new T.OctahedronGeometry(0.07), flat(T, YELLOW));
        m.position.set(q.x, q.y, q.z); m.renderOrder = 6;
        m.userData.pick = q.k === undefined ? { kind: "place", name } : { kind: "place", name, owner, k: q.k };
        v.add(m);
      }
    }
  }
}

/** Where a place's point is, in the scene's numbers ({ name, owner, k }: owner = a layout index or null). */
export function placePoint(v, { name, owner, k }) {
  const it = owner === null || owner === undefined ? null : v.scene.layout?.[owner];
  const pv = (it ? it.places : v.scene.places)?.[name]?.points?.[k];
  if (pv === undefined) return null;
  const P = it ? v.placer(it) : { lift: 0, at: (x, z) => [x, z] };
  const at = Array.isArray(pv) ? pv : pv.at || [0, 0];
  const [x, z] = P.at(at[0], at[at.length - 1]);
  return { x, y: (at.length === 3 ? at[1] : 0) + P.lift, z };
}

/** Where a picked one's handle goes: { at: [x, y, z], turn, turnable }, or null. */
export function handle(sel, v) {
  if (sel.kind === "link") return null;   // (a link: no handle, its ends move)
  if (sel.kind === "node") { const n = v.data.nodes[sel.name]; return n ? { at: [n[0], n[2] ?? 0, n[1]] } : null; }
  if (sel.kind === "place" && sel.k !== undefined) { const q = placePoint(v, sel); return q ? { at: [q.x, q.y, q.z] } : null; }
  if (sel.kind === "place" || sel.kind === "spot") {
    const p = sel.kind === "place" ? v.data.places[sel.name] : v.data.spots[sel.name];
    if (!p) return null;
    // (a place made of several points: its points are picked one by one)
    return { at: [p.x, p.y || 0, p.z], turn: p.turn ?? p.rot ?? 0, turnable: true, move: !(sel.kind === "place" && p.points.length) };
  }
  return null;
}
/** A picked one moved (c: where to, from the view). */
export function moved(sel, c) {
  if (sel.kind === "place" && sel.k !== undefined) A.movePlacePoint(sel.name, sel.owner, sel.k, c);
  else if (sel.kind === "place") A.movePlace(sel.name, c);
  else if (sel.kind === "node") A.moveNode(sel.name, c);
  else if (sel.kind === "spot") A.moveSpot(sel.name, c);
}

// :compass: the walk checked (tools.js): its way, an orange tube to a ball where it ends; red rings: where it fails (no
// way there: both ends; the whole network: the points cut off, the far end of one-way links with no way back)
function drawWalk(v, RED) {
  const T = v.THREE, r = ui.walkResult, net = ui.networkResult;
  const points = r?.there ? r.there.map((n) => r.nodes[n]) : null;
  const bad = r ? (r.there ? [] : [r.nodes[ui.walk.from], r.nodes[ui.walk.to]]) : net ? [...net.alone.map((n) => net.nodes[n]), ...net.noWayBack.map(([, b]) => net.nodes[b])] : [];
  if (points?.length >= 2) {
    const curve = new T.CatmullRomCurve3(points.map(([x, z, y = 0]) => new T.Vector3(x, y + 0.12, z)), false, "catmullrom", 0);
    const tube = new T.Mesh(new T.TubeGeometry(curve, points.length * 6, 0.05, 6), new T.MeshBasicMaterial({ color: "#F08A00", depthTest: false, transparent: true, opacity: 0.9 }));
    tube.renderOrder = 13;
    v.add(tube);
    const [x, z, y = 0] = points.at(-1), end = new T.Mesh(new T.SphereGeometry(0.16, 14, 10), new T.MeshBasicMaterial({ color: "#F08A00", depthTest: false }));
    end.position.set(x, y + 0.12, z);
    end.renderOrder = 13;
    v.add(end);
  }
  for (const p of bad) {
    if (!p) continue;
    const [x, z, y = 0] = p, ring = new T.Mesh(new T.RingGeometry(0.16, 0.24, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: RED, depthTest: false, transparent: true }));
    ring.position.set(x, y + 0.1, z);
    ring.renderOrder = 13;
    v.add(ring);
  }
}
