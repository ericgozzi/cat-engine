// The toolkit every island gets as `kit` (scenes/islands/README.md lists it all): the shapes from
// engine/core/kit.js, ready-made scenery (trees, chairs, lamps, signs, paths…), locals (npc) and the steps
// of a routine (go, stay). Island files never import this: engine/scene/view.js passes it in.
import * as THREE from "three";
import { box, cyl, sphere, rod, group, mat, ownMat, floorTexture } from "../core/kit.js";
import { ball, shade, mix, lum } from "../core/kit.js";
import { service } from "../core/plugins.js";   // (people: the Character plugin's, when it's there)
import { LIBRARY_BY_ID, LOOKS, CHARACTERS } from "../registry.js";
import { buildParts } from "../core/parts.js";
import { findMaterial, standardMaterial, needsUVs, metreUVs } from "../core/materials.js";
import { withEmoji } from "../core/emoji.js";
import { buildTerrain, heightsOf, PRESET_SIZE } from "./ground.js";
import { timelineRoutine, localTrack, trackFor, castStart } from "./timeline.js";
import { resolveScene, walkRoute } from "./data.js";
import { animator, animationsOf } from "./animations.js";
import { normalizeLook, ANIMALS, TOPS, PANTS, TOP_COLORS, PANTS_COLORS, HATS, ACCS } from "../looks.js";

