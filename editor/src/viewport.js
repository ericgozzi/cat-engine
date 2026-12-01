// The editor's 3D view: the scene as the engine builds it (loadScene), a camera that goes like Blender's (middle-drag
// to turn round, Shift + middle-drag or right-drag to pan, wheel to zoom; Alt + left-drag stands in for the middle
// button; the numpad's 1 3 7 look from the front, the side, the top (Ctrl: the other side), 5 flat :arrow-left-right: in perspective,
// 2 4 6 8 turn it, . frames what's picked, Home all of it; or click the axes in the corner, drag them to turn), a grid,
// and on top: the walking network, the spots and the places. Click something to pick it: a placed thing, one of the
// scene's own parts, a local, a spot or a place; Shift-click or drag a box for more (Ctrl + a box: fewer). Picked: G
// moves it, R turns it, S sizes it, with the mouse (X Y Z: along one axis, a number: exactly that; click or Enter:
// done, right-click or Esc: back), or drag the gizmo; snapping (setSnap): by 5 cm and 15°, onto the grid, onto the
// surface or the corner under the mouse; Shift for free, Ctrl the other way. While placing, click
// where it goes. The 3D cursor (red and white): where Shift A adds things; Shift + right-click puts it.
// The stage (things mode): the scene's cameras (where each looks: a dot on a line; the one seen through now darker),
// its sun and its lights, drawn and picked like things (each moves with the gizmo or G; a camera and a spot light have
// a second handle: where they look). The scene's sun and sky light the view; Numpad 0 looks through the camera that's
// live (the main one, or the cuts', at the playhead, as keyed), or through one of them.
// The scene stands still while you edit; :play: Play runs it (locals, what moves on its own).
// A route picked: its steps joined in order, a dot each (a stay: a ring, with the way they face); drag the picked one.
// Walls mode: the plan instead (walls stand up, a wall or a room's floor can be picked, a wall's ends dragged; the
// drawing tools: a wall click by click, a room corner to corner; snaps to 5 cm and to the walls' ends).
// Paths mode: the walking network, the spots and the places (always shown, the only things picked; a dotted line from
// each spot to its walking point) and every route as it's walked; its tools: walking points click by click (each
// linked to the last), links (click one point, then the next…).
// Lights mode: only the lights are picked (the stage's, and the lamps of placed things and of its own parts), each
// with three.js's helper (its shape, its cone, where the sun shines; a switched-off one grey; a picked point light: how
// far it reaches). In any mode, a preview that isn't saved (setLit): night (the sun a moon, the sky dark, the lamps on)
// and which lights are off.
import { groundOf } from "@engine/scene/outdoor.js";
import { roofOutline } from "@engine/scene/roofs.js";
import { roomPoints, polygonArea, polygonMiddle, insidePolygon, stairsLayout, stairsRise, levelY, levelsOf, floorOutlines } from "@engine/scene/data.js";
import * as THREE from "three";
import { cameraShape } from "./cameramark.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene, buildGround, groundHeight, placer, defaultLook, TIMELINE_PROPS, restOf, animationLength, walkRoute, createLighting, reusePool, setLight, shadowedLights, lampsOf as lookLamps, lightingOf, CAMERA_FOV, camerasOf, mainCamera, filtersAt, cameraPose, cameraAt, applyCamera, releaseCamera, lightType } from "@engine/index.js";
import { RectAreaLightHelper } from "three/addons/helpers/RectAreaLightHelper.js";
import { createMover } from "@engine/workshops/edit3d.js";
import { createMeshView } from "./meshview.js";
import { iconSvg } from "./icons.js";
import { createRenderer } from "@engine/core/renderer.js";
import { createEnvironment } from "@engine/scene/environment.js";
import { lookValue } from "@engine/scene/look.js";
import { createPost } from "@engine/core/post.js";
import { FILTER_PROPS } from "@engine/scene/filters.js";
import { ownedKind } from "@engine/core/plugins.js";
import { toolEntry } from "./plugins.js";

const ARCH_KINDS = ["column", "beam", "terrace", "pool", "bed"];   // (:construction: engine/scene/outdoor.js)
const NAVY = "#24459A", GREEN = "#2E7D4F", YELLOW = "#F0BE1E", RED = "#D33A2C", BLUE = "#3D7DCA";
// the routes, in paths mode: the cast's first one, the second, alone; the locals'
const ROUTE_COLORS = { steps: RED, steps2: BLUE, solo: "#B0407A", local: GREEN };
const D = 180 / Math.PI;
const r3 = (v) => Math.round(v * 1000) / 1000;
const degrees = (o) => [o.rotation.x, o.rotation.y, o.rotation.z].map((v) => Math.round(v * D * 10) / 10);

/**
 * createViewport(el, { onPick(sel | null), onMoved(sel, change), onPlace({ x, y, z }), onDraw([x, z]) }) →
 * { show(json, { keepCamera, doc, pose }), select(sel), setShow({ paths, spots, places, grid }), setPlacing(on | "floor"), setPlaying(on),
 *   setMode("things" | "walls" | "paths"), setTool(null | "wall" | "room" | "node" | "link", draft), frame(), dispose() }
 * sel: { kind: "item", i } | { kind: "part", i } | { kind: "local", i } | { kind: "place" | "spot" | "group", name }
 * change (when a drag ends): item / local: { x, y, z, turn } · part: { at, rot, size } · group: { at, rot, scale } (in the
 *   group it's in) · place / spot: { x, y, z, turn } (scene numbers)
 *   · wall: { dx, dz } (moved whole) or, with sel.end ("a" | "b"), { x, z } · room: { x, z } (its middle)
 * In walls mode sel can also be { kind: "wall", i, end?, opening? } | { kind: "room", id }.
 * A route's step: { kind: "route", key: "steps" | "steps2" | "solo" | "local:3", j } → change { x, y, z, turn }.
 * A place's point: { kind: "place", name, owner (a layout index | null), k } → { x, y, z } · a walking point:
 * { kind: "node", name } → { x, y, z }.
 * Several picked (sel the active one, more the others: things): they move, turn and size with it, as one step
 * (onBatch(what, fn): fn calls onMoved for each). onPick(sel, event) (Shift / Ctrl: add it); onBox(sels, "set" | "add" |
 * "remove"): a box dragged. onModal({ op, axis, text } | null): G / R / S going on (or done). onMenu({ x, y }, sel | null):
 * a right-click (not a drag: that pans), on what. onOpening(wall, "door" | "window", along): the door or window tool
 * clicked on a wall, so far along it (m from a).
 */
