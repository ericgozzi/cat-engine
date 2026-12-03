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

const phone = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 700;
const askedFor = () => (typeof location !== "undefined" && new URLSearchParams(location.search).get("renderer")) || "";
/**
 * Phones draw with the WebGLRenderer (WebGPU on phones is still patchy, and its build is 2.3 MB more to download);
 * ?renderer=webgpu (or webgl2) in the address tries WebGPU on a phone anyway.
 */
export const PHONES_USE_WEBGL = true;
// three's WebGPU build, if this page can have it (its classes are the same as "three"'s: one three.core.js)
const skipGPU = PHONES_USE_WEBGL && phone() && !["webgpu", "webgl2"].includes(askedFor());
const GPU = typeof document === "undefined" || skipGPU ? null : await import("three/webgpu").catch(() => null);
/** Can this page make a WebGPURenderer at all ("three/webgpu" in its import map)? */
export const HAS_WEBGPU_BUILD = !!GPU?.WebGPURenderer;
/**
 * A group whose clipping planes cut what's in it: WebGPURenderer clips by these (not by a material's clippingPlanes);
 * the WebGLRenderer draws it as a plain group (it reads the materials' planes). Set both, and both cut the same.
 */
export const ClippingGroup = GPU?.ClippingGroup || THREE.Group;

/** A quality level → what it sets: { pixelRatio (the most), shadowSize, shadowType, antialias }. */
export function qualityOf(level = "auto") {
  const q = level === "auto" ? (phone() ? "low" : "high") : level;
  return {
    low: { level: "low", pixelRatio: 1, shadowSize: 1024, shadowType: THREE.BasicShadowMap, antialias: false },
    medium: { level: "medium", pixelRatio: 1.5, shadowSize: 1024, shadowType: THREE.PCFShadowMap, antialias: true },
    high: { level: "high", pixelRatio: 2, shadowSize: 2048, shadowType: THREE.PCFShadowMap, antialias: true },
  }[q] || qualityOf("high");
}

/** The lower of two quality levels ("auto" as this device has it; most: a scene's look.quality, or none). */
export function atMost(level = "auto", most = null) {
  if (!most || most === "auto") return level;
  const order = ["low", "medium", "high"], a = qualityOf(level).level, b = qualityOf(most).level;
  return order[Math.min(order.indexOf(a), order.indexOf(b))];
}

const wanted = (backend) => askedFor() || backend || SETTINGS.renderer || "auto";
/** Can this page draw node materials (core/nodes.js)? Only WebGPURenderer can (its WebGL 2 backend too). */
export const nodeMaterialsOK = () => HAS_WEBGPU_BUILD && !["webgl", "none"].includes(wanted()) && can3D();

/**
 * A renderer with the engine's settings. canvas: draw on this one (else its own: renderer.domElement); alpha: see
 * through where nothing's drawn; quality: see above; backend: "auto" | "webgpu" | "webgl".
 */
export function createRenderer({ canvas, alpha = false, quality = "auto", backend, toneMapping = THREE.ACESFilmicToneMapping, exposure = 1, shadows = true } = {}) {
  const Q = qualityOf(quality), how = wanted(backend);
  if (how === "none" || !can3D()) return noRenderer(canvas, Q);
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
  skipUnseen(renderer);
  return renderer;
}

/**
 * :eye-off: What isn't drawn but still casts its shadows (an object's userData.unseen: scene/rooms.js's invisible walls,
 * roofs, slabs): left out of what the camera draws, not out of the shadows' pictures (they draw with their own
 * function, WebGPU; their own depth material, WebGL). WebGPU: the camera's pass skips it; WebGL: drawn writing nothing.
 */
const UNSEEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function skipUnseen(renderer) {
  if (renderer.setRenderObjectFunction) {
    renderer.setRenderObjectFunction(function (object, ...rest) { if (!object.userData.unseen) this.renderObject(object, ...rest); });
    return;
  }
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    const swapped = [];
    scene.traverse((o) => { if (o.isMesh && o.userData.unseen && o.material !== UNSEEN) { swapped.push([o, o.material]); o.material = UNSEEN; } });
    try { render(scene, camera); } finally { for (const [o, m] of swapped) o.material = m; }
  };
}