export const PI = Math.PI, FACE = PI / 4; // FACE: turned towards the camera
export const ROCK = "#A07A55";
export const SPEED = { walk: 0.7, run: 1.5, swim: 0.5, bike: 1.3, climb: 0.22 };
// face: keep looking that way while moving (climbing faces the wall), instead of where they're going
export const go = (x, z, act = "walk", y = 0, face = null) => ({ to: [x, z, y], act, speed: SPEED[act] || 0.7, face });
export const stay = (wait, x, z, act, face = null, pose = "stand", y = 0, props = null) => ({ wait, at: [x, z, y], act, face, pose, props });
export const toward = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// ── Building blocks ─────────────────────────────────────────────────────────
export function base(g, shape, top, { size = [3.4, 3.4], tiles = false, planks = false, material = null } = {}) {
  // (a material: its look, in the ground's colour; its pattern laid on in metres)
  const m = material ? standardMaterial(material, { tint: top }) : tiles || planks ? (() => {
    const tex = floorTexture(top, tiles);
    tex.repeat.set(size[0] * (tiles ? 1.4 : 0.8), size[1] * (tiles ? 1.4 : 0.8));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  })() : null;
  if (shape === "disc") {
    cyl(g, 1.9, 1.9, 0.25, top, 0, -0.25, 0, { seg: 48, m });
    cyl(g, 1.85, 0.3, 1.2, ROCK, 0, -1.45, 0, { seg: 10 });
  } else if (shape === "hex") {
    cyl(g, 2.0, 2.0, 0.25, top, 0, -0.25, 0, { seg: 6, m });
    cyl(g, 1.95, 0.25, 1.4, ROCK, 0, -1.65, 0, { seg: 6 });
  } else if (shape === "blob") {
    for (const [x, z, r] of [[-0.3, -0.2, 1.4], [0.7, 0.5, 1.0], [-1.0, 0.7, 0.8], [0.6, -1.0, 0.8]]) {
      cyl(g, r, r, 0.25, top, x, -0.25, z, { seg: 32, m });
      cyl(g, r * 0.95, 0.15, 1.0 + r * 0.2, ROCK, x, -1.25 - r * 0.2, z, { seg: 9 });
    }
  } else { // "square" / "long": a slab with a rocky pyramid under it
    box(g, size[0], 0.25, size[1], top, 0, -0.25, 0, { r: 0.08, m });
    const u = cyl(g, Math.hypot(size[0], size[1]) / 2 * 0.95, 0.2, 1.3, ROCK, 0, -1.55, 0, { seg: 4 });
    u.rotation.y = PI / 4;
    u.scale.set(size[0] / Math.max(...size), 1, size[1] / Math.max(...size));
  }
  if (material && needsUVs(material)) g.traverse((o) => { if (o.material === m) o.geometry = metreUVs(o.geometry, [1, 1, 1], o.position.toArray()); });
}
export function tree(g, x, z, s = 1, color = "#6BA368") {
  cyl(g, 0.07 * s, 0.09 * s, 0.6 * s, "#7A5A3A", x, 0, z, { seg: 8 });
  sphere(g, 0.38 * s, color, x, 0.45 * s, z, { seg: 12 });
  sphere(g, 0.26 * s, "#5E9E5A", x + 0.15 * s, 0.85 * s, z - 0.05, { seg: 10 });
}
export function pine(g, x, z, s = 1) {
  cyl(g, 0.04 * s, 0.05 * s, 0.2 * s, "#7A5A3A", x, 0, z, { seg: 6 });
  cyl(g, 0, 0.28 * s, 0.5 * s, "#2F7A4A", x, 0.15 * s, z, { seg: 8 });
  cyl(g, 0, 0.2 * s, 0.4 * s, "#3A8A55", x, 0.45 * s, z, { seg: 8 });
}
export function bush(g, x, z, s = 1, flower = null) {
  sphere(g, 0.22 * s, "#5E9E5A", x, 0, z, { seg: 10 }).scale.y = 0.7;
  if (flower) for (let i = 0; i < 5; i++) sphere(g, 0.035 * s, flower, x + Math.cos(i * 1.3) * 0.15 * s, 0.22 * s, z + Math.sin(i * 1.3) * 0.15 * s, { seg: 6 });
}
export function chair(g, x, z, rot, color = "#C79A6B") {
  const c = group(g, x, 0, z);
  c.rotation.y = rot;
  box(c, 0.42, 0.05, 0.42, color, 0, 0.44, 0);
  box(c, 0.42, 0.42, 0.05, color, 0, 0.49, -0.19);
  for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) cyl(c, 0.018, 0.018, 0.44, "#8C6E54", lx, 0, lz, { seg: 8 });
  return c;
}
export function officeChair(g, x, z, rot, color = "#2F3A40") {
  const c = group(g, x, 0, z);
  c.rotation.y = rot;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; rod(c, [0, 0.06, 0], [Math.cos(a) * 0.25, 0.03, Math.sin(a) * 0.25], 0.02, "#7D868E"); }
  cyl(c, 0.025, 0.025, 0.38, "#7D868E", 0, 0.06, 0, { seg: 8 });
  box(c, 0.46, 0.07, 0.44, color, 0, 0.42, 0, { r: 0.03 });
  box(c, 0.44, 0.5, 0.06, color, 0, 0.55, -0.22, { r: 0.03 });
  return c;
}
export function table(g, x, z, r = 0.45, h = 0.73, color = "#C79A6B", cloth = null) {
  if (cloth) cyl(g, r + 0.02, r + 0.02, 0.25, cloth, x, h - 0.25, z, { seg: 28 });
  cyl(g, r, r, 0.04, cloth || color, x, h, z, { seg: 28 });
  cyl(g, 0.05, 0.05, h, "#5A3E2B", x, 0, z, { seg: 8 });
  cyl(g, 0.22, 0.24, 0.03, "#5A3E2B", x, 0, z, { seg: 14 });
}
export function wall(g, x0, z0, x1, z1, h, color, t = 0.12) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const w = box(g, len, h, t, color, (x0 + x1) / 2, 0, (z0 + z1) / 2, { r: 0.01 });
  w.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  return w;
}
// A flat picture (canvas) on something: signs, boards, posters. With ctx it glows at night.
export function plaque(g, w, h, px, draw, ctx = null) {
  const c = document.createElement("canvas");
  c.width = px; c.height = Math.round((px * h) / w);
  draw(c.getContext("2d"), c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: "#FFFFFF", emissiveMap: ctx ? tex : null, emissiveIntensity: 0 });
  if (ctx) ctx.glow(m, 0, 0.6);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  g.add(mesh);
  return mesh;
}
export const sign = (text, bg, fg = "#FFFFFF", size = 64) => (x, w, h) => {
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.font = `800 ${size}px ${withEmoji("'Plus Jakarta Sans', system-ui")}`;
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, w / 2, h / 2 + 4, w - 20);
};

