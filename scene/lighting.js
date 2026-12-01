// A scene's light, as its file says. lighting: the sun (a light from where it is towards what it looks at; it casts
// the shadows) and the sky (a soft light from above, and from the ground); no lighting: as the editor always had it.
// lights: point and spot lights placed in the scene, each by its name (a timeline moves it, and keys its power).
// cameras: where the scene is seen from ([{ name, at, look, fov, main }]: the main one, else the first, unless the
// timeline's cuts say which), each moved by its own timeline track (its name: keys of { at, look, fov, and any of
// CAMERA_SETTINGS }). An older file's one camera ({ at, look, fov }) is a camera named "camera".
import { placeOf } from "../core/sun.js";
import * as THREE from "three";
import { trackFor, timelineTime, valueAt } from "./timeline.js";
import { filtersOf, filterTracks, FILTER_PROPS } from "./filters.js";

export const LIGHTING = { sun: { at: [-6, 14, 8], look: [0, 0, 0], color: "#FFF1DC", power: 2.2 }, sky: { color: "#FFFFFF", ground: "#D9CBB8", power: 1.6 } };
export const CAMERA_FOV = 35;
/**
 * A camera's settings besides where it is and where it looks, what each is when it doesn't say, all of them keyable:
 * fov (degrees, top to bottom), zoom (2: twice as close), roll (degrees: the picture tilted, + anticlockwise), shiftX,
 * shiftY (the picture moved without turning the camera, as an architect's lens: 0.1 = a tenth of its width / height),
 * exposure (× how bright), shake (0 … 1: held by hand), shakeSpeed (× how fast it shakes), near, far (metres: what's
 * nearer or further isn't drawn).
 */
export const CAMERA_SETTINGS = { fov: CAMERA_FOV, zoom: 1, roll: 0, shiftX: 0, shiftY: 0, exposure: 1, shake: 0, shakeSpeed: 1, near: 0.05, far: 500 };
const settingsOf = (cam, v) => Object.fromEntries(Object.entries(CAMERA_SETTINGS).map(([k, d]) => [k, v?.[k] ?? cam?.[k] ?? d]));
/** The scene's cameras: [{ name, at, look, fov?, main? }] (an older file's one camera: named "camera"). */
export const camerasOf = (json) => json?.cameras || (json?.camera?.at ? [{ name: "camera", ...json.camera }] : []);
/** The main camera (marked main, else the first), or null. */
export const mainCamera = (json) => { const cs = camerasOf(json); return cs.find((c) => c.main) || cs[0] || null; };
/** Which camera the timeline's cuts have at the scene's time t (its name), or null (no cuts: the main one). */
export function cutAt(json, t) {
  const tl = json?.timeline, cuts = trackFor(tl, "cuts");
  if (!cuts?.keys?.length) return null;
  const tt = timelineTime(tl, t), ks = [...cuts.keys].sort((a, b) => a[0] - b[0]);
  return (ks.filter((k) => k[0] <= tt + 1e-6).at(-1) || ks[0])[1];
}
/** A camera's track of where it is (its keys have no prop: one with a prop keys one of its filters' numbers, scene/filters.js). */
export const poseTrack = (tl, name) => (tl?.tracks || []).find((tr) => tr.target === name && !tr.prop) || null;
/** Where a camera is at the scene's time t (its track's keys, else its own): { name, projection, at, look, …its settings }. */
export function cameraPose(json, cam, t = 0) {
  const tl = json?.timeline, tr = cam && poseTrack(tl, cam.name), v = tr?.keys?.length ? valueAt(tr.keys, timelineTime(tl, t)) : null;
  return { name: cam?.name, projection: cam?.projection || "perspective", at: [...(v?.at || cam.at)], look: [...(v?.look || cam.look)], ...settingsOf(cam, v) };
}
const ISO_FOV = 1;   // (an iso camera's lens, seen through: degrees; as good as flat)
// a smooth wobble, the same each time for the same moment (a held camera's shake)
const wobble = (t, k) => Math.sin(t * 1.7 + k) * 0.5 + Math.sin(t * 3.1 + k * 2.3) * 0.3 + Math.sin(t * 5.3 + k * 4.1) * 0.2;
/**
 * A camera's pose (cameraPose's) on a three.js perspective camera, at time t (for its shake): where it is and looks,
 * rolled, as wide and close as it says (iso: flat, from far back through a very long lens), shifted, its near and far; with a renderer, its exposure too (× the
 * renderer's own, kept in renderer.userData.exposure). target: a Vector3 to set to where it looks (OrbitControls').
 */
