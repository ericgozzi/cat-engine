// The editor's 3D view: the scene as the engine builds it (loadScene), a free camera (drag to turn round, right-drag
// or Shift-drag to pan, wheel to zoom), a grid, and on top: the walking network, the spots and the places. Click
// something to pick it: a placed thing, one of the scene's own parts, a local, a spot or a place. The gizmo: drag to
// move, R to turn, S to size (a part); snaps to 5 cm and 15°, Shift for free. While placing, click where it goes.
// The scene stands still while you edit; ▶ Play runs it (locals, what moves on its own).
// A route picked: its steps joined in order, a dot each (a stay: a ring, with the way they face); drag the picked one.
// Walls mode: the plan instead (walls stand up, a wall or a room's floor can be picked, a wall's ends dragged; the
// drawing tools: a wall click by click, a room corner to corner; snaps to 5 cm and to the walls' ends).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene, placer, defaultLook, timelineCamera, TIMELINE_PROPS, restOf, animationLength } from "@engine/index.js";
import { createMover } from "@engine/workshops/edit3d.js";
import { createMeshView } from "./meshview.js";

const NAVY = "#24459A", GREEN = "#2E7D4F", YELLOW = "#F0BE1E", RED = "#D33A2C";
const D = 180 / Math.PI;
const r3 = (v) => Math.round(v * 1000) / 1000;
const degrees = (o) => [o.rotation.x, o.rotation.y, o.rotation.z].map((v) => Math.round(v * D * 10) / 10);

/**
 * createViewport(el, { onPick(sel | null), onMoved(sel, change), onPlace({ x, y, z }), onDraw([x, z]) }) →
 * { show(json, { keepCamera, doc, pose }), select(sel), setShow({ paths, spots, places, grid }), setPlacing(on | "floor"), setPlaying(on),
 *   setMode("things" | "walls"), setTool(null | "wall" | "room", draft), frame(), dispose() }
 * sel: { kind: "item", i } | { kind: "part", i } | { kind: "local", i } | { kind: "place" | "spot" | "group", name }
 * change (when a drag ends): item / local: { x, y, z, turn } · part: { at, rot, size } · group: { at, rot, scale } (in the
 *   group it's in) · place / spot: { x, y, z, turn } (scene numbers)
 *   · wall: { dx, dz } (moved whole) or, with sel.end ("a" | "b"), { x, z } · room: { x, z } (its middle)
 * In walls mode sel can also be { kind: "wall", i, end?, opening? } | { kind: "room", id }.
 * A route's step: { kind: "route", key: "steps" | "steps2" | "solo" | "local:3", j } → change { x, y, z, turn }.
 * A place's point: { kind: "place", name, owner (a layout index | null), k } → { x, y, z } · a walking point:
 * { kind: "node", name } → { x, z }.
 */
