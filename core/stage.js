// A small engine for the extra dioramas in the Home carousel (laundry room, stops): renderer,
// orthographic camera at the same angle as the apartment, a gentle orbit, taps and a frame loop.
// Tap targets: set userData.tap = () => … on any object (or a parent of it).
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { disposeTree } from "./kit.js";
import { withEmoji } from "./emoji.js";
import { createRenderer } from "./renderer.js";
import { createEnvironment } from "../scene/environment.js";
import { createPost } from "./post.js";

const POLAR = 0.96; // same view angle as the apartment

export function createStage(container, { fit = [9, 12], target = [0, 0.6, 0], azRange = 0.75, quality = "auto" } = {}) {
  const renderer = createRenderer({ alpha: true, exposure: 1.05, quality });   // (core/renderer.js: WebGPU, or WebGL)
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const AZ = Math.PI / 4, DIST = 40;
  camera.position.set(Math.sin(POLAR) * Math.sin(AZ) * DIST + target[0], Math.cos(POLAR) * DIST + target[1], Math.sin(POLAR) * Math.cos(AZ) * DIST + target[2]);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = POLAR - 0.25;
  controls.maxPolarAngle = POLAR + 0.12;
  controls.minAzimuthAngle = AZ - azRange; // the dioramas are only built to be seen from the front
  controls.maxAzimuthAngle = AZ + azRange;
  controls.minZoom = 0.75;
  controls.maxZoom = 3;
  controls.rotateSpeed = 0.7;
  controls.update();
  controls.saveState();

  const hemi = new THREE.HemisphereLight("#FFFFFF", "#D9CBB8", 1.5);
  const sun = new THREE.DirectionalLight("#FFF1DC", 2.4);
  sun.position.set(-8, 18, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(renderer.quality.shadowSize);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    const aspect = w / h, viewH = Math.max(fit[0], fit[1] / aspect);
    Object.assign(camera, { left: (-viewH * aspect) / 2, right: (viewH * aspect) / 2, top: viewH / 2, bottom: -viewH / 2 });
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // taps (not drags)
  const ray = new THREE.Raycaster();
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), viewOf());
    for (const hit of ray.intersectObjects(scene.children, true)) {
      if (!hit.object.visible) continue;
      for (let o = hit.object; o; o = o.parent) if (o.userData.tap) { o.userData.tap(hit); return; }
    }
  });

  const frames = [];
  // a scene's look (scene/look.js: its sky, HDRI, fog, night), made the first time one is set
  let env = null, night = 0;
  let post = null, filtersOf = null, where = null;   // (setFilters)
  let viewOf = () => camera;   // the camera it's seen through (setView: another one, now and then)
  let keyTime = null;           // () → the timeline's seconds for the look's keys (setKeyTime: a page's playhead), else its own clock
  const timer = new THREE.Timer();
  let visible = true, paused = false;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
  io.observe(container);
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
    if (paused || !visible || document.hidden) return;
    controls.update();
    for (const fn of frames) fn(t, dt);
    env?.update(viewOf(), { t, dt, night, sun, keyT: keyTime?.() ?? null });
    if (filtersOf) (post ??= createPost(renderer, scene)).render(viewOf(), filtersOf(), { where });   // (a camera's filters: core/post.js)
    else renderer.render(scene, viewOf());
  });

  return {
    scene, camera, renderer, controls, sun, hemi,
    onFrame(fn) { frames.push(fn); },
    /** fn() → the camera to draw through, every frame (default: the stage's own) */
    setView(fn) { viewOf = fn || (() => camera); },
    setPaused(p) { paused = p; },
    /** fn() → the timeline's seconds the look's keys are at (world.timeline's), every frame (null: the stage's clock) */
    setKeyTime(fn) { keyTime = fn || null; },
    /** fn() → the filters to draw through, every frame (scene/filters.js's, whole; null: none); at(name) → where a thing is (a Vector3). */
    setFilters(fn, at = null) { filtersOf = fn; where = at; },
    /** A scene file's look (its sky, HDRI, fog, night's things; null: none) → a promise, when it's in. area: where fireflies fly. */
    setLook(json, area = null) {
      if (!json?.look && !json?.lights?.some((l) => l.type === "probe") && !env) return Promise.resolve();   // (a probe: baked by the look)
      env ??= createEnvironment(scene, { renderer });
      if (area) env.setArea(area);
      return env.set(json);
    },
    /** The look drawn (scene/environment.js), or null: no scene with a look yet. */
    get environment() { return env; },
    /** How dark it is for the look: 0 (day) … 1 (night: stars, a moon, fireflies). */
    setNight(n) { night = n; },
    reset() { controls.reset(); },
    /** stop drawing, free the GPU and remove the canvas */
    dispose() {
      renderer.setAnimationLoop(null);
      env?.dispose();
      post?.dispose();
      ro.disconnect(); io.disconnect(); controls.dispose();
      disposeTree(scene);   // (not the shared geometries: other stages still draw them)
      renderer.dispose(); renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** A canvas-backed sprite you redraw with draw(ctx, w, h). Returns { sprite, redraw }. */
export function canvasSprite(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const redraw = (...args) => {
    const x = c.getContext("2d");
    x.clearRect(0, 0, w, h);
    draw(x, w, h, ...args);
    tex.needsUpdate = true;
  };
  redraw();
  return { sprite, redraw };
}

// (emojis: the bundled Noto Color Emoji, core/emoji.js; the computer's own only if it can't be had)
export const EMOJI_FONT = "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif";
export const UI_FONT = withEmoji("'Plus Jakarta Sans', system-ui");
