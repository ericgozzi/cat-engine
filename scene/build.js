// loadScene(json): a scene file (engine/docs/scene-format.md) → 3D. Its ground (an island) or its rooms and walls (an
// interior), its own things (parts, locals, motions), and what its layout places from the asset library, each in
// its own group named after its line. Then: find things by name, the walking network, day and night.
import * as THREE from "three";
import { group, disposeTree } from "../core/kit.js";
import { LIBRARY_BY_ID } from "../registry.js";
import { KIT, buildGround, buildScene, buildAsset, paramsOf, tickLocals } from "./kit.js";
import { timelinePlayer } from "./timeline.js";
import { buildRooms } from "./rooms.js";
import { doorControl } from "./rooms.js";
import { buildOutdoor, groundOf } from "./outdoor.js";
import { buildLights, poolPointLight } from "./lighting.js";
import { lampsOf } from "./look.js";
import { resolveScene, walkGraph, roomAt, upgradeScene, levelY } from "./data.js";
import { pluginList, usesPlugin } from "../core/plugins.js";
import { box, mat, railingAlong, floorTexture } from "../core/kit.js";
import { groundHeight } from "./ground.js";
import { findMaterial, standardMaterial } from "../core/materials.js";
import "../plugins.js";   // (the plugins the engine comes with: registered)

/** What a plugin's build gets of the engine (core/plugins.js: the only thing it may use). place(item): a thing of the
 *  library built as a layout item is (its asset, x, y, z, turn, size, p), into the scene's root, but not one of its
 *  layout's: → its group (🎄 setups: the things a setup adds, built when it's first on). */
function buildApi(json, place = () => null) {
  const ground = json.ground ? groundOf(json) : null;
  // (material(name, tint): the scene's or the library's material by its name ("@oak" or "oak"), ready to draw; none: null)
  const material = (v, tint) => { const m = typeof v === "string" && v ? findMaterial(v.replace(/^@/, ""), json.materials) : null; return m ? standardMaterial(m, { tint: tint || m.color }) : null; };
  return Object.freeze({ THREE, kit: Object.freeze({ box, mat, railingAlong, floorTexture, material }), floorY: (level) => levelY(json, level), groundAt: (x, z) => (ground ? groundHeight(ground, x, z) : null),
    own: (g, kind, i) => { g.userData.owned = { kind, i }; return g; }, place: (item) => place(item) });
}

/**
 * loadScene(json, { lights, assets }) → { root, data, find, rooms, spots, places, roomAt, route, lights, glows,
 *   light(night), tick(t, dt, { dark, who }), faceCamera(dir, dt, looking), showRoofs(on), showWalls("up" | "cutaway" | "down"), floors, catcher, glass, dispose }
 * lights: "night" (default: the scene's lamps are off by day, on at night: light(night) sets them) or "on" (the
 *   layout's lamps are plain lights, left on; the app switches them by name, as the apartment does).
 * assets: { id: asset } found before the scene's own and the library.
 * reuse: reusePool(the root of the scene before) (scene/reuse.js): its lights and walls' cuts used again (built again
 *   after an edit: the GPU keeps its shaders).
 */