export function createViewport(el, { onPick, onMoved, onPlace, onDraw, onMeshPick, onMeshMoved }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 500);
  camera.position.set(10, 9, 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.screenSpacePanning = true;

  scene.add(new THREE.HemisphereLight("#FFFFFF", "#D9CBB8", 1.6));
  const sun = new THREE.DirectionalLight("#FFF1DC", 2.2);
  sun.position.set(-6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const grid = new THREE.GridHelper(40, 40, "#C9BBA3", "#E3D9C6");
  grid.position.y = -0.005;
  grid.userData.overlay = true;
  scene.add(grid);

  const world = new THREE.Group();      // the scene being edited (loadScene's root) and the overlays
  scene.add(world);
  const overlay = new THREE.Group();    // paths, spots, places (in the scene's numbers)
  overlay.userData.overlay = true;
  world.add(overlay);
  let current = null, sel = null, placing = false, playing = false, show = { paths: true, spots: true, places: false, grid: true };
  let mode = "things", tool = null, draft = null, isAsset = false;
  const marks = new THREE.Group();      // walls mode: the picked wall's ends, an opening, what's being drawn
  marks.userData.overlay = true;
  world.add(marks);
  const route = new THREE.Group();      // the picked route's steps
  route.userData.overlay = true;
  world.add(route);
  const box = new THREE.BoxHelper(new THREE.Object3D(), NAVY);
  box.userData.overlay = true;
  box.visible = false;
  scene.add(box);
  // what the gizmo holds for a place or a spot (they're only numbers in the file)
  const handle = new THREE.Group();
  handle.userData.overlay = true;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: RED, depthTest: false }));
  dot.renderOrder = 10;
  handle.add(dot);
  handle.visible = false;
  world.add(handle);
  let base = null;   // the picked part's scale and size when it was picked (sizing works from there)

  const mover = createMover({
    camera, dom: renderer.domElement, scene, orbit: controls,
    onDrag: (o) => { if (!meshView.drag(o)) box.update(); },
    onCommit: (o) => {
      if (meshView.commit(o)) return;   // (editing a mesh: its points moved)
      if (!sel) return;
      if (sel.kind === "wall") {
        const w = current.json.walls[sel.i];
        if (sel.end) return onMoved(sel, { x: r3(o.position.x), z: r3(o.position.z) });
        return onMoved(sel, { dx: r3(o.position.x - w.a[0]), dz: r3(o.position.z - w.a[1]) });
      }
      if (sel.kind === "room") return onMoved(sel, { x: r3(o.position.x), z: r3(o.position.z) });
      if (sel.kind === "group") return onMoved(sel, { at: o.position.toArray().map(r3), rot: degrees(o), scale: o.scale.toArray().map(r3) });
      if (sel.kind === "part") {
        const size = base.size.map((v, k) => r3(v * (o.scale.getComponent(k) / base.scale.getComponent(k))));
        onMoved(sel, { at: o.position.toArray().map(r3), rot: degrees(o), size });
      } else {
        const p = o === handle ? handle.position : o.position;
        onMoved(sel, { x: r3(p.x), y: r3(p.y), z: r3(p.z), turn: r3(o.rotation.y) });
      }
    },
  });

  // ✏️ a mesh part's shape being edited (meshview.js): meshCfg = { part, emode, sel, sym, xray } or null
  let meshCfg = null;
  const meshView = createMeshView({ scene, camera, renderer, controls, mover, onPick: (ids, add, box) => onMeshPick?.(ids, add, box), onMoved: (pts, what) => onMeshMoved?.(pts, what) });

  // ── the scene ──
  /**
   * Show a scene file (keepCamera: after an edit, stay where you were); doc "asset": an asset of the library, shown on
   * its own (as a scene of its parts) with the cat beside it, to see how big it is, playing anim (one of its
   * animations; null: still); "character": someone, on their own, in a pose (pose: { act, pose, walk }).
   */
  function showScene(json, { keepCamera = false, doc = "scene", pose = null, anim = null } = {}) {
    mover.detach();
    if (current) current.dispose();
    current = null;
    isAsset = doc !== "scene";
    if (doc === "asset") json = assetScene(json, anim);
    if (doc === "character") json = characterScene(json, pose || {});
    if (doc === "material") json = materialScene(json);
    try {
      const interior = !!(json.rooms || json.walls);
      current = loadScene(json, { lights: interior ? "on" : "night" });
      if (!interior) current.light(0);   // an island by day
      current.json = json;
      world.add(current.root);
      current.tick(0, 0, {});            // (everyone in their first pose)
    } finally {
      drawOverlay();
      if (!keepCamera) frame();
      select(sel);
    }
  }
  // an asset as a scene: its parts (their colour settings at their defaults), and the cat to its left; one of its
  // animations as the scene's timeline and motions (the same keys)
  function assetScene(a, anim) {
    const left = Math.min(-0.2, ...(a.parts || []).map((p) => (p.at?.[0] ?? 0) - (p.size?.[0] ?? 0.3) / 2));
    const an = anim && a.animations?.[anim];
    const timeline = an ? { length: animationLength(an), loop: an.loop !== false, end: an.end, tracks: an.tracks || [] } : undefined;
    return { format: 1, id: a.id, parts: a.parts || [], groups: a.groups, meshes: a.meshes, params: a.params, motions: an ? an.motions : a.animations ? undefined : a.motions, timeline,
      locals: [{ look: defaultLook("cat"), at: [r3(left - 0.4), 0.15], turn: 0.5 }] };
  }
  // a character as a scene: them, in the middle (walking: a little loop), on a round of floor
  function characterScene(c, { act = "idle", pose = "stand", walk = false, props = null }) {
    const local = { look: c.look || {}, at: [0, 0], turn: 0.35, act, pose, ...(props ? { props } : {}) };
    if (walk) local.steps = [{ go: [0.6, 0] }, { go: [0.6, 0.6] }, { go: [0, 0.6] }, { go: [0, 0] }];
    return { format: 1, id: c.id, ground: { shape: "disc", color: "#E9DFC9", size: [2.4, 2.4] }, locals: [local] };
  }
  // a material as a scene: shapes made of it (round, flat, upright: how its pattern lies), on a round of floor
  function materialScene(m) {
    const of = (p) => ({ ...p, material: `@${m.id}` });
    return { format: 1, id: m.id, materials: { [m.id]: m }, ground: { shape: "disc", color: "#E9DFC9" }, parts: [
      of({ shape: "box", size: [2.6, 1.5, 0.08], at: [0, 0.75, -1.2] }),
      of({ shape: "ball", size: [0.9, 0.9, 0.9], at: [-0.8, 0.45, -0.1] }),
      of({ shape: "box", size: [0.7, 0.7, 0.7], at: [0.35, 0.35, -0.35], round: 0.05 }),
      of({ shape: "cylinder", size: [0.45, 0.75, 0.45], at: [1.15, 0.375, 0.35], top: 0.8 }),
      of({ shape: "box", size: [1.4, 0.05, 0.6], at: [-0.1, 0.025, 0.95], round: 0.01 }),
    ] };
  }
  /** Look at all of it (or at one thing). */
  function frame(obj = current?.root) {
    if (!obj) return;
    // (the soft shadow under an interior is far bigger than it: not counted)
    const b = new THREE.Box3();
    if (obj === current?.root) { for (const ch of obj.children) if (ch !== current.catcher) b.expandByObject(ch); }
    else b.setFromObject(obj);
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z, size.y * 1.5, 1) * 1.35;
    controls.target.set(c.x, Math.min(c.y, 1), c.z);
    camera.position.set(c.x + d * 0.62, Math.max(1.5, c.y) + d * 0.72, c.z + d * 0.62);
    controls.update();
  }

  // ── overlays: the walking network (navy), the spots (green arrows), the places (yellow); spots and places can be picked ──
  const flat = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
  function drawOverlay() {
    for (const o of [...overlay.children]) { overlay.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
    const data = current?.data;
    if (!data) return;
    const Y = 0.03;
    if (show.paths) {
      for (const [a, b] of data.edges) {
        const A = data.nodes[a], B = data.nodes[b];
        if (!A || !B) continue;
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(A[0], Y, A[1]), new THREE.Vector3(B[0], Y, B[1])]);
        const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: NAVY, depthTest: false }));
        l.renderOrder = 5;
        overlay.add(l);
      }
      for (const [name, [x, z]] of Object.entries(data.nodes)) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), flat(NAVY));
        m.rotation.x = -Math.PI / 2; m.position.set(x, Y, z); m.renderOrder = 6;
        m.userData.pick = { kind: "node", name };
        overlay.add(m);
      }
    }
    if (show.spots) {
      for (const [name, s] of Object.entries(data.spots)) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 3), flat(GREEN));
        m.rotation.set(Math.PI / 2, 0, 0);
        m.renderOrder = 6;
        m.userData.pick = { kind: "spot", name };
        const holder = new THREE.Group();
        holder.position.set(s.x, Y + 0.01, s.z);
        holder.rotation.y = s.rot || 0;
        holder.add(m);
        overlay.add(holder);
      }
    }
    if (show.places) {
      // (each point by who has it: the same name can be on several things)
      const owners = [[null, current.json.places || {}], ...(current.json.layout || []).map((it, i) => [i, it.places || {}])];
      for (const [owner, places] of owners) for (const [name, v] of Object.entries(places)) {
        const pts = v?.points?.length ? v.points.map((_, k) => ({ k, ...placePoint({ name, owner, k }) })) : [{ ...data.places[name], k: undefined }];
        for (const q of pts) {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), flat(YELLOW));
          m.position.set(q.x, q.y, q.z); m.renderOrder = 6;
          m.userData.pick = q.k === undefined ? { kind: "place", name } : { kind: "place", name, owner, k: q.k };
          overlay.add(m);
        }
      }
    }
  }

  /** Where a place's point is, in the scene's numbers ({ name, owner, k }: owner = a layout index or null). */
  function placePoint({ name, owner, k }) {
    const it = owner === null || owner === undefined ? null : current.json.layout?.[owner];
    const v = (it ? it.places : current.json.places)?.[name]?.points?.[k];
    if (v === undefined) return null;
    const P = it ? placer(it) : { lift: 0, at: (x, z) => [x, z] };
    const at = Array.isArray(v) ? v : v.at || [0, 0];
    const [x, z] = P.at(at[0], at[at.length - 1]);
    return { x, y: (at.length === 3 ? at[1] : 0) + P.lift, z };
  }

  // ── a route: its steps in order, back to the first (it loops) ──
  const stepsOf = (key) => (key.startsWith("local:") ? current?.json.locals?.[Number(key.slice(6))]?.steps : current?.json[key]) || null;
  function clearRoute() {
    for (const o of [...route.children]) { route.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
  }
  function drawRoute(key) {
    const list = stepsOf(key);
    if (!list?.length) return;
    const pt = (st) => { const [x, z] = st.go || st.at || [0, 0]; return new THREE.Vector3(x, (st.y || 0) + 0.035, z); };
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...list.map(pt), pt(list[0])]), new THREE.LineDashedMaterial({ color: NAVY, dashSize: 0.08, gapSize: 0.05, depthTest: false }));
    line.computeLineDistances();
    line.renderOrder = 7;
    route.add(line);
    list.forEach((st, j) => {
      const holder = new THREE.Group();
      holder.position.copy(pt(st));
      const dot = st.go
        ? new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), flat(NAVY))
        : new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 24), flat(GREEN));
      if (!st.go) dot.rotation.x = Math.PI / 2;
      dot.renderOrder = 8;
      dot.userData.pick = { kind: "route", key, j };
      holder.add(dot);
      if (st.face !== undefined && st.face !== null) {   // the way they face
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 3), flat(st.go ? NAVY : GREEN));
        arrow.rotation.x = Math.PI / 2;
        arrow.position.z = 0.17;
        arrow.renderOrder = 8;
        arrow.userData.pick = { kind: "route", key, j };
        const turn = new THREE.Group();
        turn.rotation.y = st.face;
        turn.add(arrow);
        holder.add(turn);
      }
      route.add(holder);
    });
  }

  // ── walls mode: the picked wall's two ends (drag one: the corner moves), its picked door / window, what's drawn ──
  function clearMarks() {
    for (const o of [...marks.children]) { marks.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
  }
  function drawMarks() {
    if (!current || sel?.kind !== "wall") return;
    const w = current.json.walls?.[sel.i];
    if (!w) return;
    for (const end of ["a", "b"]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), flat(end === "a" ? GREEN : RED));
      m.position.set(w[end][0], 0.05, w[end][1]);
      m.renderOrder = 8;
      m.userData.pick = { kind: "wallEnd", i: sel.i, end };
      marks.add(m);
    }
    const o = w.openings?.[sel.opening];
    if (o) {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / len, uz = (w.b[1] - w.a[1]) / len;
      const mid = (o.from + o.to) / 2, top = o.type === "door" ? 2.1 : o.top ?? 2.15, bottom = o.type === "door" ? 0 : o.sill ?? 0.9;
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.to - o.from, top - bottom, 0.3), new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.45, depthTest: false }));
      m.position.set(w.a[0] + ux * mid, (top + bottom) / 2, w.a[1] + uz * mid);
      m.rotation.y = -Math.atan2(uz, ux);
      m.renderOrder = 7;
      marks.add(m);
    }
  }
  // drawing: a dot where the next point goes, and a line (a wall) or an outline (a room) from the first one
  const draftLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: RED, depthTest: false }));
  draftLine.renderOrder = 9;
  const cursor = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), flat(RED));
  cursor.renderOrder = 9;
  const drawing = new THREE.Group();
  drawing.userData.overlay = true;
  drawing.add(draftLine, cursor);
  drawing.visible = false;
  world.add(drawing);
  /** Where a point goes: on a wall's end within 15 cm, else on the 5 cm grid. */
  function snap(x, z) {
    for (const w of current?.json.walls || []) for (const e of [w.a, w.b]) if (Math.hypot(e[0] - x, e[1] - z) < 0.15) return [e[0], e[1]];
    return [Math.round(x * 20) / 20, Math.round(z * 20) / 20];
  }
  function drawPreview(p) {
    cursor.position.set(p[0], 0.06, p[1]);
    const pts = !draft ? [] : tool === "room"
      ? [[draft[0], draft[1]], [p[0], draft[1]], [p[0], p[1]], [draft[0], p[1]], [draft[0], draft[1]]]
      : [[draft[0], draft[1]], [p[0], p[1]]];
    draftLine.geometry.dispose();
    draftLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, 0.06, z)));
  }
  const floorPoint = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (!p || !current) return null;
    current.root.worldToLocal(p);
    return snap(p.x, p.z);
  };
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!tool) return;
    const p = floorPoint(e);
    if (p) drawPreview(p);
  });

  // ── picking: what a clicked mesh belongs to ──
  const itemGroup = (i) => current?.root.children.find((c) => c.userData.item === i) || null;
  const isScenePart = (o) => typeof o.userData.part === "number";
  // the scene's own (not a placed thing's or a local's: their parts and groups are theirs)
  const ownGroup = (o, name) => {
    if (o.userData.group !== name) return false;
    for (let x = o.parent; x && x !== current.root; x = x.parent) if (x.userData.item !== undefined || x.userData.local !== undefined) return false;
    return true;
  };
  function targetOf(s) {
    if (!current || !s) return null;
    if (s.kind === "item") return itemGroup(s.i);
    if (s.kind === "wall") return current.root.children.find((c) => c.userData.wall === s.i) || null;
    if (s.kind === "room") return current.root.children.find((c) => c.userData.room === s.id) || null;
    let found = null;
    current.root.traverse((o) => {
      if (found) return;
      if (s.kind === "local" && o.userData.local === s.i) found = o;
      if (s.kind === "part" && isScenePart(o) && o.userData.part === s.i && ownerOf(o).kind === "part") found = o;
      if (s.kind === "group" && ownGroup(o, s.name)) found = o;
    });
    return found;
  }
  // a mesh → { kind, i } of what it belongs to: a placed thing beats a local beats one of the scene's own parts
  function ownerOf(mesh) {
    const chain = [];
    for (let o = mesh; o && o !== current.root; o = o.parent) chain.push(o);
    if (mode === "walls") {   // the plan: walls and floors only
      const wall = chain.find((o) => o.userData.wall !== undefined);
      if (wall) return { kind: "wall", i: wall.userData.wall };
      const floor = chain.find((o) => o.userData.room !== undefined);
      return floor ? { kind: "room", id: floor.userData.room } : null;
    }
    const item = chain.find((o) => o.parent === current.root && o.userData.item !== undefined);
    if (item) return { kind: "item", i: item.userData.item };
    const local = chain.find((o) => o.userData.local !== undefined);
    if (local) return isAsset ? null : { kind: "local", i: local.userData.local };   // (by an asset: the cat, for scale)
    const part = chain.find(isScenePart);
    if (part) return { kind: "part", i: part.userData.part };
    return null;
  }
  function select(next) {
    sel = next;
    meshView.stop();
    handle.visible = false;
    clearMarks();
    clearRoute();
    box.visible = false;
    mover.detach();
    if (!sel || !current) return;
    if (sel.kind === "route") {
      drawRoute(sel.key);
      const st = stepsOf(sel.key)?.[sel.j];
      if (!st) return;
      const [x, z] = st.go || st.at;
      handle.position.set(x, st.y || 0, z);
      handle.rotation.set(0, st.face ?? 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: true, turn: true });
      return;
    }
    if (sel.kind === "clip") {   // a timeline clip that goes somewhere: where (drag it)
      const k = current.json.timeline?.tracks?.[sel.t]?.clips?.[sel.i];
      if (!Array.isArray(k?.go)) return;
      handle.position.set(k.go[0], k.go[2] || 0, k.go[1]);
      handle.rotation.set(0, k.face ?? 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: false, turn: true });
      return;
    }
    if (sel.kind === "node") {
      const n = current.data.nodes[sel.name];
      if (!n) return;
      handle.position.set(n[0], 0.03, n[1]);
      handle.rotation.set(0, 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: false, turn: false });
      return;
    }
    if (sel.kind === "place" && sel.k !== undefined) {
      const q = placePoint(sel);
      if (!q) return;
      handle.position.set(q.x, q.y, q.z);
      handle.rotation.set(0, 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: true, turn: false });
      return;
    }
    if (sel.kind === "place" || sel.kind === "spot") {
      const p = sel.kind === "place" ? current.data.places[sel.name] : current.data.spots[sel.name];
      if (!p) return;
      handle.position.set(p.x, p.y ?? 0.03, p.z);
      handle.rotation.set(0, p.turn ?? p.rot ?? 0, 0);
      handle.visible = true;
      // (a place made of several points: its points are picked one by one)
      if (!(sel.kind === "place" && p.points.length)) mover.attach(handle, { move: true, lift: sel.kind === "place", turn: true });
      return;
    }
    drawMarks();
    const o = targetOf(sel);
    if (!o) return;
    if (sel.kind === "wall") {
      const end = sel.end && marks.children.find((m) => m.userData.pick?.end === sel.end);
      if (end) mover.attach(end, { move: true, lift: false, turn: false });
      else mover.attach(o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "room") {
      mover.attach(o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "group") {
      mover.attach(o, { move: true, lift: true, turn: true, tilt: true, size: true });
      box.setFromObject(o);
      box.visible = !new THREE.Box3().setFromObject(o).isEmpty();
      return;
    }
    if (sel.kind === "part") {
      const part = current.json.parts?.[sel.i] || {};
      // its shape being edited: the mesh editor instead of the gizmo on the part
      const md = meshCfg?.part === sel.i && part.shape === "mesh" && typeof part.mesh === "string" && !part.mesh.startsWith("@") ? current.json.meshes?.[part.mesh] : null;
      if (md) return meshView.start(o, part, md, meshCfg);
      base = { scale: o.scale.clone(), size: part.size || [0.3, 0.3, 0.3] };
      mover.attach(o, { move: true, lift: true, turn: true, tilt: true, size: part.shape !== "light" && part.shape !== "character" });
    } else mover.attach(o, { move: true, lift: true, turn: true });
    box.setFromObject(o);
    box.visible = true;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible || x.userData.overlay) return false; return true; };
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0 || !current) return;
    if (tool) { const p = floorPoint(e); if (p) onDraw?.(p); return; }   // (drawing: before the gizmo has a say)
    if (mover.busy()) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!placing && meshView.active && meshView.pick(e)) return;   // (editing a mesh: its points or faces)
    if (!placing) {   // a spot or a place first (they're drawn on top)
      const end = ray.intersectObject(marks, true).find((h) => h.object.userData.pick);
      if (end) return onPick({ kind: "wall", i: end.object.userData.pick.i, end: end.object.userData.pick.end });
      const step = ray.intersectObject(route, true).find((h) => h.object.userData.pick);
      if (step) return onPick({ ...step.object.userData.pick });
      const mark = mode === "things" && ray.intersectObject(overlay, true).find((h) => h.object.userData.pick);
      if (mark) return onPick({ ...mark.object.userData.pick });
    }
    const hit = ray.intersectObject(current.root, true).find((h) => (h.object.isMesh || h.object.isSprite) && shown(h.object) && h.object !== current.catcher);
    if (placing) {
      const p = hit && placing !== "floor" ? hit.point.clone() : ray.ray.intersectPlane(ground, new THREE.Vector3());   // (a walking point: on the floor)
      if (!p) return;
      current.root.worldToLocal(p);
      const r2 = (v) => Math.round(v * 100) / 100;
      onPlace({ x: r2(p.x), y: p.y > 0.05 ? r2(p.y) : 0, z: r2(p.z) });
      return;
    }
    if (mode === "walls") {   // (through the furniture: the first wall or floor)
      const hits = ray.intersectObject(current.root, true).filter((h) => h.object.isMesh && shown(h.object));
      return onPick(hits.map((h) => ownerOf(h.object)).find(Boolean) || null);
    }
    onPick(hit ? ownerOf(hit.object) : null);
  });

  // the timeline's camera, at time t (the world's numbers are the scene's: its root is at 0)
  let followCam = false;
  function lookThrough(at) {
    const cam = current?.json.timeline && timelineCamera(current.json.timeline, at);
    if (!cam) return;
    camera.position.set(...cam.at);
    controls.target.set(...cam.look);
    camera.lookAt(controls.target);
  }

  // ── every frame ──
  const timer = new THREE.Timer();
  const dir = new THREE.Vector3();
  let t = 0;
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    controls.update();
    if (current) {
      if (mode === "walls") dir.set(0, -1, 0);   // (the plan: every wall standing)
      else camera.getWorldDirection(dir);
      current.faceCamera(dir, dt);
      if (playing && !mover.busy()) { t += dt; current.tick(t, dt, {}); if (followCam) lookThrough(t); }
    }
    if (box.visible) box.update();
    renderer.render(scene, camera);
  });
  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  return {
    show: showScene,
    select,
    frame: () => frame(meshView.focus() || targetOf(sel) || (handle.visible ? handle : null) || current?.root),
    /** ✏️ Editing a mesh part's shape: { part, emode, sel, sym, xray } (or null: not). */
    setMeshEdit(cfg) {
      const same = meshView.active && meshCfg?.part === cfg?.part;
      meshCfg = cfg;
      if (same) meshView.set(cfg); else select(sel);
    },
    /** A mesh being edited shown with this shape, not saved yet (its outline while it's drawn). */
    liveMesh: (md) => meshView.live(md),
    setShow(s) { show = { ...show, ...s }; grid.visible = show.grid; drawOverlay(); },
    /** Placing: true (on what is clicked), "floor" (on the floor, through what stands there), or false. */
    setPlacing(on) { placing = on; renderer.domElement.style.cursor = on ? "crosshair" : ""; },
    /** Run the scene (locals, what moves on its own), or hold it still (show() it again for its first pose). from: its time now (seek's). */
    setPlaying(on, from = 0) { playing = on; t = from; },
    /** The scene as it is at time t: shown (it's built again) and run from 0 to t, still. */
    seek(json, at, opts = {}) {
      showScene(json, { keepCamera: true, ...opts });
      const dt = 1 / 30;
      for (t = 0; t + dt <= at; t += dt) current?.tick(t, dt, {});
      if (current && at - t > 1e-4) { current.tick(at, at - t, {}); t = at; }
      if (followCam) lookThrough(t);
      select(sel);
    },
    /** ▶ through the timeline's camera (its keys), or the free one. */
    setFollowCamera(on) { followCam = on; controls.enabled = !on; if (!on) return; lookThrough(t); },
    /** The camera now, as a timeline key's value: { at, look }. */
    cameraPose: () => ({ at: camera.position.toArray().map(r3), look: controls.target.toArray().map(r3) }),
    /** A named thing's setting now (a timeline key's value): x, y, z, turnX…, scale, show. */
    readProp(target, prop) {
      const o = current?.find(target), P = TIMELINE_PROPS[prop];
      if (!o || !P) return 0;
      if (prop === "scale") return r3(o.scale.x / (restOf(o).scale.x || 1));   // (times its own size)
      if (prop === "show") return o.visible ? 1 : 0;
      const v = o[P.path[0]][P.path[1]];
      return P.deg ? Math.round(v * D * 10) / 10 : r3(v);
    },
    /** The scene's time (▶, or where it was sought). */
    get time() { return t; },
    setGizmo: (m) => mover.setMode(m),
    /** "things" (what's in the scene) or "walls" (its plan). */
    setMode(m) { mode = m; select(sel); },
    /** Drawing: tool null | "wall" | "room", draft = the first point ([x, z]) or null. */
    setTool(t, d) { tool = t; draft = d; drawing.visible = !!t; renderer.domElement.style.cursor = t ? "crosshair" : placing ? "crosshair" : ""; if (!d) drawPreview(cursor.position ? [cursor.position.x, cursor.position.z] : [0, 0]); },
    get three() { return { renderer, scene, camera, controls, current }; },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); mover.dispose(); controls.dispose(); current?.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
