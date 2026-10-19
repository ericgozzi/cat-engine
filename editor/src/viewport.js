// The editor's 3D view: the scene as the engine builds it (loadScene), a free camera (drag to turn round, right-drag
// or Shift-drag to pan, wheel to zoom), a grid, and on top: the walking network, the spots and the places. Click a thing
// to pick it (the gizmo: drag to move, R to turn; snaps to 5 cm and 15°, Shift for free); while placing, click
// where it goes.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene } from "@engine/index.js";
import { createMover } from "@engine/workshops/edit3d.js";

const NAVY = "#24459A", GREEN = "#2E7D4F", YELLOW = "#F0BE1E", RED = "#D33A2C";

/**
 * createViewport(el, { onPick(sel | null), onMoved(i, { x, y, z, turn }), onPlace({ x, y, z }) }) →
 * { show(json, { keepCamera }), select(sel), setShow({ paths, spots, places, grid }), setPlacing(on), frame(), dispose() }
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

  const world = new THREE.Group();      // the scene being edited (loadScene's root)
  scene.add(world);
  const overlay = new THREE.Group();    // paths, spots, places (in the scene's numbers)
  overlay.userData.overlay = true;
  world.add(overlay);
  let current = null, json = null, sel = null, placing = false, show = { paths: true, spots: true, places: false, grid: true };
  const box = new THREE.BoxHelper(new THREE.Object3D(), NAVY);
  box.userData.overlay = true;
  box.visible = false;
  scene.add(box);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: RED, depthTest: false }));
  marker.renderOrder = 10;
  marker.userData.overlay = true;
  marker.visible = false;
  world.add(marker);

  const mover = createMover({
    camera, dom: renderer.domElement, scene, orbit: controls,
    onDrag: () => box.update(),
    onCommit: (o) => {
      if (o.userData.item === undefined) return;
      const r = (v) => Math.round(v * 1000) / 1000;
      onMoved(o.userData.item, { x: r(o.position.x), y: r(o.position.y), z: r(o.position.z), turn: r(o.rotation.y) });
    },
  });

  // ── the scene ──
  /** Show a scene file (keepCamera: after an edit, stay where you were). */
  function showScene(next, { keepCamera = false } = {}) {
    json = next;
    mover.detach();
    if (current) current.dispose();
    current = null;
    try {
      const interior = !!(json.rooms || json.walls);
      current = loadScene(json, { lights: interior ? "on" : "night" });
      if (!interior) current.light(0);   // an island by day
      world.add(current.root);
    } catch (e) {
      console.error(e);
      throw e;
    } finally {
      drawOverlay();
      if (!keepCamera) frame();
      select(sel);
    }
  }
  /** Look at all of it. */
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

  // ── overlays: the walking network (navy), the spots (green arrows), the places (yellow) ──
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
      for (const s of Object.values(data.spots)) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 3), flat(GREEN));
        m.rotation.set(Math.PI / 2, 0, 0);
        const holder = new THREE.Group();
        holder.position.set(s.x, Y + 0.01, s.z);
        holder.rotation.y = s.rot || 0;
        holder.add(m);
        m.renderOrder = 6;
        overlay.add(holder);
      }
    }
    if (show.places) {
      for (const p of Object.values(data.places)) {
        for (const q of p.points.length ? p.points : [p]) {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), flat(YELLOW));
          m.position.set(q.x, q.y, q.z); m.renderOrder = 6;
          overlay.add(m);
        }
      }
    }
  }

  // ── picking ──
  const itemGroup = (i) => current?.root.children.find((c) => c.userData.item === i) || null;
  function select(next) {
    sel = next;
    marker.visible = false;
    const g = sel?.kind === "item" ? itemGroup(sel.i) : null;
    if (g) { mover.attach(g, { move: true, lift: true, turn: true }); box.setFromObject(g); box.visible = true; }
    else { mover.detach(); box.visible = false; }
    if (sel?.kind === "place") {
      const p = current?.data.places[sel.name];
      if (p) { marker.position.set(p.x, p.y, p.z); marker.visible = true; }
    }
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible || x.userData.overlay) return false; return true; };
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || mover.busy() || e.button !== 0) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = current && ray.intersectObject(current.root, true).find((h) => h.object.isMesh && shown(h.object) && h.object !== current.catcher);
    if (placing) {
      const p = hit ? hit.point.clone() : ray.ray.intersectPlane(ground, new THREE.Vector3());
      if (!p) return;
      current.root.worldToLocal(p);
      const r3 = (v) => Math.round(v * 100) / 100;
      onPlace({ x: r3(p.x), y: p.y > 0.05 ? r3(p.y) : 0, z: r3(p.z) });
      return;
    }
    let item = null;
    for (let o = hit?.object; o && o !== current.root; o = o.parent) if (o.parent === current.root && o.userData.item !== undefined) item = o.userData.item;
    onPick(item === null ? null : { kind: "item", i: item });
  });

  // ── every frame ──
  const timer = new THREE.Timer();
  const dir = new THREE.Vector3();
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
    controls.update();
    if (current) {
      camera.getWorldDirection(dir);
      current.faceCamera(dir, dt);
      current.tick(t, dt, {});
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
    frame: () => frame(sel?.kind === "item" ? itemGroup(sel.i) || current?.root : current?.root),
    setShow(s) { show = { ...show, ...s }; grid.visible = show.grid; drawOverlay(); },
    setPlacing(on) { placing = on; renderer.domElement.style.cursor = on ? "crosshair" : ""; },
    setMode: (m) => mover.setMode(m),
    get three() { return { renderer, scene, camera, controls, current }; },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); mover.dispose(); controls.dispose(); current?.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
