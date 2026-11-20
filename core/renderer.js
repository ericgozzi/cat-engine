// The one place a renderer is made (docs/roadmap.md, phase 5): three's WebGPURenderer (WebGPU, or WebGL 2 where a
// browser has no WebGPU), with the engine's colour, tone mapping, shadows and clipping as every view had them.
// A page whose import map has no "three/webgpu" (an app's own page, a project's old one) gets the WebGLRenderer
// instead, the same way: nothing to change for it.
//
//   createRenderer({ canvas, alpha, quality, backend }) → renderer (now; drawing starts once it's ready)
//     renderer.ready: a promise, resolved when it can draw (a WebGPU device takes a moment)
//     renderer.isWebGPU: three's WebGPURenderer (whatever its backend), else the WebGLRenderer
//   picture(renderer, scene, camera, { type, quality }) → a Blob of what the camera sees now
//
// quality (rule 6 of the roadmap): "low" | "medium" | "high" | "auto" (the default: "low" on a phone, else "high")
// sets the pixel ratio and the shadows. backend: "auto" (the default), "webgpu" or "webgl" (also settable for a whole
// page: SETTINGS.renderer, or ?renderer=webgl in the address, to compare the two).
import * as THREE from "three";
import { SETTINGS } from "../registry.js";

// three's WebGPU build, if this page can have it (its classes are the same as "three"'s: one three.core.js)
const GPU = typeof document === "undefined" ? null : await import("three/webgpu").catch(() => null);
/** Can this page make a WebGPURenderer at all ("three/webgpu" in its import map)? */
export const HAS_WEBGPU_BUILD = !!GPU?.WebGPURenderer;
/**
 * A group whose clipping planes cut what's in it: WebGPURenderer clips by these (not by a material's clippingPlanes);
 * the WebGLRenderer draws it as a plain group (it reads the materials' planes). Set both, and both cut the same.
 */
export const ClippingGroup = GPU?.ClippingGroup || THREE.Group;

const phone = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 700;
/** A quality level → what it sets: { pixelRatio (the most), shadowSize, shadowType, antialias }. */
export function qualityOf(level = "auto") {
  const q = level === "auto" ? (phone() ? "low" : "high") : level;
  return {
    low: { level: "low", pixelRatio: 1, shadowSize: 1024, shadowType: THREE.BasicShadowMap, antialias: false },
    medium: { level: "medium", pixelRatio: 1.5, shadowSize: 1024, shadowType: THREE.PCFShadowMap, antialias: true },
    high: { level: "high", pixelRatio: 2, shadowSize: 2048, shadowType: THREE.PCFShadowMap, antialias: true },
  }[q] || qualityOf("high");
}

const wanted = (backend) => {
  const asked = typeof location !== "undefined" && new URLSearchParams(location.search).get("renderer");
  return asked || backend || SETTINGS.renderer || "auto";
};

/**
 * A renderer with the engine's settings. canvas: draw on this one (else its own: renderer.domElement); alpha: see
 * through where nothing's drawn; quality: see above; backend: "auto" | "webgpu" | "webgl".
 */
export function createRenderer({ canvas, alpha = false, quality = "auto", backend, toneMapping = THREE.ACESFilmicToneMapping, exposure = 1, shadows = true } = {}) {
  const Q = qualityOf(quality), how = wanted(backend);
  const gpu = how !== "webgl" && HAS_WEBGPU_BUILD;
  const renderer = gpu
    ? new GPU.WebGPURenderer({ canvas, alpha, antialias: Q.antialias, forceWebGL: how === "webgl2" })
    : new THREE.WebGLRenderer({ canvas, alpha, antialias: Q.antialias, preserveDrawingBuffer: false });
  renderer.isWebGPU = gpu;
  renderer.quality = Q;
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, Q.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = Q.shadowType;
  renderer.localClippingEnabled = true;   // (an interior's walls are cut by planes of their own)
  renderer.ready = gpu ? renderer.init().then(() => renderer) : Promise.resolve(renderer);
  if (gpu) asWebGL(renderer);
  return renderer;
}

// ── What WebGPURenderer does differently, made the same as the WebGLRenderer (so every view looks as it did) ──
function asWebGL(renderer) {
  // 1. It tone-maps the whole frame at the end, the background colour too (WebGL leaves a plain colour background
  //    as it is): a colour background is drawn through the tone mapping's inverse, so it comes out as the file says.
  const render = renderer.render.bind(renderer), shown = new THREE.Color(), own = new WeakMap();
  renderer.render = (scene, camera) => {
    if (!renderer.initialized) return;   // (not ready yet: the next frame draws)
    const bg = scene.isScene && scene.background?.isColor ? scene.background : null;
    if (!bg || renderer.getRenderTarget() !== null) return render(scene, camera);
    shown.copy(bg);
    let c = own.get(bg);
    if (!c || !c.from.equals(bg) || c.tm !== renderer.toneMapping || c.ex !== renderer.toneMappingExposure) {
      c = { from: bg.clone(), tm: renderer.toneMapping, ex: renderer.toneMappingExposure, to: untoneMapped(bg, renderer.toneMapping, renderer.toneMappingExposure) };
      own.set(bg, c);
    }
    bg.copy(c.to);
    try { return render(scene, camera); } finally { bg.copy(shown); }
  };
  // 2. Things only the WebGLRenderer has
  renderer.forceContextLoss ??= () => {};
}

// three's ACES filmic curve (src/nodes/display/ToneMappingFunctions.js), and its inverse: a linear colour c → the
// linear colour that comes out as c once tone-mapped
const ACES_IN = [[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]];
const ACES_OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const mul = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
function inverse3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map((r) => r.map((x) => x / det));
}
const ACES_IN_INV = inverse3(ACES_IN), ACES_OUT_INV = inverse3(ACES_OUT);
const rrt = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
// y = rrt(v), solved for v (the positive root of a quadratic)
function rrtInverse(y) {
  const a = 1 - 0.983729 * y, b = 0.0245786 - 0.4329510 * y, c = -0.000090537 - 0.238081 * y;
  if (Math.abs(a) < 1e-9) return -c / b;
  return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
}
/** The ACES curve as three applies it to a linear colour [r, g, b] (for tests). */
export function acesFilmic(rgb, exposure = 1) {
  const v = mul(ACES_IN, rgb.map((x) => (x * exposure) / 0.6)).map(rrt);
  return mul(ACES_OUT, v).map((x) => Math.min(1, Math.max(0, x)));
}
/** A colour (linear) → the colour to draw so that, tone-mapped, it comes out as the first one. */
export function untoneMapped(color, toneMapping, exposure = 1) {
  const rgb = [color.r, color.g, color.b];
  let out = rgb;
  if (toneMapping === THREE.ACESFilmicToneMapping) {
    const y = mul(ACES_OUT_INV, rgb.map((x) => Math.min(0.995, x)));   // (white itself is never reached: just under it)
    out = mul(ACES_IN_INV, y.map(rrtInverse)).map((x) => (Math.max(0, x) * 0.6) / exposure);
  } else if (toneMapping === THREE.LinearToneMapping) out = rgb.map((x) => x / exposure);
  return new THREE.Color(out[0], out[1], out[2]);
}

/**
 * A picture of what the camera sees, drawn now → a Blob (type: "image/png" | "image/jpeg" | "image/webp").
 * (WebGPU keeps no frame to read back later, so the picture is drawn and taken in one go.)
 */
export async function picture(renderer, scene, camera, { type = "image/png", quality = 0.92 } = {}) {
  await renderer.ready;
  renderer.render(scene, camera);
  const canvas = renderer.domElement;
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type, quality));
}
