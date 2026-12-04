// A world: a scene file, alive. Everything in it by the name the editor gave it: world.character("cat"),
// world.lamp("floorLamp"), world.thing("fridge"), spots and places to go to, rooms. The time of day, taps, waiting.
// createWorld has no screen (Node can run it: the tests do); open() (index.js) puts one on the page.
import * as THREE from "three";
import { loadScene } from "../scene/build.js";
import { walkGraph } from "../scene/data.js";
import { service, providerOf } from "../core/plugins.js";
import { makeCast } from "../scene/cast.js";
import { lightingOf, camerasOf } from "../scene/lighting.js";
import { lookOf } from "../scene/look.js";
import { buildAsset, paramsOf } from "../scene/kit.js";
import { group } from "../core/kit.js";
import { sunAt, sunDirection, placeOf } from "../core/sun.js";
import { LIBRARY, LIBRARY_BY_ID, MOVE_LIST } from "../registry.js";
import { createClock } from "./clock.js";
import { createPlayhead } from "./playhead.js";
import { makeCharacter, needPeople } from "./character.js";
import { makeLamp } from "./lamp.js";
import { makeThing } from "./thing.js";
import { notFound } from "./names.js";
import { makeCamera, snapshot } from "./camera.js";
import { groundProbe } from "../core/probe.js";

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const GLOWS = /shade|bulb|glow|flame/i;   // a lamp's parts that light up with it
const D2R = Math.PI / 180;

/**
 * createWorld(scene, { latitude, sun, sky }) → the world (see engine/api/README.md). Its sun goes as at the scene's place
 * (lighting.place: latitude, longitude, which way north is); latitude: the page's, for a scene that doesn't say.
 * sun, sky: the stage's DirectionalLight and HemisphereLight (none: its own, in world.scene).
 * loaded: the scene, already built by loadScene(json, { lights: "on" }) and on show (an app that draws it itself):
 * the world lives in it as it is, and the app goes on ticking and disposing it.
 * lighting: { sun: { power, color }, sky: { power, color, ground } } instead of the scene's own (what the editor says).
 * camera, controls: the app's camera and its OrbitControls: world.camera moves them (focus, home, turn, zoom), and has
 * shots (the scene's cameras, someone's close-up): the app draws through world.camera.view.
 * renderer: the app's renderer (engine/core/renderer.js createRenderer, or a WebGLRenderer), for world.snapshot (pictures of someone).
 */
