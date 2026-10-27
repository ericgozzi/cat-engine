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

/** A stage's sun and sky, in scene: → { sun, sky, set(json) } (set: as that scene file has them). */
export function createLighting(scene) {
  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sky, sun, sun.target);
  function set(json) {
    const L = lightingOf(json);
    sky.color.set(L.sky.color); sky.groundColor.set(L.sky.ground); sky.intensity = L.sky.power;
    sun.color.set(L.sun.color); sun.intensity = L.sun.power;
    sun.position.set(...L.sun.at); sun.target.position.set(...L.sun.look);
    sun.shadow.camera.far = Math.max(60, new THREE.Vector3(...L.sun.at).distanceTo(new THREE.Vector3(...L.sun.look)) + 30);
    sun.shadow.camera.updateProjectionMatrix();
  }
  set(null);
  return { sun, sky, set };
}

/**
 * The scene's own lights in root: [{ name, type: "point" | "spot", at: [x, y, z], look (a spot's: where it shines),
 * color, power, reach (m), angle (a spot's cone, °), soft (its edge, 0 … 1), shadow }] → the three.js lights.
 */
export function buildLights(root, list = []) {
  return list.map((l, i) => {
    const color = l.color || "#FFE2B0", power = l.power ?? 3, reach = l.reach ?? 6;
    const o = l.type === "spot" ? new THREE.SpotLight(color, power, reach, THREE.MathUtils.degToRad(l.angle ?? 35), l.soft ?? 0.3, 2) : new THREE.PointLight(color, power, reach, 2);
    o.position.set(...l.at);
    o.name = l.name || "";
    o.userData.light = i;   // (which: the editor picks it by it)
    if (o.isSpotLight) { o.target.position.set(...(l.look || [l.at[0], 0, l.at[2]])); root.add(o.target); }
    if (l.shadow) { o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.bias = -0.0005; }
    root.add(o);
    return o;
  });
}
