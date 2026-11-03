// A world: a scene file, alive. Everything in it by the name the editor gave it: world.character("cat"),
// world.lamp("floorLamp"), world.thing("fridge"), spots and places to go to, rooms. The time of day, taps, waiting.
// createWorld has no screen (Node can run it: the tests do); open() (index.js) puts one on the page.
import * as THREE from "three";
import { loadScene } from "../scene/build.js";
import { lightingOf, camerasOf } from "../scene/lighting.js";
import { buildAsset, paramsOf } from "../scene/kit.js";
import { group } from "../core/kit.js";
import { sunAt } from "../core/sun.js";
import { LIBRARY, LIBRARY_BY_ID, MOVE_LIST } from "../registry.js";
import { createClock } from "./clock.js";
import { makeCharacter } from "./character.js";
import { makeLamp } from "./lamp.js";
import { makeThing } from "./thing.js";
import { notFound } from "./names.js";
import { makeCamera, snapshot } from "./camera.js";

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const GLOWS = /shade|bulb|glow|flame/i;   // a lamp's parts that light up with it
const D2R = Math.PI / 180;

/**
 * createWorld(scene, { latitude, sun, sky }) → the world (see engine/api/README.md).
 * sun, sky: the stage's DirectionalLight and HemisphereLight (none: its own, in world.scene).
 * loaded: the scene, already built by loadScene(json, { lights: "on" }) and on show (an app that draws it itself):
 * the world lives in it as it is, and the app goes on ticking and disposing it.
 * lighting: { sun: { power, color }, sky: { power, color, ground } } instead of the scene's own (what the editor says).
 * camera, controls: the app's camera and its OrbitControls: world.camera moves them (focus, home, turn, zoom), and has
 * shots (the scene's cameras, someone's close-up): the app draws through world.camera.view.
 * renderer: the app's WebGLRenderer, for world.snapshot (pictures of someone).
 */
export function createWorld(json, { latitude = 47.4, sun, sky, loaded, lighting, camera, controls, renderer } = {}) {
  const scene = new THREE.Scene();
  const s = loaded || loadScene(json, { lights: "on" });   // (its lamps: ours to switch)
  const root = s.root, center = s.data.center || { x: 0, z: 0 };
  if (!loaded) { root.position.set(-center.x, 0, -center.z); scene.add(root); }
  const clock = createClock();

  // the sun and the sky: the scene's, until world.time(…) says what time it is
  if (!sun) { sun = new THREE.DirectionalLight(); scene.add(sun, sun.target); }
  if (!sky) { sky = new THREE.HemisphereLight(); scene.add(sky); }
  const L = lightingOf(lighting ? { ...json, lighting: { sun: { ...json.lighting?.sun, ...lighting.sun }, sky: { ...json.lighting?.sky, ...lighting.sky } } } : json);
  sun.color.set(L.sun.color); sun.intensity = L.sun.power;
  sun.position.set(...L.sun.at).sub(new THREE.Vector3(center.x, 0, center.z));
  sun.target.position.set(...L.sun.look).sub(new THREE.Vector3(center.x, 0, center.z));
  sky.color.set(L.sky.color); sky.groundColor.set(L.sky.ground); sky.intensity = L.sky.power;

  const people = new Map(), things = new Map(), lamps = new Map(), listeners = new Set();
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

  let night = 0, follow = null, clouds = 0;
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
    get root() { return root; },
    /** 0 by day … 1 at night (world.time sets it) */
    get night() { return night; },

    /** Someone: world.character("cat"), world.character("Mimi", { animal: "fox", hat: "cowboy", at: "door" }).
     *  The first call brings them in (at: where; else by the door), the next ones give the same one. */
    character(name, opts = {}) {
      if (!people.has(name)) people.set(name, makeCharacter(world, name, opts));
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
      throw notFound("spot, place, room or thing", target, [...Object.keys(s.spots), ...Object.keys(s.places), ...Object.keys(s.rooms), ...items.map((i) => i.name)]);
    },
    /** A walk from (x, z) to a point, along the scene's paths: [[x, z], …] (to a thing: up to the path beside it). */
    route(x, z, p) {
      const nodes = s.data.nodes || {};
      if (!Object.keys(nodes).length) return [[p.x, p.z]];
      const from = s.graph.nearest(x, z), to = p.node || s.graph.nearest(p.x, p.z);
      const path = s.graph.route(from, to).map((n) => nodes[n]);
      if (!p.thing) path.push([p.x, p.z]);
      // (straight there when it's closer than the first node; and no node behind them)
      if (Math.hypot(p.x - x, p.z - z) < Math.hypot(path[0][0] - x, path[0][1] - z)) return p.thing ? [] : [[p.x, p.z]];
      if (path.length > 1 && Math.hypot(path[0][0] - x, path[0][1] - z) < 0.3) path.shift();
      return path;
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
        rooms: Object.keys(s.rooms), characters: [...people.keys()], moves: MOVE_LIST.map((m) => m.id), assets: LIBRARY.map((a) => a.id),
        cameras: camerasOf(json).map((c) => c.name),
      };
    },

    /** One frame: everything moves on by dt seconds. */
    tick(dt) {
      clock.tick(dt);
      sun.intensity = light.sun * (1 - clouds * 0.6);
      sky.intensity = light.sky * (1 - clouds * 0.12);
      if (!loaded) s.tick(clock.now, dt, { dark: night > 0.5 });
      for (const [o, m] of moving) {
        if (!o.visible) continue;
        for (const g of m.glows) g.m.emissiveIntensity = night > 0.5 ? g.night : g.day;
        for (const fn of m.ticks) fn(clock.now + m.phase, night > 0.5);
      }
      for (const p of people.values()) p.update(clock.now, dt);
    },
    forget(x) {
      for (const [k, v] of people) if (v === x) people.delete(k);
      for (const [k, v] of things) if (v === x) { things.delete(k); moving.delete(k); const i = items.indexOf(k); if (i >= 0) items.splice(i, 1); }
    },
    /** what the engine built: { scene, root, loaded (loadScene's) } */
    three: { scene, root, loaded: s, sun, sky, renderer },
    dispose() { clock.clear(); listeners.clear(); for (const p of [...people.values()]) p.remove(); if (!loaded) s.dispose(); },
  };

  if (camera && controls) world.camera = makeCamera(world, camera, controls, { json });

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
    const { el, az } = sunAt(date, latitude);
    const dir = el > -0.03 ? new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.max(0.12, Math.sin(el)), Math.cos(az) * Math.cos(el))
      : new THREE.Vector3(Math.sin(az) * 0.5, 0.85, -Math.cos(az) * 0.5);
    dir.normalize().multiplyScalar(25);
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