// Other people: a world of animals. Each local is a real character (the same builder as the cast's, engine/looks.js),
// with a look made up from where it stands, so an island always has the same locals. Never one of the reserved
// animals (engine/registry.js LOOKS.reserved: a project's own cast, like the Cat and the Bunny). `shirt` / `pants` keep the colours the island asked for (the waiter's white
// shirt…); `hat` / `acc` force one (the king's crown). They breathe, blink and wag (see tickLocals).
const localAnimals = () => ANIMALS.filter((a) => !LOOKS.reserved.includes(a.id));
function seeded(n) { // mulberry32: the same numbers for the same seed
  let a = n >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const everyday = (list) => list.filter((x) => !x.fun); // locals dress normally: no wizards on the bus (a hat / acc can still be forced)
function localLook({ x, z, i, shirt, pants, hat, acc, hair }) {
  const r = seeded(Math.round(x * 1000) * 73856093 ^ Math.round(z * 1000) * 19349663 ^ (i + 1) * 83492791);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const a = pick(localAnimals());
  return normalizeLook({
    animal: a.id, fur: pick(a.furs), top: pick(everyday(TOPS)).id, topColor: shirt || pick(TOP_COLORS),
    pants: pick(everyday(PANTS)).id, pantsColor: pants || pick(PANTS_COLORS),
    hat: hat || (r() < 0.25 ? pick(everyday(HATS).filter((h) => h.id !== "none")).id : "none"),
    acc: acc || (hair ? "glasses" : r() < 0.2 ? pick(everyday(ACCS).filter((c) => c.id !== "none")).id : "none"), // the grey-haired ones (grandparents) get glasses
  });
}
const SIT_DROP = 0.08; // our chair pose sits a little higher than the old figures' seats
/**
 * A local at x, z (their look comes from there and i), facing rot. They can also:
 * - act: do something on the spot, on a loop: "dance", "toast", "read", "play"… (any act a routine can use);
 *   pose: "stand" (default), "chair", "sofa" or "bed"; sit: true = on a chair (as before, a little lower)
 * - routine: [go(…), stay(…), …] = walk around like us, on a loop (they start at its first step)
 * - props: ["beer"] = what they carry (a stay(…, props) can change it for one step)
 * - look: a whole look ({ animal, fur, top… }, engine/looks.js) instead of one made up from where they stand
 * Returns their group (so an island's ctx.tick can still move them by hand).
 */
export function npc(g, x, z, rot, { shirt, pants, sit = false, i = 0, hair, hat, acc, y = 0, act = null, pose = null, routine = null, props = null, look = null } = {}) {
  const people = service("people");
  if (!people) { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = rot; g.add(p); return p; }   // (no Character plugin: an empty place, not drawn)
  const { buildCharacter, poseFor, applyPose, showHolds, makeWalker, startWalker, addProps } = people;
  const c = buildCharacter(g, "local", look || localLook({ x, z, i, shirt, pants, hat, acc, hair }));
  const p = c.root;
  p.position.set(x, y - (sit ? SIT_DROP : 0), z);
  p.rotation.y = rot;
  const s = { seed: (i * 0.37 + Math.abs(x) * 0.11) % 1, blink: 1 + (i % 4), twitch: 2 + (i % 3), phase: 0 };
  const P = pose || (sit ? "chair" : "stand");
  const cur = poseFor(act || "idle", P, 0, s.seed);
  applyPose(c, cur, s, 0, 0);
  showHolds(c, act);
  const local = { c, cur, s, act, pose: P, props };
  const home = g.userData.localsIn || g;            // (a local placed as an asset belongs to the island, not the asset)
  if (routine?.length) {
    const carries = props || routine.some((st) => st.props);
    local.walker = makeWalker(c, { seed: s.seed, extra: carries ? addProps(c) : null });
    startWalker(local.walker, routine, 0);
  } else if (props) {
    local.extra = addProps(c);
    for (const name of props) [].concat(local.extra[name] || []).forEach((o) => { o.visible = true; });
  }
  (home.userData.locals ||= []).push(local);
  return p;
}
/** Every frame, for the island on screen: the locals breathe, blink, wag; act; and follow their routine. */
export function tickLocals(g, t, dt) {
  const people = service("people");
  if (!people) return;
  const { stepWalker, blendPose, poseFor, applyPose } = people;
  for (const l of g.userData.locals || []) {
    if (l.walker) { stepWalker(l.walker, t, dt, { props: l.props }); continue; }
    if (l.act) blendPose(l.cur, poseFor(l.act, l.pose, t, l.s.seed), Math.min(1, dt * 7));
    applyPose(l.c, l.cur, l.s, t, dt);
  }
}
export function lampPost(ctx, g, x, z, h = 1.8, color = "#FFD9A0", light = true) {
  cyl(g, 0.03, 0.045, h, "#2F3A40", x, 0, z, { seg: 8 });
  const bulb = ownMat("#FFF3D6", { emissive: "#FFC877", emissiveIntensity: 0 });
  sphere(g, 0.09, null, x, h - 0.02, z, { m: bulb, seg: 10, shadow: false });
  ctx.glow(bulb, 0, 2);
  if (light) ctx.light(x, h - 0.15, z, color, 2.2, 3.5);
}
export function stringLights(ctx, g, pts, sag = 0.18) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]);
    const n = Math.round(a.distanceTo(b) / 0.22);
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n);
      p.y -= Math.sin((k / n) * PI) * sag;
      const m = ownMat(["#FFD27A", "#FF8A8A", "#9FD8F5"][k % 3], { emissive: ["#FFC24D", "#FF5A5A", "#5FB6D9"][k % 3], emissiveIntensity: 0.3 });
      sphere(g, 0.035, null, p.x, p.y, p.z, { m, seg: 6, shadow: false });
      ctx.glow(m, 0.3, 1.6);
    }
  }
}
// a flat strip (road, path) along points
export function strip(g, pts, w, color, y = 0.01, closed = false) {
  const P = closed ? [...pts, pts[0]] : pts;
  for (let i = 0; i < P.length - 1; i++) {
    const [x0, z0] = P[i], [x1, z1] = P[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const b = box(g, len, 0.02, w, color, (x0 + x1) / 2, y, (z0 + z1) / 2, { r: 0, shadow: false });
    b.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    cyl(g, w / 2, w / 2, 0.02, color, x0, y, z0, { seg: 16, shadow: false });
  }
}
export function stadium(g, rIn, rOut, half, color, y = 0.012) {
  const shape = (r) => {
    const s = new THREE.Shape();
    s.absarc(half, 0, r, -PI / 2, PI / 2, false);
    s.absarc(-half, 0, r, PI / 2, PI * 1.5, false);
    return s;
  };
  const s = shape(rOut);
  s.holes.push(shape(rIn));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 32), mat(color, { side: THREE.DoubleSide }));
  m.rotation.x = PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  g.add(m);
}

