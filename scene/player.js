// A scene, played: a scene file on a stage of its own (a camera like the editor's, the sun, a soft shadow), with the
// cast in it (following their timeline track, else their steps), the locals, what moves on its own, its timeline (its
// camera too, if it has one), from the start or from any moment. Nothing to edit: what an exported page shows, and
// what the editor takes pictures and videos with.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadScene } from "./build.js";
import { resolveScene } from "./data.js";
import { toData } from "./kit.js";
import { trackFor, personSteps, castStart, timelineCamera, timelineTime } from "./timeline.js";
import { normalizeLook } from "../looks.js";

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
  const h = json.steps?.length > 2 ? Math.floor(json.steps.length / 2) : 0;
  const routes = [json.steps, json.steps2?.length ? json.steps2 : json.steps && [...json.steps.slice(h), ...json.steps.slice(0, h)]];
  const data = tracks.some(Boolean) ? resolveScene(json) : null;
  who.forEach((c, n) => {
    const steps = tracks[n]
      ? personSteps(tracks[n], { start: castStart(tracks[n], n), length: tl.length || 10, loop: tl.loop !== false, data }).steps.map(toData)
      : routes[n];
    if (!steps?.length) return;
    const first = steps[0], [x, z] = first.go || first.at;
    (json.locals ??= []).push({ name: `__cast${n}`, look: normalizeLook(c.look, c.id), at: first.y ? [x, z, first.y] : [x, z], steps, ...(json.props ? { props: json.props } : {}) });
  });
  return json;
}

/**
 * createPlayer(container, json, { cast, size, view, follow, background }) → { canvas, renderer, camera, controls,
 *   play(), pause(), seek(t), time, playing, setSize(w, h), setView({ at, look }), view(), render(), dispose() }
 * cast: [{ id, look }] (who's there); size: [w, h] pixels (else the container's, following it); view: where the camera
 * starts ({ at, look }; else it looks at all of it); follow: the timeline's camera, if it has one, while it plays.
 */
export function createPlayer(container, json, { cast = [], size = null, view = null, follow = true, background = "#FBF6EA", lights = null } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(size ? 1 : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.display = "block";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight("#FFFFFF", "#D9CBB8", 1.6));
  const sun = new THREE.DirectionalLight("#FFF1DC", 2.2);
  sun.position.set(-6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 500);   // (as the editor's: the timeline's camera keys are its)
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = true;

  const shown = withCast(json, cast), interior = !!(json.rooms || json.walls), tl = json.timeline || null;
  let current = null, t = 0, playing = false;
  function build() {
    if (current) current.dispose();
    current = loadScene(shown, { lights: lights || (interior ? "on" : "night") });
    if (!interior && !lights) current.light(0);   // an island by day
    scene.add(current.root);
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
  function setView(v) { camera.position.set(...v.at); controls.target.set(...v.look); camera.lookAt(controls.target); controls.update(); }
  function following(at) {
    const cam = follow && tl && timelineCamera(tl, at);
    if (cam) { camera.position.set(...cam.at); controls.target.set(...cam.look); camera.lookAt(controls.target); }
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
  function render() {
    camera.getWorldDirection(dir);
    current.faceCamera(dir, 1);   // (an interior: the walls facing you fold down)
    renderer.render(scene, camera);
  }
  const timer = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (playing) { t += dt; current.tick(t, dt, {}); following(t); }
    controls.update();
    render();
  });

  build();
  if (view) setView(view); else lookAtAll();
  following(0);

  return {
    canvas, renderer, camera, controls, scene,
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
    dispose() { renderer.setAnimationLoop(null); ro?.disconnect(); controls.dispose(); current?.dispose(); renderer.dispose(); canvas.remove(); },
  };
}