export function createViewport(el, { onPick, onMoved, onPlace, onDraw, onMeshPick, onMeshMoved, onBox, onBatch, onModal, onMenu, onOpening, onSculpt }) {
  const renderer = createRenderer({ alpha: true, quality: "high" });   // (engine/core/renderer.js: WebGPU, or WebGL)
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // two cameras: in perspective, and flat (orthographic: the numpad's 5, and the views from the front, side, top)
  const persp = new THREE.PerspectiveCamera(35, 1, 0.05, 500);
  persp.position.set(10, 9, 10);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 1000);
  let camera = persp;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.screenSpacePanning = true;
  // Blender's mouse: the middle button turns round (with Shift: pans), the right one pans too; the left one picks and
  // draws boxes, unless Alt is held (then it's the middle one: for a mouse or a pad without one)
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  renderer.domElement.addEventListener("pointerdown", (e) => { controls.mouseButtons.LEFT = e.altKey ? THREE.MOUSE.ROTATE : null; }, { capture: true });
  renderer.domElement.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });   // (not the browser's scrolling)

  const lighting = createLighting(scene);   // (the scene's sun and sky: set when it's shown)
  // the scene's look (engine/scene/look.js): its HDRI lights it always; its sky, fog and night's things only in Look (setShow)
  const env = createEnvironment(scene, { renderer });
  const post = createPost(renderer, scene);   // (a camera's filters: in the Look view only, engine/core/post.js)
  env.show({ sky: false, fog: false, night: false });
  // (its colours: the theme's, --grid and --grid-2; again when the theme changes)
  const themed = (k, d) => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || d;
  const gridGeometry = () => new THREE.GridHelper(40, 40, themed("--grid", "#C9BBA3"), themed("--grid-2", "#E3D9C6")).geometry;
  const grid = new THREE.GridHelper(40, 40);
  grid.geometry.dispose();
  grid.geometry = gridGeometry();
  const themeWatch = new MutationObserver(() => { grid.geometry.dispose(); grid.geometry = gridGeometry(); });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  grid.position.y = -0.005;
  grid.userData.overlay = true;
  scene.add(grid);
  // :building: the floor being worked on (setFloor): its height, where what's above it is cut away, its id and the ground floor's
  const planSnap = { grid: 0.05, angle: 15 };   // (:magnet: drawing the plan: setPlanSnap)
  let wallsShown = "cutaway";   // (:brick-wall: the walls: setWalls)
  const floor = { y: 0, cut: null, level: null, ground: null, levels: [] }, cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);

  const world = new THREE.Group();      // the scene being edited (loadScene's root) and the overlays
  scene.add(world);
  const overlay = new THREE.Group();    // paths, spots, places (in the scene's numbers)
  overlay.userData.overlay = true;
  world.add(overlay);
  let current = null, sel = null, placing = false, playing = false, show = { paths: true, spots: true, places: false, grid: true };
  let mode = "things", tool = null, draft = null, isAsset = false;
  let followCam = false;   // (looking through a camera: its name, or true for the live one: lookThrough)
  let camAspect = null;    // (the screen it's seen on: its width / height; null: the view's: camshapes.js)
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
  const bases = new WeakMap();   // a part's scale and size when it was picked (sizing works from there)

  const mover = createMover({
    camera, dom: renderer.domElement, scene, orbit: controls, keys: false,
    onStart: (o) => { dragStart = o.getWorldPosition(new THREE.Vector3()); },
    onDrag: (o) => { if (!meshView.drag(o)) { snapDrag(o); planDrag(o); box.update(); follow(); } },
    onCommit: (o) => {
      showSnap(null);
      if (meshView.commit(o)) return;   // (editing a mesh: its points moved)
      if (sel) commitAll([[sel, o], ...group.map((g) => [g.sel, g.o])]);
    },
  });
  // (its turn round y, read as just that: XYZ's y flips past 90°)
  const yaw = (o) => new THREE.Euler().setFromQuaternion(o.quaternion, "YXZ").y;
  /** Where one picked thing is now, saved (onMoved, in its kind's numbers). */
  function commitOne(s, o) {
    if (s.kind === "wall") {
      const w = current.json.walls[s.i];
      if (s.end || s.opening !== undefined) return onMoved(s, { x: r3(o.position.x), z: r3(o.position.z) });
      return onMoved(s, { dx: r3(o.position.x - w.a[0]), dz: r3(o.position.z - w.a[1]) });
    }
    if (s.kind === "road" && s.k !== undefined) return onMoved(s, { x: r3(o.position.x), y: r3(o.position.y - 0.08), z: r3(o.position.z) });   // (its dot: 8 cm over it)
    if (ownedKind(s.kind)?.points && s.k !== undefined) return onMoved(s, { x: r3(o.position.x), z: r3(o.position.z) });   // (a plugin's thing's point)
    if (ARCH_KINDS.includes(s.kind)) return onMoved(s, s.k !== undefined ? { k: s.k, x: r3(o.position.x), z: r3(o.position.z) } : { dx: r3(o.position.x), dz: r3(o.position.z) });
    if (ownedKind(s.kind)?.points) return onMoved(s, { dx: r3(o.position.x), dz: r3(o.position.z) });   // (all of it)
    if (s.kind === "room" || s.kind === "slab") return onMoved(s, { x: r3(o.position.x), z: r3(o.position.z) });
    if (s.kind === "road") return onMoved(s, { dx: r3(o.position.x), dz: r3(o.position.z) });   // (its group: at 0, 0 till it's moved)
    if (s.kind === "group") return onMoved(s, { at: o.position.toArray().map(r3), rot: degrees(o), scale: o.scale.toArray().map(r3) });
    if (s.kind === "part") {
      const b = bases.get(o);
      const size = b.size.map((v, k) => r3(v * (o.scale.getComponent(k) / b.scale.getComponent(k))));
      onMoved(s, { at: o.position.toArray().map(r3), rot: degrees(o), size });
    } else onMoved(s, { x: r3(o.position.x), y: r3(o.position.y), z: r3(o.position.z), turn: r3(yaw(o)) });
  }
  /** [[sel, its object]…] saved: several at once are one step. */
  function commitAll(list) {
    if (list.length < 2) return list.forEach(([s, o]) => commitOne(s, o));
    (onBatch || ((_, fn) => fn()))(`moved ${list.length} things`, () => list.forEach(([s, o]) => commitOne(s, o)));
  }

  // :pencil: a mesh part's shape being edited (meshview.js): meshCfg = { part, emode, sel, sym, xray } or null
  let meshCfg = null;
  const meshView = createMeshView({ scene, cam: () => camera, renderer, controls, mover, onPick: (ids, add, box) => onMeshPick?.(ids, add, box), onMoved: (pts, what) => onMeshMoved?.(pts, what) });

  // ── the scene ──
  /**
   * Show a scene file (keepCamera: after an edit, stay where you were); doc "asset": an asset of the library, shown on
   * its own (as a scene of its parts) with the cat beside it, to see how big it is, playing anim (one of its
   * animations; null: still); "character": someone, on their own, in a pose (pose: { act, pose, walk }).
   */
  function showScene(json, { keepCamera = false, doc = "scene", pose = null, anim = null, ref = null } = {}) {
    mover.detach();
    // (its own materials back first: dispose frees those; whatever fails there, the old one is let go, so the view
    // never stays stuck on it: a material's preview kept showing after a scene was opened)
    // (the new one takes the old one's lights, and the old one is let go once the new one has been drawn: the GPU's
    // shaders are made for the lights and kept while something uses them, so the same scene again is drawn at once)
    let reuse = null;
    if (current) {
      const old = current;
      try { unshowFloors(); ghost(false); } catch (e) { console.warn("viewport: putting back the old one's materials", e); }
      current = null;
      old.root?.parent?.remove(old.root);
      if (doc === "scene" && !isAsset) reuse = reusePool(old.root);
      const let_go = () => { try { old.dispose(); } catch (e) { console.warn("viewport: disposing the old one", e); } };
      requestAnimationFrame(() => requestAnimationFrame(let_go));
    }
    isAsset = doc !== "scene";
    if (doc === "asset") json = assetScene(json, anim, ref || {});
    if (doc === "character") json = characterScene(json, pose || {});
    if (doc === "material") json = materialScene(json);
    try {
      const interior = !!(json.rooms || json.walls);
      current = loadScene(json, { lights: interior ? "on" : "night", reuse });
      current.showWalls?.(wallsShown);
      current.json = json;
      current.interior = interior;
      world.add(current.root);
      current.tick(0, 0, {});            // (everyone in their first pose)
    } finally {
      env.set(!current || (isAsset && doc !== "material") ? null : current.json);   // (a material's preview: its HDRI)
      if (current) env.setArea(current.root);
      applyHidden();
      applyLit();   // (the sun and the sky as the file has them, then the preview: night, what's off)
      drawStage();
      drawHelpers();
      if (followCam) lookThrough(t);
      current?.showRoofs?.(show.roofs !== false);
      drawLabels();
      showFloors();
      applyLayers();
      drawOverlay();
      if (!keepCamera) frame(undefined, true);
      select(sel);
    }
  }
  // ── an edit, in place when it can be: the sun, the sky, the look, the cameras, a light, a thing moved or turned ──
  // (nothing built again, nothing new for the GPU: the same objects set as the file says now, in a frame; anything
  // else: showScene, the scene built again)
  const SAME = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const NOT_3D = new Set(["label", "about", "badge", "emoji"]);   // (what the view doesn't show)
  // the lights as they were and are: the same ones (kind, shadow, name), only their numbers and colours changed
  function lightsInPlace(was = [], now = [], keyed) {
    if (was.length !== now.length || !current.stageLights || current.stageLights.length !== now.length) return false;
    if (!SAME([...shadowedLights(was)], [...shadowedLights(now)])) return false;   // (who casts shadows: other shaders)
    return now.every((l, i) => {
      const w = was[i];
      if ((l.type || "point") !== (w.type || "point") || l.name !== w.name || !!l.shadow !== !!w.shadow || !Array.isArray(l.at)) return false;
      return SAME(l, w) || !keyed.has(l.name);   // (one the timeline moves: its keys start from it, built again)
    });
  }
  // the things placed as they were and are: the same ones, only moved along the floor or turned
  const MOVES = ["x", "z", "turn"];
  function layoutInPlace(was = [], now = [], keyed) {
    if (was.length !== now.length) return null;
    const moved = [];
    for (let i = 0; i < now.length; i++) {
      const a = was[i], b = now[i];
      if (SAME(a, b)) continue;
      const rest = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !MOVES.includes(k)));
      if (!SAME(rest(a), rest(b)) || keyed.has(b.name)) return null;
      const g = current.root.children.find((c) => c.userData.item === i);
      if (!g) return null;
      // (an island's lamps are the scene's, where the thing was: built again)
      if (current.root.children.some((c) => c.isLight && c.userData.lampOf === i)) return null;
      moved.push({ g, item: b });
    }
    return moved;
  }
  /** json (the scene's file after an edit) shown by changing what's there: true; false: it can't be (show it). */
  function editScene(json, { doc = "scene" } = {}) {
    if (!current || isAsset || doc !== "scene" || !current.json) return false;
    const was = current.json;
    const changed = [...new Set([...Object.keys(was), ...Object.keys(json)])].filter((k) => !SAME(was[k], json[k]));
    if (!changed.length) return true;
    const keyed = new Set((json.timeline?.tracks || []).map((tr) => tr.target));
    let moved = [];
    for (const k of changed) {
      if (NOT_3D.has(k) || k === "lighting" || k === "cameras") continue;
      if (k === "look" && SAME(lookLamps(was), lookLamps(json))) continue;   // (the lamps' power: each lamp's, built)
      if (k === "lights" && lightsInPlace(was.lights, json.lights, keyed)) continue;
      if (k === "layout" && (moved = layoutInPlace(was.layout, json.layout, keyed))) continue;
      return false;
    }
    if (changed.includes("lights")) {
      const lamps = lookLamps(json);
      json.lights.forEach((l, i) => { if (!SAME(l, was.lights[i])) setLight(current.stageLights[i], l, lamps); });
    }
    for (const { g, item } of moved) { g.position.x = item.x || 0; g.position.z = item.z || 0; g.rotation.y = item.turn || 0; g.updateMatrix(); }
    current.json = json;
    if (moved.length) { current.restate?.(json); env.setArea(current.root); }
    if (changed.some((k) => k === "look" || k === "lighting")) env.set(json);
    applyLit();
    drawStage();
    drawHelpers();
    if (followCam) lookThrough(t);
    drawLabels();
    drawOverlay();
    select(sel);
    return true;
  }
  // an asset as a scene: its parts (their colour settings at their defaults), and the cat to its left (inside: in
  // its middle, facing its front: on the seat, in the bed), in a pose ({ act, pose, walk }); one of its animations
  // as the scene's timeline and motions (the same keys)
  function assetScene(a, anim, { act = "idle", pose = "stand", walk = false, props = null, inside = false }) {
    const left = Math.min(-0.2, ...(a.parts || []).map((p) => (p.at?.[0] ?? 0) - (p.size?.[0] ?? 0.3) / 2));
    const an = anim && a.animations?.[anim];
    const timeline = an ? { length: animationLength(an), loop: an.loop !== false, end: an.end, tracks: an.tracks || [] } : undefined;
    const [x, z] = inside ? [0, 0] : [r3(left - 0.4), 0.15];
    const cat = { look: defaultLook("cat"), at: [x, z], turn: inside ? 0 : 0.5, act, pose, ...(props ? { props } : {}) };
    if (walk) cat.steps = [{ go: [x, z - 0.6] }, { go: [x - 0.6, z - 0.6] }, { go: [x - 0.6, z] }, { go: [x, z] }];
    return { format: 1, id: a.id, parts: a.parts || [], groups: a.groups, meshes: a.meshes, params: a.params, motions: an ? an.motions : a.animations ? undefined : a.motions, timeline,
      locals: [cat] };
  }
  // a character as a scene: them, in the middle (walking: a little loop), on a round of floor
  function characterScene(c, { act = "idle", pose = "stand", walk = false, props = null }) {
    const local = { look: c.look || {}, at: [0, 0], turn: 0.35, act, pose, ...(props ? { props } : {}) };
    if (walk) local.steps = [{ go: [0.6, 0] }, { go: [0.6, 0.6] }, { go: [0, 0.6] }, { go: [0, 0] }];
    return { format: 1, id: c.id, ground: { shape: "disc", color: "#E9DFC9", size: [2.4, 2.4] }, locals: [local] };
  }
  // a material as a scene: shapes made of it (round, flat, upright: how its pattern lies), on a round of floor
  // a material on a wall, a ball, a cube, a pot, a board, a heap of cloth and a cat, under an HDRI's light (previewLight)
  let previewLight = "studio";
  function materialScene(m) {
    const of = (p) => ({ ...p, material: `@${m.id}` });
    return { format: 1, id: m.id, materials: { [m.id]: m }, ground: { shape: "disc", color: "#E9DFC9" },
      look: { environment: { hdri: previewLight, power: 0.8 }, shadows: { soft: 0.4 } },
      meshes: { cloth: CLOTH },
      parts: [
        of({ shape: "box", size: [2.6, 1.5, 0.08], at: [0, 0.75, -1.2] }),
        of({ shape: "ball", size: [0.9, 0.9, 0.9], at: [-0.8, 0.45, -0.1] }),
        of({ shape: "box", size: [0.7, 0.7, 0.7], at: [0.35, 0.35, -0.35], round: 0.05 }),
        of({ shape: "cylinder", size: [0.45, 0.75, 0.45], at: [1.15, 0.375, 0.35], top: 0.8 }),
        of({ shape: "box", size: [1.4, 0.05, 0.6], at: [-0.1, 0.025, 0.95], round: 0.01 }),
        of({ shape: "mesh", mesh: "cloth", size: [0.8, 0.16, 0.7], at: [0.85, 0.08, 1.05] }),
        // a little cat, sitting
        of({ shape: "ball", size: [0.34, 0.36, 0.42], at: [-1.3, 0.18, 0.75] }),
        of({ shape: "ball", size: [0.26, 0.24, 0.24], at: [-1.3, 0.44, 0.88] }),
        of({ shape: "cylinder", size: [0.08, 0.1, 0.08], at: [-1.37, 0.58, 0.88], top: 0 }),
        of({ shape: "cylinder", size: [0.08, 0.1, 0.08], at: [-1.23, 0.58, 0.88], top: 0 }),
        of({ shape: "cylinder", size: [0.05, 0.36, 0.05], at: [-1.12, 0.12, 0.55], rot: [70, 30, 0] }),
      ] };
  }
  // a heap of cloth: a square, rumpled, its corners down (a poly mesh, both sides showing)
  const CLOTH = (() => {
    const N = 10, verts = [], faces = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = i / N - 0.5, z = j / N - 0.5, r = Math.hypot(x, z);
      verts.push(x, Math.max(0, 0.5 - r * 1.1) * (0.8 + 0.35 * Math.sin(i * 1.7) * Math.cos(j * 1.3)) + 0.02 * Math.sin(i * 2.9 + j), z);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; faces.push([a, a + N + 1, a + N + 2, a + 1]); }
    return { kind: "poly", verts, faces, double: true };
  })();
  // paths mode: what stands on the floor is ghosted (see-through, its own materials kept to put back); the floors and
  // the ground stay as they are, to see where one walks
  const ghosts = new Map();   // a material → its see-through copy
  // (paths mode: all but the floors faded; walls mode: the furniture, not the plan: walls, floors, roofs, stairs)
  const isPlan = (o) => { for (let x = o; x && x !== current.root; x = x.parent) if (["wall", "room", "roof", "stairs", "slab", "road", "arch"].some((k) => x.userData[k] !== undefined) || ownedKind(x.userData.owned?.kind)?.plan) return true; return false; };
  function ghost(on = mode === "paths" || mode === "walls") {
    if (!current) return;
    const b = new THREE.Box3();
    current.root.updateMatrixWorld(true);
    current.root.traverse((o) => {
      if (!o.isMesh || o === current.catcher) return;
      if (on && mode === "walls" && isPlan(o)) return;
      if (!on) { if (o.userData.solid) { o.material = o.userData.solid; delete o.userData.solid; } return; }
      if (o.userData.solid) return;
      if (b.setFromObject(o).max.y < 0.08) return;   // (a floor, the ground, a rug)
      o.userData.solid = o.material;
      o.material = [].concat(o.material).map((m) => {
        if (!ghosts.has(m)) { const g = m.clone(); g.transparent = true; g.opacity = 0.18; g.depthWrite = false; ghosts.set(m, g); }
        return ghosts.get(m);
      });
      if (!Array.isArray(o.userData.solid)) o.material = o.material[0];
    });
    if (!on) { for (const g of ghosts.values()) g.dispose(); ghosts.clear(); }
  }
  /** Look at all of it (or at one thing). */
  /** Look at it (one thing or several): the way you look now, or (fresh: a file just opened) from the usual corner. */
  function frame(obj = current?.root, fresh = false) {
    if (!obj) return;
    // (the soft shadow under an interior is far bigger than it: not counted)
    const b = new THREE.Box3();
    if (obj === current?.root) {
      for (const ch of obj.children) if (ch !== current.catcher) b.expandByObject(ch);
      // (the stage's camera and lights too, as Blender's Home has them; not the sun, far up)
      if (!fresh && stage.visible) for (const m of [...marks3.cams.map((c) => c.g), ...marks3.lights.map((l) => l.g)]) if (m) b.expandByObject(m);
    } else for (const o of [obj].flat()) b.expandByObject(o);
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.z, size.y * 1.5, 1) * 1.35;
    if (!fresh) return placeEye(c, eyeDir(), d * 1.15);
    setOrtho(false);
    axisView = null;
    controls.target.set(c.x, Math.min(c.y, 1), c.z);
    camera.position.set(c.x + d * 0.62, Math.max(1.5, c.y) + d * 0.72, c.z + d * 0.62);
    controls.update();
  }

  // ── the camera: in perspective :arrow-left-right: flat, the views along the axes (the numpad), turning by steps ──
  const HALF = THREE.MathUtils.degToRad(persp.fov / 2);
  // (the lens as it is now: a camera looked through can be long, an iso one very long; helpers sized by it stay the same on the screen)
  const lensHalf = () => THREE.MathUtils.degToRad(persp.fov / 2);
  const eyeDir = () => { const v = camera.position.clone().sub(controls.target); return v.lengthSq() > 1e-12 ? v.normalize() : new THREE.Vector3(0.62, 0.72, 0.62).normalize(); };
  /** How far the eye is (flat: as far as the perspective one would be to see as much). */
  const eyeDist = () => (camera === ortho ? ortho.top / ortho.zoom / Math.tan(HALF) : camera.position.distanceTo(controls.target));
  /** The eye at target + dir × dist, looking at the target (flat: far back, zoomed to show as much). */
  function placeEye(target, dir, dist) {
    if (controls.enableDamping) { controls.enableDamping = false; controls.update(); controls.enableDamping = true; }   // (what was still turning: stops)
    controls.target.copy(target);
    if (camera === ortho) {
      camera.position.copy(target).addScaledVector(dir, Math.max(dist, 60));
      ortho.zoom = ortho.top / (dist * Math.tan(HALF));
    } else camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    controls.update();
  }
  function fitAspect() {
    const a = (el.clientWidth || 1) / (el.clientHeight || 1);
    persp.aspect = a;
    persp.updateProjectionMatrix();
    ortho.left = -ortho.top * a; ortho.right = ortho.top * a;
    ortho.updateProjectionMatrix();
  }
  /** Flat (orthographic) or in perspective, seeing the same. */
  function setOrtho(on) {
    if (on === (camera === ortho)) return;
    const target = controls.target.clone(), dir = eyeDir(), dist = eyeDist();
    if (on) { ortho.top = dist * Math.tan(HALF); ortho.bottom = -ortho.top; }
    camera = on ? ortho : persp;
    fitAspect();
    controls.object = camera;
    mover.setCamera(camera);
    placeEye(target, dir, dist);
  }
  // the views along the axes: where the eye is (front: +z, the way the assets face; top: above, with the back up)
  const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 1e-5], bottom: [0, -1, 1e-5] };
  const VIEW_NAMES = { front: "Front", back: "Back", right: "Right", left: "Left", top: "Top", bottom: "Bottom" };
  let axisView = null, autoOrtho = false;   // (looking along an axis; flat because of it: turning away goes back to perspective)
  function setView(name) {
    if (camera !== ortho) autoOrtho = true;
    setOrtho(true);
    axisView = name;
    placeEye(controls.target.clone(), new THREE.Vector3(...VIEWS[name]).normalize(), eyeDist());
  }
  const sph = new THREE.Spherical();
  /** Turn round the target: theta round the up axis, phi up and down (radians). */
  function orbitBy(theta, phi) {
    const off = camera.position.clone().sub(controls.target);
    sph.setFromVector3(off);
    sph.theta += theta;
    sph.phi = Math.min(Math.PI - 1e-4, Math.max(1e-4, sph.phi + phi));
    placeEye(controls.target.clone(), off.setFromSpherical(sph).normalize(), eyeDist());
  }
  controls.addEventListener("change", () => {
    if (!axisView || eyeDir().angleTo(new THREE.Vector3(...VIEWS[axisView]).normalize()) < 1e-3) return;
    axisView = null;
    if (autoOrtho) { autoOrtho = false; setOrtho(false); }
  });

  let planView = null;   // (the view before walls mode)

  // ── the stage: the camera, the sun, the lights (things mode), drawn over everything ──
  const stage = new THREE.Group();
  stage.userData.overlay = true;
  world.add(stage);
  const onTopOf = (color, opacity = 1) => ({ color, depthTest: false, transparent: true, opacity });
  const mark = (geo, color, pick) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(onTopOf(color))); m.renderOrder = 12; if (pick) m.userData.pick = pick; return m; };
  const lineOf = (pts, color, dashed = false) => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dashed ? new THREE.LineDashedMaterial({ ...onTopOf(color, 0.8), dashSize: 0.12, gapSize: 0.08 }) : new THREE.LineBasicMaterial(onTopOf(color, 0.9)));
    if (dashed) l.computeLineDistances();
    l.renderOrder = 12;
    return l;
  };
  let marks3 = { cams: [], sun: null, lights: [] };
  const CAM_OFF = "#8C9AC0";   // (a camera not seen through now)
  /** Where camera i is now (at the playhead, as its keys have it), or the live one's (i undefined; by name: that one). */
  function cameraNow(i) {
    const j = current?.json;
    if (!j || isAsset) return null;
    if (i === undefined) return cameraAt(j, t);
    const cs = camerasOf(j), cam = typeof i === "string" ? cs.find((c) => c.name === i) : cs[i];
    return cam ? cameraPose(j, cam, t) : null;
  }
  // a camera: the same one as in :earth: World (cameramark.js), pointing along +z
  function cameraMark(fov, i, color, projection) {
    const g = cameraShape({ fov, projection, color, size: mode === "cameras" ? 1.7 : 0.7 });
    for (const m of g.userData.solids) m.userData.pick = { kind: "camera", i };
    return g;
  }
  function drawStage() {
    for (const c of [...stage.children]) { stage.remove(c); c.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    marks3 = { cams: [], sun: null, sunLine: null, lights: [] };
    if (!current || isAsset) return;
    const live = cameraNow()?.name;
    camerasOf(current.json).forEach((c, i) => {
      const pose = cameraNow(i), color = c.name === live ? NAVY : CAM_OFF;
      const m = { g: cameraMark(pose.fov, i, color, c.projection), fov: pose.fov, projection: c.projection, sized: mode, live: c.name === live,
        look: mark(new THREE.SphereGeometry(0.06, 12, 8), color, { kind: "camera", i, look: true }), line: lineOf([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)], color, true) };
      stage.add(m.g, m.look, m.line);
      marks3.cams.push(m);
    });
    const L = lightingOf(current.json);
    marks3.sun = new THREE.Group();
    marks3.sun.add(mark(new THREE.SphereGeometry(0.28, 16, 12), YELLOW, { kind: "sun" }));
    for (let k = 0; k < 8; k++) {   // (its rays)
      const a = (k / 8) * Math.PI * 2;
      marks3.sun.add(lineOf([new THREE.Vector3(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0), new THREE.Vector3(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0)], "#C99A10"));
    }
    marks3.sun.position.set(...L.sun.at);
    marks3.sunLine = lineOf([new THREE.Vector3(...L.sun.at), new THREE.Vector3(...L.sun.look)], "#C99A10", true);
    stage.add(marks3.sun, marks3.sunLine);
    (current.json.lights || []).forEach((l, i) => {
      const g = new THREE.Group();
      g.add(mark(new THREE.SphereGeometry(0.1, 14, 10), l.color || "#FFE2B0", { kind: "light", i }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.17, 24), new THREE.MeshBasicMaterial({ ...onTopOf("#3A3226", 0.8), side: THREE.DoubleSide }));
      ring.renderOrder = 12;
      g.add(ring);
      const m = { g, ring, look: null, line: null };
      if (lightType(l).aims) {
        m.look = mark(new THREE.SphereGeometry(0.05, 10, 8), "#3A3226", { kind: "light", i, look: true });
        m.line = lineOf([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)], "#3A3226", true);
        stage.add(m.look, m.line);
      }
      stage.add(g);
      marks3.lights.push(m);
    });
  }
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  // every frame: where they are now (the camera at the playhead; a light as its keys move it), facing you
  function updateStage() {
    stage.visible = (mode === "lights" || mode === "cameras" || (mode === "things" && show.stage !== false)) && !followCam && !!current && !isAsset;
    if (!stage.visible) return;
    const live = marks3.cams.length && cameraNow()?.name, cs = camerasOf(current.json);
    for (let i = 0; i < marks3.cams.length; i++) {
      const m = marks3.cams[i], cam = cameraNow(i);
      if (!cam || cam.fov !== m.fov || cs[i]?.projection !== m.projection || m.sized !== mode || (cs[i]?.name === live) !== m.live) return drawStage();   // (wider, or cut to: drawn again)
      m.g.position.set(...cam.at);
      m.g.lookAt(vA.set(...cam.look));
      m.look.position.set(...cam.look);
      m.line.geometry.setFromPoints([vA.set(...cam.at), vB.set(...cam.look)]);
      m.line.computeLineDistances();
    }
    // (:camera: cameras mode: only the cameras)
    const others = mode !== "cameras";
    if (marks3.sun) marks3.sun.visible = marks3.sunLine.visible = others;
    for (const m of marks3.lights) { m.g.visible = others; if (m.look) m.look.visible = m.line.visible = others; }
    marks3.sun?.quaternion.copy(camera.quaternion);
    marks3.lights.forEach((m, i) => {
      const o = current.stageLights?.[i];
      if (!o) return;
      m.g.position.copy(o.position);
      m.ring.quaternion.copy(camera.quaternion);
      if (m.look) {
        m.look.position.copy(o.target.position);
        m.line.geometry.setFromPoints([o.position, o.target.position]);
        m.line.computeLineDistances();
      }
    });
  }
  /** Where a stage thing is (or where it looks: look), in the scene's numbers. */
  function stagePoint(s) {
    if (s.kind === "camera") { const c = cameraNow(s.i ?? 0); return c && (s.look ? c.look : c.at); }
    if (s.kind === "sun") { const L = lightingOf(current.json).sun; return s.look ? L.look : L.at; }
    const l = current.json.lights?.[s.i];
    return l && (s.look ? l.look : l.at);
  }

  // ── :lightbulb: the lights: a preview (night, which are off; never saved) and three.js's helpers ──
  let lit = { night: 0, off: [] };
  const litOff = (key) => lit.off.includes(key);
  const MOON = { sun: new THREE.Color("#9DB4FF"), sky: new THREE.Color("#3A4A80"), ground: new THREE.Color("#22222E"), bg: new THREE.Color("#1B2340"), day: new THREE.Color("#D9E2EC") };
  /** Every light in the scene: [{ key, o }] (key: "light:2" its own, "item:3" a placed thing's lamp, "part:5" its own part's). */
  function lampsOf() {
    const out = [];
    current?.root.traverse((o) => {
      if (!o.isLight && !o.userData.probe) return;
      const u = o.userData, key = u.light !== undefined ? `light:${u.light}` : u.lampOf !== undefined ? `item:${u.lampOf}` : typeof u.part === "number" ? `part:${u.part}` : null;
      if (key) out.push({ key, o });
    });
    return out;
  }
  // the sun and the sky as the file has them, towards a moonlit night (night), the lamps on with it; what's off, off
  function applyLit() {
    const n = isAsset ? 0 : lit.night;
    lighting.set(isAsset || !current ? null : current.json, n);   // (towards a moonlit night: engine/scene/lighting.js)
    lighting.sun.visible = !litOff("sun"); lighting.sky.visible = !litOff("sky");
    if (!env.drawsBackground) scene.background = n > 0 ? MOON.day.clone().lerp(MOON.bg, n) : null;   // (a look with a sky: its own)
    grid.material.transparent = true; grid.material.opacity = 1 - 0.8 * n;   // (not glaring in the dark)
    if (!current) return;
    // (an island's lamps and glows go with the evening; an interior's lamps are on, its own light parts with the night)
    if (!current.interior || n > 0 || current.lit) { current.light(n); current.lit = n > 0; }
    for (const { key, o } of lampsOf()) {
      o.visible = !litOff(key);
      // (a placed thing's lamp the app switches on itself: no power in the file; at night, as a lamp would be)
      if (current.interior && key.startsWith("item:")) { o.userData.own ??= o.intensity; if (!o.userData.own) o.intensity = LAMP * n; }
    }
  }
  const LAMP = 2.5;   // (the preview's power of a lamp the app switches on)
  const helpers = new THREE.Group();
  helpers.userData.overlay = true;
  scene.add(helpers);
  let helped = [];   // [{ h, key, sel? }]: a helper, whose light, what a click on it picks
  const GREY = "#9A9A9A";
  const reach = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: YELLOW, wireframe: true, transparent: true, opacity: 0.18, depthWrite: false }));
  reach.userData.overlay = true;
  reach.visible = false;
  scene.add(reach);
  function drawHelpers() {
    for (const { h } of helped) { helpers.remove(h); h.dispose(); }
    helped = [];
    if (!current || isAsset && mode !== "lights") return;
    const add = (h, key, sel) => { h.traverse((o) => { if (o.material) { o.material.depthTest = false; o.material.transparent = true; } o.renderOrder = 11; if (sel) o.userData.pick = sel; }); helpers.add(h); helped.push({ h, key, sel }); };
    if (!isAsset) {
      const b = new THREE.Box3();
      for (const ch of current.root.children) if (ch !== current.catcher && !ch.isLight) b.expandByObject(ch);
      const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
      lighting.sky.position.set(c.x, (b.isEmpty() ? 0 : b.max.y) + 1.2, c.z);   // (only its direction lights: up)
      lighting.sky.updateMatrixWorld();
      add(new THREE.DirectionalLightHelper(lighting.sun, 0.9), "sun");
      add(new THREE.HemisphereLightHelper(lighting.sky, 0.45), "sky", { kind: "sun" });
    }
    for (const { key, o } of lampsOf()) {
      const [kind, i] = key.split(":");
      if (kind === "light") add(o.isSpotLight ? new THREE.SpotLightHelper(o) : o.isRectAreaLight ? areaHelper(o) : o.userData.probe ? probeHelper(o) : new THREE.PointLightHelper(o, 0.25), key);
      else if (mode === "lights") add(new THREE.PointLightHelper(o, 0.12), key, kind === "item" ? { kind: "item", i: Number(i) } : { kind: "part", i: Number(i) });
    }
    updateHelpers();
  }
  // an area light: three's helper (its panel, its face lit), with an update() as the others have
  function areaHelper(o) {
    const h = new RectAreaLightHelper(o);
    h.update = () => {};   // (it follows its light by itself)
    return h;
  }
  // a probe: the box of the room it lights, dashed
  function probeHelper(o) {
    const [w, hh, d] = o.userData.probe.size;
    const h = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, hh, d)), new THREE.LineDashedMaterial({ color: "#C99A10", dashSize: 0.15, gapSize: 0.1 }));
    h.computeLineDistances();
    h.update = () => { o.getWorldPosition(h.position); h.material.color.set(h.color || "#C99A10"); };
    h.dispose = () => { h.geometry.dispose(); h.material.dispose(); };
    h.update();
    return h;
  }
  // every frame: where they are, their colour (grey: off), how far the picked point light reaches
  function updateHelpers() {
    helpers.visible = stage.visible || (isAsset && mode === "lights");
    for (const x of helped) {
      x.h.color = litOff(x.key) ? GREY : undefined;
      x.h.update();
    }
    const l = helpers.visible && sel?.kind === "light" ? current?.stageLights?.[sel.i] : null;
    reach.visible = !!l && !!l.isPointLight && l.distance > 0;
    if (reach.visible) { l.getWorldPosition(reach.position); reach.scale.setScalar(l.distance); reach.material.color.set(litOff(`light:${sel.i}`) ? GREY : l.color); }
  }

  // ── walls mode: the plan written on it: each room's name and size, each wall's length; what's being drawn, how long ──
  const labelLayer = document.createElement("div");
  Object.assign(labelLayer.style, { position: "absolute", inset: "0", pointerEvents: "none", overflow: "hidden" });
  el.appendChild(labelLayer);
  let labels = [];
  const draftLabel = document.createElement("div");
  function label(html, at, cls) {
    const d = document.createElement("div");
    d.innerHTML = html;
    Object.assign(d.style, { position: "absolute", transform: "translate(-50%, -50%)", whiteSpace: "nowrap", font: "600 11px system-ui, sans-serif", color: "#3A3226",
      background: cls === "room" ? "rgba(255,255,255,.82)" : "rgba(255,253,248,.9)", padding: cls === "room" ? "3px 7px" : "1px 5px", borderRadius: "6px",
      textAlign: "center", lineHeight: "1.25", boxShadow: "0 1px 2px rgba(0,0,0,.12)" });
    labelLayer.appendChild(d);
    labels.push({ d, at });
  }
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  // :building: on the floor being worked on? (no level: the ground floor), and the height of what's on a floor
  const onThisFloor = (x) => (x?.level ?? floor.ground) === (floor.level ?? floor.ground);
  const yOf = (x) => (x?.level == null ? 0 : (current?.json.levels || []).find((l) => l.id === x.level)?.y ?? 0);
  // :ruler: the measurements kept on the plan: a line with a tick at each end, its length in its middle (this floor's)
  const dimLines = new THREE.Group();
  dimLines.userData.overlay = true;
  world.add(dimLines);
  function drawDims() {
    for (const o of [...dimLines.children]) { dimLines.remove(o); o.geometry.dispose(); }
    if (mode !== "walls" || !current) return;
    for (const d of current.json.dims || []) {
      if (!onThisFloor(d)) continue;
      const y = yOf(d) + 0.1, [ax, az] = d.a, [bx, bz] = d.b, l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * 0.12, nz = ((bx - ax) / l) * 0.12;
      const pts = [[ax, az], [bx, bz], [ax - nx, az - nz], [ax + nx, az + nz], [bx - nx, bz - nz], [bx + nx, bz + nz]].map(([x, z]) => new THREE.Vector3(x, y, z));
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#3A3F4A", depthTest: false }));
      line.renderOrder = 7;
      dimLines.add(line);
      label(`${iconSvg("ruler", 11)} ${l.toFixed(2)} m`, new THREE.Vector3((ax + bx) / 2, y, (az + bz) / 2));
    }
  }
  // :eye: the layers (Architecture's eye bar): the furniture, the walls, outdoors, the measurements, each shown or not
  function layerOf(o) {
    const u = o.userData;
    if (u.wall !== undefined) return "walls";
    if (u.arch || u.road !== undefined) return "outdoor";
    if (u.owned) return ownedKind(u.owned.kind)?.layer || null;   // (a plugin's thing: its layer)
    if (u.item !== undefined || u.layoutItem !== undefined || u.part !== undefined || u.local !== undefined) return "furniture";
    return null;
  }
  function applyLayers() {
    if (!current) return;
    for (const c of current.root.children) {
      const layer = layerOf(c);
      if (!layer) continue;
      const off = show[layer] === false;
      if (off && c.visible) { c.visible = false; c.userData.layerHid = true; }
      else if (!off && c.userData.layerHid) { c.visible = true; delete c.userData.layerHid; }
    }
    dimLines.visible = show.dims !== false;
  }
  function drawLabels() {
    labelLayer.replaceChildren();
    labels = [];
    if (show.dims !== false) drawDims(); else for (const o of [...dimLines.children]) { dimLines.remove(o); o.geometry.dispose(); }
    if (mode !== "walls" || !current) return;
    for (const r of Object.values(current.json.rooms || {})) {
      if (!onThisFloor(r)) continue;
      if (r.points) {   // (any shape: at its middle, its area)
        const [mx, mz] = polygonMiddle(r.points);
        label(`${esc(r.label || "")}<br><small style="font-weight:500">${polygonArea(r.points).toFixed(1)} m²</small>`, new THREE.Vector3(mx, yOf(r) + 0.05, mz), "room");
        continue;
      }
      const [x, z, w, d] = r.rect;
      label(`${esc(r.label || "")}<br><small style="font-weight:500">${w} × ${d} m · ${(w * d).toFixed(1)} m²</small>`, new THREE.Vector3(x + w / 2, yOf(r) + 0.05, z + d / 2), "room");
    }
    for (const w of current.json.walls || []) if (onThisFloor(w)) label(`${Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]).toFixed(2)} m`, new THREE.Vector3((w.a[0] + w.b[0]) / 2, yOf(w) + 0.1, (w.a[1] + w.b[1]) / 2));
    labelLayer.appendChild(draftLabel);
    Object.assign(draftLabel.style, { position: "absolute", transform: "translate(12px, -26px)", font: "700 12px system-ui, sans-serif", color: "#FFF", background: RED, padding: "2px 7px", borderRadius: "999px", display: "none" });
  }
  function placeLabels() {
    if (!labels.length) return;
    const w = el.clientWidth, h = el.clientHeight, v = new THREE.Vector3();
    for (const { d, at } of labels) {
      v.copy(at); current.root.localToWorld(v); v.project(camera);
      const off = v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
      d.style.display = off ? "none" : "";
      if (!off) { d.style.left = `${((v.x + 1) / 2) * w}px`; d.style.top = `${((1 - v.y) / 2) * h}px`; }
    }
    // what's being drawn: a wall's length, a room's or a roof's size
    const p = drawAt, on = tool && draft && p && (tool === "wall" || tool === "room" || tool === "roof" || tool === "slab" || tool === "measure" || tool === "beam");
    draftLabel.style.display = on ? "" : "none";
    if (!on) return;
    draftLabel.textContent = tool === "wall" || tool === "measure" || tool === "beam" ? `${Math.hypot(p[0] - draft[0], p[1] - draft[1]).toFixed(2)} m` : `${Math.abs(p[0] - draft[0]).toFixed(2)} × ${Math.abs(p[1] - draft[1]).toFixed(2)} m`;
    v.set(p[0], floor.y + 0.06, p[1]); current.root.localToWorld(v); v.project(camera);
    draftLabel.style.left = `${((v.x + 1) / 2) * w}px`; draftLabel.style.top = `${((1 - v.y) / 2) * h}px`;
  }

  // :compass: a walk: a thick orange line along it, an arrow at its end; the points it can't reach, red rings
  const walkLine = new THREE.Group();
  walkLine.userData.overlay = true;
  world.add(walkLine);
  function drawWalk(points, bad = []) {
    for (const o of [...walkLine.children]) { walkLine.remove(o); o.geometry.dispose(); o.material.dispose(); }
    if (points?.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, z, y = 0]) => new THREE.Vector3(x, y + 0.12, z)), false, "catmullrom", 0);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 6, 0.05, 6), new THREE.MeshBasicMaterial({ color: "#F08A00", depthTest: false, transparent: true, opacity: 0.9 }));
      tube.renderOrder = 13;
      walkLine.add(tube);
      const [x, z, y = 0] = points.at(-1), end = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: "#F08A00", depthTest: false }));
      end.position.set(x, y + 0.12, z);
      end.renderOrder = 13;
      walkLine.add(end);
    }
    for (const [x, z, y = 0] of bad) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RED, depthTest: false, transparent: true }));
      ring.position.set(x, y + 0.1, z);
      ring.renderOrder = 13;
      walkLine.add(ring);
    }
  }
  // a picked terrace, pool or bed: a handle on each corner of its outline
  function drawOutlinePoints() {
    const t = current.json[{ terrace: "terraces", pool: "pools", bed: "beds" }[sel.kind]]?.[sel.i];
    if (!t) return;
    t.points.forEach(([x, z], k) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), flat(sel.k === k ? YELLOW : NAVY));
      m.position.set(x, (t.level != null ? yOf(t) : groundY(x, z)) + 0.1, z);
      m.renderOrder = 8;
      m.userData.pick = { kind: "archPoint", of: sel.kind, i: sel.i, k };
      marks.add(m);
    });
  }
  // a picked thing of a plugin's with points (a fence): a handle on each of its points
  function drawOwnedPoints(K) {
    const f = current.json[K.field]?.[sel.i];
    if (!Array.isArray(f?.points)) return;
    f.points.forEach((p, k) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), flat(sel.k === k ? YELLOW : k === 0 ? GREEN : NAVY));
      m.position.set(p[0], (p[2] ?? groundY(p[0], p[1])) + 0.08, p[1]);
      m.renderOrder = 8;
      m.userData.pick = { kind: "ownedPoint", of: K.kind, i: sel.i, k };
      marks.add(m);
    });
  }
  // a picked road: a handle on each of its points (drag one: the road bends there)
  function drawRoadPoints() {
    const r = current.json.roads?.[sel.i];
    if (!r) return;
    r.points.forEach((p, k) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), flat(sel.k === k ? YELLOW : k === 0 ? GREEN : NAVY));
      m.position.set(p[0], (p[2] ?? groundY(p[0], p[1])) + 0.08, p[1]);
      m.renderOrder = 8;
      m.userData.pick = { kind: "roadPoint", i: sel.i, k };
      marks.add(m);
    });
  }
  // a picked room: a handle in the middle of each edge (drag one: the room stretches that way)
  function drawRoomEdges() {
    const r = current.json.rooms?.[sel.id];
    if (!r) return;
    if (r.points) {   // (any shape: a handle on each corner)
      r.points.forEach(([px, pz], k) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), flat(sel.k === k ? YELLOW : NAVY));
        m.position.set(px, yOf(r) + 0.06, pz);
        m.renderOrder = 8;
        m.userData.pick = { kind: "roomPoint", id: sel.id, k };
        marks.add(m);
      });
      return;
    }
    const [x, z, w, d] = r.rect, y = yOf(r) + 0.05;
    for (const [edge, px, pz] of [["x0", x, z + d / 2], ["x1", x + w, z + d / 2], ["z0", x + w / 2, z], ["z1", x + w / 2, z + d]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(edge[0] === "x" ? 0.12 : 0.5, 0.08, edge[0] === "x" ? 0.5 : 0.12), flat(sel.edge === edge ? YELLOW : NAVY));
      m.position.set(px, y, pz);
      m.renderOrder = 8;
      m.userData.pick = { kind: "roomEdge", id: sel.id, edge };
      marks.add(m);
    }
  }
  // the axes in the corner: click one to look along it, drag them to turn round; under them, how you look (click: flat :arrow-left-right: perspective)
  const NAV = 96, NAV_H = 112;
  const nav = document.createElement("canvas");
  nav.width = NAV * devicePixelRatio; nav.height = NAV_H * devicePixelRatio;
  Object.assign(nav.style, { position: "absolute", top: "56px", right: "10px", width: `${NAV}px`, height: `${NAV_H}px`, cursor: "pointer", touchAction: "none" });
  nav.title = "Click an axis: look along it · drag: turn round · click the words: flat or in perspective";
  el.appendChild(nav);
  const navCtx = nav.getContext("2d");
  const NAV_AXES = [
    { v: [1, 0, 0], color: RED, label: "X", view: "right" }, { v: [-1, 0, 0], color: RED, view: "left" },
    { v: [0, 1, 0], color: GREEN, label: "Y", view: "top" }, { v: [0, -1, 0], color: GREEN, view: "bottom" },
    { v: [0, 0, 1], color: BLUE, label: "Z", view: "front" }, { v: [0, 0, -1], color: BLUE, view: "back" },
  ];
  let navDots = [], navHover = null, navDrag = null;
  const navQ = new THREE.Quaternion();
  function drawNav() {
    const c = navCtx, cx = NAV / 2, cy = NAV / 2, R = 32;
    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.clearRect(0, 0, NAV, NAV_H);
    if (navHover !== null || navDrag) { c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.arc(cx, cy, NAV / 2 - 2, 0, Math.PI * 2); c.fill(); }
    navQ.copy(camera.quaternion).invert();
    navDots = NAV_AXES.map((a, k) => {
      const p = new THREE.Vector3(...a.v).applyQuaternion(navQ);
      return { ...a, k, x: cx + p.x * R, y: cy - p.y * R, z: p.z };
    }).sort((a, b) => a.z - b.z);   // (the far ones first: the near ones drawn over them)
    for (const d of navDots) {
      if (d.label) { c.strokeStyle = d.color; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(d.x, d.y); c.stroke(); }
      c.globalAlpha = d.label ? 1 : 0.4;
      c.fillStyle = d.color;
      c.beginPath(); c.arc(d.x, d.y, d.label ? 8 : 6.5, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      if (navHover === d.k) { c.strokeStyle = "#FFF"; c.lineWidth = 2; c.stroke(); }
      if (d.label) { c.fillStyle = "#FFF"; c.font = "bold 10px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(d.label, d.x, d.y + 0.5); }
    }
    c.fillStyle = "#6B5E4B"; c.font = "600 10px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(`${axisView ? `${VIEW_NAMES[axisView]} · ` : ""}${camera === ortho || persp.fov < 2 ? "Flat" : "Perspective"}`, cx, NAV_H - 7);   // (through an iso camera: flat too)
  }
  const navAt = (e) => {
    const r = nav.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (y > NAV) return "label";
    const near = [...navDots].reverse().find((d) => Math.hypot(d.x - x, d.y - y) < 10);   // (the nearest to you first)
    return near ? near.k : null;
  };
  nav.addEventListener("pointerdown", (e) => { navDrag = { x: e.clientX, y: e.clientY, moved: false }; nav.setPointerCapture(e.pointerId); });
  nav.addEventListener("pointermove", (e) => {
    if (!navDrag) { const h = navAt(e); navHover = typeof h === "number" ? h : null; return; }
    const dx = e.clientX - navDrag.x, dy = e.clientY - navDrag.y;
    if (!navDrag.moved && Math.hypot(dx, dy) < 3) return;
    navDrag.moved = true; navDrag.x = e.clientX; navDrag.y = e.clientY;
    orbitBy(-dx * 0.012, -dy * 0.012);
  });
  nav.addEventListener("pointerup", (e) => {
    const d = navDrag;
    navDrag = null;
    if (!d || d.moved) return;
    const h = navAt(e);
    if (h === "label") { autoOrtho = false; setOrtho(camera !== ortho); }
    else if (h !== null) setView(NAV_AXES[h].view);
  });
  nav.addEventListener("pointerleave", () => { navHover = null; });

  // ── overlays: the walking network (navy), the spots (green arrows), the places (yellow); spots and places can be picked ──
  const flat = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
  function drawOverlay() {
    for (const o of [...overlay.children]) { overlay.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
    const data = current?.data;
    if (!data) return;
    const Y = 0.03;
    const on = (k) => mode !== "lights" && mode !== "cameras" && (show[k] || mode === "paths");   // (paths mode: all of them, always; lights mode: none)
    const off = (kind, name) => hiddenKeys.includes(`${kind}:${name}`);   // (hidden: H, or the outliner's eye)
    const dashed = (pts, color, y = Y, dash = 0.06) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(([x, z, h = 0]) => new THREE.Vector3(x, y + h, z))), new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: dash * 0.8, depthTest: false }));
      l.computeLineDistances();
      l.renderOrder = 5;
      overlay.add(l);
    };
    if (on("paths") && on("spots")) {   // each spot to its walking point: dotted
      for (const s of Object.values(data.spots)) { const n = data.nodes[s.node]; if (n && onShownFloor(s.y || 0)) dashed([[n[0], n[1], n[2] ?? 0], [s.x, s.z, s.y || 0]], GREEN, Y, 0.03); }
    }
    if (mode === "paths") {   // every route, as it's walked (the picked one also gets its steps' dots)
      const routes = [...["steps", "steps2", "solo"].map((k) => [k, current.json[k], ROUTE_COLORS[k]]), ...(current.json.locals || []).map((l) => ["local", l.steps, ROUTE_COLORS.local])];
      routes.forEach(([, list], n) => {
        if (!list?.length) return;
        const pts = walkRoute(list, data).map((st) => {
          if (st.go) return [st.go[0], st.go[1], st.y || 0];
          const sp = data.spots[st.spot];
          return sp ? [sp.x, sp.z, sp.y || 0] : null;
        }).filter(Boolean);
        if (pts.length > 1) dashed([...pts, pts[0]], routes[n][2], Y + 0.02 + n * 0.004, 0.1);
      });
    }
    if (on("paths")) {
      for (const [a, b, meta] of data.edges) {
        const A = data.nodes[a], B = data.nodes[b];
        if (A && B && !onShownFloor(A[2] ?? 0) && !onShownFloor(B[2] ?? 0)) continue;   // (:building: another floor's: a stair down from here still shows)
        if (!A || !B) continue;
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(A[0], Y + (A[2] ?? 0), A[1]), new THREE.Vector3(B[0], Y + (B[2] ?? 0), B[1])]);   // (at their heights: :building: a floor, a stair)
        const color = meta?.crossing ? YELLOW : meta?.use?.includes("drive") ? RED : meta?.use && !meta.use.includes("walk") ? GREEN : NAVY;   // (:road: who uses it)
        const picked = sel?.kind === "link" && ((sel.a === a && sel.b === b) || (sel.a === b && sel.b === a));
        const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: picked ? YELLOW : color, depthTest: false }));
        l.renderOrder = picked ? 7 : 5;
        if (mode === "paths") l.userData.pick = { kind: "link", a, b };   // (:link: click it)
        if (meta?.oneWay) {   // (one way: an arrow in its middle, from a to b)
          const hA = A[2] ?? 0, hB = B[2] ?? 0, len = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 10), flat(color));
          tip.position.set((A[0] + B[0]) / 2, Y + (hA + hB) / 2 + 0.02, (A[1] + B[1]) / 2);
          tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(B[0] - A[0], hB - hA, B[1] - A[1]).normalize());
          tip.renderOrder = 6;
          tip.material.depthTest = false;
          if (len > 0.3) overlay.add(tip);
        }
        overlay.add(l);
      }
      for (const [name, [x, z, h = 0]] of Object.entries(data.nodes)) {
        if (!onShownFloor(h)) continue;
        if (off(data.placeNodes?.includes(name) ? "place" : "node", name)) continue;
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), flat(NAVY));
        m.rotation.x = -Math.PI / 2; m.position.set(x, Y + h, z); m.renderOrder = 6;
        m.userData.pick = data.placeNodes?.includes(name) ? { kind: "place", name } : { kind: "node", name };
        overlay.add(m);
      }
    }
    if (on("spots")) {
      for (const [name, s] of Object.entries(data.spots)) {
        if (!onShownFloor(s.y || 0)) continue;   // (:building: another floor's)
        if (off("spot", name)) continue;
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 3), flat(GREEN));
        m.rotation.set(Math.PI / 2, 0, 0);
        m.renderOrder = 6;
        m.userData.pick = { kind: "spot", name };
        const holder = new THREE.Group();
        holder.position.set(s.x, (s.y || 0) + Y + 0.01, s.z);
        holder.rotation.y = s.rot || 0;
        holder.add(m);
        overlay.add(holder);
      }
    }
    if (on("places")) {
      // (each point by who has it: the same name can be on several things)
      const owners = [[null, current.json.places || {}], ...(current.json.layout || []).map((it, i) => [i, it.places || {}])];
      for (const [owner, places] of owners) for (const [name, v] of Object.entries(places)) {
        if (off("place", name)) continue;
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
  // where a step is: [x, z, y, face] (a stay: at its spot)
  const where = (st) => {
    if (st.go) return [st.go[0], st.go[1], st.y || 0, st.face];
    const sp = current?.data.spots[st.spot];
    return sp ? [sp.x, sp.z, sp.y || 0, st.face ?? sp.face] : [0, 0, 0, st.face];
  };
  const stepsOf = (key) => (key.startsWith("local:") ? current?.json.locals?.[Number(key.slice(6))]?.steps : current?.json[key]) || null;
  function clearRoute() {
    for (const o of [...route.children]) { route.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
  }
  function drawRoute(key) {
    const list = stepsOf(key);
    if (!list?.length) return;
    const pt = (st) => { const [x, z, y] = where(st); return new THREE.Vector3(x, y + 0.035, z); };
    // (the line: what they walk, along the walking network between two stays; the dots: the route's own steps)
    const walked = walkRoute(list, current.data);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...walked.map(pt), pt(walked[0])]), new THREE.LineDashedMaterial({ color: NAVY, dashSize: 0.08, gapSize: 0.05, depthTest: false }));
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
      const face = where(st)[3];
      if (face !== undefined && face !== null) {   // the way they face
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 3), flat(st.go ? NAVY : GREEN));
        arrow.rotation.x = Math.PI / 2;
        arrow.position.z = 0.17;
        arrow.renderOrder = 8;
        arrow.userData.pick = { kind: "route", key, j };
        const turn = new THREE.Group();
        turn.rotation.y = face;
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
    if (current && sel?.kind === "room") return drawRoomEdges();
    if (current && sel?.kind === "road") return drawRoadPoints();
    if (current && ownedKind(sel?.kind)?.points) return drawOwnedPoints(ownedKind(sel.kind));
    if (current && ["terrace", "pool", "bed"].includes(sel?.kind)) return drawOutlinePoints();
    if (!current || sel?.kind !== "wall") return;
    const w = current.json.walls?.[sel.i];
    if (!w) return;
    for (const end of ["a", "b"]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), flat(end === "a" ? GREEN : RED));
      m.position.set(w[end][0], yOf(w) + 0.05, w[end][1]);
      m.renderOrder = 8;
      m.userData.pick = { kind: "wallEnd", i: sel.i, end };
      marks.add(m);
    }
    const o = w.openings?.[sel.opening];
    if (o) {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / len, uz = (w.b[1] - w.a[1]) / len;
      const mid = (o.from + o.to) / 2, top = o.type === "door" ? 2.1 : o.top ?? 2.15, bottom = o.type === "door" ? 0 : o.sill ?? 0.9;
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.to - o.from, top - bottom, 0.3), new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.45, depthTest: false }));
      m.position.set(w.a[0] + ux * mid, yOf(w) + (top + bottom) / 2, w.a[1] + uz * mid);
      m.rotation.y = -Math.atan2(uz, ux);
      m.renderOrder = 7;
      m.userData.opening = true;
      m.userData.pick = { kind: "wall", i: sel.i, opening: sel.opening };
      marks.add(m);
    }
  }
  // drawing: a dot where the next point goes, and a line (a wall) or an outline (a room) from the first one
  const draftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: RED, depthTest: false }));
  draftLine.renderOrder = 9;
  const cursor = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), flat(RED));
  cursor.renderOrder = 9;
  const drawing = new THREE.Group();
  drawing.userData.overlay = true;
  drawing.add(draftLine, cursor);
  drawing.visible = false;
  world.add(drawing);
  /** Where a point goes: on a wall's end within 15 cm, else on the 5 cm grid. */
  // :magnet: Snapping the plan: what's on the floor worked on (walls' ends, rooms' and landings' corners: points; walls and
  // rooms' edges: lines), how near counts (some pixels on the screen, whatever the zoom), and where it snapped last (shown)
  let lastSnap = null;   // { at: [x, z], kind: "point" | "line" | "aligned" | null, guides: [[[x, z], [x, z]]] }
  const SNAP_PX = 14;
  function snapReach() {
    const h = Math.max(1, renderer.domElement.clientHeight);
    const half = camera === ortho ? ortho.top / ortho.zoom : (camera.position.distanceTo(controls.target) * Math.tan(lensHalf())) / (camera.zoom || 1);
    return Math.min(1.2, Math.max(0.04, ((2 * half) / h) * SNAP_PX));
  }
  /** What can be snapped onto (skip: points not to use, a wall not to use, i: the one being moved). */
  function snapTargets({ skipPts = [], skipWall = -1, skipWalls = [], skipRoom = null } = {}) {
    const pts = [], segs = [], same = (p, q) => Math.abs(p[0] - q[0]) < 1e-3 && Math.abs(p[1] - q[1]) < 1e-3;
    const add = (p) => { if (!skipPts.some((q) => same(p, q)) && !pts.some((q) => same(p, q))) pts.push([p[0], p[1]]); };
    (current?.json.walls || []).forEach((w, i) => {
      if (!onThisFloor(w) || i === skipWall || skipWalls.includes(i)) return;
      add(w.a); add(w.b); segs.push([w.a, w.b]);
    });
    for (const r of [...Object.values(current?.json.rooms || {}), ...(current?.json.slabs || [])]) {
      if (!onThisFloor(r) || (skipRoom && r === current.json.rooms?.[skipRoom])) continue;
      const P = roomPoints(r);
      P.forEach((p, k) => { add(p); segs.push([p, P[(k + 1) % P.length]]); });
    }
    return { pts, segs };
  }
  /** Where x, z goes: onto a point near it, else a line, else in line with points (each way on its own), else free. */
  function snapPoint(x, z, opts = {}) {
    const R = snapReach(), { pts, segs } = snapTargets(opts);
    let best = null, bd = R;
    for (const p of pts) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } }
    if (best) return { at: [best[0], best[1]], kind: "point", guides: [] };
    for (const [a, b] of segs) {   // (onto a wall, a room's edge: the nearest point of it)
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), q = [a[0] + t * dx, a[1] + t * dz], d = Math.hypot(q[0] - x, q[1] - z);
      if (d < bd) { bd = d; best = q; }
    }
    if (best) {
      // (along an axis-aligned line: also in line with a point, if one's near that way)
      const r3 = (v) => Math.round(v * 1000) / 1000;
      return { at: [r3(best[0]), r3(best[1])], kind: "line", guides: [] };
    }
    return aligned(x, z, pts, R, opts.free);
  }
  // in line with a point across (its z) or down (its x), each way on its own; the rest on the grid (free: as it is)
  function aligned(x, z, pts, R, free = false) {
    let ax = null, az = null, gx = null, gz = null;
    for (const p of pts) {
      if (Math.abs(p[0] - x) < R && (ax === null || Math.abs(p[0] - x) < Math.abs(ax - x))) { ax = p[0]; gx = p; }
      if (Math.abs(p[1] - z) < R && (az === null || Math.abs(p[1] - z) < Math.abs(az - z))) { az = p[1]; gz = p; }
    }
    const G = planSnap.grid, on = (v) => (free ? v : Math.round(Math.round(v / G) * G * 1000) / 1000);
    const at = [ax ?? on(x), az ?? on(z)], guides = [];
    if (gx) guides.push([gx, at]);
    if (gz) guides.push([gz, at]);
    return { at, kind: guides.length ? "aligned" : null, guides };
  }
  function snap(x, z) { lastSnap = snapPoint(x, z); return lastSnap.at; }
  // a link drawn by hand (in the file's paths), not one a road, the stairs or a placed thing make
  const ownLink = ({ a, b }) => (current?.json.paths?.edges || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  // :magnet: dragging a wall's end or a room's corner: it snaps as drawing does (not onto itself, nor what moves with it)
  function planDrag(o) {
    if (mode !== "walls" || !current || !sel || mouse.shift) return;
    let opts = null;
    if (sel.kind === "wall" && sel.end) {
      const old = current.json.walls[sel.i]?.[sel.end];
      if (!old) return;
      const near = (p) => Math.abs(p[0] - old[0]) < 1e-3 && Math.abs(p[1] - old[1]) < 1e-3;
      opts = { skipPts: [old], skipWalls: current.json.walls.map((w, i) => (near(w.a) || near(w.b) ? i : -1)).filter((i) => i >= 0) };
    } else if (sel.kind === "room" && sel.k !== undefined) opts = { skipRoom: sel.id };
    if (!opts) return;
    const info = snapPoint(o.position.x, o.position.z, opts);
    o.position.x = info.at[0]; o.position.z = info.at[1];
    o.updateMatrixWorld(true);
    showSnap(info);
  }
  // the ring where it snapped, and the guides it lines up along
  const snapRing = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: YELLOW, depthTest: false, transparent: true }));
  snapRing.renderOrder = 12;
  snapRing.userData.overlay = true;
  const nowhere = () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);   // (a line with no points yet: WebGPU wants its attributes there)
  const snapGuides = new THREE.LineSegments(nowhere(), new THREE.LineDashedMaterial({ color: "#2FA6C9", dashSize: 0.12, gapSize: 0.08, depthTest: false }));
  snapGuides.computeLineDistances();
  snapGuides.visible = false;
  snapGuides.renderOrder = 11;
  snapGuides.userData.overlay = true;
  world.add(snapRing, snapGuides);
  function showSnap(info) {
    const on = !!info && !!info.kind, y = floor.y + 0.07, s = snapReach() / 0.14;   // (as big as the reach: you see what it catches)
    snapRing.visible = on && info.kind !== "aligned";
    if (snapRing.visible) { snapRing.position.set(info.at[0], y, info.at[1]); snapRing.scale.setScalar(Math.max(0.6, s)); snapRing.material.color.set(info.kind === "point" ? "#F08A00" : "#1E88C9"); }
    const pts = on ? info.guides.flatMap(([a, b]) => [new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(b[0], y, b[1])]) : [];
    snapGuides.geometry.dispose();
    snapGuides.geometry = pts.length ? new THREE.BufferGeometry().setFromPoints(pts) : nowhere();
    snapGuides.computeLineDistances();
    snapGuides.visible = pts.length > 0;
  }
  function drawPreview(p) {
    const y = groundY(p[0], p[1]) + 0.06;
    cursor.position.set(p[0], y, p[1]);
    brushRing.position.set(p[0], groundY(p[0], p[1]) + 0.03, p[1]);
    // (the ground's outline or a painted area: its points so far, on to where the mouse is, and back to the first)
    const poly = (tool === "outline" || tool === "paint" || tool === "road" || !!toolEntry(tool) || tool === "roomPoly" || tool === "roofPoly" || tool === "terrace" || tool === "pool" || tool === "bed") && Array.isArray(draft?.[0]);
    const pts = !draft ? [] : poly ? [...draft, p, ...(draft.length >= 2 && tool !== "road" && !toolEntry(tool) ? [draft[0]] : [])] : tool === "room" || tool === "roof" || tool === "slab"
      ? [[draft[0], draft[1]], [p[0], draft[1]], [p[0], p[1]], [draft[0], p[1]], [draft[0], draft[1]]]
      : [[draft[0], draft[1]], [p[0], p[1]]];
    draftLine.geometry.dispose();
    draftLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, (poly ? groundY(x, z) : floor.y) + 0.06, z)));
  }
  // ── :earth: ground mode: the brush (:mountain: sculpt: drag on the ground), its ring; the ground's height under a point ──
  let brush = { kind: "raise", radius: 0.8, strength: 0.5 }, stroke = null;
  const brushRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 48 }, (_, k) => new THREE.Vector3(Math.cos((k / 48) * Math.PI * 2), 0, Math.sin((k / 48) * Math.PI * 2)))),
    new THREE.LineBasicMaterial({ color: YELLOW, depthTest: false }));
  brushRing.renderOrder = 9;
  brushRing.visible = false;
  drawing.add(brushRing);
  const groundY = (x, z) => (current?.json.ground ? groundHeight(stroke ? { relief: stroke.relief } : groundOf(current.json), x, z) : floor.y);   // (:sunrise: flattened under what's built)
  // one dab of the brush at x, z: the heights near it (within its radius, softer to its edge) go up, down, even out, or level
  function dab(x, z) {
    const r = stroke.relief, step = r.step, R = brush.radius, h = r.h, key = (i, j) => `${i},${j}`;
    const at = (i, j) => h[key(i, j)] || 0;
    const changes = [];
    for (let i = Math.floor((x - R) / step); i <= Math.ceil((x + R) / step); i++) for (let j = Math.floor((z - R) / step); j <= Math.ceil((z + R) / step); j++) {
      const d = Math.hypot(i * step - x, j * step - z) / R;
      if (d >= 1) continue;
      const w = (1 - d * d) ** 2, s = brush.strength;
      const now = at(i, j);
      const next = brush.kind === "raise" ? now + 0.04 * s * w : brush.kind === "lower" ? now - 0.04 * s * w
        : brush.kind === "smooth" ? now + ((at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 4 - now) * 0.5 * s * w
        : now + (stroke.level - now) * 0.35 * s * w;   // flatten: towards the height where the stroke began
      changes.push([key(i, j), Math.max(-2, Math.min(4, next))]);
    }
    for (const [k, v] of changes) if (Math.abs(v) < 0.0005) delete h[k]; else h[k] = v;
    liveGround();
  }
  // the ground again, with the heights as the stroke has them (just the ground: the rest of the scene stays)
  function liveGround() {
    const old = current.root.children.find((c) => c.userData.ground);
    if (!old) return;
    const now = buildGround(new THREE.Group(), { ...current.json.ground, relief: stroke.relief }, current.json.materials);
    now.removeFromParent();
    current.root.add(now);
    old.removeFromParent();
    old.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  const floorPoint = (e, snapping = true) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (!p || !current) return null;
    current.root.worldToLocal(p);
    if (!snapping || e.shiftKey) { lastSnap = null; showSnap(null); return [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000]; }   // (Shift: free)
    const q = snap(p.x, p.z);
    // a wall from where the last one ended: onto a point or a line if it's near one; else straight on, or round by the
    // angle step, as long as the grid says (and, going along x or z, in line with a point)
    if ((tool !== "wall" && tool !== "measure" && tool !== "beam") || !draft || lastSnap.kind === "point") { showSnap(lastSnap); return q; }
    if (lastSnap.kind === "line") {   // (onto a wall: where the wall being drawn, straight or at its angle step, meets it)
      const step = (planSnap.angle * Math.PI) / 180, ang = Math.round(Math.atan2(p.z - draft[1], p.x - draft[0]) / step) * step;
      const d = [Math.cos(ang), Math.sin(ang)], seg = snapTargets().segs.find(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return l > 1e-6 && Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / l < 1e-3; });
      if (seg) {
        const [a, b] = seg, e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) > 1e-6) {
          const t = ((a[0] - draft[0]) * e[1] - (a[1] - draft[1]) * e[0]) / den, u = ((a[0] - draft[0]) * d[1] - (a[1] - draft[1]) * d[0]) / den;
          const hit = [draft[0] + d[0] * t, draft[1] + d[1] * t];
          if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && Math.hypot(hit[0] - q[0], hit[1] - q[1]) < snapReach() * 2) lastSnap = { at: [Math.round(hit[0] * 1000) / 1000, Math.round(hit[1] * 1000) / 1000], kind: "line", guides: [] };
        }
      }
      showSnap(lastSnap);
      return lastSnap.at;
    }
    const step = (planSnap.angle * Math.PI) / 180, G = planSnap.grid;
    const dx = p.x - draft[0], dz = p.z - draft[1], len = Math.round(Math.hypot(dx, dz) / G) * G, ang = Math.round(Math.atan2(dz, dx) / step) * step;
    let out = [draft[0] + Math.cos(ang) * len, draft[1] + Math.sin(ang) * len];
    const flatX = Math.abs(Math.sin(ang)) < 1e-6, flatZ = Math.abs(Math.cos(ang)) < 1e-6;
    if (flatX || flatZ) {   // (along an axis: its free end in line with a point, if one's near)
      const al = aligned(out[0], out[1], snapTargets().pts, snapReach(), true);
      if (flatX && al.guides.some(([g]) => g[0] === al.at[0])) out = [al.at[0], draft[1]];
      if (flatZ && al.guides.some(([g]) => g[1] === al.at[1])) out = [draft[0], al.at[1]];
      lastSnap = { at: out, kind: al.guides.length ? "aligned" : null, guides: al.guides.map(([g]) => [g, out]).filter(([g]) => (flatX ? g[0] === out[0] : g[1] === out[1])) };
    } else lastSnap = { at: out, kind: null, guides: [] };
    showSnap(lastSnap);
    return [Math.round(out[0] * 100) / 100, Math.round(out[1] * 100) / 100];
  };
  let drawAt = null;   // (where the drawing tool is: its length is written there)
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!tool || tool === "door" || tool === "window" || tool === "arch" || tool === "link") return;
    const p = tool === "sculpt" ? floorPoint(e, false) : floorPoint(e);
    if (p) { drawPreview(p); drawAt = p; }
    if (stroke && p) dab(p[0], p[1]);
  });
  // :mountain: sculpting: a stroke from the press to the release (the ground's heights then saved, one step)
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (tool !== "sculpt" || e.button !== 0 || e.altKey || !current?.json.ground) return;
    const p = floorPoint(e, false);
    if (!p) return;
    const r = current.json.ground.relief;
    stroke = { relief: { step: r?.step || 0.25, h: { ...(r?.h || {}) } }, level: groundHeight(current.json.ground, p[0], p[1]) };
    controls.enabled = false;
    renderer.domElement.setPointerCapture(e.pointerId);
    dab(p[0], p[1]);
  });
  renderer.domElement.addEventListener("pointerup", () => {
    if (!stroke) return;
    const relief = stroke.relief;
    stroke = null;
    controls.enabled = true;
    onSculpt?.(relief);
  });

  // ── picking: what a clicked mesh belongs to ──
  const itemGroup = (i) => current?.root.children.find((c) => c.userData.item === i) || null;
  const isScenePart = (o) => typeof o.userData.part === "number" && o.userData.lampOf === undefined;   // (not a placed thing's lamp)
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
    if (s.kind === "stairs") return current.root.children.find((c) => c.userData.stairs === s.i) || null;
    if (s.kind === "slab") return current.root.children.find((c) => c.userData.slab === s.i) || null;
    if (s.kind === "road") return current.root.children.find((c) => c.userData.road === s.i) || null;
    if (ownedKind(s.kind)) return current.root.children.find((c) => c.userData.owned?.kind === s.kind && c.userData.owned.i === s.i) || null;
    if (ARCH_KINDS.includes(s.kind)) return current.root.children.find((c) => c.userData.arch?.kind === s.kind && c.userData.arch.i === s.i) || null;
    if (s.kind === "camera") return (s.look ? marks3.cams[s.i ?? 0]?.look : marks3.cams[s.i ?? 0]?.g) || null;
    if (s.kind === "sun") return marks3.sun || null;
    if (s.kind === "light") return marks3.lights[s.i]?.g || null;
    let found = null;
    if (s.kind === "roof") { current.root.traverse((o) => { if (o.userData.roof === s.i) found = o; }); return found; }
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
    if (mode === "walls") {   // the plan: walls, floors, roofs, stairs only
      const roof = chain.find((o) => o.userData.roof !== undefined);
      if (roof) return { kind: "roof", i: roof.userData.roof };
      const road = chain.find((o) => o.userData.road !== undefined);
      if (road) return { kind: "road", i: road.userData.road };
      const owned = chain.find((o) => ownedKind(o.userData.owned?.kind)?.plan);   // (a plugin's thing, picked in the plan)
      if (owned) return { kind: owned.userData.owned.kind, i: owned.userData.owned.i };
      const arch = chain.find((o) => o.userData.arch);
      if (arch) return { ...arch.userData.arch };
      const stairs = chain.find((o) => o.userData.stairs !== undefined);
      if (stairs) return { kind: "stairs", i: stairs.userData.stairs };
      const wall = chain.find((o) => o.userData.wall !== undefined);
      if (wall) return { kind: "wall", i: wall.userData.wall };
      const slab = chain.find((o) => o.userData.slab !== undefined);
      if (slab) return { kind: "slab", i: slab.userData.slab };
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
  // ── hidden in the view (H): their objects not shown (nor picked: shown() leaves them out) ──
  let hiddenKeys = [], hiddenObjs = [], lockedKeys = [];
  // :lock: locked: a click goes through it, a box leaves it out
  const locked = (s) => !!s && lockedKeys.includes(`${s.kind}:${s.i ?? s.name}`);
  function applyHidden() {
    for (const o of hiddenObjs) o.visible = true;
    hiddenObjs = [];
    if (!current) return;
    for (const k of hiddenKeys) {
      const [kind, id] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
      const o = targetOf(kind === "group" ? { kind, name: id } : { kind, i: Number(id) });
      if (o) { o.visible = false; hiddenObjs.push(o); }
    }
  }

  // ── several picked: the others (group) follow the active one, each from where it was ──
  let more = [], group = [], activeStart = null;
  const extraBoxes = [];
  const partBase = (s, o) => { if (s.kind === "part") bases.set(o, { scale: o.scale.clone(), size: current.json.parts?.[s.i]?.size || [0.3, 0.3, 0.3] }); };
  /** Pick sel (the active one: its gizmo) and others (things) with it. */
  function select(next, others = more) {
    const relink = sel?.kind === "link" || next?.kind === "link";   // (:link: the picked link drawn yellow)
    more = others || [];
    for (const p of proxies.splice(0)) world.remove(p);
    selectOne(next);
    if (relink) drawOverlay();
    for (const b of extraBoxes.splice(0)) { scene.remove(b); b.dispose(); }
    const a = mover.object;
    activeStart = a ? (a.updateMatrixWorld(true), a.matrixWorld.clone()) : null;
    group = [];
    if (!current || !sel) return;
    const objs = more.map((s) => ({ sel: s, o: targetOf(s) || markProxy(s) })).filter((g) => g.o && g.o !== a);
    const all = new Set([a, ...objs.map((g) => g.o)]);
    for (const g of objs) {
      const b = new THREE.BoxHelper(g.o, BLUE);
      b.userData.overlay = true;
      scene.add(b);
      extraBoxes.push(b);
      // (in a group that's picked too: it goes with it already)
      let inside = false;
      for (let x = g.o.parent; x; x = x.parent) if (all.has(x)) inside = true;
      if (inside || !a) continue;
      g.o.updateMatrixWorld(true);
      partBase(g.sel, g.o);
      group.push({ ...g, start: g.o.matrixWorld.clone() });
    }
  }
  // a spot, a place or a walking point picked with others: a stand-in that moves with them (they're numbers in the file)
  const proxies = [];
  function markProxy(s) {
    const d = current?.data, p = s.kind === "spot" ? d?.spots[s.name] : s.kind === "place" && s.k === undefined ? d?.places[s.name] : null;
    const n = s.kind === "node" ? d?.nodes[s.name] : null;
    if (!p && !n) return null;
    const o = new THREE.Object3D();
    o.userData.overlay = true;
    if (n) o.position.set(n[0], n[2] ?? 0, n[1]);   // (at its height)
    else { o.position.set(p.x, p.y || 0, p.z); o.rotation.y = p.turn ?? p.rot ?? 0; }
    world.add(o);
    o.updateMatrixWorld(true);
    proxies.push(o);
    return o;
  }
  /** The object o where the world matrix m puts it (in its parent's numbers). */
  function setWorld(o, m) {
    o.parent.updateMatrixWorld(true);
    o.parent.matrixWorld.clone().invert().multiply(m).decompose(o.position, o.quaternion, o.scale);
    o.updateMatrixWorld(true);
  }
  /** The gizmo moved the active one: the others the same way. */
  function follow() {
    if (!group.length || !activeStart || !mover.object) return;
    const a = mover.object;
    a.updateMatrixWorld(true);
    const delta = a.matrixWorld.clone().multiply(activeStart.clone().invert());
    for (const g of group) setWorld(g.o, delta.clone().multiply(g.start));
  }
  function selectOne(next) {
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
      const [x, z, y, face] = where(st);
      handle.position.set(x, y, z);
      handle.rotation.set(0, face ?? 0, 0);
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
    if (sel.kind === "camera" || sel.kind === "sun" || sel.kind === "light") {
      const p = stagePoint(sel);
      if (!p) return;
      handle.position.set(...p);
      handle.rotation.set(0, 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: true, turn: false });
      return;
    }
    if (sel.kind === "node") {
      const n = current.data.nodes[sel.name];
      if (!n) return;
      handle.position.set(n[0], n[2] ?? 0, n[1]);   // (where it is: :building: on its floor, up a stair)
      handle.rotation.set(0, 0, 0);
      handle.visible = true;
      mover.attach(handle, { move: true, lift: true, turn: false });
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
      handle.position.set(p.x, p.y || 0, p.z);
      handle.rotation.set(0, p.turn ?? p.rot ?? 0, 0);
      handle.visible = true;
      // (a place made of several points: its points are picked one by one)
      if (!(sel.kind === "place" && p.points.length)) mover.attach(handle, { move: true, lift: true, turn: true });
      return;
    }
    drawMarks();
    const o = targetOf(sel);
    if (!o) return;
    if (sel.kind === "wall") {
      const end = sel.end && marks.children.find((m) => m.userData.pick?.end === sel.end);
      const opening = sel.opening !== undefined && marks.children.find((m) => m.userData.opening);
      if (end) mover.attach(end, { move: true, lift: false, turn: false });
      else if (opening) mover.attach(opening, { move: true, lift: false, turn: false });   // (along the wall: it's kept on it)
      else mover.attach(o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (ARCH_KINDS.includes(sel.kind)) {   // (a corner's handle, or the whole of it)
      const h = sel.k !== undefined && marks.children.find((m) => m.userData.pick?.k === sel.k);
      mover.attach(h || o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (ownedKind(sel.kind)?.points) {   // (a plugin's thing: a point's handle, or all of it)
      const h = sel.k !== undefined && marks.children.find((m) => m.userData.pick?.k === sel.k);
      mover.attach(h || o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "road") {   // (a point's handle, or the whole road)
      const h = sel.k !== undefined && marks.children.find((m) => m.userData.pick?.k === sel.k);
      mover.attach(h || o, { move: true, lift: !!h, turn: false });   // (a point: up and down too, a road can climb)
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "room" && sel.k !== undefined) {   // (a corner's handle, a room of any shape)
      const h = marks.children.find((m) => m.userData.pick?.k === sel.k);
      if (h) { mover.attach(h, { move: true, lift: false, turn: false }); box.setFromObject(o); box.visible = true; return; }
    }
    if (sel.kind === "room" && sel.edge) {   // (an edge's handle: it moves, the room stretches when it's let go)
      const h = marks.children.find((m) => m.userData.pick?.edge === sel.edge);
      if (h) { mover.attach(h, { move: true, lift: false, turn: false }); box.setFromObject(o); box.visible = true; return; }
    }
    if (sel.kind === "room" || sel.kind === "slab") {
      mover.attach(o, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "roof") {   // (its shape is in the scene's numbers: the gizmo on a handle in its middle)
      const pts = roofOutline(current.json, current.json.roofs[sel.i]) || [[0, 0]], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
      handle.position.set((Math.min(...xs) + Math.max(...xs)) / 2, yOf(current.json.roofs[sel.i]), (Math.min(...zs) + Math.max(...zs)) / 2);
      handle.rotation.set(0, 0, 0);
      mover.attach(handle, { move: true, lift: false, turn: false });
      box.setFromObject(o); box.visible = true;
      return;
    }
    if (sel.kind === "stairs") {
      mover.attach(o, { move: true, lift: false, turn: true });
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
      partBase(sel, o);
      mover.attach(o, { move: true, lift: true, turn: true, tilt: true, size: part.shape !== "light" && part.shape !== "character" });
    } else mover.attach(o, { move: true, lift: true, turn: true });
    box.setFromObject(o);
    box.visible = true;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible || x.userData.overlay) return false; return true; };
  // :building: the floor being worked on: drawing is on it (the ground plane at its height), and what's above it is cut away,
  // like a plan: you see into it from above. A ray goes through what's cut away.
  const worldY = (y) => (current ? current.root.localToWorld(new THREE.Vector3(0, y, 0)).y : y);
  const notCut = (h) => !h.object.userData.faint;   // (a floor below, faint: seen through, not picked)
  const hitsIn = (o) => ray.intersectObject(o, true).filter(notCut);
  function applyFloor() {
    ground.constant = -worldY(floor.y);
    grid.position.y = worldY(floor.y) - 0.005;
    renderer.clippingPlanes = [];   // (no section: what isn't on the floor is hidden, showFloors)
    showFloors();
  }
  // :building: Only the floor worked on: what's above it hidden, what's below it faint (unless the outliner says how a
  // floor is shown: on, ghosted or off). A wall, a room, a landing, stairs, a roof
  // say their floor; anything else (furniture, its own parts) is on the highest floor at or under it.
  const faints = new Map();   // a material → its faint copy
  const floorIndexAt = (y) => { let k = 0; floor.levels.forEach((l, i) => { if (l.y - 0.1 <= y) k = i; }); return k; };
  const onShownFloor = (y = 0) => floor.levels.length < 2 || floorIndexAt(y) === floor.levels.findIndex((l) => l.id === (floor.level ?? floor.ground));
  function unshowFloors() {
    current?.root.traverse((o) => {
      if (o.userData.faint) { o.material = o.userData.faint; delete o.userData.faint; }
      if (o.userData.floorHid) { o.visible = true; delete o.userData.floorHid; }
    });
  }
  function showFloors() {
    if (!current) return;
    unshowFloors();
    ghost(false); ghost();   // (the walls or paths mode's see-through furniture, again)
    const L = floor.levels;
    if (L.length < 2) return;
    if (followCam) return;   // (through a camera: the scene as the film has it, every floor; the floor view again after)
    const idx = (id) => L.findIndex((l) => l.id === (id ?? floor.ground));
    const here = idx(floor.level);
    const faint = (o) => o.traverse((m) => {
      if (!m.isMesh || m.userData.faint) return;
      m.userData.faint = m.material;
      m.material = [].concat(m.material).map((x) => {
        if (!faints.has(x)) { const f = x.clone(); f.transparent = true; f.opacity = Math.min(x.opacity ?? 1, 0.22); f.depthWrite = false; faints.set(x, f); }
        return faints.get(x);
      });
      if (!Array.isArray(m.userData.faint)) m.material = m.material[0];
    });
    const decide = (o) => {
      if (o === current.catcher || o.userData.blockers) return;   // (what stops lamps' light: never seen, always there)
      // (a light: off with its floor hidden, else its light would come through the floors and walls hidden with it;
      // faint or not, it shines)
      if (o.isLight) {
        const k = o.userData.level !== undefined ? idx(o.userData.level) : floorIndexAt(o.position.y);
        if ((floor.show?.[L[k]?.id] ?? (k > here ? "off" : "on")) === "off" && o.visible) { o.visible = false; o.userData.floorHid = true; }
        return;
      }
      // (stairs: each part as its floor says: the landing at the top is on the floor up there)
      if (o.userData.stairs !== undefined && o.children.some((c) => c.userData.level !== undefined)) {
        for (const c of o.children) { if (c.userData.level === undefined) c.userData.level = o.userData.level; decide(c); }
        return;
      }
      const k = o.userData.level !== undefined ? idx(o.userData.level) : floorIndexAt(o.position.y);
      const own = floor.show?.[L[k]?.id];   // (the outliner's: "on", "ghost", "off", or as usual)
      const how = own ?? (k > here ? "off" : k < here ? "ghost" : "on");
      if (how === "off") { if (o.visible) { o.visible = false; o.userData.floorHid = true; } }
      else if (how === "ghost") faint(o);
    };
    for (const c of current.root.children) if (c.name === "roofs") c.children.forEach(decide); else decide(c);
  }
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
    // a drag from nothing (not the gizmo): a box, picking what's in it (Shift: more, Ctrl: fewer)
    if (e.button === 0 && !e.altKey && current && mode === "things" && !placing && !tool && !meshView.active && !mover.busy() && !modal)
      boxSel = { x: e.clientX, y: e.clientY, how: e.ctrlKey || e.metaKey ? "remove" : e.shiftKey ? "add" : "set", on: false };
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0 || !current) return;
    const onPick = (s) => pick(s, e);
    // a door or a window: on the wall clicked, where along it
    if (tool === "door" || tool === "window" || tool === "arch") {
      const r = rect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = hitsIn(current.root).find((h) => h.object.isMesh && shown(h.object) && ownerOf(h.object)?.kind === "wall");
      if (!hit) return;
      const i = ownerOf(hit.object).i, w = current.json.walls[i], p = current.root.worldToLocal(hit.point.clone());
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      return onOpening?.(i, tool, ((p.x - w.a[0]) * (w.b[0] - w.a[0]) + (p.z - w.a[1]) * (w.b[1] - w.a[1])) / len);
    }
    if (tool === "sculpt") return;   // (its strokes: above)
    if (tool && tool !== "link") { const p = floorPoint(e); if (p) onDraw?.(p); return; }   // (drawing: before the gizmo has a say)
    if (mover.busy()) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!placing && meshView.active && meshView.pick(e)) return;   // (editing a mesh: its points or faces)
    if (!placing) {   // a spot or a place first (they're drawn on top)
      const end = ray.intersectObject(marks, true).find((h) => h.object.userData.pick);
      if (end?.object.userData.pick.kind === "roomPoint") { const { id, k } = end.object.userData.pick; return onPick({ kind: "room", id, k }); }
      if (end?.object.userData.pick.kind === "archPoint") { const { of, i, k } = end.object.userData.pick; return onPick({ kind: of, i, k }); }
      if (end?.object.userData.pick.kind === "ownedPoint") { const { of, i, k } = end.object.userData.pick; return onPick({ kind: of, i, k }); }
      if (end?.object.userData.pick.kind === "roadPoint") { const { i, k } = end.object.userData.pick; return onPick({ kind: "road", i, k }); }
      if (end?.object.userData.pick.kind === "roomEdge") { const { id, edge } = end.object.userData.pick; return onPick({ kind: "room", id, edge }); }
      if (end) { const { i, end: e, opening } = end.object.userData.pick; return onPick(e ? { kind: "wall", i, end: e } : { kind: "wall", i, opening }); }
      const step = ray.intersectObject(route, true).find((h) => h.object.userData.pick);
      if (step) return onPick({ ...step.object.userData.pick });
      const st = stage.visible && ray.intersectObject(stage, true).find((h) => h.object.userData.pick && (mode !== "cameras" || h.object.userData.pick.kind === "camera"));
      if (st) return onPick({ ...st.object.userData.pick });
      if (mode === "cameras") return onPick(null);   // (only the cameras)
      if (mode === "lights") {   // (only the lights: a lamp by its helper)
        const lamp = helpers.visible && ray.intersectObject(helpers, true).find((h) => h.object.userData.pick && !locked(h.object.userData.pick));
        return onPick(lamp ? { ...lamp.object.userData.pick } : null);
      }
      // (a point before a link: the link's line is caught within a few pixels of it, a point's dot on it)
      ray.params.Line.threshold = snapReach() * 0.6;
      const marks2 = ray.intersectObject(overlay, true).filter((h) => h.object.userData.pick && !locked(h.object.userData.pick));
      const mark = marks2.find((h) => h.object.userData.pick.kind !== "link") || (mode === "paths" && marks2.find((h) => h.object.userData.pick.kind === "link" && ownLink(h.object.userData.pick)));
      if (mark) return onPick({ ...mark.object.userData.pick });
      if (mode === "paths") return onPick(null);   // (paths mode: only the network, the spots, the places)
    }
    const hit = hitsIn(current.root).find((h) => (h.object.isMesh || h.object.isSprite) && shown(h.object) && h.object !== current.catcher && (placing || !locked(ownerOf(h.object))));
    if (placing) {
      const p = hit && placing !== "floor" ? hit.point.clone() : ray.ray.intersectPlane(ground, new THREE.Vector3());   // (a walking point: on the floor)
      if (!p) return;
      current.root.worldToLocal(p);
      const r2 = (v) => Math.round(v * 100) / 100;
      onPlace({ x: r2(p.x), y: Math.abs(p.y - floor.y) > 0.05 ? r2(p.y) : floor.y, z: r2(p.z) });   // (:building: on the floor worked on: at its height)
      return;
    }
    if (mode === "walls") {   // (through the furniture: the first wall or floor)
      const hits = hitsIn(current.root).filter((h) => h.object.isMesh && shown(h.object));
      return onPick(hits.map((h) => ownerOf(h.object)).find((o) => o && !locked(o)) || null);
    }
    onPick(hit ? ownerOf(hit.object) : null);
  });
  const pick = (s, e) => onPick(s, e);

  // ── the box ──
  let boxSel = null;
  const boxEl = document.createElement("div");
  Object.assign(boxEl.style, { position: "absolute", display: "none", border: `1.5px dashed ${NAVY}`, background: "rgba(36,69,154,.08)", pointerEvents: "none" });
  el.appendChild(boxEl);
  const rect = () => renderer.domElement.getBoundingClientRect();
  /** The scene's things (placed ones, locals, its own parts), each with where its middle is on the screen. */
  function things() {
    if (!current) return [];
    const list = [], r = rect();
    const add = (s, o) => {
      if (!shown(o) || locked(s)) return;
      const b = new THREE.Box3().setFromObject(o);
      if (b.isEmpty()) return;
      const p = b.getCenter(new THREE.Vector3()).project(camera);
      list.push({ sel: s, x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, front: p.z < 1 });
    };
    current.root.traverse((o) => {
      if (o.parent === current.root && o.userData.item !== undefined) add({ kind: "item", i: o.userData.item }, o);
      else if (o.userData.local !== undefined && !isAsset && !list.some((t) => t.sel.kind === "local" && t.sel.i === o.userData.local)) add({ kind: "local", i: o.userData.local }, o);
      else if (isScenePart(o) && ownerOf(o)?.kind === "part" && !list.some((t) => t.sel.kind === "part" && t.sel.i === o.userData.part)) add({ kind: "part", i: o.userData.part }, o);
    });
    return list;
  }
  addEventListener("pointermove", onBoxMove);
  addEventListener("pointerup", onBoxUp);
  function onBoxMove(e) {
    if (!boxSel) return;
    if (!boxSel.on && Math.hypot(e.clientX - boxSel.x, e.clientY - boxSel.y) < 6) return;
    boxSel.on = true;
    const r = el.getBoundingClientRect();
    Object.assign(boxEl.style, { display: "block", left: `${Math.min(boxSel.x, e.clientX) - r.left}px`, top: `${Math.min(boxSel.y, e.clientY) - r.top}px`,
      width: `${Math.abs(e.clientX - boxSel.x)}px`, height: `${Math.abs(e.clientY - boxSel.y)}px` });
  }
  function onBoxUp(e) {
    const b = boxSel;
    boxSel = null;
    boxEl.style.display = "none";
    if (!b?.on) return;
    const [x0, x1, y0, y1] = [Math.min(b.x, e.clientX), Math.max(b.x, e.clientX), Math.min(b.y, e.clientY), Math.max(b.y, e.clientY)];
    onBox?.(things().filter((t) => t.front && t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1).map((t) => t.sel), b.how);
  }

  // ── the 3D cursor (Blender's): where Shift + A adds things; Shift + right-click puts it on what's under the mouse ──
  const cursor3d = new THREE.Group();
  cursor3d.userData.overlay = true;
  cursor3d.renderOrder = 11;
  const onTop = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
  cursor3d.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 6, 40), onTop(RED)), new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.09, 6, 40), onTop("#FFFFFF")));
  const ticks = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[1.2, 0], [1.9, 0], [-1.2, 0], [-1.9, 0], [0, 1.2], [0, 1.9], [0, -1.2], [0, -1.9]].map(([x, y]) => new THREE.Vector3(x, y, 0))),
    new THREE.LineBasicMaterial({ color: "#3A3226", depthTest: false, transparent: true }));
  cursor3d.add(ticks);
  cursor3d.traverse((o) => { o.renderOrder = 11; });
  scene.add(cursor3d);
  let cursorDown = null;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    controls.mouseButtons.RIGHT = e.shiftKey ? null : THREE.MOUSE.PAN;   // (Shift + right: the cursor, not panning)
    cursorDown = e.button === 2 ? { x: e.clientX, y: e.clientY, shift: e.shiftKey } : null;
  }, { capture: true });
  renderer.domElement.addEventListener("pointerup", (e) => {
    const d = cursorDown;
    cursorDown = null;
    if (e.button !== 2 || !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || !current || modal || performance.now() - modalEnded < 400) return;
    // a right-click (not a pan): the menu, for what was clicked (things mode) or what's picked
    if (!d.shift) {
      const r = rect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = mode === "things" && !meshView.active && hitsIn(current.root).find((h) => (h.object.isMesh || h.object.isSprite) && shown(h.object) && h.object !== current.catcher);
      return onMenu?.({ x: e.clientX, y: e.clientY }, hit ? ownerOf(hit.object) : null);
    }
    const r = rect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = hitsIn(current.root).find((h) => (h.object.isMesh || h.object.isSprite) && shown(h.object) && h.object !== current.catcher);
    const p = hit ? hit.point : ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (p) cursor3d.position.set(...p.toArray().map((v) => Math.round(v * 100) / 100));
  });
  // (always as big on the screen, facing you)
  function drawCursor() {
    cursor3d.quaternion.copy(camera.quaternion);
    const across = camera === ortho ? ortho.top / ortho.zoom : (camera.position.distanceTo(cursor3d.position) * Math.tan(lensHalf())) / (camera.zoom || 1);
    cursor3d.scale.setScalar(across * 0.022);
  }

  // ── :magnet: snapping: { on, to: "increment" | "grid" | "surface" | "corner" } (Shift: free, Ctrl: the other way) ──
  let snapCfg = { on: true, to: "increment" }, dragStart = null;
  const GRID = 0.05;
  const snapping = (shift, ctrl) => snapCfg.on !== !!ctrl && !shift;
  // what's under the mouse, but not what's moving (nor the overlays, nor what's hidden): { point, up, object }, or null
  function surfaceAt(m, moving) {
    if (!current) return null;
    const r = rect();
    ndc.set(((m.x - r.left) / r.width) * 2 - 1, -((m.y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const inMoving = (o) => { for (let x = o; x; x = x.parent) if (moving.has(x)) return true; return false; };
    const hit = hitsIn(current.root).find((h) => h.object.isMesh && shown(h.object) && h.object !== current.catcher && !inMoving(h.object));
    if (hit) return { point: hit.point, up: !hit.face || hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y > 0.5, object: hit.object };
    const p = ray.ray.intersectPlane(ground, new THREE.Vector3());   // (nothing there: the floor)
    return p ? { point: p, up: true, object: null } : null;
  }
  // the corner of what's under the mouse nearest to it on the screen
  function cornerNear(m, hit) {
    const g = hit.object?.geometry?.attributes?.position;
    if (!g || hit.object.isSkinnedMesh) return hit.point.clone();
    let best = null, bd = Infinity;
    const v = new THREE.Vector3();
    for (let k = 0; k < g.count; k++) {
      v.fromBufferAttribute(g, k).applyMatrix4(hit.object.matrixWorld);
      const sp = toScreen(v), dd = (sp.x - m.x) ** 2 + (sp.y - m.y) ** 2;
      if (dd < bd) { bd = dd; best = v.clone(); }
    }
    return best || hit.point.clone();
  }
  /**
   * The move d (world, from the active one's start A) snapped onto the grid, a surface or a corner: axis = only along
   * that one; lift: may it go up and down; o: the active one (on a surface it's set down on its bottom); moving: it and
   * what goes with it (not snapped to).
   */
  // :building: a spot, a place or a walking point stays on its floor: snapped onto what's under the mouse, it takes that
  // height only if it's on the same floor (a table, a bed there), else it keeps its own (another floor's wall, the
  // ground past the building: not where it goes)
  const MARK_KINDS = new Set(["spot", "place", "node"]);
  const notStoodOn = (o) => { for (let x = o; x; x = x.parent) if (["wall", "roof"].some((k) => x.userData[k] !== undefined) || (x.userData.owned && ownedKind(x.userData.owned.kind)?.standOn === false)) return true; return false; };
  function keepOnFloor(d, A) {
    if (!sel || !MARK_KINDS.has(sel.kind) || floor.levels.length < 2) return d;
    const k = floorIndexAt(A.y), lo = floor.levels[k].y, hi = floor.levels[k + 1]?.y ?? Infinity, y = A.y + d.y;
    if (y < lo - 0.05 || y > hi - 0.2) d.y = 0;
    else if (Math.abs(y - lo) < 0.05) d.y = lo - A.y;   // (a hair off the floor, its slab: on the floor)
    return d;
  }
  function snapMove(d, A, opts) { return keepOnFloor(snapOnto(d, A, opts), A); }
  // :footprints: stairs, moved: their top step's edge onto the edge of the floor they go up to (within 35 cm, the floor
  // straight on past it), so the two meet; Alt held: not
  const STAIRS_MAGNET = 0.35;
  function stairsToFloor(d, A, o) {
    if (sel?.kind !== "stairs" || !current || mouse.alt) return d;
    const json = current.json, st = json.stairs?.[sel.i];
    if (!st || !Array.isArray(st.at)) return d;
    const P = current.root.worldToLocal(A.clone().add(d)), t = o ? o.rotation.y : st.turn || 0, c = Math.cos(t), sn = Math.sin(t);
    const E = stairsLayout(json, { ...st, at: [P.x, P.z], turn: t, landing: false }).topEdge;
    if (!E) return d;
    const rot = ([x, z]) => [x * c + z * sn, -x * sn + z * c], e = rot(E.at), at = [P.x + e[0], P.z + e[1]], dir = rot(E.dir);
    const top = levelY(json, st.level) + stairsRise(json, st), lvl = levelsOf(json).find((l) => Math.abs((l.y ?? 0) - top) < 0.05);
    if (!lvl && top > 0.05) return d;
    const outlines = floorOutlines(json, lvl?.id ?? null);
    let best = null;
    for (const pts of outlines) for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[(k + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.3) continue;
      const u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-u[1], u[0]], dn = dir[0] * n[0] + dir[1] * n[1];
      if (Math.abs(dn) < 0.985) continue;   // (the floor's edge across the way up: within 10°)
      const shift = -((at[0] - p[0]) * n[0] + (at[1] - p[1]) * n[1]) / dn;
      if (Math.abs(shift) > STAIRS_MAGNET || (best && Math.abs(shift) >= Math.abs(best))) continue;
      const m = [at[0] + dir[0] * shift, at[1] + dir[1] * shift], along = (m[0] - p[0]) * u[0] + (m[1] - p[1]) * u[1];
      if (along < -E.half * 0.5 || along > len + E.half * 0.5) continue;   // (beside the edge, not past its end)
      if (!insidePolygon(pts, m[0] + dir[0] * 0.1, m[1] + dir[1] * 0.1)) continue;   // (the floor on past it)
      best = shift;
    }
    if (best === null) return d;
    const W = current.root.localToWorld(new THREE.Vector3(P.x + dir[0] * best, P.y, P.z + dir[1] * best));
    d.x = W.x - A.x; d.z = W.z - A.z;
    return d;
  }
  function snapOnto(d, A, { axis, lift, move = true, o, moving, m = mouse }) {
    const to = snapCfg.to;
    if (to === "grid") {
      const t = A.clone().add(d);
      for (const k of ["x", "y", "z"]) if (axis ? axis === k : k !== "y" ? move : lift && Math.abs(d.y) > 1e-6) d[k] = Math.round(t[k] / GRID) * GRID - A[k];
      return d;
    }
    const hit = surfaceAt(m, moving);
    if (!hit) return d;
    const p = to === "corner" && hit.object ? cornerNear(m, hit) : hit.point.clone();
    // (set down on a surface facing up: its bottom on it, not its middle)
    if (to === "surface" && hit.up && o && !o.userData.overlay) {
      const b = new THREE.Box3().setFromObject(o);
      if (!b.isEmpty()) p.y += o.getWorldPosition(new THREE.Vector3()).y - b.min.y;
    }
    const t = p.sub(A);
    if (axis) { const v = t[axis]; d.set(0, 0, 0); d[axis] = v; return d; }
    d.copy(t);
    if (!lift) d.y = 0;
    // (a spot, a place, a walking point: only onto what's stood on, facing up, and not a wall's, a fence's or a roof's top
    // (seen cut or not): there, its height as it was)
    if (sel && MARK_KINDS.has(sel.kind) && ((to === "surface" && !hit.up) || notStoodOn(hit.object))) d.y = 0;
    if (!move) { d.x = 0; d.z = 0; }
    return d;
  }
  // the gizmo's arrows: onto the grid, a surface, a corner (by steps: the gizmo does that itself)
  function snapDrag(o) {
    if (dragStart && sel?.kind === "stairs" && mover.mode === "translate" && (snapCfg.to === "increment" || !snapping(mouse.shift, mouse.ctrl))) {
      const d = stairsToFloor(o.getWorldPosition(new THREE.Vector3()).sub(dragStart), dragStart, o);
      o.position.copy(o.parent.worldToLocal(dragStart.clone().add(d)));
      o.updateMatrixWorld(true);
      return;
    }
    if (!dragStart || snapCfg.to === "increment" || mover.mode !== "translate" || !snapping(mouse.shift, mouse.ctrl)) return;
    const ax = mover.axis, axis = ax && ax.length === 1 ? ax.toLowerCase() : null, can = mover.allow;
    const moving = new Set([o, ...group.map((g) => g.o)]);
    const d = stairsToFloor(snapMove(o.getWorldPosition(new THREE.Vector3()).sub(dragStart), dragStart, { axis, lift: can.lift && (!ax || ax.includes("Y")), move: can.move, o, moving }), dragStart, o);
    o.position.copy(o.parent.worldToLocal(dragStart.clone().add(d)));
    o.updateMatrixWorld(true);
  }

  // ── G / R / S, like Blender: what's picked moves, turns or sizes with the mouse; X Y Z: along that axis (again: not),
  // a number: exactly that (m, degrees, times); click or Enter: done; right-click or Esc: back where it was ──
  const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const OPS = { g: "Move", r: "Turn", s: "Size" };
  let modal = null, swallowUp = false, modalEnded = 0;
  const mouse = { x: 0, y: 0, shift: false, ctrl: false, alt: false };
  const toScreen = (v) => { const p = v.clone().project(camera), r = rect(); return new THREE.Vector2(r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height); };
  const angleAt = (m, P) => { const p = toScreen(P); return Math.atan2(-(m.y - p.y), m.x - p.x); };
  /** The axes it may go along: move x z (lift: y), turn y (tilt: x z), size all. */
  const axesFor = (op, can) => ["x", "y", "z"].filter((k) => (op === "g" ? (k === "y" ? can.lift : can.move) : op === "r" ? (k === "y" ? can.turn : can.tilt) : true));
  // free: on the floor (level with it), or, looking from the side, across the view
  function planeHit(m, P) {
    const r = rect(), dir = camera.getWorldDirection(new THREE.Vector3());
    ndc.set(((m.x - r.left) / r.width) * 2 - 1, -((m.y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const plane = Math.abs(dir.y) > 0.3 ? new THREE.Plane().setFromNormalAndCoplanarPoint(AXES.y, P) : new THREE.Plane().setFromNormalAndCoplanarPoint(dir.negate(), P);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  function startModal(op) {
    const a = mover.object, can = mover.allow;
    if (!a || !sel || modal) return false;
    if (meshView.active) {   // (a mesh's points: the gizmo moves, turns or stretches them)
      if (op !== "s" || can.size) mover.setMode({ g: "translate", r: "rotate", s: "scale" }[op]);
      return true;
    }
    if (!axesFor(op, can).length || (op === "s" && !can.size)) return false;
    const list = [[sel, a], ...group.map((g) => [g.sel, g.o])];
    const starts = list.map(([, o]) => { o.updateMatrixWorld(true); return { m: o.matrixWorld.clone(), scale: o.scale.clone() }; });
    const pivot = list.reduce((p, [, o]) => p.add(o.getWorldPosition(new THREE.Vector3())), new THREE.Vector3()).divideScalar(list.length);
    mover.detach();
    controls.enabled = false;
    modal = { op, axis: op === "g" && !can.move ? "y" : null, typed: "", list, starts, pivot, can, from: { ...mouse }, turned: 0, last: angleAt(mouse, pivot),
      free: mouse.shift, flip: mouse.ctrl, A: a.getWorldPosition(new THREE.Vector3()), active: a, moving: new Set(list.map(([, o]) => o)) };
    updateModal();
    return true;
  }
  const snapTo = (v, step) => Math.round(v / step) * step;
  function updateModal() {
    const M = modal, P = M.pivot, n = parseFloat(M.typed), typed = M.typed !== "" && Number.isFinite(n), snapOn = snapping(M.free, M.flip);
    let D = null, text;
    if (M.op === "g") {
      const d = new THREE.Vector3();
      if (typed) d.copy(AXES[M.axis || "x"]).multiplyScalar(n);
      else if (M.axis) {
        const a = toScreen(P), s = toScreen(P.clone().add(AXES[M.axis])).sub(a);
        if (s.lengthSq() > 1e-6) d.copy(AXES[M.axis]).multiplyScalar(((mouse.x - M.from.x) * s.x + (mouse.y - M.from.y) * s.y) / s.lengthSq());
      } else {
        const a = planeHit(M.from, P), b = planeHit(mouse, P);
        if (a && b) d.subVectors(b, a);
      }
      if (!M.can.lift) d.y = 0;
      if (!M.can.move) { d.x = 0; d.z = 0; }
      if (snapOn && !typed && snapCfg.to === "increment") d.set(snapTo(d.x, GRID), snapTo(d.y, GRID), snapTo(d.z, GRID));
      else if (snapOn && !typed) snapMove(d, M.A, { axis: M.axis, lift: M.can.lift, move: M.can.move, o: M.active, moving: M.moving });
      if (!typed && !M.axis) stairsToFloor(d, M.A, M.active);
      D = new THREE.Matrix4().makeTranslation(d.x, d.y, d.z);
      text = M.axis ? `${M.axis.toUpperCase()} ${d.getComponent("xyz".indexOf(M.axis)).toFixed(2)} m` : ["x", "y", "z"].filter((k) => Math.abs(d[k]) > 1e-4).map((k) => `${k} ${d[k].toFixed(2)}`).join(" · ") || "0 m";
    } else if (M.op === "r") {
      const ax = M.axis || "y", now = angleAt(mouse, P);
      let da = now - M.last;
      da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
      M.turned += da; M.last = now;
      // (seen from where the axis points: the way the mouse goes round)
      const sign = AXES[ax].dot(camera.getWorldDirection(new THREE.Vector3())) > 0 ? -1 : 1;
      let ang = typed ? THREE.MathUtils.degToRad(n) : M.turned * sign;
      if (snapOn && !typed) ang = snapTo(ang, THREE.MathUtils.degToRad(15));
      D = new THREE.Matrix4().makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeRotationAxis(AXES[ax], ang)).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z));
      text = `${ax.toUpperCase()} ${Math.round(THREE.MathUtils.radToDeg(ang) * 10) / 10}°`;
    } else {
      const p = toScreen(P), r0 = Math.max(Math.hypot(M.from.x - p.x, M.from.y - p.y), 8);
      let f = typed ? n : Math.hypot(mouse.x - p.x, mouse.y - p.y) / r0;
      if (snapOn && !typed) f = snapTo(f, 0.1);
      f = Math.max(f, 0.01);
      if (!M.axis) D = new THREE.Matrix4().makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeScale(f, f, f)).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z));
      else {   // (along one axis: each its own way along it, spread out from the middle along it)
        const k = "xyz".indexOf(M.axis);
        M.list.forEach(([, o], i) => {
          setWorld(o, M.starts[i].m);
          const w = o.getWorldPosition(new THREE.Vector3());
          w.setComponent(k, P.getComponent(k) + (w.getComponent(k) - P.getComponent(k)) * f);
          o.position.copy(o.parent.worldToLocal(w));
          o.scale.copy(M.starts[i].scale).setComponent(k, M.starts[i].scale.getComponent(k) * f);
        });
      }
      text = `${M.axis ? `${M.axis.toUpperCase()} ` : ""}× ${f.toFixed(2)}`;
    }
    if (D) M.list.forEach(([, o], i) => setWorld(o, D.clone().multiply(M.starts[i].m)));
    box.update();
    for (const b of extraBoxes) b.update();
    onModal?.({ op: OPS[M.op], axis: M.axis, typed: M.typed, text, axes: axesFor(M.op, M.can), snap: snapOn && !typed ? (M.op === "g" ? snapCfg.to : "increment") : null });
  }
  function endModal(keep) {
    const M = modal;
    modal = null;
    modalEnded = performance.now();
    controls.enabled = !followCam;
    onModal?.(null);
    if (keep) commitAll(M.list);
    else M.list.forEach(([, o], i) => { setWorld(o, M.starts[i].m); o.scale.copy(M.starts[i].scale); });
    select(sel);   // (the gizmo back; saved: the scene's built again anyway)
  }
  function modalKey(e) {
    if (!modal || /^F\d+$/.test(e.key)) return;
    const k = e.key.toLowerCase();
    e.preventDefault(); e.stopImmediatePropagation();
    if (k === "escape") return endModal(false);
    if (k === "enter") return endModal(true);
    if (k === "shift") { modal.free = true; return updateModal(); }
    if (k === "control" || k === "meta") { modal.flip = true; return updateModal(); }
    if (["g", "r", "s"].includes(k) && !e.ctrlKey && !e.metaKey) { if (k !== modal.op) { endModal(false); startModal(k); } return; }
    if (["x", "y", "z"].includes(k)) { if (axesFor(modal.op, modal.can).includes(k)) modal.axis = modal.axis === k ? null : k; return updateModal(); }
    if (/^[0-9.]$/.test(e.key)) modal.typed += e.key;
    else if (e.key === "-") modal.typed = modal.typed.startsWith("-") ? modal.typed.slice(1) : `-${modal.typed}`;
    else if (k === "backspace") modal.typed = modal.typed.slice(0, -1);
    else return;
    updateModal();
  }
  const modalKeyUp = (e) => {
    if (modal && e.key === "Shift") { modal.free = false; updateModal(); }
    if (modal && (e.key === "Control" || e.key === "Meta")) { modal.flip = false; updateModal(); }
  };
  function trackMouse(e) {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.shift = e.shiftKey; mouse.ctrl = e.ctrlKey || e.metaKey; mouse.alt = e.altKey;
    if (modal) { modal.free = mouse.shift; modal.flip = mouse.ctrl; updateModal(); }
  }
  // (while it goes on, clicks are its: left done, right back; not a pick, not the camera)
  function modalDown(e) {
    if (!modal) return;
    e.preventDefault(); e.stopImmediatePropagation();
    swallowUp = true;
    endModal(e.button !== 2);
  }
  const modalUp = (e) => { if (swallowUp) { swallowUp = false; e.stopImmediatePropagation(); } };
  const noMenu = (e) => { if (modal || performance.now() - modalEnded < 400) e.preventDefault(); };
  addEventListener("keydown", modalKey, { capture: true });
  addEventListener("keyup", modalKeyUp, { capture: true });
  addEventListener("pointermove", trackMouse, { capture: true });
  addEventListener("pointerdown", modalDown, { capture: true });
  addEventListener("pointerup", modalUp, { capture: true });
  addEventListener("contextmenu", noMenu, { capture: true });

  // the timeline's camera, at time t (the world's numbers are the scene's: its root is at 0)
  // (followCam: declared up top, with mode)
  function lookThrough(at) {
    const j = current?.json;
    if (!j || isAsset) return;
    const named = typeof followCam === "string" && camerasOf(j).find((c) => c.name === followCam);
    const cam = named ? cameraPose(j, named, at) : cameraAt(j, at);
    if (!cam) return;
    setOrtho(false);
    axisView = null;
    // (on another screen than the view: the screen is as big as fits in the middle of it. A wider one than the view is
    // less tall than it, so the lens opens up by as much; the shift is a part of the screen, not of the view)
    const a = camAspect ?? persp.aspect, tall = Math.min(1, persp.aspect / a), wide = Math.min(1, a / persp.aspect);
    applyCamera(persp, { ...cam, zoom: (cam.zoom ?? 1) * tall, shiftX: (cam.shiftX ?? 0) * wide, shiftY: (cam.shiftY ?? 0) * tall }, { t: at, renderer, target: controls.target });   // (its zoom, roll, shift, exposure, shake…: engine/scene/lighting.js)
  }

  // the filters seen in the Look view: the camera looked through (or the one live), else the main one, as at the view's time
  function filtersNow() {
    const j = current?.json;
    if (!j) return [];
    const name = typeof followCam === "string" ? followCam : (followCam && cameraAt(j, t)?.name) || mainCamera(j)?.name;
    const cam = camerasOf(j).find((c) => c.name === name);
    return cam?.filters ? filtersAt(j, cam, t) : [];
  }
  const thingAt = (name) => current?.find(name)?.getWorldPosition(new THREE.Vector3()) ?? null;   // (for a filter that follows a thing)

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
      current.faceCamera(dir, dt, controls.target);
      if (playing && !mover.busy()) { t += dt; current.tick(t, dt, {}); if (followCam) lookThrough(t); }
    }
    if (box.visible) box.update();
    for (const b of extraBoxes) b.update();
    drawCursor();
    updateStage();
    updateHelpers();
    env.update(camera, { t, dt, night: isAsset ? 0 : lit.night, sun: lighting.sun });
    post.render(camera, show.look && !isAsset ? filtersNow() : [], { where: thingAt });
    placeLabels();
    drawNav();
  });
  const resize = () => {
    fitAspect();
    renderer.setSize(el.clientWidth || 1, el.clientHeight || 1, false);
    if (followCam) lookThrough(t);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();
  // what's picked, all of it (for . and F)
  const pickedObjects = () => [targetOf(sel) || (handle.visible ? handle : null), ...more.map(targetOf)].filter(Boolean);

  return {
    /** :cloud-sun: the scene's look, drawn (engine/scene/environment.js) */
    env, scene,
    /** The view's renderer (WebGPU or WebGL: what it can draw) and its filters (engine/core/post.js). */
    renderer, post,
    show: showScene,
    /** An edit (the scene's file as it is now) done in place when it can be → true; false: show() it. */
    edit: editScene,
    /** Pick sel (the active one) and others with it (things). */
    select,
    frame: () => frame(meshView.focus() || (pickedObjects().length ? pickedObjects() : current?.root)),
    /** All of it (Home). */
    frameAll: () => frame(current?.root),
    /** The scene and all its cameras in view (they often stand far outside it). */
    frameCameras: () => {
      if (!current) return;
      updateStage();   // (a change of mode: drawn again…)
      updateStage();   // (…and only now where they stand)
      // (not the soft shadow under an interior, far bigger than it)
      frame([...current.root.children.filter((c) => c !== current.catcher), ...marks3.cams.flatMap((m) => [m.g, m.look])]);
    },
    /** Look along an axis: "front" | "back" | "right" | "left" | "top" | "bottom" (flat, till you turn away). */
    view: setView,
    /** Flat :arrow-left-right: in perspective (the numpad's 5). */
    toggleOrtho() { autoOrtho = false; setOrtho(camera !== ortho); },
    /** Turn round by steps (the numpad's 4 6 8 2): degrees round the up axis, up / down. */
    orbit: (round, up) => orbitBy(THREE.MathUtils.degToRad(round), THREE.MathUtils.degToRad(up)),
    /** G / R / S: "g" | "r" | "s" → did it start? */
    transform: startModal,
    /** Every thing in the scene that can be picked (A). */
    everything: () => things().map((t) => t.sel),
    /** Hidden in the view: ["item:3", "group:legs"…]. */
    setHidden(keys) { hiddenKeys = [...keys]; applyHidden(); drawOverlay(); select(sel); },
    /** :lock: Not picked in the view: ["item:3", "spot:sofa0"…]. */
    setLocked(keys) { lockedKeys = [...keys]; },
    /** The 3D cursor, in the scene's numbers: { x, y, z }. */
    get cursor() {
      const p = current ? current.root.worldToLocal(cursor3d.position.clone()) : cursor3d.position.clone();
      return { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100 };
    },
    /** The cursor back in the middle (and everything in view), or on the middle of what's picked. */
    cursorHome() { cursor3d.position.set(0, 0, 0); frame(current?.root); },
    cursorToPicked() {
      const objs = pickedObjects();
      if (!objs.length) return;
      const b = new THREE.Box3();
      for (const o of objs) b.expandByObject(o);
      if (!b.isEmpty()) cursor3d.position.set(...b.getCenter(new THREE.Vector3()).setY(b.min.y).toArray().map((v) => Math.round(v * 100) / 100));
    },
    /** :pencil: Editing a mesh part's shape: { part, emode, sel, sym, xray } (or null: not). */
    setMeshEdit(cfg) {
      const same = meshView.active && meshCfg?.part === cfg?.part;
      meshCfg = cfg;
      if (same) meshView.set(cfg); else select(sel);
    },
    /** A mesh being edited shown with this shape, not saved yet (its outline while it's drawn). */
    liveMesh: (md) => meshView.live(md),
    setShow(s) {
      show = { ...show, ...s };
      const lookOn = !!show.look && !isAsset;
      env.show({ sky: lookOn, fog: lookOn, night: lookOn });
      if (!env.drawsBackground) applyLit();
      grid.visible = show.grid; current?.showRoofs?.(show.roofs !== false); applyLayers(); drawOverlay(); drawLabels(); },
    /** :compass: A walk to show: its points ([x, z, y]), ok (found: orange; else nothing), or null: none. */
    setWalk(points, bad = []) { drawWalk(points, bad); },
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
    /** Through the camera that's live (true: the main one, or the cuts'), one by its name, or the free one (false). */
    setFollowCamera(on) {
      const was = !!followCam;
      followCam = on; controls.enabled = !on;
      if (was !== !!on) showFloors();   // (every floor through a camera; the floor view without)
      if (on) return lookThrough(t);
      releaseCamera(persp, { renderer });   // (the view's own again: straight, no zoom or shift, its exposure)
    },
    /** The screen the cameras are seen on: its width / height (null: the view's own). */
    setCamAspect(a) { camAspect = a; if (followCam) lookThrough(t); },
    /** Camera i (an index or a name; none: the live one) now, at the playhead as keyed: { name, at, look, fov }, or null. */
    cameraNow,
    /** Is the named thing a light (its keys: where it is and its power)? */
    isLight: (target) => !!current?.find(target)?.isLight,
    /** The camera now, as a timeline key's value: { at, look }. */
    cameraPose: () => ({ at: controls.target.clone().addScaledVector(eyeDir(), eyeDist()).toArray().map(r3), look: controls.target.toArray().map(r3) }),
    /** The view's camera put back where cameraPose() had it ({ at, look }): a tab in front again. */
    setCameraPose({ at, look }) {
      const target = new THREE.Vector3(...look), off = new THREE.Vector3(...at).sub(target), dist = off.length();
      if (dist > 1e-6) placeEye(target, off.normalize(), dist);
    },
    /** A named thing's setting now (a timeline key's value): x, y, z, turnX…, scale, show. */
    readProp(target, prop) {
      if (target === "look") return lookValue(env.look, prop) ?? 0;   // (:cloud-sun: the look as it is now, keys and all)
      if (FILTER_PROPS[prop]) {   // (a camera's filter's number, keys and all)
        const cam = current?.json && camerasOf(current.json).find((c) => c.name === target), P = FILTER_PROPS[prop];
        return (cam && filtersAt(current.json, cam, t).find((f) => f.kind === P.kind)?.[P.key]) ?? P.value;
      }
      const o = current?.find(target), P = TIMELINE_PROPS[prop];
      if (!o || !P) return 0;
      if (prop === "scale") return r3(o.scale.x / (restOf(o).scale.x || 1));   // (times its own size)
      if (prop === "power") return r3(o.intensity ?? 0);
      if (prop === "show") return o.visible ? 1 : 0;
      // (only turned round: read as that, so past 90° it's 120°, not tipped over twice and turned 60°)
      const e = new THREE.Euler().setFromQuaternion(o.quaternion, "YXZ"), plain = P.deg && Math.abs(e.x) < 1e-4 && Math.abs(e.z) < 1e-4;
      const v = plain ? e[P.path[1]] : o[P.path[0]][P.path[1]];
      return P.deg ? Math.round(v * D * 10) / 10 : r3(v);
    },
    /** The scene's time (:play:, or where it was sought). */
    get time() { return t; },
    setGizmo: (m) => mover.setMode(m),
    /** :magnet: Snapping: { on, to: "increment" | "grid" | "surface" | "corner" }. */
    setSnap(cfg) { snapCfg = { ...snapCfg, ...cfg }; mover.setSnap(snapCfg.on, { move: snapCfg.to === "increment" }); },
    /** "things" (what's in the scene), "walls" (its plan), "paths", "lights" or "cameras". */
    setMode(m) {
      // walls mode: from the top, flat (like a plan); leaving it, the view you had
      if (m === "walls" && mode !== "walls") { planView = { ortho: camera === ortho, target: controls.target.clone(), dir: eyeDir(), dist: eyeDist(), axisView, autoOrtho }; setView("top"); }
      else if (m !== "walls" && mode === "walls" && planView) {
        setOrtho(planView.ortho);
        placeEye(planView.target, planView.dir, planView.dist);
        ({ axisView, autoOrtho } = planView);
        planView = null;
      }
      mode = m; showFloors(); drawOverlay(); drawLabels(); drawHelpers(); select(sel);
    },
    /** :magnet: Drawing the plan: { grid (m), angle (degrees) }. */
    setPlanSnap(s) { Object.assign(planSnap, s); },
    /** :brick-wall: The walls: "up" (all full height), "cutaway" (each as it says) or "down" (all cut). */
    setWalls(m) { wallsShown = m; current?.showWalls?.(m); },
    /** :building: The floor being worked on: { y: its height, cut: where what's above it is cut away (null: nothing is) }. */
    setFloor({ y = 0, cut = null, level = null, ground = null, levels = [], show = {} } = {}) {
      Object.assign(floor, { y, cut, level, ground, levels, show: { ...show } });
      applyFloor();
      drawLabels();
      drawOverlay();   // (the walking network, the spots: this floor's)
    },
    /** :mountain: The ground brush: { kind: "raise" | "lower" | "smooth" | "flatten", radius (m), strength (0 … 1) }. */
    setBrush(b) { brush = { ...brush, ...b }; brushRing.scale.setScalar(brush.radius); },
    /** :lightbulb: The lights, previewed (not saved): { night: 0 … 1, off: ["sun", "sky", "light:2", "item:3", "part:5"] }. */
    setLit(l) { lit = { night: l.night || 0, off: [...(l.off || [])] }; applyLit(); },
    /** A material's preview under another HDRI's light (one of the engine's: HDRIS). */
    setPreviewLight(id) {
      previewLight = id;
      if (current?.json?.look?.environment) { current.json.look.environment.hdri = id; env.set(current.json); }
    },
    /** The bounce light (lights of type "probe") baked again: the room as it is now. */
    bakeProbes() { env.bake(); },
    /** How many probes are still to bake (0: done). */
    get baking() { return env.baking; },
    /** Drawing: tool null | "wall" | "room", draft = the first point ([x, z]) or null. */
    setTool(t, d) { if (!t) showSnap(null); tool = t; draft = d; drawing.visible = !!t; brushRing.visible = t === "sculpt"; cursor.visible = t !== "sculpt"; brushRing.scale.setScalar(brush.radius); renderer.domElement.style.cursor = t ? "crosshair" : placing ? "crosshair" : ""; if (!d) drawPreview(cursor.position ? [cursor.position.x, cursor.position.z] : [0, 0]); },
    get three() { return { renderer, scene, camera, controls, current }; },
    dispose() {
      removeEventListener("pointermove", onBoxMove); removeEventListener("pointerup", onBoxUp);
      removeEventListener("keydown", modalKey, { capture: true }); removeEventListener("keyup", modalKeyUp, { capture: true });
      removeEventListener("pointermove", trackMouse, { capture: true }); removeEventListener("pointerdown", modalDown, { capture: true });
      removeEventListener("pointerup", modalUp, { capture: true }); removeEventListener("contextmenu", noMenu, { capture: true });
      renderer.setAnimationLoop(null); ro.disconnect(); themeWatch.disconnect(); mover.dispose(); controls.dispose(); current?.dispose(); env.dispose(); post.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
