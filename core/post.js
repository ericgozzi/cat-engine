// A camera's filters, drawn (docs/roadmap.md, phase 8; the data: scene/filters.js): three's RenderPipeline and its
// TSL nodes after the scene's pass. Only WebGPURenderer draws them (its WebGL 2 backend too); the old WebGLRenderer
// (phones, ?renderer=webgl) draws the scene without them, as node materials. The nodes are loaded the first time a
// camera has a filter on (rule 5: pay only for what you use).
//
//   const post = createPost(renderer, scene)
//   post.render(camera, filters, { where })   every frame, instead of renderer.render(scene, camera)
//     filters: filtersOf / filtersAt's list (the ones on are drawn, in drawOrder); none: the scene as it is.
//     where(name) → a THREE.Vector3 (the world's) or null: where a thing is, for a filter that follows one (focus).
//   post.drawing: the last frame went through filters; post.ready: a promise, the nodes are in; post.dispose()
//
// The pipeline is built again only when what's on changes (the kinds, their order, the camera, the quality); the
// numbers are uniforms, set every frame (so keys and faders cost nothing).
import * as THREE from "three";
import { drawOrder, forQuality, FILTERS } from "../scene/filters.js";

let MODS = null, loading = null;
function load() {
  return (loading ??= Promise.all([
    import("three/webgpu"), import("three/tsl"),
    import("three/addons/tsl/display/BloomNode.js"), import("three/addons/tsl/display/DepthOfFieldNode.js"),
    import("three/addons/tsl/display/GTAONode.js"), import("three/addons/tsl/display/GaussianBlurNode.js"),
    import("three/addons/tsl/display/FilmNode.js"), import("three/addons/tsl/display/FXAANode.js"),
  ]).then(([GPU, TSL, b, d, a, g, f, x]) => { MODS = { GPU, T: TSL, bloom: b.bloom, dof: d.dof, ao: a.ao, gaussianBlur: g.gaussianBlur, film: f.film, fxaa: x.fxaa }; })
    .catch((e) => { console.warn("cat-engine: the camera filters couldn't load", e); MODS = false; }));
}

/** Can this renderer draw filters? (WebGPURenderer, either backend) */
export const canFilter = (renderer) => !!renderer?.isWebGPU && !renderer.isNoRenderer;