export function applyCamera(camera, pose, { t = 0, renderer = null, target = null } = {}) {
  const s = { ...CAMERA_SETTINGS, ...pose };
  const at = new THREE.Vector3(...pose.at), look = new THREE.Vector3(...pose.look);
  if (s.shake > 0) {
    const tt = t * s.shakeSpeed, a = s.shake * 0.04, b = s.shake * 0.08 * Math.max(1, at.distanceTo(look) / 5);
    at.add(new THREE.Vector3(wobble(tt, 1), wobble(tt, 2), wobble(tt, 3)).multiplyScalar(a));
    look.add(new THREE.Vector3(wobble(tt, 4), wobble(tt, 5), wobble(tt, 6)).multiplyScalar(b));
  }
  // iso (flat: nothing smaller with distance): seen from far back the same way, through a very long lens, so what it
  // looks at is as big as through its own lens (zoom included); its near and far go with it
  let fov = s.fov, zoom = s.zoom, near = s.near, far = s.far;
  if (pose.projection === "iso") {
    const back = at.clone().sub(look), d = Math.max(0.01, back.length());
    const half = (d * Math.tan((s.fov * Math.PI) / 360)) / s.zoom, D = half / Math.tan((ISO_FOV * Math.PI) / 360);
    at.copy(look).addScaledVector(back.normalize(), D);
    fov = ISO_FOV; zoom = 1; near = Math.max(s.near, D - Math.max(60, d * 6)); far = Math.max(s.far, D + Math.max(500, d * 6));
  }
  camera.position.copy(at);
  // rolled by its up (so an OrbitControls' lookAt each frame keeps the roll): up turned round the way it looks
  camera.up.set(0, 1, 0);
  if (s.roll) camera.up.applyAxisAngle(look.clone().sub(at).normalize(), (-s.roll * Math.PI) / 180);
  camera.lookAt(look);
  target?.copy(look);
  let dirty = false;
  for (const [k, v] of [["fov", fov], ["zoom", zoom], ["near", near], ["far", far]]) if (camera[k] !== v) { camera[k] = v; dirty = true; }
  if (s.shiftX || s.shiftY) {
    const W = 1000, H = W / (camera.aspect || 1);
    camera.setViewOffset(W, H, -s.shiftX * W, s.shiftY * H, W, H); dirty = false;
  } else if (camera.view?.enabled) { camera.clearViewOffset(); dirty = false; }
  if (dirty) camera.updateProjectionMatrix();
  if (renderer) {
    const base = (renderer.userData ??= {}).exposure ??= renderer.toneMappingExposure ?? 1;
    renderer.toneMappingExposure = base * s.exposure;
  }
  return look;
}
/** The view's own again after looking through a camera (its settings off): straight up, no shift, the base exposure. */
export function releaseCamera(camera, { fov = CAMERA_FOV, renderer = null } = {}) {
  camera.up.set(0, 1, 0);
  if (camera.view?.enabled) camera.clearViewOffset();
  Object.assign(camera, { fov, zoom: 1, near: 0.05, far: Math.max(camera.far, 500) });
  camera.updateProjectionMatrix();
  if (renderer?.userData?.exposure !== undefined) renderer.toneMappingExposure = renderer.userData.exposure;
}
/**
 * The camera the scene is seen through at time t: the cut's (the timeline's cuts), else the main one, as its keys have
 * it then → { name, at, look, fov }, or null (no cameras). (An older timeline's "camera" track, with no camera: that.)
 */
export function cameraAt(json, t = 0) {
  const cs = camerasOf(json), name = cutAt(json, t), cam = (name && cs.find((c) => c.name === name)) || mainCamera(json);
  if (cam) return cameraPose(json, cam, t);
  const tr = trackFor(json?.timeline, "camera");
  if (!tr?.keys?.length) return null;
  const v = valueAt(tr.keys, timelineTime(json.timeline, t));
  return { name: "camera", projection: "perspective", at: [...v.at], look: [...v.look], ...settingsOf(null, v) };
}

