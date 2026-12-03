// A scene's look drawn (docs/roadmap.md, phase 6; the data: scene/look.js): its sky (one colour, painted, or three's
// physical Sky with the sun where the scene's sun is), the light all round it from an HDRI (scene.environment, and the
// background if it says so), its fog, and its night (stars, a moon, fireflies) as dark as the view says it is.
// Every view has one: the editor's, the player (an exported page), the stage (open(), the islands).
//
//   const env = createEnvironment(scene, { renderer });
//   env.set(json)                         the scene file's look (again after each change: only what changed is redone)
//   env.setArea(object)                   where the fireflies fly (the scene's root)
//   env.show({ sky, fog, night })         what's drawn (the editor: only in its Look view; the HDRI's light always)
//   env.update(camera, { t, dt, night, sun })   every frame: the timeline's keys at t, night 0 … 1, the sun light
//   env.dispose()
//
// Pay for what you use (roadmap rule 5): three's Sky and the HDR / EXR loaders load when a scene has them. A flat
// (orthographic) camera sees a flat sky: a painted picture of it behind the scene, as a backdrop is.
import * as THREE from "three";
import { lookAt, lookTracks, paintSky, physicalSkyColors, HDRIS, WIDE_FROM } from "./look.js";
import { untoneMapped, acesFilmic } from "../core/renderer.js";
import { SETTINGS } from "../registry.js";

// (import.meta.url through a name: Vite would take new URL("../", import.meta.url) for an asset, and find the package's entry)
const HERE = import.meta.url;
const ENGINE_ROOT = new URL("../", HERE);
const NIGHT_SKY = "#1B2340";   // (a plain sky at night, and the fog's colour then: as the editor's night preview)
// (either way round: smooth(0.6, 0.5, x) is 1 under 0.5 and 0 over 0.6; three's smoothstep only goes up)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SKY_EXPOSURE = 0.45;   // (the physical sky's brightness: as three's examples draw it)

/** Where an HDRI is: one of the engine's (HDRIS: "park"), "engine/…", else a path from the project's root. */
export function hdriURL(src) {
  if (HDRIS.some((h) => h.id === src)) return new URL(`content/hdri/${src}.hdr`, ENGINE_ROOT).href;
  if (src.startsWith("engine/")) return new URL(src.slice(7), ENGINE_ROOT).href;
  return new URL(src, SETTINGS.root).href;
}
const hdris = new Map();   // url → a promise of its texture (shared by every view: never freed)
/** An HDRI (.hdr or .exr) as an equirectangular texture: → a promise (null if it can't be had). */
export function loadHDRI(src) {
  const url = hdriURL(src);
  if (!hdris.has(url)) hdris.set(url, (async () => {
    const exr = /\.exr($|\?)/i.test(url);
    const { HDRLoader, EXRLoader } = exr ? await import("three/addons/loaders/EXRLoader.js") : await import("three/addons/loaders/HDRLoader.js");
    const tex = await new (exr ? EXRLoader : HDRLoader)().loadAsync(url);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.userData.hdri = src;
    return tex;
  })().catch((e) => { console.warn(`look: the HDRI "${src}" couldn't be loaded (${url}): ${e.message}`); hdris.delete(url); return null; }));
  return hdris.get(url);
}
/** An HDRI's average colour round its top and round its horizon ("#RRGGBB" as shown): a flat camera's backdrop, the fog's. */
function hdriColors(tex) {
  const { data, width: w, height: h } = tex.image, half = data instanceof Uint16Array, v = (x) => (half ? THREE.DataUtils.fromHalfFloat(x) : x);
  const row = (y) => { const s = [0, 0, 0]; for (let x = 0; x < w; x += 4) for (let k = 0; k < 3; k++) s[k] += v(data[(y * w + x) * 4 + k]); return new THREE.Color(...s.map((c) => c / Math.ceil(w / 4))); };
  // (rows are from the top in the file, but three keeps them as they came: the first is the top)
  return { top: row(Math.floor(h * 0.15)), horizon: row(Math.floor(h * 0.47)) };
}

