// "Make it editable": an asset written as code → the same thing as shapes (parts), for the asset workshop.
// It runs the asset's build() once, with its default settings, and reads back every mesh it made: which shape, its
// size, where its middle is, how it's turned, its colour and finish; the lights it asked for become light parts. A
// colour that's one of its colour settings stays that setting. Any other shape (an extruded heart, a lathe…) becomes a
// mesh part (its points and faces, in meshes). What can't be a part (a picture, a character…) is listed in `cant`:
// then the asset should stay code.
import * as THREE from "three";
import { fromGeometry, flip, toData } from "./meshedit.js";

const r3 = (v) => Math.round(v * 1000) / 1000, r1 = (v) => Math.round(v * 10) / 10;
const hexOf = (c) => `#${c.getHexString().toUpperCase()}`;

/**
 * toParts(asset, build(g, ctx, p)) → { parts, params, meshes, stretch, dropped: [setting names that can't stay], cant: [what isn't a shape] }
 * stretch: it had sizes as settings (a block's width…): then it can be stretched instead, where it's placed.
 * build: how to run its code (the islands' buildAsset), so the kit is the real one.
 */
export function toParts(asset, build) {
  const p = Object.fromEntries(Object.entries(asset.params || {}).map(([k, v]) => [k, v.default]));
  const g = new THREE.Group();
  const lights = [], glows = new Map();
  const ctx = {
    light: (x, y, z, color, power, reach) => { lights.push({ at: [x, y, z], color, power, reach }); return new THREE.Object3D(); },
    glow: (m, day, night) => glows.set(m, [day, night]),
    tick: () => {}, on: () => {},
  };
  build(g, ctx, p);
  g.updateMatrixWorld(true);
  const toG = g.matrixWorld.clone().invert();
  const colorParams = Object.entries(asset.params || {}).filter(([, d]) => d.type === "color");
  const parts = [], cant = [], used = new Set(), meshes = {};
  // a choice (what a local does), a switch or a text changes what it is: a still copy of one would lose that
  for (const d of Object.values(asset.params || {})) if (!["color", "number"].includes(d.type)) cant.push(`its setting "${d.label}" (${d.type === "select" ? "a choice" : d.type === "bool" ? "a switch" : d.type})`);
  g.traverse((o) => {
    if (o.isLight) { lights.push(lightOf(o, toG)); return; }
    if (o.isSkinnedMesh) { cant.push("a character"); return; }
    if (!o.isMesh) return;
    const part = meshToPart(o, toG, glows, cant, meshes);
    if (!part) return;
    // its colour: one of the asset's colour settings?
    const set = colorParams.find(([, d]) => String(d.default).toUpperCase() === part.color);
    if (set) { part.color = set[0]; used.add(set[0]); }
    parts.push(part);
  });
  for (const l of lights) parts.push(lightPart(l));
  const params = Object.fromEntries(colorParams.filter(([k]) => used.has(k)));
  const dropped = Object.keys(asset.params || {}).filter((k) => !params[k]);
  const stretch = dropped.some((k) => k !== "size" && asset.params[k].type === "number");
  return { parts, params, meshes, stretch, dropped, cant };
}

/** A three.js light → what a light part needs (at: in the frame toG). */
export const lightOf = (o, toG) => ({ at: o.getWorldPosition(new THREE.Vector3()).applyMatrix4(toG).toArray(), color: hexOf(o.color), power: o.intensity, reach: o.distance, decay: o.decay, name: o.name });
export function lightPart(l) {
  const part = { shape: "light", size: [0.08, 0.08, 0.08], at: l.at.map(r3), color: typeof l.color === "string" ? l.color.toUpperCase() : hexOf(new THREE.Color(l.color)) };
  if (l.power != null) part.power = r3(l.power);
  if (l.reach != null) part.reach = r3(l.reach);
  if (l.decay != null && l.decay !== 2) part.decay = r3(l.decay);
  if (l.name) part.name = l.name;
  return part;
}
// what a tap on it opens: an old code asset's userData.tap, or one of these flags (this app's: js/apartment/scene.js)
const TAPS = ["fridge", "tv", "lamp", "plant", "fish", "parcel"];

// a whole ball, or its top half (a dome): the shapes; any other piece of a ball is a mesh
const isBallOrDome = (q) => Math.abs(q.phiLength - Math.PI * 2) < 1e-3 && (Math.abs(q.thetaLength - Math.PI) < 1e-3 || (q.thetaStart < 1e-3 && Math.abs(q.thetaLength - Math.PI / 2) < 1e-3));
/**
 * One mesh → a part, in the frame toG (the inverse of where the asset's 0, 0, 0 is). null (and a note in cant) if it
 * can't be one. meshes: where a shape that isn't a plain one goes as a mesh (without it, it can't be a part).
 */
