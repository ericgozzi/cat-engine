// ✏️ Editing a mesh part's shape, in the viewport (the asset workshop's mesh editor, engine/workshops/assets.js, as a
// module). The mesh is shown as it is in the part (stretched, turned): T takes the mesh's own numbers to the world.
// A poly mesh (points and faces): its points, edges and the selection drawn over it, a click picks a point (points
// mode) or a face (faces mode), and the gizmo on the middle of what's picked moves, turns and stretches it (live; the
// change is handed back when the drag ends). With symmetry (x = 0 the middle), the twin on the other side does the
// same, mirrored. Turned and cut-out meshes are edited by their outline instead (Viewport.vue's panel): live() shows it.
import * as THREE from "three";
import { rawGeometry, normalize, triangulate } from "@engine/core/mesh.js";
import * as ME from "@engine/workshops/meshedit.js";

const INK = "#1F2433", PICK = "#E8B931", EDGE_PICK = "#B8860B";

/**
 * createMeshView({ scene, camera, renderer, mover, onPick(ids, add), onMoved(points) }) →
 * { start(mesh, part, data, cfg), set(cfg), stop(), live(data), pick(event) → handled, drag(o) → mine, commit(o) → mine, active }
 * cfg: { emode: "point" | "face", sel: [numbers], sym, xray }. onPick: what a click picked (with its twin, with symmetry;
 * [] = nothing), add: Shift. onMoved: the poly's points ([[x, y, z]…]) after the gizmo moved some.
 */
export function createMeshView({ scene, camera, renderer, mover, onPick, onMoved }) {
  let ed = null;   // { mesh, part, data, T, Tinv, P, tw, E, root, pivot, cfg }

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
  }
  const clear = (g) => { for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose(); c.material?.dispose(); } };

  /** What's picked, points or faces, symmetry, X-ray: drawn again. */
  function set(cfg) {
    if (!ed?.P) return;
    const n = cfg.emode === "point" ? ed.P.v.length : ed.P.f.length;
    ed.cfg = { ...cfg, sel: cfg.sel.filter((i) => i < n) };
    Object.assign(ed.mesh.material, cfg.xray ? { transparent: true, opacity: 0.45, depthWrite: false } : { transparent: false, opacity: 1, depthWrite: true });
    ed.mesh.material.needsUpdate = true;
    draw();
    attachPivot();
  }
  // the points, the edges and what's picked, over the mesh (in its own numbers: ed.root is at T)
  function draw() {
    const r = ed.root, P = ed.P, { emode, sel, xray } = ed.cfg;
    clear(r);
    const at = (ids) => new THREE.Float32BufferAttribute(ids.flatMap((i) => P.v[i]), 3);
    const add = (o) => { o.renderOrder = 3; r.add(o); return o; };
    const lines = (ids, color, opacity) => add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: !xray })));
    const dots = (ids, color, size) => add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", at(ids)), new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: !xray })));
    lines(ed.E.flat(), INK, 0.45);
    if (emode === "point") { dots(P.v.map((_, i) => i), INK, 6); dots(sel, PICK, 10); return; }
    if (!sel.length) return;
    const flat = P.v.flat(), tri = sel.flatMap((fi) => triangulate(flat, P.f[fi]).flat());
    add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", at(tri)), new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthTest: !xray })));
    const border = [];
    for (const fi of sel) P.f[fi].forEach((a, k) => border.push(a, P.f[fi][(k + 1) % P.f[fi].length]));
    lines(border, EDGE_PICK, 1);
  }
  const pickedPoints = () => (!ed?.P ? [] : ed.cfg.emode === "point" ? ed.cfg.sel : [...new Set(ed.cfg.sel.flatMap((fi) => ed.P.f[fi] || []))]);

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
    if (ed.cfg.sym) st.ids.forEach((i, k) => {
      const j = ed.tw[i];
      if (j == null || j < 0) return;
      if (j === i) { ed.P.v[i][0] = 0; return; }
      if (st.sel.has(j) && st.x[k] < 0) return;   // (both picked: the right one leads)
      ed.P.v[j] = [-ed.P.v[i][0], ed.P.v[i][1], ed.P.v[i][2]];
    });
    live({ ...ed.data, verts: ed.P.v.flat(), faces: ed.P.f });
    draw();
  }
  /** The mesh shown with this shape (not saved): a drag, an outline being drawn. */
  function live(data) {
    if (!ed) return;
    const g = normalize(rawGeometry(data, !!ed.part.flip), ed.mesh.userData.fit);
    ed.mesh.geometry.dispose();
    ed.mesh.geometry = g;
  }

  // a click: the nearest point on screen (not behind the mesh, unless X-ray), or the face under the mouse
  function screenOf(raw) {
    const w = new THREE.Vector3(...raw).applyMatrix4(ed.T), p = w.clone().project(camera), r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, w, front: p.z < 1 };
  }
  function visible(w) {
    if (ed.cfg.xray) return true;
    const dir = w.clone().sub(camera.position), dist = dir.length();
    const hit = new THREE.Raycaster(camera.position.clone(), dir.normalize(), 0, dist).intersectObject(ed.mesh, false)[0];
    return !hit || hit.distance > dist - Math.max(0.003, dist * 0.004);
  }
  function pick(e) {
    if (!ed?.P) return !!ed;   // (an outline: clicks in the view do nothing)
    let id = null;
    if (ed.cfg.emode === "point") {
      const near = ed.P.v.map((p, i) => { const s = screenOf(p); return { i, s, d: Math.hypot(s.x - e.clientX, s.y - e.clientY) }; }).filter((o) => o.d < 12 && o.s.front).sort((a, b) => a.d - b.d);
      id = near.find((o) => visible(o.s.w))?.i ?? null;
    } else {
      const r = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObject(ed.mesh, false)[0];
      id = hit ? ed.mesh.geometry.userData.faceOf?.[hit.faceIndex] ?? null : null;
    }
    // with symmetry, its twin too
    let ids = id === null ? [] : [id];
    if (id !== null && ed.cfg.sym) ids = ed.cfg.emode === "point" ? [...new Set([id, ed.tw[id]].filter((i) => i >= 0))] : ME.twinFaces(ed.P, [id], ed.tw);
    onPick(ids, e.shiftKey);
    return true;
  }

  return {
    start, set, stop, live, pick,
    /** The gizmo moved: is it ours (then the points follow)? */
    drag(o) { if (!ed?.pivot || o !== ed.pivot) return false; movePoints(); return true; },
    /** The drag ended: ours → the new points, handed back. */
    commit(o) { if (!ed?.pivot || o !== ed.pivot) return false; onMoved(ed.P.v.map((p) => [...p])); return true; },
    /** The part being edited, for F. */
    focus() { return ed?.mesh || null; },
    get active() { return !!ed; },
  };
}
