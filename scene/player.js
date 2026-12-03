// A scene, played: a scene file on a stage of its own (a camera like the editor's, the sun, a soft shadow), with the
// cast in it (following their timeline track, else their steps), the locals, what moves on its own, its timeline (its
// camera too, if it has one), from the start or from any moment. Nothing to edit: what an exported page shows, and
// what the editor takes pictures and videos with.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene } from "./build.js";
import { createRenderer, atMost, NO_3D_MESSAGE } from "../core/renderer.js";
import { lookOf } from "./look.js";
import { resolveScene, splitStays, walkRoute } from "./data.js";
import { toData } from "./kit.js";
import { trackFor, personSteps, castStart, timelineTime } from "./timeline.js";
import { normalizeLook } from "../looks.js";
import { createLighting, cameraAt, camerasOf, mainCamera, applyCamera, filtersAt } from "./lighting.js";
import { createEnvironment } from "./environment.js";
import { createPost } from "../core/post.js";

/**
 * The scene with the cast in it, as locals (a copy): cast = [{ id, look }] (the first two). Each follows their
 * timeline track (cast:0, cast:1), else the scene's steps (the second one: steps2, else the first's from halfway).
 * An interior (rooms) has no cast this way: the app puts us there itself.
 */
export function withCast(json, cast = []) {
  json = JSON.parse(JSON.stringify(json));
  const who = cast.slice(0, 2), tl = json.timeline;
  const tracks = who.map((c, n) => trackFor(tl, `cast:${n}`));
  if (!who.length || json.rooms || (!json.steps?.length && !tracks.some(Boolean))) return json;
  // (walked along the walking network first, as the view does: halfway is halfway round what they walk)
  const one = json.steps && walkRoute(json.steps, resolveScene(json)), h = one?.length > 2 ? Math.floor(one.length / 2) : 0;
  const routes = [json.steps, json.steps2?.length ? json.steps2 : one && [...one.slice(h), ...one.slice(0, h)]];
  const data = tracks.some(Boolean) ? resolveScene(json) : null;
  who.forEach((c, n) => {
    let steps = routes[n];
    if (tracks[n]) {   // (their stays: spots of their own)
      const out = splitStays(personSteps(tracks[n], { start: castStart(tracks[n], n), length: tl.length || 10, loop: tl.loop !== false, data }).steps.map(toData), json.spots, `__cast${n}`);
      steps = out.list; json.spots = out.spots;
    }
    if (!steps?.length) return;
    const first = steps[0], sp = first.go ? null : resolveScene(json).spots[first.spot];
    const [x, z] = first.go || [sp?.x ?? 0, sp?.z ?? 0], y = first.go ? first.y : sp?.y;
    (json.locals ??= []).push({ name: `__cast${n}`, look: normalizeLook(c.look, c.id), at: y ? [x, z, y] : [x, z], steps, ...(json.props ? { props: json.props } : {}) });
  });
  return json;
}

/**
 * createPlayer(container, json, { cast, size, view, follow, background }) → { canvas, renderer, camera, controls,
 *   play(), pause(), seek(t), time, playing, setSize(w, h), setView({ at, look }), view(), render(), picture(type), dispose() }
 * picture(type = "image/png"): what it shows now, drawn and taken at once → a Blob (WebGPU keeps no frame to read later).
 * cast: [{ id, look }] (who's there); size: [w, h] pixels (else the container's, following it); view: where the camera
 * starts ({ at, look, fov }; else the scene's camera, else it looks at all of it); follow: the timeline's camera, if it
 * has one, while it plays. The sun and the sky: the scene's lighting; its look (sky, HDRI, fog, night: scene/look.js) over
 * the background. night: 0 (day) … 1, for its look (stars, a moon, fireflies); an interior's lamps are on anyway.
 */