// ── The islands ─────────────────────────────────────────────────────────────
// build(g, ctx): scenery; routine(n, solo) → steps for person n; props: what they carry all along.

// Everything an island's build() and routine() can use (and the assets' build()).
export const KIT = {
  THREE, PI, FACE, ROCK, go, stay, toward, box, cyl, sphere, rod, group, mat, ownMat, floorTexture, ball, shade, mix, lum,
  base, tree, pine, bush, chair, officeChair, table, wall, plaque, sign, npc, lampPost, stringLights, strip, stadium,
  parts: buildParts,
};

// ── Routines as data: steps (the island workshop edits them), else the island's routine() code ──
// { go: [x, z], act?, y?, face? }  = go there (walk unless act says run / swim / bike / climb)
// { stay: seconds, spot: "<name>", act?, props? }  = do act there for that long: where, which way, sitting or
// standing, what they do (unless the step says) are the spot's (spots: resolveScene's). From one stay to the next
// they walk along the scene's walking network, if it has one (walkRoute: the steps it puts in are via: true).
export function toStep(s, spots = {}) {
  if (s.go) return { ...go(s.go[0], s.go[1], s.act || "walk", s.y || 0, s.face ?? null), ...(s.via ? { via: true } : {}) };
  const sp = spots[s.spot] || { x: 0, z: 0 };
  return { ...stay(s.stay, sp.x, sp.z, s.act || sp.act || "idle", s.face ?? sp.face ?? null, s.pose || sp.pose || "stand", s.y ?? sp.y ?? 0, s.props || sp.props || null), spot: s.spot };
}
/** A step as data again, written out (a stay with its own at, face, pose, y; splitStays makes spots of them). */
export function toData(st) {
  const r = (v) => Math.round(v * 1000) / 1000;
  const [x, z, y] = st.to || st.at, d = st.to ? { go: [r(x), r(z)] } : { stay: r(st.wait), at: [r(x), r(z)] };
  if (st.act && st.act !== (st.to ? "walk" : "idle")) d.act = st.act;
  if (st.face != null) d.face = r(st.face);
  if (!st.to && st.pose && st.pose !== "stand") d.pose = st.pose;
  if (y) d.y = r(y);
  if (st.props?.length) d.props = st.props;
  if (st.spot) d.spot = st.spot;
  return d;
}
/**
 * Person n's steps on this island: its steps (steps2 for the second person, if it has them; solo when one is there
 * alone, if it has them), else routine(), else stand.
 */