/** A camera's filters at the scene's time t (scene/filters.js's filtersOf, with its keyed numbers as the timeline has them then). */
export function filtersAt(json, cam, t = 0) {
  const list = filtersOf(cam), tracks = cam?.name ? filterTracks(json, cam.name) : [];
  if (!tracks.length) return list;
  const tt = timelineTime(json.timeline, t);
  for (const tr of tracks) {
    const P = FILTER_PROPS[tr.prop], f = list.find((x) => x.kind === P.kind), v = valueAt(tr.keys, tt);
    if (f && typeof v === "number") f[P.key] = Math.min(P.max, Math.max(P.min, v));
  }
  return list;
}

/** The scene's sun and sky (and where it is: place, core/sun.js), with what it leaves out as usual. */
export const lightingOf = (json) => ({ sun: { ...LIGHTING.sun, ...json?.lighting?.sun }, sky: { ...LIGHTING.sky, ...json?.lighting?.sky }, place: placeOf(json) });

/** The moonlit night the sun and the sky go towards (night 1): their colours. */
export const MOONLIGHT = { sun: "#9DB4FF", sky: "#3A4A80", ground: "#22222E" };
/** A stage's sun and sky, in scene: → { sun, sky, set(json, night) } (set: as that scene file has them, towards a moonlit night by night 0 … 1). */
export function createLighting(scene) {
  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sky, sun, sun.target);
  const moon = { sun: new THREE.Color(MOONLIGHT.sun), sky: new THREE.Color(MOONLIGHT.sky), ground: new THREE.Color(MOONLIGHT.ground) };
  function set(json, night = 0) {
    const L = lightingOf(json), n = Math.min(1, Math.max(0, night || 0));
    sky.color.set(L.sky.color).lerp(moon.sky, n); sky.groundColor.set(L.sky.ground).lerp(moon.ground, n); sky.intensity = L.sky.power * (1 - 0.45 * n);
    sun.color.set(L.sun.color).lerp(moon.sun, n); sun.intensity = L.sun.power * (1 - 0.8 * n);
    sun.position.set(...L.sun.at); sun.target.position.set(...L.sun.look);
    sun.shadow.camera.far = Math.max(60, new THREE.Vector3(...L.sun.at).distanceTo(new THREE.Vector3(...L.sun.look)) + 30);
    sun.shadow.camera.updateProjectionMatrix();
  }
  set(null);
  return { sun, sky, set };
}

/** The kinds of light a scene can have (lights[].type). aims: it has a look (where it shines). */
export const LIGHT_TYPES = [
  { id: "point", label: "Light", icon: "lightbulb", note: "a bulb: all round" },
  { id: "spot", label: "Spot", icon: "spotlight", note: "a cone", aims: true },
  { id: "area", label: "Panel", icon: "rectangle-horizontal", note: "a soft panel: a window, a screen, a soft box", aims: true },
  { id: "probe", label: "Bounce", icon: "box", note: "a room's bounce light, baked" },
];
export const lightType = (l) => LIGHT_TYPES.find((t) => t.id === (l?.type || "point")) || LIGHT_TYPES[0];
/** What each kind leaves out is as this. */
export const LIGHT_DEFAULTS = {
  point: { color: "#FFE2B0", power: 3, reach: 6 },
  spot: { color: "#FFE2B0", power: 8, reach: 6, angle: 35, soft: 0.3 },
  area: { color: "#FFF4E0", power: 4, width: 1, height: 1 },
  probe: { power: 1, size: [4, 2.6, 4] },
};

