// The editor's 3D view: the scene as the engine builds it (loadScene), a free camera (drag to turn round, right-drag
// or Shift-drag to pan, wheel to zoom), a grid, and on top: the walking network, the spots and the places. Click
// something to pick it: a placed thing, one of the scene's own parts, a local, a spot or a place. The gizmo: drag to
// move, R to turn, S to size (a part); snaps to 5 cm and 15°, Shift for free. While placing, click where it goes.
// The scene stands still while you edit; ▶ Play runs it (locals, what moves on its own).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene } from "@engine/index.js";
import { createMover } from "@engine/workshops/edit3d.js";

const NAVY = "#24459A", GREEN = "#2E7D4F", YELLOW = "#F0BE1E", RED = "#D33A2C";
const D = 180 / Math.PI;
const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * createViewport(el, { onPick(sel | null), onMoved(sel, change), onPlace({ x, y, z }) }) →
 * { show(json, { keepCamera }), select(sel), setShow({ paths, spots, places, grid }), setPlacing(on), setPlaying(on), frame(), dispose() }
 * sel: { kind: "item", i } | { kind: "part", i } | { kind: "local", i } | { kind: "place", name } | { kind: "spot", name }
 * change (when a drag ends): item / local: { x, y, z, turn } · part: { at, rot, size } · place / spot: { x, y, z, turn } (scene numbers)
 */
export function createViewport(el, { onPick, onMoved, onPlace }) {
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
    onDrag: () => box.update(),
    onCommit: (o) => {
      if (!sel) return;
      if (sel.kind === "part") {
        const size = base.size.map((v, k) => r3(v * (o.scale.getComponent(k) / base.scale.getComponent(k))));
        onMoved(sel, { at: o.position.toArray().map(r3), rot: [o.rotation.x, o.rotation.y, o.rotation.z].map((v) => Math.round(v * D * 10) / 10), size });
      } else {
        const p = o === handle ? handle.position : o.position;
        onMoved(sel, { x: r3(p.x), y: r3(p.y), z: r3(p.z), turn: r3(o.rotation.y) });
      }
    },
  });

  // ── the scene ──
  /** Show a scene file (keepCamera: after an edit, stay where you were). */
  function showScene(json, { keepCamera = false } = {}) {
    mover.detach();
    if (current) current.dispose();
    current = null;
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
      for (const [x, z] of Object.values(data.nodes)) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), flat(NAVY));
        m.rotation.x = -Math.PI / 2; m.position.set(x, Y, z); m.renderOrder = 6;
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
      for (const [name, p] of Object.entries(data.places)) {
        for (const q of p.points.length ? p.points : [p]) {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), flat(YELLOW));
          m.position.set(q.x, q.y, q.z); m.renderOrder = 6;
          m.userData.pick = { kind: "place", name };
          overlay.add(m);
        }
      }
    }
  }

  // ── picking: what a clicked mesh belongs to ──
  const itemGroup = (i) => current?.root.children.find((c) => c.userData.item === i) || null;
  const isScenePart = (o) => typeof o.userData.part === "number";
  function targetOf(s) {
    if (!current || !s) return null;
    if (s.kind === "item") return itemGroup(s.i);
    let found = null;
    current.root.traverse((o) => {
      if (found) return;
      if (s.kind === "local" && o.userData.local === s.i) found = o;
      if (s.kind === "part" && isScenePart(o) && o.userData.part === s.i && ownerOf(o).kind === "part") found = o;
    });
    return found;
  }
  // a mesh → { kind, i } of what it belongs to: a placed thing beats a local beats one of the scene's own parts
  function ownerOf(mesh) {
    const chain = [];
    for (let o = mesh; o && o !== current.root; o = o.parent) chain.push(o);
    const item = chain.find((o) => o.parent === current.root && o.userData.item !== undefined);
    if (item) return { kind: "item", i: item.userData.item };
    const local = chain.find((o) => o.userData.local !== undefined);
    if (local) return { kind: "local", i: local.userData.local };
    const part = chain.find(isScenePart);
    if (part) return { kind: "part", i: part.userData.part };
    return null;
  }
  function select(next) {
    sel = next;
    handle.visible = false;
    box.visible = false;
    mover.detach();
    if (!sel || !current) return;
    if (sel.kind === "place" || sel.kind === "spot") {
      const p = sel.kind === "place" ? current.data.places[sel.name] : current.data.spots[sel.name];
      if (!p) return;
      handle.position.set(p.x, p.y ?? 0.03, p.z);
      handle.rotation.set(0, p.turn ?? p.rot ?? 0, 0);
      handle.visible = true;
      // a place made of several points: shown, not moved (yet)
      if (!(sel.kind === "place" && p.points.length)) mover.attach(handle, { move: true, lift: sel.kind === "place", turn: true });
      return;
    }
    const o = targetOf(sel);
    if (!o) return;
    if (sel.kind === "part") {
      const part = current.json.parts?.[sel.i] || {};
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
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || mover.busy() || e.button !== 0 || !current) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!placing) {   // a spot or a place first (they're drawn on top)
      const mark = ray.intersectObject(overlay, true).find((h) => h.object.userData.pick);
      if (mark) return onPick({ ...mark.object.userData.pick });
    }
    const hit = ray.intersectObject(current.root, true).find((h) => (h.object.isMesh || h.object.isSprite) && shown(h.object) && h.object !== current.catcher);
    if (placing) {
      const p = hit ? hit.point.clone() : ray.ray.intersectPlane(ground, new THREE.Vector3());
      if (!p) return;
      current.root.worldToLocal(p);
      const r2 = (v) => Math.round(v * 100) / 100;
      onPlace({ x: r2(p.x), y: p.y > 0.05 ? r2(p.y) : 0, z: r2(p.z) });
      return;
    }
    onPick(hit ? ownerOf(hit.object) : null);
  });

  // ── every frame ──
  const timer = new THREE.Timer();
  const dir = new THREE.Vector3();
  let t = 0;
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    controls.update();
    if (current) {
      camera.getWorldDirection(dir);
      current.faceCamera(dir, dt);
      if (playing && !mover.busy()) { t += dt; current.tick(t, dt, {}); }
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
    frame: () => frame(targetOf(sel) || (handle.visible ? handle : null) || current?.root),
    setShow(s) { show = { ...show, ...s }; grid.visible = show.grid; drawOverlay(); },
    setPlacing(on) { placing = on; renderer.domElement.style.cursor = on ? "crosshair" : ""; },
    /** Run the scene (locals, what moves on its own), or hold it still (show() it again for its first pose). */
    setPlaying(on) { playing = on; t = 0; },
    setMode: (m) => mover.setMode(m),
    get three() { return { renderer, scene, camera, controls, current }; },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); mover.dispose(); controls.dispose(); current?.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