export function routineOf(def, { n, solo }) {
  // (their track on the scene's timeline, if it has one: an authored sequence)
  const track = trackFor(def.timeline, `cast:${n || 0}`);
  if (track) return timelineRoutine(def, track, castStart(track, n || 0));
  const data = solo && def.solo ? def.solo : n && def.steps2 ? def.steps2 : def.steps;
  if (data?.length) { const d = resolveScene(def); return walkRoute(data, d).map((st) => toStep(st, d.spots)); }
  if (def.routine) return def.routine({ n, solo }, KIT);
  return [stay(30, n ? 0.35 : -0.35, 0.5, "idle", FACE)];   // a new island: stand in the middle
}

// ── Islands made in the builder: ground + layout (plain data the island workshop writes) ──
/**
 * ground: { shape: "disc" | "hex" | "blob" | "square" | "long" | "outline", color, size: [w, d], tiles, planks,
 * material: "@grass" (color tints it), and made to measure: outline, under, paint, relief (scene/ground.js) }.
 * materials: the scene's own. It's built in a group of its own (userData.ground: the editor rebuilds just that).
 */
export function buildGround(g, ground, materials) {
  const own = new THREE.Group();
  own.userData.ground = true;
  g.add(own);
  const shape = ground.shape || "disc";
  // (a preset as it is: base(), as islands always had it; stretched to its size if it has one)
  if (shape !== "outline" && !heightsOf(ground) && !ground.paint?.length && ground.under !== "flat") {
    const material = typeof ground.material === "string" ? findMaterial(ground.material.replace(/^@/, ""), materials) : null;
    const slab = shape === "square" || shape === "long", def = PRESET_SIZE[shape] || PRESET_SIZE.square;
    if (ground.size && !slab) own.scale.set(ground.size[0] / def[0], 1, ground.size[1] / def[1]);
    base(own, shape, ground.color || material?.color || "#8FBF6A", { size: slab ? ground.size : undefined, tiles: ground.tiles, planks: ground.planks, material });
    return own;
  }
  buildTerrain(own, ground, materials);
  return own;
}
/**
 * An island's own things (plain data, like an asset's): parts (its scenery: shapes, lights, text, pictures, in groups)
 * and locals: [{ name?, look (a whole look, a number: a made-up one, or "@grandma": that character's), at: [x, z, y?],
 * turn, act, pose, props, steps }] (steps: they walk round like us). ctx: the island's (lights and glows switch with
 * the evening).
 */