export function loadScene(input, { lights: mode = "night", assets = {}, reuse = null } = {}) {
  const json = upgradeScene(input);
  let data = resolveScene(json);
  const root = new THREE.Group();
  root.name = json.id || "";
  const lamps = [], glows = [], ticks = [], placedTicks = [];   // (placedTicks: what moves on the things plugins place: tickParts)
  // (the look's lamps: every lamp's power times it, its colour halfway to it)
  const LP = lampsOf(json), tint = LP.color ? new THREE.Color(LP.color) : null;
  const tinted = (c) => (tint ? new THREE.Color(c).lerp(tint, 0.5) : c);
  const ctx = {
    materials: json.materials,   // (its own materials: found before the library's)
    tick: (fn) => ticks.push(fn),
    light(x, y, z, color, intensity, distance, part) {
      const l = poolPointLight(reuse, false, tinted(color), 0, distance, part?.decay ?? 1.4);
      l.position.set(x, y, z);
      l.userData = { max: intensity * LP.power, flicker: 1 };
      root.add(l);
      lamps.push(l);
      return l;
    },
    glow: (m, day, night) => glows.push({ m, day, night }),
  };

  // what's there: the ground or the rooms, its own code (a code island), its own things, then the layout
  if (json.ground) buildGround(root, groundOf(json), json.materials);   // (🌄 flattened under what's built on it)
  const interior = json.rooms || json.walls || json.roofs ? buildRooms(root, json, data.rooms, data.center, reuse) : null;
  // the plugins' parts (🛣 roads, 🚧 fences…: core/plugins.js), each only if the file has one of its fields
  let placeItem = () => null;   // (set below, once the layout's builder is there: a plugin's api.place)
  const api = buildApi(json, (item) => placeItem(item, null));
  const built = pluginList().filter((p) => p.build && usesPlugin(json, p)).map((p) => ({ id: p.id, out: p.build(root, json, api) || {} }));
  const parts = built.map((b) => b.out);
  buildOutdoor(root, json);   // (🏗 columns, beams, terraces, pools, garden beds)
  const allDoors = [...(interior?.doors || []), ...parts.flatMap((x) => x.doors || [])];
  const stageLights = buildLights(root, json.lights, LP, reuse);   // (its own lights: on, by their names)
  json.build?.({ g: root, ctx }, KIT);
  buildScene(root, ctx, json);
  const assetOf = (id) => assets[id] || json.assets?.[id] || LIBRARY_BY_ID[id];
  // a thing of the layout (i: its line), or one a plugin places (i: null: not the layout's, the editor doesn't pick it)
  placeItem = (item, i) => {
    const asset = assetOf(item.asset);
    if (!asset || asset.wear) { console.warn(`${json.id}: no such asset: ${item.asset}`); return null; }
    const a = group(root, item.x || 0, item.y || 0, item.z || 0);
    a.rotation.y = item.turn || 0;
    if (item.size && item.size !== 1) a.scale.setScalar(item.size);   // (bigger or smaller than it's made)
    a.name = item.name || "";
    if (i !== null) a.userData.item = a.userData.layoutItem = i;
    else a.userData.placed = true;
    a.userData.localsIn = root;
    a.updateMatrix();
    let actx;
    if (mode === "on") {
      // a lamp of the scene, on; whoever shows it switches it (by its name)
      actx = {
        light: (x, y, z, color, power, reach, part) => {
          const l = poolPointLight(reuse, false, tinted(color), power * LP.power, reach, part?.decay ?? 2);
          l.position.set(x, y, z);
          l.name = part?.name || "";
          l.userData.lampOf = i;   // (whose lamp: the editor lists it by it)
          l.userData.lampPower = LP.power;
          a.add(l);
          return l;
        },
        glow: () => {}, tick: i === null ? (fn) => placedTicks.push(fn) : ctx.tick, on: () => {}, materials: ctx.materials,
      };
    } else {
      // lights go in the scene's group (switched with the evening): where the thing is
      const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(a.matrix);
      actx = { ...ctx, ...(i === null ? { tick: (fn) => placedTicks.push(fn) } : {}), light: (x, y, z, ...rest) => { const v = at(x, y, z), l = ctx.light(v.x, v.y, v.z, ...rest); l.userData.lampOf = i; l.userData.lampIn = a; return l; } };   // (lampIn: shown and hidden with it)
    }
    buildAsset(a, actx, asset, paramsOf(asset, item), { anim: item.anim });
    return a;
  };
  (json.layout || []).forEach((item, i) => placeItem(item, i));

  let graph = walkGraph(data.nodes, data.edges);
  /** A thing by name: "sofa" (a layout item, else anything called that), "tv/screen" (the part screen of the item tv). */
  function find(path) {
    const [first, ...rest] = path.split("/");
    let o = root.children.find((c) => c.name === first && c.userData.item !== undefined) || root.getObjectByName(first);
    for (const name of rest) o = o?.getObjectByName(name);
    return o || null;
  }
  // the timeline's things (doors that open, a lamp that comes on…): from when the scene was built
  const timeline = json.timeline?.tracks?.length ? timelinePlayer(json.timeline, find) : null;

  const out = {
    root, data, find,
    /** its timeline's things (their keys, played from when it was built), or null */
    timeline,
    rooms: data.rooms, spots: data.spots, places: data.places, nodes: data.nodes,
    roomAt: (x, z) => roomAt(data.rooms, x, z),
    /** A walk from (x, z) to a spot (by name, or a spot): [[x, z], …] along the paths. */
    route(x, z, to) {
      const s = typeof to === "string" ? data.spots[to] : to;
      if (!s?.node) return [[s?.x ?? x, s?.z ?? z]];
      return [...graph.route(graph.nearest(x, z), s.node).map((n) => data.nodes[n]), [s.x, s.z]];
    },
    graph,
    lights: lamps, stageLights, glows, ticks,
    /** night: 0 (day) … 1: the scene's lamps and glows. */
    light(night) {
      for (const l of lamps) l.intensity = night * l.userData.max * l.userData.flicker;
      for (const gl of glows) gl.m.emissiveIntensity = gl.day + (gl.night - gl.day) * night;
    },
    /** Every frame: the locals (breathing, acting, walking their routes) and what moves on its own. */
    tick(t, dt, { dark = false, who = {} } = {}) {
      tickLocals(root, t, dt);
      for (const fn of ticks) fn(t, dark, who);
      out.tickParts(t, dt, { dark, who });
      timeline?.tick(dt);   // (last: an authored key wins over what moves on its own)
    },
    faceCamera: interior ? interior.faceCamera : () => {},
    showRoofs: interior ? interior.showRoofs : () => {},
    showWalls: interior ? interior.showWalls : () => {},
    /** 🚪 its doors (and windows' shutters) that open: [{ name, kind, at, auto, … }]; door(name) → open(), close()…; tickDoors(dt) */
    doors: allDoors,
    door: (name) => { const d = allDoors.find((x) => x.name === name); return d ? doorControl(d) : null; },
    tickDoors: (dt) => { interior?.tickDoors(dt); for (const x of parts) x.tickDoors?.(dt); },
    floors: interior?.floors || {}, catcher: interior?.catcher || null, glass: interior?.glass || null,
    /**
     * The file again, after an edit done to the 3D in place (the editor's: a thing moved): its spots, places and walking
     * network as it has them now (nothing built again).
     */
    restate(json2) {
      data = resolveScene(upgradeScene(json2));
      graph = walkGraph(data.nodes, data.edges);
      Object.assign(out, { data, graph, rooms: data.rooms, spots: data.spots, places: data.places, nodes: data.nodes });
    },
    dispose() { root.parent?.remove(root); disposeTree(root); },
    /** Every frame, the plugins' parts (🎄 setups popping in): tick does it; a world given a scene it didn't build
     *  (createWorld's loaded) ticks only this. */
    tickParts(t, dt, { dark = false, who = {} } = {}) {
      for (const fn of placedTicks) fn(t, dark, who);   // (what moves on the things they placed: a setup's twinkling lights)
      for (const x of parts) x.tick?.(t, dt);
    },
    /** What a plugin hands the page for this scene (its build's api: 🎄 setups' on / off), or null. */
    plugin: (id) => built.find((b) => b.id === id)?.out.api || null,
  };
  for (const x of parts) x.ready?.(out);   // (a plugin's part, once the scene is all there: its things, its places)
  return out;
}