// small pictures drawn in code (no files): a soft dot, the moon, the sun
function dotTexture(size, draw) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = draw((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1), i = (y * size + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
const softDot = () => dotTexture(32, (x, y) => { const d = Math.hypot(x, y); return [255, 255, 255, Math.round(255 * Math.max(0, 1 - d) ** 2)]; });
const moonPicture = () => dotTexture(64, (x, y) => {
  const d = Math.hypot(x, y), disc = smooth(0.62, 0.58, d), glow = Math.max(0, 1 - d) ** 3 * 0.5;
  const crater = [[-0.2, -0.15, 0.13], [0.18, 0.2, 0.09], [0.1, -0.28, 0.07]].some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r) ? 0.88 : 1;
  const k = disc * crater;
  return [Math.round(235 * k + 160 * (1 - disc)), Math.round(238 * k + 180 * (1 - disc)), Math.round(250 * k + 255 * (1 - disc)), Math.round(255 * Math.min(1, disc + glow))];
});
const sunPicture = () => dotTexture(64, (x, y) => {
  const d = Math.hypot(x, y), disc = smooth(0.42, 0.38, d), glow = Math.max(0, 1 - d) ** 2 * 0.55;
  return [255, Math.round(238 + 10 * disc), Math.round(190 + 40 * disc), Math.round(255 * Math.min(1, disc + glow))];
});

/** Random points on the sky (above the horizon), the same each time: [[x, y, z, brightness]…]. */
function starPoints(n, seed = 11) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => {
    const y = 0.04 + rnd() * 0.96, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.35 + 0.65 * rnd() ** 2];
  });
}

/**
 * A scene's look, drawn in scene (see above). renderer: the view's (its tone mapping: the sky and the fog are drawn to
 * come out as the file's colours; WebGPU or WebGL: which Sky); quality: its level ("low": smaller pictures, fewer stars).
 */