export function buildScene(g, ctx, def) {
  const glow = (m, part) => ctx.glow(m, part.bright?.[0] ?? 0, part.bright?.[1] ?? 1.4);
  if (def.parts) buildParts(g, def, {}, {
    glow, materials: def.materials,
    light: (at, part) => { const l = ctx.light(at[0], at[1], at[2], part.color, part.power ?? 2, part.reach ?? 3.5, part); if (l && part.name) l.name = part.name; return l; },
    character: someone(g),
  });
  const d = def.locals?.some((l) => l.steps) ? resolveScene(def) : null;
  (def.locals || []).forEach((l, index) => {
    const [x, z, y = 0] = l.at || [0, 0];
    const look = typeof l.look === "string" && l.look.startsWith("@") ? CHARACTERS[l.look.slice(1)]?.look || null : typeof l.look === "object" ? l.look : null;
    const who = npc(g, x, z, l.turn || 0, { look, i: typeof l.look === "number" ? l.look : 0, y,
      act: l.act || null, pose: l.pose || null, props: l.props || null,
      // (their track on the scene's timeline, if they have one: it wins over their own steps)
      routine: timelineRoutine(def, localTrack(def.timeline, l, index), [x, z, y]) || (l.steps && walkRoute(l.steps, d).map((st) => toStep(st, d.spots))) || null });
    if (l.name) who.name = l.name;
    who.userData.local = index;   // (which one: the editor finds them by it)
    // what they hold (their own parts: they go where they go)
    if (l.parts) buildParts(who, { parts: l.parts, groups: l.groups, meshes: def.meshes }, {}, { glow, materials: def.materials });
  });
  if (def.motions?.length) ctx.tick(motions(g, def.motions));
}