// An area light's tables (LTC: 300 KB) load the first time a scene has one (roadmap rule 5), for both renderers
let ltc = null;
/** A promise: area lights can be drawn (by the WebGLRenderer and WebGPURenderer both). */
export function areaLightsReady() {
  return (ltc ??= (async () => {
    const [{ RectAreaLightUniformsLib }, { RectAreaLightTexturesLib }, gpu] = await Promise.all([
      import("three/addons/lights/RectAreaLightUniformsLib.js"), import("three/addons/lights/RectAreaLightTexturesLib.js"),
      typeof document === "undefined" ? null : import("three/webgpu").catch(() => null)]);
    RectAreaLightUniformsLib.init();
    gpu?.RectAreaLightNode?.setLTC(RectAreaLightTexturesLib.init());
  })());
}
// a light that turns to its target each frame (an area light: three's has none, it faces where it's turned)
function aimed(o, target) {
  o.target = target;
  const update = o.updateMatrixWorld.bind(o);
  o.updateMatrixWorld = (force) => { o.lookAt(target.getWorldPosition(_aim)); update(force); };
  return o;
}
const _aim = new THREE.Vector3();

/** How much of an area light's power its shadow's spot carries (three's area lights cast no shadows). */
export const AREA_SHADOW_SHARE = 0.6;
// An area light with shadow: a wide, very soft spot light on its panel, shining where it faces, carries part of its light
// and casts the shadows; the panel keeps the rest (its soft light, its shape on shiny things). Its power follows the
// panel's (keys too): a panel's power is its brightness, a spot's is its candles: × its width × height. The split is in
// the colours (the panel's drawn × its share), so the light's intensity stays its whole power, as keys and the editor set it.
function areaShadow(o) {
  const s = new THREE.SpotLight(o.color.clone(), 0, 0, THREE.MathUtils.degToRad(75), 1, 2);
  o.color.multiplyScalar(1 - AREA_SHADOW_SHARE);
  s.name = `${o.name} (shadow)`;
  s.userData.areaShadow = true;
  s.castShadow = true;
  seesLids(s);
  s.shadow.mapSize.set(1024, 1024);
  s.shadow.bias = -0.0005;
  s.shadow.radius = 6;
  s.shadow.camera.near = 0.05;
  s.target = o.target;
  o.add(s);
  const update = o.updateMatrixWorld;
  o.updateMatrixWorld = (force) => { s.intensity = o.intensity * AREA_SHADOW_SHARE * o.width * o.height; update(force); };
  o.userData.shadowSpot = s;
  return s;
}

/**
 * The most lights of a kind that cast shadows (a point light's: six pictures a frame, a spot's one): the strongest.
 * Point lights and spots cast them unless they say shadow: false (else their light goes through walls and floors);
 * area lights only if they say shadow: true.
 */
export const LIGHT_SHADOWS = { point: 4, spot: 4 };
/**
 * What only lamps' shadows see (a layer no camera has): invisible copies of the walls (whole, even when the view cuts
 * them), the slabs and the roofs (even hidden), scene/rooms.js; the sun's shadows don't see them (a room looked into
 * from above stays lit by the sun).
 */
export const LID_LAYER = 7;
/** A light's shadow sees the lids too. */
export const seesLids = (o) => { o.shadow.camera.layers.enable(0); o.shadow.camera.layers.enable(LID_LAYER); };
/** Which of the scene's lights (their indexes) cast shadows: LIGHT_SHADOWS' strongest of each kind that would. */
export function shadowedLights(list = []) {
  const out = new Set();
  for (const [type, most] of Object.entries(LIGHT_SHADOWS)) {
    list.map((l, i) => ({ l, i })).filter(({ l }) => (l.type || "point") === type && l.shadow !== false && Array.isArray(l.at))
      .sort((a, b) => (b.l.power ?? LIGHT_DEFAULTS[type].power) - (a.l.power ?? LIGHT_DEFAULTS[type].power))
      .slice(0, most).forEach(({ i }) => out.add(i));
  }
  return out;
}

// (a light from the pool, or a new one, set as asked)
function pointLight(reuse, castShadow, color, power, reach, decay) {
  const l = reuse ? reuse.take(`PointLight|${!!castShadow}`, () => new THREE.PointLight()) : new THREE.PointLight();
  l.color.set(color); l.intensity = power; l.distance = reach; l.decay = decay;
  return l;
}
export { pointLight as poolPointLight };

/**
 * A light (buildLights') as its line in the file says: where it is and looks, its colour, power, reach, cone, size (a
 * probe's: its room). The editor sets one again so after an edit, in place. What it can't change so (its kind, whether
 * it casts shadows): build it again.
 */