export function createPost(renderer, scene) {
  let pipe = null, sig = "", nodes = [], U = {}, drawing = false;
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  const level = () => renderer.quality?.level || "high";

  function teardown() {
    for (const n of nodes) n.dispose?.();
    pipe?.dispose?.();
    pipe = null; nodes = []; U = {}; sig = "";
  }

  // the uniforms of a kind's numbers (and colours), made once per build
  function uniformsOf(T, f) {
    const F = FILTERS[f.kind], u = {};
    for (const k of Object.keys(F.keys)) u[k] = T.uniform(f[k]);
    for (const k of Object.keys(F.colors || {})) u[k] = T.uniform(new THREE.Color(f[k]));
    return u;
  }

  function build(camera, list) {
    teardown();
    const { GPU, T } = MODS, half = level() === "medium";
    pipe = new GPU.RenderPipeline(renderer);
    pipe.outputColorTransform = false;   // (done here, between the light's filters and the picture's)
    const kinds = list.map((f) => f.kind), normals = kinds.includes("shade") || kinds.includes("lines");
    // (shade and focus read the depth, which a multisampled pass can't give them: then one sample, and FXAA at the end)
    const depthy = kinds.some((k) => k === "shade" || k === "focus" || k === "lines"), aa = depthy && renderer.quality?.antialias !== false;
    const sp = T.pass(scene, camera, depthy ? { samples: 0 } : {});
    if (normals) sp.setMRT(T.mrt({ output: T.output, normal: T.normalView }));
    const depthTex = sp.getTextureNode("depth"), normalTex = normals ? sp.getTextureNode("normal") : null;
    let color = sp.getTextureNode("output");
    const ortho = !!camera.isOrthographicCamera, near = T.uniform(camera.near), far = T.uniform(camera.far), pr = T.uniform(1);
    U.camera = { near, far, pr };
    let shown = false;   // (made into the screen's colours yet)
    const toScreen = () => { if (!shown) { color = T.renderOutput(color, renderer.toneMapping, renderer.outputColorSpace); shown = true; } };
    const rgbOf = (c, rgb) => T.vec4(rgb, c.a);

    for (const f of list) {
      const u = (U[f.kind] = uniformsOf(T, f));
      if (FILTERS[f.kind].stage === "picture") toScreen();
      if (f.kind === "shade") {
        const n = MODS.ao(depthTex, normalTex, camera);
        n.resolutionScale = half ? 0.5 : 1;
        n.radius = u.reach;
        nodes.push(n);
        const a = n.getTextureNode().sample(T.screenUV).r;
        color = rgbOf(color, color.rgb.mul(T.mix(T.float(1), a, u.power).max(0)));
      } else if (f.kind === "focus") {
        const n = MODS.dof(color, sp.getViewZNode(), u.distance, u.range, u.blur);
        nodes.push(n);
        color = n;
      } else if (f.kind === "tiltShift") {
        u.spread = T.uniform(new THREE.Vector2(1, 1));
        const n = MODS.gaussianBlur(color, u.spread, 4, { resolutionScale: half ? 0.5 : 1 });
        nodes.push(n);
        const y = T.float(1).sub(T.screenUV.y), w = u.band.mul(0.5);   // (at: 0 the bottom … 1 the top)
        const m = T.smoothstep(w, w.add(0.18), y.sub(u.at).abs());
        color = T.mix(color, n, m);
      } else if (f.kind === "bloom") {
        const n = MODS.bloom(color, f.power, f.reach, f.from);
        nodes.push(n);
        u.node = n;
        color = color.add(n);
      } else if (f.kind === "lines") {
        // edges where the depth bends (a plane's 1 / depth changes evenly across the screen: no line on a wall or a
        // floor, however steep) or the surface turns
        const px = T.vec2(u.width.mul(pr)).div(T.screenSize);
        const g = (uv) => { const d = depthTex.sample(uv).r; return ortho ? T.orthographicDepthToViewZ(d, near, far).negate() : T.float(1).div(T.perspectiveDepthToViewZ(d, near, far).negate()); };
        const uv = T.screenUV, dx = T.vec2(px.x, 0), dy = T.vec2(0, px.y);
        const gc = g(uv), lap = g(uv.add(dx)).add(g(uv.sub(dx))).sub(gc.mul(2)).abs().add(g(uv.add(dy)).add(g(uv.sub(dy))).sub(gc.mul(2)).abs());
        const z = ortho ? gc : T.float(1).div(gc.max(1e-6)), seen = T.smoothstep(150, 100, z);   // (none far away: the sky)
        const dEdge = T.smoothstep(0.02, 0.08, lap.div(gc.abs().max(1e-5))).mul(seen);
        const nc = normalTex.sample(uv).xyz, nd = (o) => T.float(1).sub(nc.dot(normalTex.sample(uv.add(o)).xyz));
        const nEdge = T.smoothstep(0.25, 0.6, nd(dx).add(nd(dx.negate())).add(nd(dy)).add(nd(dy.negate()))).mul(seen);
        color = rgbOf(color, T.mix(color.rgb, u.color, T.max(dEdge, nEdge).mul(u.power)));
      } else if (f.kind === "grade") {
        let c = color.rgb.mul(T.exp2(u.light));
        c = T.mix(T.vec3(T.luminance(c)), c, u.vivid.add(1));
        c = c.sub(0.5).mul(u.contrast.mul(0.8).add(1)).add(0.5);
        c = c.mul(T.vec3(u.warmth.mul(0.15).add(u.tint.mul(0.06)).add(1), u.tint.mul(-0.12).add(1), u.warmth.mul(-0.15).add(u.tint.mul(0.06)).add(1)));
        color = rgbOf(color, c.clamp(0, 1));
      } else if (f.kind === "vignette") {
        const aspect = T.screenSize.x.div(T.screenSize.y), p = T.screenUV.sub(0.5).mul(T.vec2(aspect, 1));
        const d = p.length().div(T.vec2(aspect, 1).mul(0.5).length()), start = T.float(1).sub(u.size).mul(0.9);
        color = rgbOf(color, T.mix(color.rgb, u.color, T.smoothstep(start, start.add(0.6), d).mul(u.power)));
      } else if (f.kind === "grain") {
        color = MODS.film(color, u.power);
      } else if (f.kind === "pixels") {
        const tex = T.convertToTexture(color), cell = T.vec2(u.size.mul(pr)).div(T.screenSize);
        color = tex.sample(T.screenUV.div(cell).floor().add(0.5).mul(cell));
      } else if (f.kind === "halftone") {
        const tex = T.convertToTexture(color), s = u.size.mul(pr), a = u.angle.mul(Math.PI / 180);
        const fc = T.screenUV.mul(T.screenSize), r = T.rotate(fc, a), mid = r.div(s).floor().add(0.5).mul(s);
        const cc = tex.sample(T.rotate(mid, a.negate()).div(T.screenSize)).rgb;
        const radius = s.mul(0.5).mul(T.float(1).sub(T.luminance(cc)).max(0).sqrt()).mul(1.3);
        const dot = T.float(1).sub(T.smoothstep(radius.sub(pr), radius.add(pr), r.sub(mid).length()));
        const out = T.mix(T.mix(cc, T.vec3(1), 0.45), cc.mul(0.7), dot);
        color = rgbOf(color, T.mix(tex.sample(T.screenUV).rgb, out, u.power));
      }
    }
    toScreen();
    if (aa) color = MODS.fxaa(color);
    pipe.outputNode = color;
    pipe.needsUpdate = true;
  }

  // the numbers, every frame
  function update(camera, list, where) {
    U.camera.near.value = camera.near; U.camera.far.value = camera.far; U.camera.pr.value = renderer.getPixelRatio();
    for (const f of list) {
      const u = U[f.kind];
      if (!u) continue;
      for (const k of Object.keys(FILTERS[f.kind].keys)) u[k].value = f[k];
      for (const k of Object.keys(FILTERS[f.kind].colors || {})) u[k].value.set(f[k]);
      if (f.kind === "bloom") { u.node.strength.value = f.power; u.node.radius.value = f.reach; u.node.threshold.value = f.from; }
      if (f.kind === "tiltShift") u.spread.value.setScalar(f.blur * 3);
      const p = f.focus && where ? where(f.focus) : null;
      if (!p) continue;
      if (f.kind === "focus") u.distance.value = Math.max(0.05, tmp.copy(p).sub(camera.getWorldPosition(dir)).dot(camera.getWorldDirection(dir)));
      if (f.kind === "tiltShift") {   // (the band where the thing is on the screen)
        tmp.copy(p).project(camera);
        if (tmp.z < 1) u.at.value = Math.min(1, Math.max(0, tmp.y * 0.5 + 0.5));
      }
    }
  }

  return {
    get drawing() { return drawing; },
    get ready() { return MODS !== null ? Promise.resolve() : load(); },
    /** The scene through the camera, through its filters (the ones on; none: as it is). */
    render(camera, filters = [], { where = null } = {}) {
      const list = canFilter(renderer) ? forQuality(drawOrder(filters), level()) : [];
      if (!list.length || !MODS) {
        if (list.length && MODS === null) load();
        drawing = false;
        if (pipe && !list.length) teardown();
        return renderer.render(scene, camera);
      }
      const s = `${camera.uuid}|${camera.type}|${level()}|${list.map((f) => f.kind).join(",")}`;
      if (s !== sig) { build(camera, list); sig = s; }
      update(camera, list, where);
      const ud = (renderer.userData ??= {});
      ud.toneLater = { tm: renderer.toneMapping, ex: renderer.toneMappingExposure };   // (core/renderer.js: the background's colour is tone-mapped at the pipeline's end)
      try { pipe.render(); } finally { ud.toneLater = null; }
      drawing = true;
    },
    dispose: teardown,
  };
}