// ── Motions: things that move on their own, as data (an island's or an asset's "motions") ──
// [{ what: "g1" or ["a1", "a2"] (the names of parts, groups, lights or locals: every one called that), and one of:
//   spin: "y", speed                      turning round and round (speed: radians a second; − = the other way)
//   wave: "rotation.z" | "position.y" | "scale.y" | "scale" | "flicker" (a light) | "glow" | "opacity", by, speed
//                                         back and forth: base + by × shape (a scale: times the size it has); a
//                                         thing's waves on one setting add up. base: its own value (scale: 1)
//   color: "emissive" | "color" | "light", h, s, l (0 … 1), hSpeed (the colour going round), lBy, lSpeed (lighter, darker)
//   blink: speed, on (how bright), emissive (the colour)   lit now and then, at night (windows in town)
//   circle: [rx, rz], center: [x, z], speed, face          going round (ducks on a pond), facing the way they go
// }] Also: phase (when it starts), step (each next one of a list that much later), shape for a wave: "sin" (default),
// "saw" (0 → 1, again), "tri" (0 → 1 → 0), "arc" (a hop: 0 → 1 → 0, round), "bounce" (|sin|), "jump" (a hop at the
// end of each round). A cycle is 2π. when: "night" / "!night", "swing" / "!swing" (someone's on the swing): only then.
const SHAPES = {
  sin: Math.sin,
  saw: (p) => { const u = p / (2 * PI); return u - Math.floor(u); },
  tri: (p) => { const u = SHAPES.saw(p); return 1 - Math.abs(2 * u - 1); },
  arc: (p) => Math.sin(PI * SHAPES.saw(p)),
  bounce: (p) => Math.abs(Math.sin(p)),
  jump: (p) => { const u = SHAPES.saw(p); return u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * PI) : 0; },
};
const WHEN = { night: (dark) => dark, "!night": (dark) => !dark, swing: (_, who) => !!who?.swing, "!swing": (_, who) => !who?.swing };
/** The motions of g's things (names, see above) → a tick(t, dark) that moves them. */
export function motions(g, list = []) {
  const jobs = [];
  for (const m of list) {
    // (several things with one name, the bulbs of a string of lights: each is the next one, for step)
    const found = [].concat(m.what).flatMap((name) => {
      const all = g.getObjectsByProperty("name", name);
      if (!all.length) console.warn(`motion: nothing called ${name}`);
      return all;
    });
    found.forEach((o, i) => jobs.push({ m, o, i }));
  }
  // where each thing starts (a wave goes round it; a scale is times it)
  const start = new Map();
  const at = (o, prop) => {
    const k = `${o.id}|${prop}`;
    if (!start.has(k)) start.set(k, { o, prop, v: read(o, prop) });
    return start.get(k).v;
  };
  const tick = (t, dark, who) => {
    const sums = new Map();
    for (const { m, o, i } of jobs) {
      if (m.when && !WHEN[m.when]?.(dark, who)) continue;
      const p = t * (m.speed ?? 1) + (m.phase ?? 0) + (m.step ?? 0) * i;
      if (m.spin) o.rotation[m.spin] = at(o, `rotation.${m.spin}`) + t * (m.speed ?? 1) + (m.phase ?? 0) + (m.step ?? 0) * i;
      else if (m.wave) {
        const k = `${o.id}|${m.wave}`;
        if (!sums.has(k)) sums.set(k, { o, prop: m.wave, base: m.base, sum: 0 });
        const s = sums.get(k);
        if (m.base != null) s.base = m.base;
        s.sum += (m.by ?? 0.1) * SHAPES[m.shape || "sin"](p);
      } else if (m.color) {
        const c = m.color === "light" ? o.color : (o.material?.[m.color === "emissive" ? "emissive" : "color"]);
        const q = (m.step ?? 0) * i;
        c?.setHSL(((m.h ?? 0) + (m.hSpeed ?? 0) * t + q) % 1, m.s ?? 0.8, (m.l ?? 0.5) + (m.lBy ?? 0) * Math.sin(t * (m.lSpeed ?? 1) + q));
      } else if (m.blink) {
        const mat = o.material;
        if (!mat) continue;
        mat.emissive.set(m.emissive || "#FFD27A");
        mat.emissiveIntensity = dark && Math.sin(t * m.blink + (m.phase ?? 0) + (m.step ?? 1) * i) > 0 ? m.on ?? 1.2 : 0;
      } else if (m.circle) {
        const [rx, rz] = m.circle, [cx, cz] = m.center || [0, 0];
        o.position.x = cx + rx * Math.cos(p);
        o.position.z = cz + rz * Math.sin(p);
        if (m.face != null) o.rotation.y = Math.atan2(-rx * Math.sin(p), rz * Math.cos(p)) * Math.sign(m.speed ?? 1) + (m.face === true ? 0 : m.face);
      }
    }
    for (const s of sums.values()) {
      const own = at(s.o, s.prop);
      write(s.o, s.prop, s.prop.startsWith("scale") ? (Array.isArray(own) ? own : [own]).map((v) => v * ((s.base ?? 1) + s.sum)) : (s.base ?? own) + s.sum);
    }
  };
  /** Everything back where it was before it moved (another animation plays). */
  tick.reset = () => { for (const { o, prop, v } of start.values()) write(o, prop, v); };
  return tick;
}
// a setting of a thing, by name ("position.y", "scale" (all three), "flicker", "glow", "opacity")
function read(o, prop) {
  if (prop === "scale") return o.scale.toArray();
  if (prop === "flicker") return o.userData.flicker ?? 1;
  if (prop === "glow") return o.material?.emissiveIntensity ?? 0;
  if (prop === "opacity") return o.material?.opacity ?? 1;
  const [a, b] = prop.split(".");
  return o[a][b];
}
function write(o, prop, v) {
  if (prop === "scale") return o.scale.set(...v);
  if (Array.isArray(v)) v = v[0];
  if (prop === "flicker") { o.userData.flicker = v; return; }
  if (prop === "glow") { if (o.material) o.material.emissiveIntensity = v; return; }
  if (prop === "opacity") { if (o.material) { o.material.transparent = true; o.material.opacity = Math.max(0, Math.min(1, v)); } return; }
  const [a, b] = prop.split(".");
  o[a][b] = v;
}
/** The settings the builder shows for an asset: its own, and Size for the ones made of shapes. */
export const SIZE = { label: "Size", type: "number", default: 1, min: 0.25, max: 3, step: 0.05 };
// stretch: true (a block, a wall, a path…): it can also be made wider, taller or deeper, each on its own
const STRETCH = Object.fromEntries([["sx", "Wider"], ["sy", "Taller"], ["sz", "Deeper"]].map(([k, label]) => [k, { label, type: "number", default: 1, min: 0.2, max: 5, step: 0.05 }]));
export const paramsDef = (asset) => (asset.parts ? { size: SIZE, ...(asset.stretch ? STRETCH : {}), ...asset.params } : asset.params || {});
/** The settings an asset gets: its defaults, with this item's p over them. */
export const paramsOf = (asset, item) => ({ ...Object.fromEntries(Object.entries(paramsDef(asset)).map(([k, v]) => [k, v.default])), ...(item.p || {}) });
/**
 * A "character" part's someone, for an asset built in g: a local (they belong to the island, which makes them breathe
 * and act, even inside a stretched asset). buildParts' character option.
 */
