// A scene's light, as its file says. lighting: the sun (a light from where it is towards what it looks at; it casts
// the shadows) and the sky (a soft light from above, and from the ground); no lighting: as the editor always had it.
// lights: point and spot lights placed in the scene, each by its name (a timeline moves it, and keys its power).
// cameras: where the scene is seen from ([{ name, at, look, fov, main }]: the main one, else the first, unless the
// timeline's cuts say which), each moved by its own timeline track (its name: keys of { at, look, fov }). An older
// file's one camera ({ at, look, fov }) is a camera named "camera".
import * as THREE from "three";
import { trackFor, timelineTime, valueAt } from "./timeline.js";

export const LIGHTING = { sun: { at: [-6, 14, 8], look: [0, 0, 0], color: "#FFF1DC", power: 2.2 }, sky: { color: "#FFFFFF", ground: "#D9CBB8", power: 1.6 } };
export const CAMERA_FOV = 35;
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
/** Where a camera is at the scene's time t (its track's keys, else its own): { name, at, look, fov }. */
export function cameraPose(json, cam, t = 0) {
  const tl = json?.timeline, tr = cam && trackFor(tl, cam.name), v = tr?.keys?.length ? valueAt(tr.keys, timelineTime(tl, t)) : null;
  return { name: cam?.name, at: [...(v?.at || cam.at)], look: [...(v?.look || cam.look)], fov: v?.fov ?? cam.fov ?? CAMERA_FOV };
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
  return { name: "camera", at: [...v.at], look: [...v.look], fov: v.fov ?? CAMERA_FOV };
}

/** The scene's sun and sky, with what it leaves out as usual. */
export const lightingOf = (json) => ({ sun: { ...LIGHTING.sun, ...json?.lighting?.sun }, sky: { ...LIGHTING.sky, ...json?.lighting?.sky } });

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
 * The scene's own lights in root: [{ name, type: "point" | "spot" | "area" | "probe", at: [x, y, z], look (a spot's, an
 * area's: where it shines), color, power, reach (m), angle (a spot's cone, °), soft (its edge, 0 … 1), shadow, width,
 * height (an area's, m), size ([w, h, d] m: a probe's room) }] → the three.js lights. lamps: { power, color } (the look's:
 * every power times it, every colour halfway to it). A probe here is only its place (an Object3D, userData.probe): the
 * view's look bakes it (scene/environment.js), with its renderer.
 */
export function buildLights(root, list = [], lamps = null) {
  const P = lamps?.power ?? 1, tint = lamps?.color ? new THREE.Color(lamps.color) : null;
  return list.map((l, i) => {
    const type = l.type || "point", D = LIGHT_DEFAULTS[type] || LIGHT_DEFAULTS.point;
    const color = new THREE.Color(l.color || D.color || "#FFFFFF"), power = (l.power ?? D.power) * (type === "probe" ? 1 : P), reach = l.reach ?? D.reach;
    if (tint && type !== "probe") color.lerp(tint, 0.5);
    let o;
    if (type === "spot") o = new THREE.SpotLight(color, power, reach, THREE.MathUtils.degToRad(l.angle ?? D.angle), l.soft ?? D.soft, 2);
    else if (type === "area") {
      o = aimed(new THREE.RectAreaLight(color, power, l.width ?? D.width, l.height ?? D.height), new THREE.Object3D());
      // (not lit till its tables are in: the renderers would draw it without them)
      o.layers.disableAll();
      areaLightsReady().then(() => o.layers.set(0)).catch((e) => console.warn(`lights: the area light ${l.name} can't be drawn: ${e.message}`));
    } else if (type === "probe") {
      o = new THREE.Object3D();
      o.intensity = power;   // (keyed like a light's power)
      o.userData.probe = { size: [...(l.size || D.size)] };
    } else o = new THREE.PointLight(color, power, reach, 2);
    o.position.set(...l.at);
    o.name = l.name || "";
    o.userData.light = i;   // (which: the editor picks it by it)
    if (type !== "probe") o.userData.lampPower = P;   // (the timeline's keys of its power: times it too)
    if (o.target) { o.target.position.set(...(l.look || [l.at[0], 0, l.at[2]])); root.add(o.target); }
    if (l.shadow && (o.isSpotLight || o.isPointLight)) { o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.bias = -0.0005; }
    if (l.shadow && o.isRectAreaLight) areaShadow(o);
    root.add(o);
    return o;
  });
}