// ── A browser that can't draw 3D (neither WebGPU nor WebGL 2): a message where the view would be ──
let canDraw = null;
/** Can this browser draw 3D at all (WebGPU, or WebGL 2)? */
export function can3D() {
  if (canDraw !== null) return canDraw;
  if (typeof document === "undefined") return (canDraw = false);
  try { canDraw = !!globalThis.navigator?.gpu || !!document.createElement("canvas").getContext("webgl2"); } catch { canDraw = false; }
  return canDraw;
}
export const NO_3D_MESSAGE = "This browser can't draw 3D (it has neither WebGPU nor WebGL 2). A recent Chrome, Edge, Firefox or Safari can.";
// a stand-in renderer: its "canvas" is the message; drawing does nothing; a picture can't be taken
function noRenderer(canvas, Q) {
  const el = document.createElement("div");
  el.className = "cat-engine-no-3d";
  el.setAttribute("role", "note");
  el.textContent = NO_3D_MESSAGE;
  Object.assign(el.style, { display: "grid", placeItems: "center", width: "100%", height: "100%", minHeight: "120px", boxSizing: "border-box",
    padding: "16px", textAlign: "center", font: "14px/1.4 system-ui, sans-serif", color: "#5B6070", background: "#FBF6EA" });
  if (canvas) { canvas.style.display = "none"; canvas.after(el); }   // (its own canvas stays, hidden: the page may still measure it)
  const size = { x: 1, y: 1 }, nothing = () => {};
  const own = {
    isNoRenderer: true, isWebGPU: false, quality: Q, domElement: el, ready: Promise.resolve(null), initialized: true,
    shadowMap: { enabled: false, type: 0 }, info: { render: {}, memory: {} }, capabilities: {}, toneMapping: 0, toneMappingExposure: 1,
    outputColorSpace: THREE.SRGBColorSpace, localClippingEnabled: true, clippingPlanes: [],
    getPixelRatio: () => 1, getSize: (v) => (v ? v.set(size.x, size.y) : { ...size }), getDrawingBufferSize: (v) => (v ? v.set(size.x, size.y) : { ...size }),
    setSize: (w, h) => { size.x = w; size.y = h; }, getRenderTarget: () => null, getViewport: (v) => v, getScissor: (v) => v, getScissorTest: () => false,
  };
  // (anything else a view calls on its renderer: does nothing)
  return new Proxy(own, { get: (o, k) => (k in o ? o[k] : typeof k === "string" ? nothing : undefined), set: (o, k, v) => { o[k] = v; return true; } });
}

// ── What WebGPURenderer does differently, made the same as the WebGLRenderer (so every view looks as it did) ──
function asWebGL(renderer) {
  // 1. It tone-maps the whole frame at the end, the background colour too (WebGL leaves a plain colour background
  //    as it is): a colour background is drawn through the tone mapping's inverse, so it comes out as the file says.
  const render = renderer.render.bind(renderer), shown = new THREE.Color(), own = new WeakMap();
  renderer.render = (scene, camera) => {
    if (!renderer.initialized) return;   // (not ready yet: the next frame draws)
    const bg = scene.isScene && scene.background?.isColor ? scene.background : null;
    // (into a picture of its own: as it is, unless it's a camera filters' pass, tone-mapped at its end: core/post.js)
    if (!bg || (renderer.getRenderTarget() !== null && !renderer.userData?.toneLater)) return render(scene, camera);
    shown.copy(bg);
    const later = renderer.getRenderTarget() !== null ? renderer.userData.toneLater : null, tm = later?.tm ?? renderer.toneMapping, ex = later?.ex ?? renderer.toneMappingExposure;
    let c = own.get(bg);
    if (!c || !c.from.equals(bg) || c.tm !== tm || c.ex !== ex) {
      c = { from: bg.clone(), tm, ex, to: untoneMapped(bg, tm, ex) };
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
  if (renderer.isNoRenderer) throw new Error(NO_3D_MESSAGE);
  renderer.render(scene, camera);
  const canvas = renderer.domElement;
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), type, quality));
}

/**
 * A video stream of what the renderer draws (for a MediaRecorder), fps frames a second at most. WebGPU's canvas
 * offers the stream a frame only now and then, so there each frame drawn is handed to it as it's drawn. Stop its
 * track when done: stream.getTracks()[0].stop().
 */
export function videoStream(renderer, fps = 30) {
  if (renderer.isNoRenderer) return new MediaStream();
  const canvas = renderer.domElement;
  if (!renderer.isWebGPU) return canvas.captureStream(fps);
  const stream = canvas.captureStream(0), track = stream.getVideoTracks()[0], render = renderer.render;
  let last = -Infinity;
  renderer.render = (scene, camera) => {
    const out = render(scene, camera);
    const now = performance.now();
    if (renderer.getRenderTarget() === null && now - last >= 1000 / fps - 2) { last = now; track.requestFrame?.(); }
    return out;
  };
  const stop = track.stop.bind(track);
  track.stop = () => { renderer.render = render; stop(); };
  return stream;
}

/**
 * A recording of what the renderer draws, started and ready: → { stop() → a Blob (webm), mimeType }. It resolves once
 * the recorder is really taking frames (the first one in a page takes a moment, more on WebGPU: start what's to be
 * recorded after this resolves, so nothing at its start is missed). null: this browser can't record.
 */
export async function record(renderer, { fps = 30, bitsPerSecond = 8e6, timeout = 4000 } = {}) {
  if (renderer.isNoRenderer) return null;
  const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => globalThis.MediaRecorder?.isTypeSupported(m));
  if (!mimeType) return null;
  await renderer.ready;
  const stream = videoStream(renderer, fps), rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitsPerSecond }), chunks = [];
  let started;
  const ready = new Promise((ok) => { started = ok; setTimeout(ok, timeout); });
  rec.ondataavailable = (e) => { if (e.data.size) { chunks.push(e.data); started(); } };
  const stopped = new Promise((ok) => { rec.onstop = ok; });
  rec.start(100);
  await ready;
  return {
    mimeType,
    async stop() { rec.stop(); await stopped; stream.getTracks().forEach((t) => t.stop()); return new Blob(chunks, { type: "video/webm" }); },
  };
}