export function createWorld(json, { latitude, sun, sky, loaded, lighting, camera, controls, renderer } = {}) {
  const scene = new THREE.Scene();
  const s = loaded || loadScene(json, { lights: "on" });   // (its lamps: ours to switch)
  const root = s.root, center = s.data.center || { x: 0, z: 0 };
  if (!loaded) { root.position.set(-center.x, 0, -center.z); scene.add(root); }
  const clock = createClock();
  // the scene's timeline, played (api/playhead.js): its things follow it (an app that ticks the scene itself: its own)
  const timeline = createPlayhead(json.timeline);
  if (!loaded) s.timeline?.drive(() => timeline.sceneTime, () => json.timeline?.end === "still" && timeline.ended && timeline.time >= timeline.length);
  const ground = groundProbe(root);   // (the floor under someone's feet, under what's dropped: phase 10)

  // the sun and the sky: the scene's, until world.time(…) says what time it is
  if (!sun) { sun = new THREE.DirectionalLight(); scene.add(sun, sun.target); }
  if (!sky) { sky = new THREE.HemisphereLight(); scene.add(sky); }
  const L = lightingOf(lighting ? { ...json, lighting: { sun: { ...json.lighting?.sun, ...lighting.sun }, sky: { ...json.lighting?.sky, ...lighting.sky } } } : json);
  sun.color.set(L.sun.color); sun.intensity = L.sun.power;
  sun.position.set(...L.sun.at).sub(new THREE.Vector3(center.x, 0, center.z));
  sun.target.position.set(...L.sun.look).sub(new THREE.Vector3(center.x, 0, center.z));
  sky.color.set(L.sky.color); sky.groundColor.set(L.sky.ground); sky.intensity = L.sky.power;

  const people = new Map(), things = new Map(), lamps = new Map(), listeners = new Set();
  const doorAt = new THREE.Vector3();   // (where a door is, in the world: 🚪 tick)
  // The walking network of everything that's here: the base scene's paths, plus what load() and link() add.
  const net = { nodes: { ...s.data.nodes }, edges: [...(s.data.edges || [])], graph: null };
  const remap = () => { net.graph = walkGraph(net.nodes, net.edges); };
  remap();
  const scenes = new Map();   // load(): name → { name, scene, spots, places, nodes, cast, enact, leaving }
  const roads = new Set();    // link({ road }): { mesh, ends }
  function pave(road) {
    roads.delete(road);
    root.remove(road.mesh);
    road.mesh.geometry.dispose();
    road.mesh.material.dispose();
  }
  const moving = new Map();   // an added thing's object → what moves on it ({ ticks, glows, phase }), while it's shown
  const items = root.children.filter((o) => o.userData.item !== undefined && o.name);
  const itemNamed = (name) => items.find((o) => o.name === name);
  // lamps: the layout's things with a light in them, and the scene's own lights
  const lampSources = new Map();
  for (const o of items) {
    const ls = [], gs = [];
    o.traverse((m) => { if (m.isLight) ls.push(m); else if (m.isMesh && GLOWS.test(m.name) && m.material?.emissive) gs.push(m.material); });
    if (ls.length) lampSources.set(o.name, [ls, gs]);
  }
  for (const l of s.stageLights) if (l.name) lampSources.set(l.name, [[l], []]);

  let night = lookOf(json).dark ?? 0, follow = null, clouds = 0;   // (the look's dark: how dark it opens; world.time after)
  const light = { sun: sun.intensity, sky: sky.intensity };   // (the sun's and the sky's, before the clouds)

  // the windows: they glow warm in the evening, when the lights are on inside
  const glass = s.glass, clear = glass?.opacity ?? 0;
  let windowGlow = 0;
  const windows = {
    get glow() { return windowGlow; },
    /** { glow: 0..1, over } */
    set({ glow = windowGlow, over = 0.6 } = {}) {
      const from = windowGlow, to = Math.max(0, glow);
      return clock.change("world.windows", over, (k) => {
        windowGlow = from + (to - from) * k;
        if (glass) { glass.emissiveIntensity = windowGlow * 0.9; glass.opacity = clear + windowGlow * 0.4; }
      });
    },
  };

  const world = {
    clock,
    /** The scene's timeline: play({ from, to, loop, bounce }), pause(), resume(), seek(at), reached(marker), time, markers (api/playhead.js) */
    timeline,
    get root() { return root; },
    /** 0 by day … 1 at night (world.time sets it) */
    get night() { return night; },

    /** Someone: world.character("cat"), world.character("Mimi", { animal: "fox", hat: "cowboy", at: "door" }).
     *  The first call brings them in (at: where; else by the door), the next ones give the same one. */
    character(name, opts = {}) {
      if (!people.has(name)) { needPeople(); people.set(name, makeCharacter(world, name, opts)); }
      return people.get(name);
    },
    get characters() { return [...people.values()]; },

    /** A lamp of the scene by its name: on(), off(), set({ color, power, over }). */
    lamp(name) {
      if (!lamps.has(name)) {
        const src = lampSources.get(name);
        if (!src) throw notFound("lamp", name, lampSources.keys());
        lamps.set(name, makeLamp(clock, name, ...src));
      }
      return lamps.get(name);
    },
    get lamps() { return [...lampSources.keys()].map((n) => world.lamp(n)); },
    /** A lamp of your own, a light where there's none: world.addLamp("kitchenCeiling", { at: "kitchen", high: 2.3,
     *  color, power, reach, decay }) → the lamp (high: how high, when the place doesn't say) */
    addLamp(name, { at, high = 2.3, color = "#FFD58A", power = 0, reach = 4, decay = 2 } = {}) {
      if (lampSources.has(name)) throw new Error(`addLamp: there's a lamp called "${name}" already`);
      const p = world.pointOf(at ?? [center.x, center.z]), l = new THREE.PointLight(color, power, reach, decay);
      l.position.set(p.x, p.y ?? high, p.z);
      l.name = name;
      root.add(l);
      lampSources.set(name, [[l], []]);
      return world.lamp(name);
    },
    /** The scene's windows: world.windows.set({ glow: 1, over: 2 }) */
    windows,

    /** 🚪 A door (or a window's shutters) by its name: "frontDoor" (its opening's name, else "wall3.0"), or "gym:door"
     *  for a loaded scene's → { open(v = 1), close(), toggle(), opened }. One that's auto opens by itself while someone's
     *  near it (and goes back as it was when nobody is). */
    door(name) {
      const cut = String(name).indexOf(":");
      const d = cut > 0 ? scenes.get(name.slice(0, cut))?.scene.door(name.slice(cut + 1)) : s.door?.(name);
      if (!d) throw notFound("door", name, world.doors());
      return d;
    },
    /** Every door's name (and every window's with shutters), the loaded scenes' with theirs in front ("gym:door"). */
    doors() { return [...(s.doors || []).map((d) => d.name), ...[...scenes].flatMap(([n, l]) => (l.scene.doors || []).map((d) => `${n}:${d.name}`))]; },
    /** A thing by its name ("sofa"), or a part of one ("tv/screen"). */
    thing(path) {
      const o = s.find(path);
      if (!o) throw notFound("thing", path, items.map((i) => i.name));
      if (!things.has(o)) things.set(o, makeThing(world, path, o, assetOf(o)));
      return things.get(o);
    },

    /** Put something from the asset library in: world.add("pumpkins", { at: "frontStep", ...its settings }) → the
     *  thing (it pops in). turn: degrees more than the place faces; size: 1 as made; offset: [x, y, z] from the place
     *  (turned with it); phase: seconds ahead in its own animations (several, not all in step); show: false: not yet;
     *  name: to find it again with world.thing(name). */
    add(assetId, { at = [center.x, center.z], name, turn = 0, size = 1, offset, phase = 0, show = true, ...params } = {}) {
      const asset = typeof assetId === "object" ? assetId : LIBRARY_BY_ID[assetId];
      if (!asset) throw notFound("asset", assetId, LIBRARY.map((a) => a.id));
      const g = new THREE.Group(), into = offset ? group(g, ...offset) : g, ticks = [], glows = [];
      buildAsset(into, { light: (x, y, z, color, power, reach, part) => {
        const l = new THREE.PointLight(color, power, reach, part?.decay ?? 2);
        l.position.set(x, y, z); l.name = part?.name || ""; into.add(l); return l;
      }, glow: (m, day, night) => glows.push({ m, day, night }), tick: (fn) => ticks.push(fn), on: () => {}, materials: json.materials },
      asset, paramsOf(asset, { p: params }));
      g.userData.animator ??= into.userData.animator;
      g.userData.added = asset;
      g.scale.setScalar(size);
      if (ticks.length || glows.length) moving.set(g, { ticks, glows, phase });
      return world.attach(g, { at, name: name || asset.id, turn, show, find: !!name, asset });
    },
    /** Your own three.js object in the world, as a thing: world.attach(myFish, { at: "tvStand", name: "fish" }) (at: where,
     *  else where it is; turn: degrees more than the place faces; show: false: hidden for now). It's tapped, moved,
     *  shown, hidden and removed like any other thing. */
    attach(o, { at, name = o.name, turn = 0, show = true, find = !!name, asset = null } = {}) {
      if (at != null) {
        const p = world.pointOf(at);
        o.position.set(p.x, p.y ?? 0, p.z);
        o.rotation.y = (p.rot ?? 0) + turn * D2R;
      }
      o.name = name || "";
      o.userData.added ??= true;
      root.add(o);
      if (find && name) items.push(o);
      o.visible = false;   // (then it pops in)
      const thing = makeThing(world, o.name || "(a thing)", o, asset);
      things.set(o, thing);
      if (show) thing.show();
      return thing;
    },

    /** Where a name is: a spot, a place, a room, a thing, someone; or [x, z] / [x, z, y] → { x, y, z, rot?, pose?, node? } */
    pointOf(target) {
      if (typeof target === "string" && target.includes(":")) { const inside = pointInScene(target); if (inside) return inside; }
      if (Array.isArray(target)) return { x: target[0], z: target[1], y: target[2] };
      if (target?.position) { const p = target.position; return { x: p.x, z: p.z, y: p.y }; }
      if (target && typeof target === "object" && "x" in target) return target;
      const sp = s.spots[target];
      if (sp) return { ...sp, rot: sp.rot };
      const pl = s.places[target];
      if (pl) return { x: pl.x, y: pl.y, z: pl.z, rot: pl.turn };
      const r = s.rooms[target];
      if (r) return { x: r.x + r.w / 2, z: r.z + r.d / 2 };
      if (people.has(target)) return world.pointOf(people.get(target));
      const o = itemNamed(target) || s.find(target);
      if (o) { const v = root.worldToLocal(o.getWorldPosition(new THREE.Vector3())); return { x: v.x, z: v.z, thing: true }; }
      const n = net.nodes[target];
      if (n) return { x: n[0], z: n[1], y: n[2], node: target };
      if (!service("walking") && typeof target === "string") throw new Error(`nothing called ${target}: spots and places need the ${providerOf("walking")?.label || "Walking network"} plugin, off in this project`);
      throw notFound("spot, place, room or thing", target, [...Object.keys(s.spots), ...Object.keys(s.places), ...Object.keys(s.rooms), ...items.map((i) => i.name)]);
    },
    /**
     * What someone can look at, reach for, a thing aim at (phase 10): someone (their face), a thing, "camera" (the one
     * the page draws through), a spot, place or room (a metre over its floor), [x, z, y] (y: none, 1 m) → an Object3D, a
     * THREE.Vector3 (world) or a function giving one (it follows them). null for nothing.
     */
    targetOf(target) {
      if (target == null || target === "") return null;
      if (target.isObject3D || target.isVector3 || typeof target === "function") return target;
      if (target === "camera") return () => { const cam = world.camera?.view ?? camera; return cam ? cam.getWorldPosition(new THREE.Vector3()) : null; };
      if (typeof target === "object" && target.three) { const x = target; return x.three.root?.isObject3D ? () => x.three.root : x.three; }   // (someone: their body now, after wear())
      if (Array.isArray(target)) return root.localToWorld(new THREE.Vector3(target[0], target[2] ?? 1, target[1]));
      if (typeof target === "string" && people.has(target)) { const p = people.get(target); return () => p.three.root; }
      if (typeof target === "string" && !s.spots[target] && !s.places[target] && !s.rooms[target]) { const o = itemNamed(target) || s.find(target); if (o) return o; }
      const p = world.pointOf(target);
      return root.localToWorld(new THREE.Vector3(p.x, (p.y ?? 0) + 1, p.z));
    },
    /** The floor under a point (world): world.ground.at(x, y, z, below) → its height, or null */
    get ground() { return ground; },
    /** The walking network of everything that's here: { nodes: { name: [x, z, y?] }, edges: [[a, b]] } */
    paths() { return { nodes: { ...net.nodes }, edges: net.edges.map((e) => [...e]) }; },
    /** The way from one spot or point of the paths to another, through the edges: [node names], or null if they don't join. */
    way(from, to) { return net.graph.route(nodeOf(from), nodeOf(to), { strict: true }); },

    /** A walk from (x, z) to a point, along the paths: [[x, z], …], or [[x, z, y], …] when the paths have heights; each
     *  leg on a node has its name in .node (to a thing: up to the path beside it). The way is the shortest one through the
     *  edges, as they were drawn. from: the node they're on. With floors over each other it has to be given: which point
     *  is nearest says nothing about which floor they're on. */
    route(x, z, p, from, by = "walk") {
      const { nodes, graph } = net;
      if (!Object.keys(nodes).length) return [[p.x, p.z]];
      const floors = Object.values(nodes).some((n) => n[2] != null);
      // (by: how they go, walking, running, cycling, driving: only the edges that's for, a car's lane one way)
      const first = floors && nodes[from] ? from : graph.nearest(x, z, by), to = p.node || graph.nearest(p.x, p.z, by);
      const names = graph.route(first, to, { by });
      const high = names.some((n) => nodes[n][2] != null);
      const path = names.map((n) => Object.assign(high ? [nodes[n][0], nodes[n][1], nodes[n][2] ?? 0] : [nodes[n][0], nodes[n][1]], { node: n }));
      const end = high ? [p.x, p.z, p.y ?? path.at(-1)[2]] : [p.x, p.z];
      if (!p.thing) path.push(end);
      // (straight there when it's closer than the first node, unless the way goes up or down; and no node behind them)
      const flat = !high || path.every((q) => q[2] === path[0][2]);
      if (flat && Math.hypot(p.x - x, p.z - z) < Math.hypot(path[0][0] - x, path[0][1] - z)) return p.thing ? [] : [end];
      if (path.length > 1 && Math.hypot(path[0][0] - x, path[0][1] - z) < 0.3) path.shift();
      return path;
    },

    /** Bring another scene into this world, where it says: world.load("gym", GYM, { at: [14, 2] }).
     *  at: [x, z] or [x, z, y], in metres, where the scene's own 0, 0 goes. turn: how far it's turned, in degrees.
     *  Its names get the scene's name in front: "gym:bench". → the loaded scene. Loaded already: that one, as it is. */
    load(name, json, { at = [0, 0], turn = 0 } = {}) {
      if (String(name).includes(":")) throw new Error(`world.load: a scene's name can't have a ":" in it (${name})`);
      const there = scenes.get(name);
      if (there) { there.stay?.(); return there; }
      const [ax, az, ay = 0] = at, a = turn * D2R, cos = Math.cos(a), sin = Math.sin(a);
      const inner = (n) => `${name}:${n}`;
      const mapped = (x, z) => ({ x: ax + x * cos + z * sin, z: az - x * sin + z * cos });   // (as three.js turns a group)

      const scene = loadScene(json);
      scene.root.position.set(ax, ay, az);
      scene.root.rotation.y = a;
      root.add(scene.root);
      scene.light(night);

      const spots = {}, places = {}, nodes = {};
      for (const [k, sp] of Object.entries(scene.spots)) {
        spots[k] = { ...sp, ...mapped(sp.x, sp.z), y: (sp.y ?? 0) + ay, rot: (sp.rot ?? 0) + a, node: sp.node ? inner(sp.node) : sp.node };
      }
      for (const [k, pl] of Object.entries(scene.places)) places[k] = { ...pl, ...mapped(pl.x, pl.z), y: (pl.y ?? 0) + ay, rot: (pl.turn ?? 0) + a };
      for (const [k, n] of Object.entries(scene.nodes || {})) {
        const { x, z } = mapped(n[0], n[1]);
        nodes[k] = n[2] != null || ay ? [x, z, (n[2] ?? 0) + ay] : [x, z];
        net.nodes[inner(k)] = nodes[k];
      }
      // its own cameras: they go with it ("gym:front", world.camera.goTo)
      const lifted = ([x, y, z]) => { const m = mapped(x, z); return [m.x, y + ay, m.z]; };
      const cameras = camerasOf(json).filter((c) => c.at && c.look).map((c) => ({ ...c, at: lifted(c.at), look: lifted(c.look) }));
      for (const [p, q, meta] of scene.data.edges || []) net.edges.push(meta ? [inner(p), inner(q), meta] : [inner(p), inner(q)]);   // (who uses it: a road's lane)
      remap();
      const cast = makeCast(scene, json);
      // Who's there, playing the scene's own routine (its steps): [{ kind, look }], [] for nobody.
      const loaded = { name, scene, spots, places, nodes, cameras, cast, enact: (people) => cast.set(people) };
      scenes.set(name, loaded);
      return loaded;
    },

    /** A loaded scene by its name, or null. */
    scene(name) { return scenes.get(name) || null; },
    /** What a plugin hands the page for the base scene (its build's api): world.plugin("setups").on("xmas"); null: none
     *  (not there, off, or the file doesn't use it). */
    plugin(id) { return s.plugin?.(id) || null; },

    /** Take a loaded scene away, and its paths and links. It waits until nobody's there, or on the way there.
     *  → true when it's gone (false: nothing by that name, or it was loaded again meanwhile) */
    unload(name) {
      const loaded = scenes.get(name);
      if (!loaded) return Promise.resolve(false);
      if (loaded.leaving) return loaded.leaving;
      const prefix = `${name}:`, ours = (n) => typeof n === "string" && n.startsWith(prefix);
      const busy = () => [...people.values()].some((p) => p.passes(ours));
      const gone = () => {
        for (const n of Object.keys(net.nodes)) if (ours(n)) delete net.nodes[n];
        net.edges = net.edges.filter(([p, q]) => !ours(p) && !ours(q));
        remap();
        for (const road of [...roads]) if (road.ends.some(ours)) pave(road);
        loaded.cast.dispose();
        loaded.scene.dispose();
        scenes.delete(name);
        return true;
      };
      if (!busy()) return Promise.resolve(gone());
      loaded.leaving = new Promise((done) => {
        const stop = clock.every(() => { if (!busy()) { stop(); done(gone()); } });
        loaded.stay = () => { stop(); loaded.leaving = loaded.stay = null; done(false); };
      });
      return loaded.leaving;
    },

    /** Join two parts of the walking network, as you'd draw an edge: world.link("door", "gym:gate").
     *  Each side: a spot, a place or a point of the paths, or a list of them (each one is joined to each of the others).
     *  { road: true } also lays a road along it ({ road: "#B8B0A4" }: in that colour; { width }, 0.8 m by default).
     *  → a function that takes the link away again, with its road */
    link(a, b, { road = false, width = 0.8 } = {}) {
      const added = [], laid = [];
      for (const p of [a].flat()) for (const q of [b].flat()) added.push([nodeOf(p), nodeOf(q)]);
      net.edges.push(...added);
      remap();
      if (road) for (const ends of added) laid.push(layRoad(ends, width, road === true ? "#D9D4CC" : road));
      return () => {
        net.edges = net.edges.filter((e) => !added.includes(e));
        remap();
        for (const r of laid) if (roads.has(r)) pave(r);
      };
    },
    /** Where someone new comes in: the spot "door", else the first spot, else the middle. */
    entrance() { return s.spots.door ? "door" : Object.keys(s.spots)[0] || [center.x, center.z]; },

    /** The time of day: "21:30", a Date, or "now" (and it follows the clock). { over: seconds } → true when it's done */
    time(when, { over = 1.5 } = {}) {
      follow?.();
      follow = when === "now" ? clock.every(followClock()) : null;
      return setSky(dateOf(when), over);
    },

    /** Clouds: 0 (clear) … 1 (overcast): the sun is dimmer, the sky a little. { over } */
    clouds(amount, { over = 2 } = {}) {
      const from = clouds, to = Math.min(1, Math.max(0, amount));
      return clock.change("world.clouds", over, (k) => { clouds = from + (to - from) * k; });
    },
    get cloudy() { return clouds; },

    /** Wait: await world.wait(2) (seconds of the world's time) */
    wait: (seconds) => clock.wait(seconds),
    /** fn(dt, t) every frame → stop() */
    every: (fn) => clock.every(fn),
    /** world.on("tap", ({ thing, character, room, point, handled }) => …) → off(). handled: the thing's or person's own
     *  on("tap") took it already */
    on(event, fn) { return world.listen(event, fn); },
    listen(event, fn, filter) {
      const l = { event, fn, filter };
      listeners.add(l);
      return () => listeners.delete(l);
    },
    // a thing's or someone's own listeners first; the world's then hear it too, with e.handled: one of them took it
    emit(event, e) {
      const own = [...listeners].filter((l) => l.event === event && l.filter?.(e));
      for (const l of own) l.fn(e);
      e.handled = own.length > 0;
      for (const l of [...listeners]) if (l.event === event && !l.filter) l.fn(e);
    },
    /** A tap on the scene (open() calls it with three.js's hit) */
    tap(hit) {
      const v = root.worldToLocal(hit.point.clone()), e = { point: { x: v.x, y: v.y, z: v.z }, room: s.roomAt(v.x, v.z), object: hit.object, thing: null, character: null };
      for (let o = hit.object; o && o !== root; o = o.parent) {
        if (o.userData.person) { e.character = o.userData.person; break; }
        if (o.parent === root && (o.userData.item !== undefined || o.userData.added)) { e.thing = things.get(o) || (o.name ? world.thing(o.name) : null); break; }
      }
      world.emit("tap", e);
    },

    /** A picture of someone (a profile picture), from a camera of its own: the view doesn't move. → a promise of a
     *  data URL. world.snapshot(cat, { shot: "portrait", from: "front", size: 256, alone: true, background }) */
    snapshot(target, opts) { return snapshot(world, renderer, target, opts); },

    /** Every name there is: { things, lamps, spots, places, rooms, characters, moves, assets, cameras } */
    names() {
      return {
        things: items.map((i) => i.name), lamps: [...lampSources.keys()], spots: Object.keys(s.spots), places: Object.keys(s.places),
        scenes: [...scenes.keys()], rooms: Object.keys(s.rooms), characters: [...people.keys()], moves: MOVE_LIST.map((m) => m.id), assets: LIBRARY.map((a) => a.id),
        cameras: camerasOf(json).map((c) => c.name),
      };
    },

    /** One frame: everything moves on by dt seconds. */
    tick(dt) {
      ground.tick(dt);
      timeline.tick(dt);   // (first: what waits for a marker goes on in this frame)
      clock.tick(dt);
      sun.intensity = light.sun * (1 - clouds * 0.6);
      sky.intensity = light.sky * (1 - clouds * 0.12);
      if (!loaded) s.tick(clock.now, dt, { dark: night > 0.5 });
      else s.tickParts?.(clock.now, dt, { dark: night > 0.5 });   // (a scene the page ticks itself: its plugins' parts still go on: setups popping in)
      for (const { scene, cast } of scenes.values()) {
        scene.light(night);
        scene.tick(clock.now, dt, { dark: night > 0.5, who: cast.tick(clock.now, dt) });
      }
      for (const [o, m] of moving) {
        if (!o.visible) continue;
        for (const g of m.glows) g.m.emissiveIntensity = night > 0.5 ? g.night : g.day;
        for (const fn of m.ticks) fn(clock.now + m.phase, night > 0.5);
      }
      for (const p of people.values()) p.update(clock.now, dt);
      // 🚪 the doors: an auto one open while someone's within 1.3 m of it (about their height), as it was when nobody is;
      // each on its way to where it's going
      for (const [sc, owner] of [[s, null], ...[...scenes.values()].map((l) => [l.scene, l.scene.root])]) {
        const ds = sc.doors || [];
        if (!ds.length) continue;
        owner?.updateMatrix();
        for (const d of ds) {
          if (!d.auto) continue;
          const at = owner ? doorAt.copy(d.at).applyMatrix4(owner.matrix) : doorAt.copy(d.at);
          const near = [...people.values()].some((p) => { const q = p.position; return Math.hypot(q.x - at.x, q.z - at.z) < 1.3 && Math.abs((q.y ?? 0) + 1 - at.y) < 1.6; });
          d.want = near ? 1 : d.rest;
        }
        sc.tickDoors?.(dt);
      }
    },
    forget(x) {
      for (const [k, v] of people) if (v === x) people.delete(k);
      for (const [k, v] of things) if (v === x) { things.delete(k); moving.delete(k); const i = items.indexOf(k); if (i >= 0) items.splice(i, 1); }
    },
    /** what the engine built: { scene, root, loaded (loadScene's) } */
    three: { scene, root, loaded: s, sun, sky, renderer },
    dispose() {
      clock.clear();
      listeners.clear();
      for (const p of [...people.values()]) p.remove();
      for (const { scene, cast } of scenes.values()) { cast.dispose(); scene.dispose(); }
      scenes.clear();
      for (const road of [...roads]) pave(road);
      if (!loaded) s.dispose();
    },
  };

  if (camera && controls) world.camera = makeCamera(world, camera, controls, { json });

  // "gym:bench": a spot, a place, a point of the paths or a thing of a loaded scene (null: no scene by that name)
  function pointInScene(target) {
    const cut = target.indexOf(":"), inside = scenes.get(target.slice(0, cut)), name = target.slice(cut + 1);
    if (!inside) return null;
    if (inside.spots[name]) return { ...inside.spots[name] };
    if (inside.places[name]) return { ...inside.places[name] };
    const n = inside.nodes[name];
    if (n) return { x: n[0], z: n[1], y: n[2], node: target };
    const o = inside.scene.find(name);
    if (o) { const v = root.worldToLocal(o.getWorldPosition(new THREE.Vector3())); return { x: v.x, z: v.z, thing: true }; }
    throw notFound(`spot, place or thing of ${inside.name}`, name, [...Object.keys(inside.spots), ...Object.keys(inside.places), ...Object.keys(inside.nodes)]);
  }
  // A strip of road along an edge of the paths, just under where people walk.
  function layRoad(ends, width, color) {
    const [p, q] = ends.map((n) => net.nodes[n]), dx = q[0] - p[0], dz = q[1] - p[1], y = ((p[2] ?? 0) + (q[2] ?? 0)) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, Math.hypot(dx, dz)), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    mesh.position.set((p[0] + q[0]) / 2, y - 0.03, (p[1] + q[1]) / 2);
    mesh.rotation.y = Math.atan2(dx, dz);
    mesh.receiveShadow = true;
    mesh.userData.road = true;
    root.add(mesh);
    const road = { mesh, ends };
    roads.add(road);
    return road;
  }
  // The point of the paths that stands for a name, to link it.
  function nodeOf(name) {
    if (net.nodes[name]) return name;
    const p = world.pointOf(name);
    if (net.nodes[p.node]) return p.node;
    throw new Error(`world.link: ${name} isn't on the paths. Give it a node, or link a point of the paths.`);
  }

  function assetOf(o) {
    for (let x = o; x && x !== root; x = x.parent) {
      if (x.userData.added) return x.userData.added;
      if (x.parent === root && x.userData.item !== undefined) return LIBRARY_BY_ID[json.layout?.[x.userData.item]?.asset] || null;
    }
    return null;
  }

  // the sun where it is at that time (the moon at night), the sky's light with it
  const C = { sunLow: new THREE.Color("#FF9F5A"), sunHigh: new THREE.Color(L.sun.color), moon: new THREE.Color("#A9BCFF"),
    skyNight: new THREE.Color("#56618F"), skyDay: new THREE.Color(L.sky.color), gndNight: new THREE.Color("#25232E"), gndDay: new THREE.Color(L.sky.ground) };
  function setSky(date, over) {
    const place = placeOf(json), lat = json.lighting?.place?.lat ?? latitude ?? place.lat;
    const { el, az } = sunAt(date, lat, place.lon);
    const dir = new THREE.Vector3(...sunDirection(el, az, place.north)).multiplyScalar(25);
    const sunI = L.sun.power * smooth(-0.02, 0.22, el), moonI = L.sun.power * 0.2 * (1 - smooth(-0.2, -0.03, el)), day = smooth(-0.15, 0.25, el);
    const to = {
      at: dir, power: Math.max(sunI, moonI), sky: L.sky.power * (0.57 + 0.43 * day), night: 1 - day,
      color: moonI > sunI ? C.moon.clone() : C.sunLow.clone().lerp(C.sunHigh, smooth(0, 0.5, el)),
      skyColor: C.skyNight.clone().lerp(C.skyDay, day), ground: C.gndNight.clone().lerp(C.gndDay, day),
    };
    const from = { at: sun.position.clone().sub(sun.target.position), power: light.sun, sky: light.sky, night,
      color: sun.color.clone(), skyColor: sky.color.clone(), ground: sky.groundColor.clone() };
    sun.target.position.set(0, 0, 0);
    return clock.change("world.time", over, (k) => {
      sun.position.lerpVectors(from.at, to.at, k);
      light.sun = from.power + (to.power - from.power) * k;
      light.sky = from.sky + (to.sky - from.sky) * k;
      night = from.night + (to.night - from.night) * k;
      sun.color.lerpColors(from.color, to.color, k);
      sky.color.lerpColors(from.skyColor, to.skyColor, k);
      sky.groundColor.lerpColors(from.ground, to.ground, k);
    });
  }
  function followClock() {
    let next = clock.now + 30;
    return () => { if (clock.now >= next) { next = clock.now + 30; setSky(new Date(), 5); } };
  }

  return world;
}

/** "21:30" (today), a Date, "now" → a Date */
function dateOf(when) {
  if (when instanceof Date) return when;
  if (when === "now" || when == null) return new Date();
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(String(when).trim());
  if (!m) throw new Error(`world.time: "${when}" isn't a time. Try "21:30", "7", a Date, or "now".`);
  const d = new Date();
  d.setHours(+m[1], +(m[2] || 0), 0, 0);
  return d;
}