export const someone = (g) => (into, at, rot, o) => {
  if (into !== g) into.userData.localsIn ||= g.userData.localsIn || g;
  return npc(into, at[0], at[2], rot, { y: at[1], i: o.look, act: o.act === "idle" ? null : o.act, pose: o.pose, sit: false, shirt: o.shirt });
};
/**
 * Build an asset of the library (engine/content/assets/) in g: its shapes (parts), or its code (build). ctx: the island's.
 * anim: which of its animations it plays (engine/scene/animations.js; "still": none; nothing: its default). The copy's
 * animator is g.userData.animator (playAnimation(g, name) plays another).
 */
export function buildAsset(g, ctx, asset, p, { anim } = {}) {
  if (!asset.parts) return asset.build({ g, ctx, p }, KIT);
  const [day, night] = [0, 1.4];
  const made = buildParts(g, asset, p, {
    scale: [(p.size ?? 1) * (p.sx ?? 1), (p.size ?? 1) * (p.sy ?? 1), (p.size ?? 1) * (p.sz ?? 1)],
    glow: (m, part) => ctx.glow(m, part.bright?.[0] ?? day, part.bright?.[1] ?? night),
    light: (at, part) => ctx.light(at[0], at[1], at[2], part.color, part.power ?? 2, part.reach ?? 3.5, part),
    character: someone(g),
    materials: ctx.materials,
  });
  // what moves (a fan's blades, a flame, a door that opens): its animations, in this copy of it
  if (Object.keys(animationsOf(asset)).length) {
    const a = (g.userData.animator = animator(g, asset, anim));
    ctx.tick?.((t, dark, who) => a.tick(t, dark, who));
  }
  return made;
}
/**
 * layout: [{ asset: "tree", x, z, y?, turn?, p?: { settings } }]: each one built by its asset (engine/content/assets/) in its
 * own group, placed and turned. The group remembers which item it is (userData.layoutItem: its index), for the workshop.
 */
export function buildLayout(g, ctx, layout = []) {
  layout.forEach((item, i) => {
    const asset = LIBRARY_BY_ID[item.asset];
    if (!asset || asset.wear) return console.warn("no such asset:", item.asset);
    const a = group(g, item.x || 0, item.y || 0, item.z || 0);
    a.rotation.y = item.turn || 0;
    a.userData.layoutItem = i;
    a.userData.localsIn = g;
    a.updateMatrix();
    // lights are added to the island (they're switched with it at night): put them where the asset is
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(a.matrix);
    const actx = { ...ctx, light: (x, y, z, ...rest) => { const v = at(x, y, z); return ctx.light(v.x, v.y, v.z, ...rest); } };
    buildAsset(a, actx, asset, paramsOf(asset, item), { anim: item.anim });
  });
}