export function setLight(o, l, lamps = null) {
  const type = l.type || "point", D = LIGHT_DEFAULTS[type] || LIGHT_DEFAULTS.point;
  const power = (l.power ?? D.power) * (type === "probe" ? 1 : lamps?.power ?? 1);
  o.position.set(...l.at);
  o.name = l.name || "";
  if (type === "probe") { o.intensity = power; o.userData.probe = { ...o.userData.probe, size: [...(l.size || D.size)] }; return o; }   // (keyed like a light's power)
  const color = new THREE.Color(l.color || D.color || "#FFFFFF");
  if (lamps?.color) color.lerp(new THREE.Color(lamps.color), 0.5);
  o.color.copy(color);
  o.intensity = power;
  if (o.isPointLight || o.isSpotLight) o.distance = l.reach ?? D.reach;
  if (o.isSpotLight) { o.angle = THREE.MathUtils.degToRad(l.angle ?? D.angle); o.penumbra = l.soft ?? D.soft; }
  if (o.isRectAreaLight) {
    o.width = l.width ?? D.width; o.height = l.height ?? D.height;
    const s = o.userData.shadowSpot;   // (its shadow's spot: part of its light, areaShadow)
    if (s) { s.color.copy(color); o.color.multiplyScalar(1 - AREA_SHADOW_SHARE); }
  }
  if (o.target) o.target.position.set(...(l.look || [l.at[0], 0, l.at[2]]));
  return o;
}

/**
 * The scene's own lights in root: [{ name, type: "point" | "spot" | "area" | "probe", at: [x, y, z], look (a spot's, an
 * area's: where it shines), color, power, reach (m), angle (a spot's cone, °), soft (its edge, 0 … 1), shadow, width,
 * height (an area's, m), size ([w, h, d] m: a probe's room) }] → the three.js lights. lamps: { power, color } (the look's:
 * every power times it, every colour halfway to it). A probe here is only its place (an Object3D, userData.probe): the
 * view's look bakes it (scene/environment.js), with its renderer. reuse: scene/reuse.js's pool (the lights of the scene before).
 */
export function buildLights(root, list = [], lamps = null, reuse = null) {
  const P = lamps?.power ?? 1;
  const shadowed = shadowedLights(list);
  return list.map((l, i) => {
    const type = l.type || "point";
    let o;
    if (type === "spot") {
      o = reuse ? reuse.take(`SpotLight|${shadowed.has(i)}`, () => new THREE.SpotLight()) : new THREE.SpotLight();
      o.decay = 2;
    } else if (type === "area") {
      o = aimed(new THREE.RectAreaLight(), new THREE.Object3D());
      // (not lit till its tables are in: the renderers would draw it without them)
      o.layers.disableAll();
      areaLightsReady().then(() => o.layers.set(0)).catch((e) => console.warn(`lights: the area light ${l.name} can't be drawn: ${e.message}`));
    } else if (type === "probe") {
      o = new THREE.Object3D();
      o.userData.probe = {};
    } else o = pointLight(reuse, shadowed.has(i), "#FFFFFF", 0, 0, 2);
    o.name = l.name || "";   // (before its shadow's spot, named after it)
    o.userData.light = i;   // (which: the editor picks it by it)
    if (type !== "probe") o.userData.lampPower = P;   // (the timeline's keys of its power: times it too)
    if (o.target) root.add(o.target);
    if (shadowed.has(i) && o.isPointLight) {   // (a cube of six: smaller, from close by, nudged off the walls it lights)
      o.castShadow = true; o.shadow.mapSize.set(512, 512); o.shadow.camera.near = 0.05; o.shadow.bias = -0.001; o.shadow.normalBias = 0.02; seesLids(o);
    }
    if (shadowed.has(i) && o.isSpotLight) { o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.camera.near = 0.05; o.shadow.bias = -0.0005; o.shadow.normalBias = 0.01; seesLids(o); }
    if (l.shadow && o.isRectAreaLight) areaShadow(o);
    setLight(o, l, lamps);
    root.add(o);
    return o;
  });
}