export function createEnvironment(scene, { renderer, quality } = {}) {
  const level = quality || renderer?.quality?.level || "high";
  const low = level === "low";
  const group = new THREE.Group();
  group.name = "look";
  scene.add(group);
  const base = { background: scene.background, fog: scene.fog, environment: scene.environment };   // (the view's own: back when the look has none)

  // through the tone mapping's inverse: a colour ("#RRGGBB", or rgb 0 … 1 as written) → the linear colour to draw
  const toneMapping = () => renderer?.toneMapping ?? THREE.NoToneMapping, exposure = () => renderer?.toneMappingExposure ?? 1;
  const untone = (c) => untoneMapped(c instanceof THREE.Color ? c : new THREE.Color(c), toneMapping(), exposure());
  const srgbToLinear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const tmp = new THREE.Color();
  const asStored = (rgb) => { tmp.setRGB(srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])); const c = untone(tmp); return [c.r, c.g, c.b]; };

  let fogShift = 0;   // (a flat camera's: how far the scene starts from it)
  let json = null, look = lookAt(null), shown = { sky: true, fog: true, night: true }, night = 0, flat = false, keyed = false;
  let hdri = null, hdriFor = null, hdriColorsOf = null, physical = null, physicalFor = null, version = 0;
  const painted = new Map();   // key → a painted sky's texture
  let ready = Promise.resolve();
  const owns = { bg: false, fog: false, env: false };   // (what it has set on the scene: put back when the look no longer says)

  // ── what's drawn on the sky: stars, a moon, the sun's disc (a painted sky's), fireflies ──
  const dot = softDot();
  const STARS = low ? 300 : 900;
  const quad = new THREE.PlaneGeometry(1, 1);
  const starMat = new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const stars = new THREE.InstancedMesh(quad, starMat, STARS);
  stars.frustumCulled = false; stars.renderOrder = -10; stars.name = "stars";
  {
    const m = new THREE.Matrix4(), o = new THREE.Object3D(), c = new THREE.Color();
    starPoints(STARS).forEach(([x, y, z, b], i) => {
      o.position.set(x, y, z); o.lookAt(0, 0, 0); o.scale.setScalar(0.0035 + 0.004 * b); o.updateMatrix();
      stars.setMatrixAt(i, m.copy(o.matrix));
      stars.setColorAt(i, c.setRGB(b, b, b * 1.05));
    });
  }
  // (a flat camera: the stars on a sheet behind the scene)
  const sheetStars = (() => {
    const w = low ? 256 : 512, h = w / 2, data = new Uint8Array(w * h * 4);
    starPoints(low ? 160 : 420, 23).forEach(([x, y, , b]) => {
      const px = Math.floor(((x + 1) / 2) * w) % w, py = Math.floor(y * h) % h, i = (py * w + px) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(255 * b); data[i + 3] = 255;
    });
    const t = new THREE.DataTexture(data, w, h);
    t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();
  const sheet = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: sheetStars, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  sheet.frustumCulled = false; sheet.renderOrder = -10; sheet.name = "stars";
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonPicture(), transparent: true, depthWrite: false, fog: false, opacity: 0, alphaTest: 0.02 }));
  moon.name = "moon"; moon.renderOrder = -9; moon.frustumCulled = false;
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunPicture(), transparent: true, depthWrite: false, fog: false, opacity: 0, alphaTest: 0.02 }));
  sunDisc.name = "sun"; sunDisc.renderOrder = -9; sunDisc.frustumCulled = false;
  const FLIES = 200;
  const flyMat = new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#E4FF8A" });
  const flies = new THREE.InstancedMesh(quad, flyMat, FLIES);
  flies.frustumCulled = false; flies.name = "fireflies";
  { const white = new THREE.Color(1, 1, 1); for (let i = 0; i < FLIES; i++) flies.setColorAt(i, white); }   // (their colours from the start: the material is made with them)
  flies.count = 0;
  const flyData = Array.from({ length: FLIES }, (_, i) => ({ u: (Math.sin(i * 12.9898) * 43758.5453) % 1, v: (Math.sin(i * 78.233) * 12345.678) % 1, h: (Math.sin(i * 3.7) * 9631.3) % 1, p: i * 2.399 }));
  const area = new THREE.Box3(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
  group.add(stars, sheet, moon, sunDisc, flies);
  const unpickable = (x) => { x.raycast = () => {}; };   // (taps and the editor's clicks go through the sky)
  [stars, sheet, moon, sunDisc, flies].forEach(unpickable);

  // ── the sky itself ──
  function paintedTexture(sky, isFlat) {
    const key = `${isFlat}|${sky.top}|${sky.horizon}|${sky.ground}|${Math.round((sky.clouds || 0) * 20)}|${toneMapping()}|${exposure()}`;
    if (painted.has(key)) return painted.get(key);
    const w = isFlat ? (low ? 128 : 256) : (low ? 256 : 512), h = w / 2;   // (512: about 70 ms to paint)
    const f = paintSky({ ...sky, clouds: Math.round((sky.clouds || 0) * 20) / 20 }, w, h, { flat: isFlat, out: asStored });
    const half = new Uint16Array(f.length);
    for (let i = 0; i < f.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(f[i], 65000));
    const t = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.colorSpace = THREE.LinearSRGBColorSpace;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.wrapS = isFlat ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (!isFlat) t.mapping = THREE.EquirectangularReflectionMapping;
    t.needsUpdate = true;
    // (a few kept: the timeline may go back and forth between two)
    if (painted.size > 6) { const [k0, t0] = painted.entries().next().value; t0.dispose(); painted.delete(k0); }
    painted.set(key, t);
    return t;
  }
  // a flat camera's backdrop from two colours: top and horizon
  const flatFrom = (top, horizon) => paintedTexture({ top: `#${top.getHexString()}`, horizon: `#${horizon.getHexString()}`, ground: `#${horizon.getHexString()}`, clouds: 0 }, true);
  async function physicalSky() {
    if (physical) return physical;
    // (three's Sky is made for an exposure of about 0.5, the views draw at 1: it gets its own, SKY_EXPOSURE)
    if (renderer?.isWebGPU) {
      const [{ SkyMesh }, { vec4 }] = await Promise.all([import("three/addons/objects/SkyMesh.js"), import("three/tsl")]);
      physical = new SkyMesh();
      const c = physical.material.colorNode;
      physical.material.colorNode = vec4(c.rgb.mul(SKY_EXPOSURE), 1);
    } else {
      const { Sky } = await import("three/addons/objects/Sky.js");
      physical = new Sky();
      physical.material.fragmentShader = physical.material.fragmentShader.replace("gl_FragColor = vec4( texColor, 1.0 );", `gl_FragColor = vec4( texColor * ${SKY_EXPOSURE.toFixed(3)}, 1.0 );`);
    }
    physical.name = "sky";
    physical.frustumCulled = false;
    physical.renderOrder = -20;
    physical.material.fog = false;
    physical.visible = false;
    unpickable(physical);
    group.add(physical);
    return physical;
  }
  const skyU = (k, v) => { if (!physical) return; if (physical.isSkyMesh) physical[k].value = v; else physical.material.uniforms[k].value = v; };

  // the sky's top and horizon colours as shown ("#…": the painted one's, a plain one's, the physical one's now)
  const sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  function horizonColor() {
    const s = look.sky;
    if (look.environment?.background && hdriColorsOf) { const h = hdriColorsOf.horizon, c = toneMapping() === THREE.ACESFilmicToneMapping ? acesFilmic([h.r, h.g, h.b], exposure()) : [h.r, h.g, h.b]; return new THREE.Color(...c.map((x) => Math.min(1, x))); }
    if (s?.kind === "painted") return new THREE.Color(s.horizon);
    if (s?.kind === "color") return new THREE.Color(s.color);
    if (s?.kind === "physical") return new THREE.Color(physicalSkyColors(Math.asin(sunDir.y), s.haze).horizon);
    return base.background?.isColor ? base.background.clone() : new THREE.Color("#FBF6EA");
  }

  // ── the shadows (look.shadows, phase 7): soft edges, the sun's box round the scene, two cascades for a wide one ──
  // (the sun is the view's: it's handed to update() each frame; what's set on it is put back when the look no longer says)
  let sunOf = null, sunWas = null, wide = null, wideLoading = null, areaRoot = null, areaKey = "";
  const lightCam = new THREE.OrthographicCamera(), corner = new THREE.Vector3();
  const wideOn = () => {
    const sh = look.shadows;
    if (!sh || low || sh.wide === false) return false;
    return sh.wide === true || Math.max(area.max.x - area.min.x, area.max.z - area.min.z) >= WIDE_FROM;
  };
  // a soft edge this wide (m) on a shadow map whose texels are this wide (m): its radius in texels
  const radiusFor = (soft, texel) => THREE.MathUtils.clamp((soft * 0.3) / Math.max(texel, 1e-4), 1, 10);
  async function sunLight() {
    if (wide) return wide;
    const [{ SunLight }, node] = await Promise.all([import("three/addons/lights/SunLight.js"), renderer?.isWebGPU ? import("three/addons/lights/SunLightNode.js") : null]);
    if (node) renderer.library.addLight(node.SunLightNode, SunLight);
    wide = new SunLight();
    wide.name = "sun (wide shadows)";
    wide.castShadow = true;
    wide.shadow.mapSize.setScalar(renderer?.quality?.shadowSize || 2048);
    wide.shadow.bias = -0.0004; wide.shadow.normalBias = 0.02;
    wide.visible = false;
    group.add(wide);
    return wide;
  }
  function shadowsUpdate(sun) {
    const sh = look.shadows;
    if (sunOf && sunOf !== sun) restoreSun();
    if (!sh || !sun?.shadow) { if (sunOf) restoreSun(); if (wide) wide.visible = false; return; }
    if (!sunOf) {
      sunOf = sun;
      const c = sun.shadow.camera;
      sunWas = { left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far, radius: sun.shadow.radius, mask: sun.layers.mask };
    }
    // the box round the scene, as the sun sees it (the area's corners in its view), again when either moves
    const key = `${areaKey}|${sun.position.toArray().map((x) => x.toFixed(2))}|${sun.target.position.toArray().map((x) => x.toFixed(2))}`;
    if (key !== fitKey) {
      fitKey = key;
      lightCam.position.copy(sun.position); lightCam.lookAt(sun.target.position); lightCam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? area.max.x : area.min.x, i & 2 ? area.max.y + 2 : area.min.y, i & 4 ? area.max.z : area.min.z).applyMatrix4(lightCam.matrixWorldInverse);
        x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y); z0 = Math.min(z0, corner.z); z1 = Math.max(z1, corner.z);
      }
      const c = sun.shadow.camera, pad = 0.6;
      Object.assign(c, { left: x0 - pad, right: x1 + pad, bottom: y0 - pad, top: y1 + pad, near: Math.max(0.1, -z1 - pad), far: -z0 + pad });
      c.updateProjectionMatrix();
    }
    const c = sun.shadow.camera, texel = (c.right - c.left) / (sun.shadow.mapSize.x || 2048);
    sun.shadow.radius = radiusFor(sh.soft, texel);
    // two cascades (three's SunLight) instead of the one map: the sun's own light off meanwhile, the cascades as it is
    if (wideOn()) {
      if (!wide) { wideLoading ??= sunLight().then(() => { wideLoading = null; }).catch((e) => { console.warn(`look: no wide shadows (${e.message})`); }); return; }
      wide.visible = sun.visible;
      wide.color.copy(sun.color); wide.intensity = sun.intensity;
      wide.position.subVectors(sun.position, sun.target.position).normalize().multiplyScalar(c.far * 0.5);
      wide.shadow.camera.far = Math.max(60, area.getSize(corner).length() * 1.5);
      wide.shadow.radius = Math.max(1, radiusFor(sh.soft, wide.shadow.camera.far / 2 / wide.shadow.mapSize.x) * 0.5);
      sun.layers.disableAll();
    } else {
      if (wide) wide.visible = false;
      sun.layers.mask = sunWas.mask;
    }
  }
  let fitKey = "";
  function restoreSun() {
    if (!sunOf) return;
    const c = sunOf.shadow.camera;
    Object.assign(c, { left: sunWas.left, right: sunWas.right, top: sunWas.top, bottom: sunWas.bottom, near: sunWas.near, far: sunWas.far });
    c.updateProjectionMatrix();
    sunOf.shadow.radius = sunWas.radius;
    sunOf.layers.mask = sunWas.mask;
    sunOf = null; sunWas = null; fitKey = "";
  }

  // ── a soft dark spot under each character (look.shadows.contact): where they stand, even out of the sun ──
  const spotTex = dotTexture(64, (x, y) => { const d = Math.hypot(x, y); return [0, 0, 0, Math.round(255 * smooth(1, 0.15, d) ** 1.4)]; });
  const spotGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const spotMat = new THREE.MeshBasicMaterial({ map: spotTex, color: "#000000", transparent: true, depthWrite: false, opacity: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const spots = new Map();   // a character's root → its spot
  let spotScan = Infinity;
  function contactUpdate(dt) {
    const amount = look.shadows?.contact ?? 0;
    spotMat.opacity = amount * 0.55;
    if (amount <= 0 || !areaRoot) { for (const s of spots.values()) s.visible = false; return; }
    if ((spotScan += dt) < 1) return;   // (who's there, again every second: people come and go)
    spotScan = 0;
    const box = new THREE.Box3(), size = new THREE.Vector3(), scale = new THREE.Vector3();
    areaRoot.traverse((o) => {
      if (o.userData.character === undefined || o.parent?.userData.character !== undefined || spots.has(o)) return;
      const s = new THREE.Mesh(spotGeo, spotMat);
      s.name = "contact shadow"; s.userData.contact = true; s.renderOrder = 1; unpickable(s);
      box.setFromObject(o, true).getSize(size); o.getWorldScale(scale);
      const w = Math.max(0.35, Math.max(size.x, size.z) * 1.25) / Math.max(scale.x, 1e-3);
      s.scale.set(w, 1, w); s.position.y = 0.012 / Math.max(scale.y, 1e-3);
      o.add(s);
      spots.set(o, s);
    });
    for (const [o, s] of spots) { if (!o.parent) spots.delete(o); else s.visible = true; }
  }
  function clearSpots() { for (const [o, s] of spots) o.remove(s); spots.clear(); spotScan = Infinity; }

  // ── bounce light (lights of type "probe"): a grid of light probes round a room, baked in the view (three's
  //    LightProbeGrid: rendered from each probe, a little at a time); again on bake() ──
  const grids = new Map();   // a probe's key (its name, place, size) → { grid, at, done, total, of }
  let GridClass = null, gridLoading = null, baking = 0;
  const STEP = { high: 1, medium: 1.6 }[level];   // (a probe every … m; low: no bounce light)
  async function gridClass() {
    if (GridClass) return GridClass;
    GridClass = renderer?.isWebGPU ? (await import("three/addons/lighting/LightProbeGrid.js")).LightProbeGrid
      : (await import("three/addons/lighting/LightProbeGridWebGL.js")).LightProbeGridWebGL;
    return GridClass;
  }
  // (baked again by itself when the room or its light changes: a new scene built, a light on, off, brighter, the night;
  // once it has stayed so for a moment, so a fader being dragged doesn't start it over and over)
  let probeScan = Infinity, lightSig = "", changedAt = -1, clock = 0;
  function lightsNow() {
    let sum = 0, n = 0;
    scene.traverse((o) => {
      if (!o.isLight || o.isLightProbeGrid || o.isLightProbe || !o.layers.mask) return;
      let on = o.visible;
      for (let q = o.parent; on && q; q = q.parent) on = q.visible;
      if (on) { sum += o.intensity * (o.color.r + o.color.g + o.color.b); n++; }
    });
    // (in steps of about 20 %: a candle's flicker isn't a change)
    return `${n}|${Math.round(Math.log2(sum + 1) * 4)}|${Math.round(night * 10)}|${(scene.environmentIntensity ?? 1).toFixed(1)}`;
  }
  function probesUpdate(dt) {
    if (!STEP || !areaRoot || renderer?.isNoRenderer) return;
    clock += dt;
    const todoNow = [...grids.values()].some((g) => g.at < g.total);
    if ((probeScan += dt) < 0.5 && !todoNow) return;   // (who's there and what's lit: twice a second, while nothing's baking)
    probeScan = 0;
    if (grids.size) {
      const sig = lightsNow();
      if (sig !== lightSig) { if (lightSig) changedAt = clock; lightSig = sig; }
      if (changedAt >= 0 && clock - changedAt > 0.6) { changedAt = -1; for (const g of grids.values()) g.at = 0; }
    }
    const seen = new Set();
    areaRoot.traverse((o) => {
      const p = o.userData.probe;
      if (!p) return;
      o.updateWorldMatrix(true, false);
      const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), key = `${o.name}|${at.toArray().map((x) => x.toFixed(2))}|${p.size.join(",")}`;
      seen.add(key);
      let g = grids.get(key);
      if (!g) {
        if (!GridClass) { gridLoading ??= gridClass().catch((e) => console.warn(`look: no bounce light (${e.message})`)); return; }
        const [w, h, d] = p.size, res = (x) => Math.max(2, Math.round(x / STEP) + 1);
        const grid = new GridClass(w, h, d, res(w), res(h), res(d));
        grid.name = `bounce: ${o.name}`;
        grid.position.copy(at); grid.updateBoundingBox();
        grid.falloff = 0.75;   // (it fades out past its room: the next room's, the garden, aren't lit by it)
        grid.visible = false;   // (till it's baked)
        group.add(grid);
        g = { grid, at: 0, total: res(w) * res(h) * res(d) };
        grids.set(key, g);
      }
      g.of = o;
      g.grid.intensity = o.intensity ?? 1;
      if (g.at >= g.total) g.grid.visible = o.visible !== false;
    });
    for (const [key, g] of grids) if (!seen.has(key)) { group.remove(g.grid); g.grid.dispose(); grids.delete(key); }
    // a few probes a frame (each one is six small pictures of the room), once the renderer can draw
    const todo = [...grids.values()].find((g) => g.at < g.total);
    if (!todo || !renderer?.initialized) return;
    const n = Math.min(todo.total - todo.at, 12);
    const hidden = [];
    scene.traverse((o) => { if (o.visible && (o.userData.overlay || o.isTransformControlsRoot)) { o.visible = false; hidden.push(o); } });
    for (const g of grids.values()) if (g.grid.visible) { g.grid.visible = false; hidden.push(g.grid); }
    try { todo.grid.bake(renderer, scene, { start: todo.at, count: n, cubemapSize: 16, near: 0.05, far: 60 }); }
    catch (e) { console.warn(`look: the bounce light ${todo.of?.name} couldn't be baked: ${e.message}`); todo.at = todo.total; }
    finally { for (const o of hidden) o.visible = true; }
    todo.at += n;
    probeScan = 0.5;   // (on with it next frame)
    baking = [...grids.values()].reduce((s, g) => s + Math.max(0, g.total - g.at), 0);
  }

  // ── everything, as the look and the view are now ──
  function apply() {
    const sky = shown.sky ? look.sky : null, env = look.environment;
    const n = shown.night && look.night ? night : 0;
    // the light all round (always: it lights the things), its picture behind them (as the sky). What the look doesn't
    // say is left as the view has it (the editor's night preview sets its own background), or put back once.
    if (env && hdri) { scene.environment = hdri; scene.environmentIntensity = env.power * (1 - 0.75 * night); owns.env = true; }
    else if (owns.env) { scene.environment = base.environment; scene.environmentIntensity = 1; owns.env = false; }
    let bg = null, blur = 0, dim = 1;
    if (physical) physical.visible = false;
    if (shown.sky && env?.background && hdri) {
      if (flat && hdriColorsOf) bg = flatFrom(hdriColorsOf.top, hdriColorsOf.horizon);
      else { bg = hdri; blur = env.blur; }
      dim = 1 - 0.85 * n;
    } else if (sky?.kind === "color") {
      bg = new THREE.Color(sky.color).lerp(new THREE.Color(NIGHT_SKY), n);
    } else if (sky?.kind === "painted") {
      bg = paintedTexture(sky, flat);
      dim = 1 - 0.85 * n;
    } else if (sky?.kind === "physical") {
      if (flat) { const c = physicalSkyColors(Math.round((Math.asin(sunDir.y) - n) * 20) / 20, Math.round(sky.haze * 20) / 20); bg = flatFrom(new THREE.Color(c.top), new THREE.Color(c.horizon)); }
      else if (physical && physicalFor === version) {
        physical.visible = true;
        skyU("turbidity", 2 + sky.haze * 18); skyU("rayleigh", 1.6 - sky.haze); skyU("mieCoefficient", 0.003 + sky.haze * 0.02);
        skyU("mieDirectionalG", 0.8); skyU("cloudCoverage", sky.clouds); skyU("cloudDensity", 0.5);
      } else bg = new THREE.Color(physicalSkyColors(Math.asin(sunDir.y), sky.haze).horizon);   // (till three's Sky has loaded)
    }
    if (bg || physical?.visible) { scene.background = bg; scene.backgroundBlurriness = blur; scene.backgroundIntensity = dim; owns.bg = true; }
    else if (owns.bg) { scene.background = base.background; scene.backgroundBlurriness = 0; scene.backgroundIntensity = 1; owns.bg = false; }
    // the fog: the sky's horizon colour, unless it says, darker at night
    const f = shown.fog ? look.fog : null;
    if (f) {
      const c = untone(new THREE.Color(f.color || `#${horizonColor().getHexString()}`).lerp(new THREE.Color(NIGHT_SKY), n * 0.85));
      // (a flat camera stands far back, at a distance that means nothing: there it counts from the scene's near edge,
      // and a fog everywhere becomes one from there on, as thick as far as it would be)
      if (flat) {
        const near = fogShift + (f.density !== undefined ? 0 : f.near), far = fogShift + (f.density !== undefined ? 2.5 / Math.max(f.density, 1e-4) : f.far);
        scene.fog = scene.fog?.isFog ? Object.assign(scene.fog, { near, far }) : new THREE.Fog(c, near, far);
      } else if (f.density !== undefined) scene.fog = scene.fog?.isFogExp2 ? Object.assign(scene.fog, { density: f.density }) : new THREE.FogExp2(c, f.density);
      else scene.fog = scene.fog?.isFog ? Object.assign(scene.fog, { near: f.near, far: f.far }) : new THREE.Fog(c, f.near, f.far);
      scene.fog.color.copy(c);
      owns.fog = true;
    } else if (owns.fog) { scene.fog = base.fog; owns.fog = false; }
    // the night's things
    const nightOn = shown.night && look.night && n > 0.01;
    stars.visible = !flat && nightOn && look.night.stars > 0;
    sheet.visible = flat && nightOn && look.night.stars > 0;
    starMat.opacity = sheet.material.opacity = Math.min(1, n * 1.4) * (look.night?.stars ?? 0);
    stars.count = Math.round(STARS * Math.min(1, (look.night?.stars ?? 0) * 1.5));
    moon.visible = !!(nightOn && look.night.moon);
    moon.material.opacity = smooth(0.2, 0.7, n);
    sunDisc.visible = shown.sky && look.sky?.kind === "painted" && !env?.background && n < 0.9;
    sunDisc.material.opacity = 1 - smooth(0.1, 0.6, n);
    const many = Math.min(FLIES, Math.round((look.night?.fireflies ?? 0) * (low ? 0.5 : 1)));
    flies.count = nightOn ? many : 0;
    flyMat.opacity = smooth(0.3, 0.8, n);
  }

  // ── each frame: what follows the camera, the sun, the keys, the night ──
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), v = new THREE.Vector3();
  const o = new THREE.Object3D(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  let lastKeys = "";
  function update(camera, { t = 0, dt = 0, night: nightNow = night, sun = null, keyT = null } = {}) {   // (keyT: the timeline's time, when a playhead has its own)
    if (!camera) return;
    let again = false;
    if (keyed) {
      const now = lookAt(json, keyT ?? t), sig = JSON.stringify(now);
      if (sig !== lastKeys) { lastKeys = sig; look = now; again = true; }
    }
    if (Math.abs(nightNow - night) > 0.002) { night = nightNow; again = true; }
    if (!!camera.isOrthographicCamera !== flat) { flat = !!camera.isOrthographicCamera; again = true; }
    if (flat && look.fog) {
      // (where the scene starts, seen from the flat camera: its middle's depth, less its size)
      const mid = area.getCenter(v), depth = mid.sub(camera.position).dot(camera.getWorldDirection(fwd)) - area.getSize(right).length() / 2;
      if (Math.abs(depth - fogShift) > 0.25) { fogShift = Math.max(0, depth); again = true; }
    }
    if (sun) {
      v.subVectors(sun.position, sun.target?.position || v.set(0, 0, 0));
      if (v.lengthSq() > 1e-6) { v.normalize(); if (v.distanceToSquared(sunDir) > 1e-6) { sunDir.copy(v); if (look.sky?.kind === "physical" || look.fog) again = true; } }
    }
    if (again) apply();
    shadowsUpdate(sun);
    contactUpdate(dt || 0.016);
    probesUpdate(dt || 0.016);
    const R = camera.far * 0.9;
    camera.getWorldDirection(fwd);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    right.crossVectors(fwd, up);
    const n = shown.night && look.night ? night : 0;
    if (physical?.visible) {
      physical.position.copy(camera.position);
      physical.scale.setScalar(camera.far * 0.5);
      // (at night the sun goes under the horizon: the sky darkens with it)
      v.copy(sunDir); v.y = THREE.MathUtils.lerp(v.y, -0.35, n); v.normalize();
      if (physical.isSkyMesh) physical.sunPosition.value.copy(v); else physical.material.uniforms.sunPosition.value.copy(v);
      if (!physical.isSkyMesh) physical.material.uniforms.time.value = t;
    }
    if (flat) {
      // a flat camera: the sky's things on a sheet in front of its far end, the moon high on the right
      const w = (camera.right - camera.left) / camera.zoom, h = (camera.top - camera.bottom) / camera.zoom, d = camera.far * 0.95;
      if (sheet.visible) { sheet.position.copy(camera.position).addScaledVector(fwd, d); sheet.quaternion.copy(camera.quaternion); sheet.scale.set(w, h, 1); }
      const at = (x, y, s, obj) => { obj.position.copy(camera.position).addScaledVector(fwd, d * 0.98).addScaledVector(right, w * x).addScaledVector(up, h * y); obj.scale.setScalar(h * s); };
      at(0.32, 0.36, 0.13, moon);
      at(-0.3, 0.34, 0.16, sunDisc);
    } else {
      stars.position.copy(camera.position); stars.scale.setScalar(R);
      // the moon and the painted sky's sun where the scene's sun is (kept a little over the horizon)
      v.copy(sunDir); if (v.y < 0.18) { v.y = 0.18; v.normalize(); }
      moon.position.copy(camera.position).addScaledVector(v, R * 0.95); moon.scale.setScalar(R * 0.07);
      sunDisc.position.copy(moon.position); sunDisc.scale.setScalar(R * 0.12);
    }
    if (flies.count) {
      const s = area.getSize(v), size = THREE.MathUtils.clamp(Math.max(s.x, s.z) / 70, 0.03, 0.09);
      for (let i = 0; i < flies.count; i++) {
        const f = flyData[i], u = Math.abs(f.u), w = Math.abs(f.v), hh = Math.abs(f.h);
        o.position.set(
          area.min.x + s.x * u + Math.sin(t * 0.37 + f.p) * 0.45,
          area.min.y + 0.25 + Math.min(1.6, Math.max(0.4, s.y)) * hh + Math.sin(t * 0.8 + f.p * 1.7) * 0.12,
          area.min.z + s.z * w + Math.cos(t * 0.29 + f.p * 0.7) * 0.45);
        o.quaternion.copy(camera.quaternion);
        o.scale.setScalar(size);
        o.updateMatrix();
        flies.setMatrixAt(i, m4.copy(o.matrix));
        const glow = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.9 + f.p * 3.1)) ** 3;
        flies.setColorAt(i, col.setRGB(glow, glow, glow));
      }
      flies.instanceMatrix.needsUpdate = true;
      if (flies.instanceColor) flies.instanceColor.needsUpdate = true;
    }
  }

  // ── a file's look ──
  function set(input) {
    json = input || null;
    look = lookAt(json, 0);
    keyed = lookTracks(json).length > 0;
    lastKeys = JSON.stringify(look);
    const my = ++version, waits = [];
    // the HDRI (loaded once: every view shares it)
    const want = look.environment?.hdri || null;
    if (want !== hdriFor) {
      hdriFor = want; hdri = null; hdriColorsOf = null;
      if (want) waits.push(loadHDRI(want).then((tex) => { if (hdriFor !== want) return; hdri = tex; hdriColorsOf = tex ? hdriColors(tex) : null; apply(); }));
    }
    if (look.sky?.kind === "physical") {
      waits.push(physicalSky().then(() => { physicalFor = version; if (my === version) apply(); }));
      if (physical) physicalFor = version;
    }
    apply();
    ready = Promise.all(waits).then(() => undefined);
    return ready;
  }

  return {
    group, set, update,
    /** What's drawn: { sky, fog, night } (true / false each). The HDRI's light is always there. */
    show(s) { shown = { ...shown, ...s }; apply(); },
    /** Where the fireflies fly: round this object (the scene's root). */
    setArea(object) {
      // (what's drawn there: not a shadow catcher, a wide circle under it all)
      area.makeEmpty();
      const box = new THREE.Box3();
      object.updateWorldMatrix(true, true);
      object.traverseVisible((o) => { if (o.isMesh && !o.material?.isShadowMaterial) area.union(box.setFromObject(o, false)); });
      if (area.isEmpty()) area.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
      area.min.y = THREE.MathUtils.clamp(0, area.min.y, area.max.y);   // (from the floor up, not under a floating island)
      if (object !== areaRoot) { clearSpots(); for (const g of grids.values()) g.at = 0; probeScan = Infinity; }   // (a scene built again: its bounce light too)
      areaRoot = object;
      areaKey = [...area.min.toArray(), ...area.max.toArray()].map((x) => x.toFixed(1)).join(",");
    },
    /** A promise: what the last set() loads (an HDRI, three's Sky) is in. */
    get ready() { return ready; },
    /** The look being drawn now (lookAt's, keys and all). */
    get look() { return look; },
    /** Does it draw the background (a sky, or the HDRI behind the scene)? */
    get drawsBackground() { return owns.bg; },
    /** Bake the bounce light (lights of type "probe") again: the room as it is now (it's baked a little each frame). */
    bake() { for (const g of grids.values()) { g.at = 0; } },
    /** How many probes are still to bake (0: the bounce light is in). */
    get baking() { return [...grids.values()].reduce((s, g) => s + Math.max(0, g.total - g.at), 0); },
    dispose() {
      restoreSun(); clearSpots(); spotGeo.dispose(); spotMat.dispose(); spotTex.dispose();
      for (const g of grids.values()) g.grid.dispose();
      wide?.dispose();
      scene.remove(group);
      if (owns.bg) { scene.background = base.background; scene.backgroundIntensity = 1; scene.backgroundBlurriness = 0; }
      if (owns.fog) scene.fog = base.fog;
      if (owns.env) { scene.environment = base.environment; scene.environmentIntensity = 1; }
      for (const t of painted.values()) t.dispose();
      quad.dispose(); dot.dispose(); sheetStars.dispose(); starMat.dispose(); sheet.material.dispose(); flyMat.dispose();
      moon.material.map.dispose(); moon.material.dispose(); sunDisc.material.map.dispose(); sunDisc.material.dispose();
      stars.dispose(); flies.dispose();
      if (physical) { physical.geometry.dispose(); physical.material.dispose(); }
    },
  };
}
