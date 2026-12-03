// :pencil: Editing a mesh part's shape, in the viewport (the asset workshop's mesh editor, engine/workshops/assets.js, as a
// module). The mesh is shown as it is in the part (stretched, turned): T takes the mesh's own numbers to the world.
// A poly mesh (points and faces): its points, edges and the selection drawn over it; a click picks a point, an edge
// or a face (drag: all in a box), and the gizmo on the middle of what's picked moves, turns and stretches it
// (live; the change is handed back when the drag ends). Sculpting: drag on the mesh with a brush (pull, push,
// smooth, grab). With symmetry (x = 0 the middle), the twin on the other side does the same, mirrored. Turned and
// cut-out meshes are edited by their outline instead (Viewport.vue's panel): live() shows it.
import * as THREE from "three";
import { rawGeometry, normalize, triangulate } from "@engine/core/mesh.js";
import * as ME from "@engine/workshops/meshedit.js";

const INK = "#1F2433", PICK = "#E8B931", EDGE_PICK = "#B8860B";
export const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const fall = (t) => (1 - t * t) ** 2;   // (a brush: strong in the middle, nothing at its edge)

/**
 * createMeshView({ scene, cam (→ the view's camera now), renderer, controls, mover, onPick(ids, add), onMoved(points, what) }) →
 * { start(mesh, part, data, cfg), set(cfg), stop(), live(data), pick(event) → handled, drag(o) → mine, commit(o) → mine, active }
 * cfg: { emode: "point" | "edge" | "face" | "sculpt", sel: [point / face numbers, edge "a_b" keys], sym, xray, brush, radius,
 * strength }. onPick: what a click (or a box) picked, with the twins (symmetry); add: Shift. onMoved: the poly's
 * points ([[x, y, z]…]) after the gizmo or the brush moved some.
 */