export function createPlayer(container, json, { cast = [], size = null, view = null, follow = true, background = "#FBF6EA", lights = null, night = lookOf(json).dark ?? 0 } = {}) {
  const renderer = createRenderer({ quality: size ? "high" : atMost("auto", lookOf(json).quality) });   // (core/renderer.js: WebGPU, or WebGL; the look's quality the most)
  if (size) renderer.setPixelRatio(1);
  container.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.display = "block";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const lighting = createLighting(scene);
  lighting.set(json, night);   // (the scene's sun and sky, towards a moonlit night as dark as it is)
  const env = createEnvironment(scene, { renderer });   // (its look: the sky, the HDRI, fog, the night's things)
  env.set(json);
  const post = createPost(renderer, scene);   // (the camera's filters: core/post.js)
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 500);   // (as the editor's: the timeline's camera keys are its)
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = true;

  const shown = withCast(json, cast), interior = !!(json.rooms || json.walls), tl = json.timeline || null;
  let current = null, t = 0, playing = false;
  function build() {
    if (current) current.dispose();
    current = loadScene(shown, { lights: lights || (interior ? "on" : "night") });
    if (!interior && !lights) current.light(night);   // an island by day (its look's dark: at night)
    scene.add(current.root);
    env.setArea(current.root);
    current.tick(0, 0, {});
  }
  // the camera on all of it (the soft shadow under an interior isn't counted)
  function lookAtAll() {
    const b = new THREE.Box3();
    for (const ch of current.root.children) if (ch !== current.catcher) b.expandByObject(ch);
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const d = Math.max(s.x, s.z, s.y * 1.5, 1) * 1.35;
    controls.target.set(c.x, Math.min(c.y, 1), c.z);
    camera.position.copy(controls.target).add(new THREE.Vector3(0.62, 0.62, 0.48).normalize().multiplyScalar(d * 1.15));
    controls.update();
  }
  function setView(v) {
    viewCam = v?.name && camerasOf(json).some((c) => c.name === v.name) ? v.name : null;   // (a scene's camera: its filters too)
    applyCamera(camera, v, { t, renderer, target: controls.target });
    controls.update();
  }
  // (the timeline moves the cameras, or cuts between them: ▶ goes through the one that's live)
  const names = new Set(["camera", "cuts", ...camerasOf(json).map((c) => c.name)]), moves = !!tl?.tracks?.some((tr) => names.has(tr.target) && tr.keys?.length);
  function following(at) {
    const cam = follow && moves && cameraAt(json, at);
    if (cam) applyCamera(camera, cam, { t: at, renderer, target: controls.target });   // (its zoom, roll, shift, exposure, shake…)
    controls.enabled = !cam;
  }

  function setSize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, !size);
  }
  const ro = size ? null : new ResizeObserver(() => setSize(container.clientWidth || 1, container.clientHeight || 1));
  if (size) { setSize(...size); canvas.style.width = "100%"; canvas.style.height = "auto"; }
  else { ro.observe(container); setSize(container.clientWidth || 1, container.clientHeight || 1); }

  const dir = new THREE.Vector3();
  let lastT = 0;
  function render() {
    env.update(camera, { t, dt: Math.max(0, t - lastT), night, sun: lighting.sun });
    lastT = t;
    camera.getWorldDirection(dir);
    current.faceCamera(dir, 1);   // (an interior: the walls facing you fold down)
    post.render(camera, filtersNow(), { where });   // (through the filters of the camera it's seen through)
  }
  // the filters of the camera seen through now: the one live on the timeline, else the one a view was set from, else the main one
  let viewCam = null;
  const filtersNow = () => {
    const cs = camerasOf(json), live = follow && moves ? cameraAt(json, t) : null, name = live?.name ?? viewCam ?? mainCamera(json)?.name;
    const cam = cs.find((c) => c.name === name);
    return cam?.filters ? filtersAt(json, cam, t) : [];
  };
  const where = (name) => current?.find?.(name)?.getWorldPosition(new THREE.Vector3()) ?? null;
  const timer = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (playing) { t += dt; current.tick(t, dt, {}); following(t); }
    controls.update();
    render();
  });

  build();
  // (from the view asked for, else the scene's own camera, else all of it)
  if (view) setView(view); else if (cameraAt(json, 0)) setView(cameraAt(json, 0)); else lookAtAll();
  following(0);

  return {
    canvas, renderer, camera, controls, scene,
    async picture(type = "image/png") {
      await renderer.ready;
      await env.ready;   // (its HDRI, three's Sky)
      await post.ready;   // (its camera's filters, if it has some)
      if (renderer.isNoRenderer) throw new Error(NO_3D_MESSAGE);
      render();
      return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type));
    },
    get time() { return t; },
    get playing() { return playing; },
    /** The timeline's length (s), or null (it has none). */
    length: tl?.length || null,
    play() { playing = true; },
    pause() { playing = false; },
    /** The scene as it is at time t (built again and run from 0 to t, still). */
    seek(at) {
      build();
      const dt = 1 / 30;
      for (t = 0; t + dt <= at; t += dt) current.tick(t, dt, {});
      if (at - t > 1e-4) { current.tick(at, at - t, {}); t = at; }
      following(t);
      render();
    },
    setSize, setView, render,
    /** Where the camera is: { at, look } (a timeline camera key's form). */
    view: () => ({ at: camera.position.toArray(), look: controls.target.toArray() }),
    /** The timeline's own time now (looping, or held at its end). */
    timelineTime: () => (tl ? timelineTime(tl, t) : t),
    /** How dark it is: 0 (day) … 1 (stars, a moon, fireflies; the sun and the sky dim to moonlight, an island's lamps come on). */
    setNight(n) {
      night = Math.min(1, Math.max(0, n));
      lighting.set(json, night);   // (the sun and the sky dim with it)
      if (current && !interior && !lights) current.light(night);   // (an island's lamps come on)
    },
    /** A promise: its look's HDRI and sky are in (pictures wait for it). */
    get ready() { return Promise.all([renderer.ready, env.ready]); },
    dispose() { renderer.setAnimationLoop(null); ro?.disconnect(); controls.dispose(); current?.dispose(); env.dispose(); post.dispose(); renderer.dispose(); canvas.remove(); },
  };
}