export function meshToPart(o, toG, glows = new Map(), cant = [], meshes = null) {
  const geo = o.geometry, type = geo.type, q = geo.parameters || {};
  const m = new THREE.Matrix4().multiplyMatrices(toG, o.matrixWorld);
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
  m.decompose(pos, quat, scl);
  geo.computeBoundingBox();
  const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  // (round things: their radius, not their box: a low-poly ball has no corner right at its widest)
  if (type === "SphereGeometry" && isBallOrDome(q)) {
    const half = q.thetaLength < Math.PI - 1e-3;
    sz.set(2 * q.radius, half ? q.radius : 2 * q.radius, 2 * q.radius);
    c.set(0, half ? q.radius / 2 : 0, 0);
  }
  if (type === "CylinderGeometry") { const r = Math.max(q.radiusTop, q.radiusBottom); sz.set(2 * r, q.height, 2 * r); c.set(0, 0, 0); }
  let part;
  if (type === "BoxGeometry") part = { shape: "box" };
  else if (type === "RoundedBoxGeometry") part = { shape: "box", round: r3(q.radius ?? 0.03) };
  else if (type === "CylinderGeometry") {
    const top = q.radiusTop, bot = q.radiusBottom;
    part = { shape: "cylinder" };
    if (top > bot + 1e-6) quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));   // (wider at the top: upside down)
    const ratio = Math.min(top, bot) / Math.max(top, bot);
    if (Math.abs(ratio - 1) > 1e-3) part.top = r3(ratio);
    if (q.radialSegments !== 24) part.sides = q.radialSegments;
  } else if (type === "SphereGeometry" && !(meshes && !isBallOrDome(q))) {
    const full = Math.abs(q.thetaLength - Math.PI) < 1e-3 && Math.abs(q.phiLength - Math.PI * 2) < 1e-3;
    const top = q.thetaStart < 1e-3 && Math.abs(q.thetaLength - Math.PI / 2) < 1e-3 && Math.abs(q.phiLength - Math.PI * 2) < 1e-3;
    if (!full && !top) { cant.push(`part of a ball (${o.userData.src || o.name || "a mesh"})`); return null; }
    part = { shape: full ? "ball" : "dome" };
    if (full && q.widthSegments !== 24) part.sides = q.widthSegments;
  } else if (meshes && geo.attributes?.position && !o.material?.map && !Array.isArray(o.material)) {
    // any other shape: its points and faces, stretched like the mesh was (so the part is just placed and turned)
    const g = geo.clone().scale(scl.x, scl.y, scl.z);
    let P = fromGeometry(g);
    g.dispose();
    if (scl.x * scl.y * scl.z < 0) P = flip(P);
    let n = 1;
    while (meshes[`mesh${n}`]) n++;
    meshes[`mesh${n}`] = toData(P);
    if (o.material?.side === THREE.DoubleSide) meshes[`mesh${n}`].double = true;   // (a flat thing seen from both sides)
    part = { shape: "mesh", mesh: `mesh${n}` };
  } else {
    cant.push(`${type.replace("Geometry", "").toLowerCase() || "something"}${o.material?.map ? " with a picture" : ""}`);
    return null;
  }
  // its middle and size, in the asset's numbers (the shape's own box, stretched and turned like the mesh)
  const mid = c.clone().multiply(scl).applyQuaternion(quat).add(pos);
  part.size = [sz.x * Math.abs(scl.x), sz.y * Math.abs(scl.y), sz.z * Math.abs(scl.z)].map(r3);
  if (part.shape === "mesh") part.size = part.size.map((v) => Math.max(v, 0.001));   // (flat: not quite 0, or it can't be lit)
  part.at = mid.toArray().map(r3);
  const e = new THREE.Euler().setFromQuaternion(quat, "XYZ"), rot = [e.x, e.y, e.z].map((a) => r1(THREE.MathUtils.radToDeg(a)));
  // a quarter turn round y of a box (or a round cylinder) is the same shape with width and depth swapped
  const square = part.shape === "box" || (part.shape === "cylinder" && (part.sides ?? 24) % 4 === 0);
  if (square && Math.abs(rot[0]) < 0.05 && Math.abs(rot[2]) < 0.05 && [90, -90, 180, -180].some((a) => Math.abs(rot[1] - a) < 0.05)) {
    if (Math.abs(Math.abs(rot[1]) - 90) < 0.05) part.size = [part.size[2], part.size[1], part.size[0]];
    rot.fill(0);
  }
  if (rot.some((a) => Math.abs(a) > 0.05)) part.rot = rot;
  // colour and finish (the kit's mat(): roughness 0.82, ownMat(): 0.8)
  const mt = o.material;
  if (Array.isArray(mt) || !mt?.color) { cant.push("a mesh with an unusual material"); return null; }
  if (mt.map) { cant.push(`${type.replace("Geometry", "").toLowerCase()} with a picture`); return null; }
  part.color = hexOf(mt.color);
  const glow = glows.get(mt) || (mt.emissiveIntensity > 0 && mt.emissive?.getHex() ? [mt.emissiveIntensity, mt.emissiveIntensity] : null);
  if (glow) {
    part.finish = "glow";
    if (mt.emissive && hexOf(mt.emissive) !== part.color) part.emissive = hexOf(mt.emissive);
    if (glow[0] !== 0 || glow[1] !== 1.4) part.bright = glow.map(r3);
    if (Math.abs(mt.roughness - 0.8) > 1e-3) part.rough = r3(mt.roughness);
  } else if (Math.abs(mt.roughness - 0.82) > 1e-3) part.rough = r3(mt.roughness);
  if (mt.metalness > 1e-3) part.metal = r3(mt.metalness);
  if (mt.transparent && mt.opacity < 1) part.opacity = r3(mt.opacity);
  const defShadow = !glow;
  if (o.castShadow !== defShadow) part.shadow = o.castShadow;
  if (o.name) part.name = o.name;
  const tap = typeof o.userData.tap === "string" ? o.userData.tap : TAPS.find((k) => o.userData[k]);
  if (tap) part.tap = tap;
  return part;
}