export function createMeshView({ scene, cam, renderer, controls, mover, onPick, onMoved }) {
  let ed = null;   // { mesh, part, data, T, Tinv, P, tw, E, Ekeys, root, pivot, cursor, cfg }
  const dom = renderer.domElement;

  function start(mesh, part, data, cfg) {
    stop();
    mesh.updateMatrixWorld(true);
    const fit = mesh.userData.fit || { c: [0, 0, 0], e: [1, 1, 1] };
    const N = new THREE.Matrix4().makeScale(...fit.e.map((v) => 1 / Math.max(v, 1e-4))).multiply(new THREE.Matrix4().makeTranslation(...fit.c.map((v) => -v)));
    const T = mesh.matrixWorld.clone().multiply(N).multiply(new THREE.Matrix4().makeScale(part.flip ? -1 : 1, 1, 1));
    ed = { mesh, part, data, T, Tinv: T.clone().invert(), cfg };
    // (its own material: the lines show on it; X-ray: see through it)
    mesh.material = mesh.material.clone();
    Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    if (data.kind !== "poly") return;
    ed.P = ME.fromData(data);
    ed.tw = ME.twins(ed.P);
    ed.E = ME.edges(ed.P);
    ed.Ekeys = new Set(ed.E.map(([a, b]) => ekey(a, b)));
    ed.root = new THREE.Group();
    ed.root.matrixAutoUpdate = false;
    ed.root.matrix.copy(T);
    ed.root.userData.overlay = true;
    scene.add(ed.root);
    set(cfg);
  }
  function stop() {
    if (!ed) return;
    detachPivot();
    if (ed.root) { scene.remove(ed.root); clear(ed.root); }
    ed = null;
    stroke = null;
    controls.enabled = true;
  }
  const clear = (g) => { for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose(); c.material?.dispose(); } };

  /** What's picked, which kind of thing, symmetry, X-ray, the brush: drawn again. */
  function set(cfg) {
    if (!ed?.P) return;
    const ok = (x) => (cfg.emode === "point" ? x < ed.P.v.length : cfg.emode === "face" ? x < ed.P.f.length : cfg.emode === "edge" ? ed.Ekeys.has(x) : false);
    ed.cfg = { ...cfg, sel: cfg.sel.filter(ok) };
    Object.assign(ed.mesh.material, cfg.xray ? { transparent: true, opacity: 0.45, depthWrite: false } : { transparent: false, opacity: 1, depthWrite: true });
    ed.mesh.material.needsUpdate = true;
    draw();
    attachPivot();
  }
  // the points, the edges and what's picked, over the mesh (in its own numbers: ed.root is at T); sculpting: the brush's ring
  function draw() {
    const r = ed.root, P = ed.P, { emode, sel, xray } = ed.cfg;
    clear(r);
    ed.cursor = null;
    const at = (ids) => new THREE.Float32BufferAttribute(ids.flatMap((i) => P.v[i]), 3);
    const add = (o) => { o.renderOrder = 3; r.add(o); return o; };
    const lines = (ids, color, opacity) => add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: !xray })));
    const dots = (ids, color, size) => add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: !xray })));
    lines(ed.E.flat(), INK, emode === "sculpt" ? 0.1 : 0.45);
    if (emode === "sculpt") {
      const ring = [...Array(48).keys()].map((k) => new THREE.Vector3(Math.cos((k / 48) * Math.PI * 2), Math.sin((k / 48) * Math.PI * 2), 0));
      ed.cursor = add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: PICK, depthTest: false })));
      ed.cursor.visible = false;
      return;
    }
    if (emode === "point") { dots(P.v.map((_, i) => i), INK, 6); dots(sel, PICK, 10); return; }
    if (emode === "edge") { lines(sel.flatMap((k) => k.split("_").map(Number)), PICK, 1); return; }
    if (!sel.length) return;
    const flat = P.v.flat(), tri = sel.flatMap((fi) => triangulate(flat, P.f[fi]).flat());
    add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", at(tri)), new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthTest: !xray })));
    const border = [];
    for (const fi of sel) P.f[fi].forEach((a, k) => border.push(a, P.f[fi][(k + 1) % P.f[fi].length]));
    lines(border, EDGE_PICK, 1);
  }
  function pickedPoints() {
    if (!ed?.P) return [];
    const { emode, sel } = ed.cfg;
    if (emode === "point") return sel;
    if (emode === "edge") return [...new Set(sel.flatMap((k) => k.split("_").map(Number)))];
    if (emode === "face") return [...new Set(sel.flatMap((fi) => ed.P.f[fi] || []))];
    return [];
  }

  // the gizmo, on the middle of what's picked: it moves (turns, stretches) the picked points
  function attachPivot() {
    detachPivot();
    const ids = pickedPoints();
    if (!ids.length) return;
    const w = ids.map((i) => new THREE.Vector3(...ed.P.v[i]).applyMatrix4(ed.T));
    const pivot = new THREE.Object3D();
    pivot.position.copy(w.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / w.length));
    pivot.userData.overlay = true;
    scene.add(pivot);
    pivot.updateMatrixWorld();
    pivot.userData.start = { ids, w, x: ids.map((i) => ed.P.v[i][0]), inv: pivot.matrixWorld.clone().invert(), sel: new Set(ids), v: ed.P.v.map((p) => [...p]) };
    ed.pivot = pivot;
    mover.attach(pivot, { move: true, lift: true, turn: true, tilt: true, size: true });
  }
  function detachPivot() {
    if (!ed?.pivot) return;
    mover.detach();
    scene.remove(ed.pivot);
    ed.pivot = null;
  }
  // while dragging: the points follow the gizmo (and their twins, mirrored)
  function movePoints() {
    const st = ed.pivot.userData.start;
    ed.pivot.updateMatrixWorld();
    const D = ed.pivot.matrixWorld.clone().multiply(st.inv);
    ed.P.v = st.v.map((p) => [...p]);
    st.ids.forEach((i, k) => { ed.P.v[i] = st.w[k].clone().applyMatrix4(D).applyMatrix4(ed.Tinv).toArray(); });
    // ◎ soft: the points within softRadius (metres, in the scene) of a picked one go part of the way, less the further they are
    const wt = ed.cfg.soft ? softWeights(st) : null;
    if (wt) wt.forEach((w, i) => { if (w > 0) ed.P.v[i] = st.all[i].clone().lerp(st.all[i].clone().applyMatrix4(D), w).applyMatrix4(ed.Tinv).toArray(); });
    // (symmetry: of two twins moved softly, the one that moved more leads)
    if (wt && ed.cfg.sym) wt.forEach((w, i) => {
      const j = ed.tw[i];
      if (j == null || j < 0 || j === i || st.sel.has(i) || st.sel.has(j) || w <= wt[j]) return;
      ed.P.v[j] = [-ed.P.v[i][0], ed.P.v[i][1], ed.P.v[i][2]];
    });
    if (ed.cfg.sym) st.ids.forEach((i, k) => {
      const j = ed.tw[i];
      if (j == null || j < 0) return;
      if (j === i) { ed.P.v[i][0] = 0; return; }
      if (st.sel.has(j) && st.x[k] < 0) return;   // (both picked: the right one leads)
      ed.P.v[j] = [-ed.P.v[i][0], ed.P.v[i][1], ed.P.v[i][2]];
    });
    showPoly();
    draw();
  }
  // how much each point that isn't picked follows (0 … 1: smooth, by its distance to the nearest picked one); worked out once a drag
  function softWeights(st) {
    const R = ed.cfg.softRadius || 0.1;
    if (st.soft?.R === R) return st.soft.w;
    st.all ??= st.v.map((p) => new THREE.Vector3(...p).applyMatrix4(ed.T));
    const w = st.all.map((p, i) => {
      if (st.sel.has(i)) return 0;
      const d = Math.min(...st.w.map((q) => q.distanceTo(p)));
      const t = Math.max(0, 1 - d / R);
      return t * t * (3 - 2 * t);
    });
    st.soft = { R, w };
    return w;
  }
  const showPoly = () => live({ ...ed.data, verts: ed.P.v.flat(), faces: ed.P.f });
  /** The mesh shown with this shape (not saved): a drag, a stroke, an outline being drawn. */
  function live(data) {
    if (!ed) return;
    const g = normalize(rawGeometry(data, !!ed.part.flip), ed.mesh.userData.fit);
    ed.mesh.geometry.dispose();
    ed.mesh.geometry = g;
  }

  // ── picking: the nearest point or edge on screen (not behind the mesh, unless X-ray), or the face under the mouse ──
  const rect = () => dom.getBoundingClientRect();
  function rayAt(e) {
    const r = rect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam());
    return ray;
  }
  function screenOf(raw) {
    const w = new THREE.Vector3(...raw).applyMatrix4(ed.T), p = w.clone().project(cam()), r = rect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, w, front: p.z < 1 };
  }
  function visible(w) {
    if (ed.cfg.xray) return true;
    const dir = w.clone().sub(cam().position), dist = dir.length();
    const hit = new THREE.Raycaster(cam().position.clone(), dir.normalize(), 0, dist).intersectObject(ed.mesh, false)[0];
    return !hit || hit.distance > dist - Math.max(0.003, dist * 0.004);
  }
  function elementAt(e) {
    const P = ed.P, mx = e.clientX, my = e.clientY, emode = ed.cfg.emode;
    if (emode === "point") {
      const near = P.v.map((p, i) => { const s = screenOf(p); return { i, s, d: Math.hypot(s.x - mx, s.y - my) }; }).filter((o) => o.d < 12 && o.s.front).sort((a, b) => a.d - b.d);
      return near.find((o) => visible(o.s.w))?.i ?? null;
    }
    if (emode === "edge") {
      const near = ed.E.map(([a, b]) => {
        const A = screenOf(P.v[a]), B = screenOf(P.v[b]), l2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
        const t = l2 ? Math.max(0, Math.min(1, ((mx - A.x) * (B.x - A.x) + (my - A.y) * (B.y - A.y)) / l2)) : 0;
        return { k: ekey(a, b), d: Math.hypot(A.x + t * (B.x - A.x) - mx, A.y + t * (B.y - A.y) - my), w: A.w.clone().lerp(B.w, 0.5), front: A.front && B.front };
      }).filter((o) => o.d < 8 && o.front).sort((a, b) => a.d - b.d);
      return near.find((o) => visible(o.w))?.k ?? null;
    }
    const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
    return hit ? ed.mesh.geometry.userData.faceOf?.[hit.faceIndex] ?? null : null;
  }
  // with symmetry, the twins on the other side too
  function withTwins(list) {
    if (!ed.cfg.sym || !list.length) return list;
    const tw = ed.tw, emode = ed.cfg.emode;
    if (emode === "point") return [...new Set([...list, ...list.map((i) => tw[i]).filter((i) => i >= 0)])];
    if (emode === "edge") return [...new Set([...list, ...list.map((k) => { const [a, b] = k.split("_").map(Number); return tw[a] >= 0 && tw[b] >= 0 ? ekey(tw[a], tw[b]) : null; }).filter((k) => k && ed.Ekeys.has(k))])];
    return ME.twinFaces(ed.P, list, tw);
  }
  function pick(e) {
    if (!ed?.P) return !!ed;   // (an outline: clicks in the view do nothing)
    if (ed.cfg.emode === "sculpt") return true;
    const id = elementAt(e);
    onPick(id === null ? [] : withTwins([id]), e.shiftKey);
    return true;
  }

  // ── a drag: everything in a box ──
  let box = null;
  const boxEl = document.createElement("div");
  Object.assign(boxEl.style, { position: "absolute", border: "1px dashed #24459A", background: "rgba(36,69,154,.08)", pointerEvents: "none", display: "none", zIndex: 5 });
  dom.parentElement?.appendChild(boxEl);
  function boxEnd(e) {
    const b = box;
    box = null;
    boxEl.style.display = "none";
    controls.enabled = true;
    if (!ed?.P || Math.hypot(e.clientX - b.x, e.clientY - b.y) < 4) return;
    const [x0, x1, y0, y1] = [Math.min(b.x, e.clientX), Math.max(b.x, e.clientX), Math.min(b.y, e.clientY), Math.max(b.y, e.clientY)];
    const P = ed.P, emode = ed.cfg.emode, inside = (s) => s.front && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
    let ids;
    if (emode === "point") ids = P.v.map((_, i) => i).filter((i) => { const s = screenOf(P.v[i]); return inside(s) && visible(s.w); });
    else if (emode === "edge") ids = ed.E.filter(([a, c]) => { const A = screenOf(P.v[a]), B = screenOf(P.v[c]); return inside(A) && inside(B) && visible(A.w.clone().lerp(B.w, 0.5)); }).map(([a, c]) => ekey(a, c));
    else ids = P.f.map((_, i) => i).filter((fi) => { const s = screenOf(ME.center(P, P.f[fi])); return inside(s) && visible(s.w); });
    onPick(withTwins(ids), b.add, true);
  }

  // ── :paintbrush: sculpting: pull, push, smooth, grab (a ball of cfg.radius, in the mesh's own metres) ──
  let stroke = null;
  function strokeStart(e) {
    const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
    if (!hit) return false;
    const raw = hit.point.clone().applyMatrix4(ed.Tinv), { radius: R, brush, sym } = ed.cfg;
    stroke = { last: null, nb: ME.neighbours(ed.P) };
    if (brush === "grab") {
      const centers = [[raw, 1], ...(sym ? [[new THREE.Vector3(-raw.x, raw.y, raw.z), -1]] : [])], pts = [];
      ed.P.v.forEach((p, i) => {
        const v = new THREE.Vector3(...p), near = centers.map(([c, sx]) => [c.distanceTo(v), sx]).sort((a, b) => a[0] - b[0])[0];
        if (near[0] < R) pts.push([i, [...p], fall(near[0] / R), near[1]]);
      });
      stroke.grab = { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(cam().getWorldDirection(new THREE.Vector3()), hit.point), from: hit.point.clone(), pts };
    } else dab(raw);
    showPoly();
    return true;
  }
  function strokeMove(e) {
    if (stroke.grab) {
      const g = stroke.grab, to = rayAt(e).ray.intersectPlane(g.plane, new THREE.Vector3());
      if (!to) return;
      const dv = to.applyMatrix4(ed.Tinv).sub(g.from.clone().applyMatrix4(ed.Tinv));
      for (const [i, p0, w, sx] of g.pts) {
        ed.P.v[i] = [p0[0] + dv.x * w * sx, p0[1] + dv.y * w, p0[2] + dv.z * w];
        if (ed.cfg.sym && ed.tw[i] === i) ed.P.v[i][0] = 0;
      }
    } else {
      const hit = rayAt(e).intersectObject(ed.mesh, false)[0];
      if (!hit) return;
      const raw = hit.point.clone().applyMatrix4(ed.Tinv);
      ring(hit);
      if (stroke.last && stroke.last.distanceTo(raw) < ed.cfg.radius * 0.2) return;
      dab(raw);
    }
    showPoly();
  }
  function dab(raw) {
    stroke.last = raw.clone();
    const P = ed.P, { radius: R, strength: s, brush, sym } = ed.cfg, N = ME.pointNormals(P), old = [...P.v];
    const centers = [raw, ...(sym ? [new THREE.Vector3(-raw.x, raw.y, raw.z)] : [])];
    P.v.forEach((p, i) => {
      const v = new THREE.Vector3(...p), d = Math.min(...centers.map((c) => c.distanceTo(v)));
      if (d >= R) return;
      const w = fall(d / R);
      if (brush === "smooth") {
        const nb = stroke.nb[i];
        if (!nb.length) return;
        const avg = [0, 1, 2].map((k) => nb.reduce((a, j) => a + old[j][k], 0) / nb.length);
        P.v[i] = p.map((x, k) => x + (avg[k] - x) * Math.min(1, s * w));
      } else {
        const amt = (brush === "push" ? -1 : 1) * s * w * R * 0.12;
        P.v[i] = p.map((x, k) => x + N[i].getComponent(k) * amt);
      }
      if (sym && ed.tw[i] === i) P.v[i][0] = 0;
    });
  }
  // the brush's ring, on the surface under the mouse
  function ring(hit) {
    if (!ed?.cursor) return;
    ed.cursor.visible = !!hit;
    if (!hit) return;
    const raw = hit.point.clone().applyMatrix4(ed.Tinv);
    const n = hit.point.clone().add(hit.face.normal.clone().transformDirection(ed.mesh.matrixWorld).multiplyScalar(0.01)).applyMatrix4(ed.Tinv).sub(raw).normalize();
    ed.cursor.position.copy(raw);
    ed.cursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    ed.cursor.scale.setScalar(ed.cfg.radius);
  }

  // (before the camera's own: a stroke or a box isn't a turn of the view)
  dom.addEventListener("pointerdown", (e) => {
    // (the gizmo: only when it's on what's picked; detached, it may still think the mouse is on one of its arrows)
    if (!ed?.P || e.button !== 0 || (ed.pivot && mover.busy())) return;
    if (ed.cfg.emode === "sculpt") { if (strokeStart(e)) { controls.enabled = false; dom.setPointerCapture?.(e.pointerId); } return; }
    if (!e.altKey) {   // (a drag draws a box; Alt-drag turns the view)
      box = { x: e.clientX, y: e.clientY, add: e.shiftKey };
      controls.enabled = false;
    }
  }, { capture: true });
  dom.addEventListener("pointermove", (e) => {
    if (stroke) return strokeMove(e);
    if (box) {
      const r = rect(), pr = dom.parentElement.getBoundingClientRect();
      Object.assign(boxEl.style, { display: "block", left: `${Math.min(box.x, e.clientX) - pr.left}px`, top: `${Math.min(box.y, e.clientY) - pr.top}px`, width: `${Math.abs(e.clientX - box.x)}px`, height: `${Math.abs(e.clientY - box.y)}px` });
      return void r;
    }
    if (ed?.cursor) ring(rayAt(e).intersectObject(ed.mesh, false)[0]);
  });
  dom.addEventListener("pointerup", (e) => {
    if (stroke) { stroke = null; controls.enabled = true; onMoved(ed.P.v.map((p) => [...p]), `sculpted (${ed.cfg.brush})`); return; }
    if (box) boxEnd(e);
  });

  return {
    start, set, stop, live, pick,
    /** The gizmo moved: is it ours (then the points follow)? */
    drag(o) { if (!ed?.pivot || o !== ed.pivot) return false; movePoints(); return true; },
    /** The drag ended: ours → the new points, handed back. */
    commit(o) { if (!ed?.pivot || o !== ed.pivot) return false; onMoved(ed.P.v.map((p) => [...p])); return true; },
    /** The part being edited, for F. */
    focus() { return ed?.mesh || null; },
    /** A box or a stroke going on (a click at its end isn't a pick). */
    busy: () => !!(box || stroke),
    get active() { return !!ed; },
  };
}
