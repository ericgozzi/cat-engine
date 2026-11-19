// Little pictures for the :folder-open: browser: a scene, an asset, a material, a character, an animation, each built with the
// engine and drawn once by one shared renderer (one at a time, as the browser asks), then kept in the browser
// (IndexedDB "editor-thumbs") by what it shows: changed, it's drawn again.
import * as THREE from "three";
import { loadScene, createLighting, cameraAt, defaultLook } from "@engine/index.js";

const W = 320, H = 240, VERSION = 4;
let gl = null;
function setup() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.localClippingEnabled = true;   // (the walls' cuts)
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#FBF6EA");
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 500);
  gl = { renderer, scene, camera, lighting: createLighting(scene) };
}

// what each kind is shown as: a scene of its own (as the editor's view shows them)
const floor = { shape: "disc", color: "#E9DFC9" };
const SHOW = {
  scene: (json) => json,
  asset: (id) => ({ format: 1, id: "thumb", layout: [{ asset: id, x: 0, z: 0 }] }),
  material: (m) => {
    const of = (p) => ({ ...p, material: `@${m.id}` });
    return { format: 1, id: "thumb", materials: { [m.id]: m }, ground: floor, parts: [
      of({ shape: "box", size: [2.6, 1.5, 0.08], at: [0, 0.75, -1.2] }),
      of({ shape: "ball", size: [0.9, 0.9, 0.9], at: [-0.8, 0.45, -0.1] }),
      of({ shape: "box", size: [0.7, 0.7, 0.7], at: [0.35, 0.35, -0.35], round: 0.05 }),
      of({ shape: "box", size: [1.4, 0.05, 0.6], at: [-0.1, 0.025, 0.95], round: 0.01 }),
    ] };
  },
  character: (c) => ({ format: 1, id: "thumb", ground: floor, locals: [{ look: c.look || {}, at: [0, 0], turn: 0.35 }] }),
  move: (m) => ({ format: 1, id: "thumb", ground: floor, locals: [{ look: defaultLook("cat"), at: [0, 0], turn: 0.35, act: m.id, pose: m.pose || "stand" }] }),
};

/** Draw one: kind, what (a scene's JSON, an asset's id, a material, a character, an animation) → a data URL (webp). */
function draw(kind, what) {
  if (!gl) setup();
  const { renderer, scene, camera, lighting } = gl;
  const json = SHOW[kind](what), interior = !!(json.rooms || json.walls);
  lighting.set(kind === "scene" ? json : null);
  const s = loadScene(json, { lights: interior ? "on" : "night" });
  try {
    if (!interior) s.light(0);
    scene.add(s.root);
    s.tick(0, 0, {});
    if (kind === "move") for (let t = 0; t < 0.7; t += 1 / 30) s.tick(t, 1 / 30, {});   // (a moment into it: a pose)
    // the scene's own camera, else from the usual corner, all of it in the picture
    const cam = kind === "scene" && cameraAt(json, 0);
    if (cam) { camera.position.set(...cam.at); camera.lookAt(new THREE.Vector3(...cam.look)); camera.fov = cam.fov ?? 35; }
    else {
      const b = new THREE.Box3();
      // (someone: just them, not the floor under them)
      const who = kind === "move" || kind === "character" ? (() => { let o = null; s.root.traverse((x) => { if (!o && x.userData.local !== undefined) o = x; }); return o; })() : null;
      if (who) b.expandByObject(who);
      else for (const ch of s.root.children) if (ch !== s.catcher) b.expandByObject(ch);
      const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3()), size = b.isEmpty() ? new THREE.Vector3(1, 1, 1) : b.getSize(new THREE.Vector3());
      // (a scene: as the view frames it; a thing: all of it in the picture, its round outline fitted)
      const r = Math.max(size.length() / 2, 0.3), d = kind === "scene" ? Math.max(size.x, size.z, size.y * 1.4, 0.6) * 1.25 : (r / Math.sin(THREE.MathUtils.degToRad(35) / 2)) * 0.92;
      camera.fov = 35;
      camera.position.copy(c).add(new THREE.Vector3(0.62, 0.62, 0.48).normalize().multiplyScalar(d));
      camera.lookAt(c);
    }
    camera.updateProjectionMatrix();
    s.faceCamera?.(camera.getWorldDirection(new THREE.Vector3()), 1);   // (an interior: the walls facing us fold down)
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/webp", 0.86);
  } finally {
    scene.remove(s.root);
    s.dispose();
  }
}

// ── kept in the browser ──
const db = new Promise((done) => {
  try {
    const r = indexedDB.open("editor-thumbs", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("t");
    r.onsuccess = () => done(r.result);
    r.onerror = () => done(null);
  } catch { done(null); }
});
const ask = async (mode, fn) => { const d = await db; if (!d) return null; return new Promise((done) => { try { const q = fn(d.transaction("t", mode).objectStore("t")); q.onsuccess = () => done(q.result ?? null); q.onerror = () => done(null); } catch { done(null); } }); };
// (a short hash of what it shows: changed, another key)
function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const memory = new Map();
let queue = Promise.resolve();
/**
 * A picture of it (a data URL), or null if it can't be drawn: kind "scene" | "asset" | "material" | "character" |
 * "move", what (as SHOW takes it), stamp (what it is now, as text: for assets made in code, their id and parts).
 */
export function thumb(kind, what, stamp = JSON.stringify(what)) {
  const key = `${VERSION}:${kind}:${hash(stamp)}`;
  if (memory.has(key)) return memory.get(key);
  const p = (async () => {
    const kept = await ask("readonly", (t) => t.get(key));
    if (kept) return kept;
    // (one at a time, a breath between: the editor stays quick)
    const url = await (queue = queue.then(() => new Promise((done) => setTimeout(() => { try { done(draw(kind, what)); } catch (e) { console.warn(`no picture of ${kind}`, e); done(null); } }, 16))));
    if (url) ask("readwrite", (t) => t.put(url, key));
    return url;
  })();
  memory.set(key, p);
  return p;
}
