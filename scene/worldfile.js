// A world file: which scenes are in a world, where, and how their paths are joined. Plain data, like a scene, so it can
// be edited in the editor (🌍 World) and read by an app:
//
//   { "format": 1, "kind": "world", "id": "home", "emoji": "🌍", "label": "Our world", "base": "scenes/house.json",
//     "scenes": [{ "name": "stops", "file": "scenes/stops.json", "at": [16.8, 6.5, -2.6], "turn": 0 }],
//     "links":  [{ "a": "stairsBottom", "b": "stops:roadEnd", "road": false }],
//     "slots":  [{ "name": "island0", "at": [28, 3.2, -2.6], "from": "stops:east", "dock": "stops:dockA", "camera": "island0" }],
//     "cameraSpots": [{ "name": "street", "projection": "iso", "look": [16.8, -1.6, 6.5], "zoom": 1, "turn": 0, "tilt": 55 },
//                     { "name": "laundry", "projection": "perspective", "at": [2.4, -1.2, 17], "look": [2.4, -1.4, 4], "fov": 46, "zoom": 1 }] }
//
// base: the scene the world starts from (its names stay as they are, and its metres are the world's).
// scenes: what's loaded into it (world.load), at [x, z] or [x, z, y], turned in degrees.
// links: world.link's: a and b are spots or points of the paths, road: lay one (true, or a colour).
// slots: places kept free for a scene that comes and goes (an island, while someone's on it): from → dock is its road,
// camera: the camera view that looks at it.
// A plugin's things between the scenes (its field's items say world: true; core/plugins.js): the 🛣 Roads plugin's
// roads: [{ name, kind, points: [[x, z, y]…], width, widths, lanes, crossings }] and driveOn ("right", the default, or
// "left"), loaded as a scene of their own, named after the plugin ("roads"); each of their loose ends joins the
// nearest walking point.
// cameraSpots: camera views, by name (world.camera.goTo). projection "iso": the flat view, that people can still turn and
// zoom: where it looks, zoom, turn (degrees round from the usual corner), tilt (degrees from straight down: 0 is a plan).
// "perspective": a fixed view: at (where it stands), where it looks, fov (the lens, in degrees), zoom.
// story: what happens in it, when: a graph like a script's (engine/scene/script.js), whose ▶ boxes play the scripts
// (scripts/greet.json, or .js), one after the other: playStory(world, def, { scripts }).
// x, y, z (up), in metres: a scene's and a slot's at are x, z, y. A scene's
// own cameras (made in 🎬 Scenes) go with it when it's loaded: world.camera.goTo("gym:front").

import { runScript, validateScript } from "./script.js";
import { resolveScene, validateScene } from "./data.js";
import { worldPlugins } from "../core/plugins.js";

/** A plugin's fields in a world file, as a scene of their own (their items' names left out). */
const betweenScene = (plugin, fields, def) => ({ format: 1, id: plugin.id, ...Object.fromEntries(fields.filter((k) => def[k] !== undefined).map((k) => [k, Array.isArray(def[k]) ? def[k].map(({ name, ...x }) => x) : def[k]])) });

/** Is this file a world, not a scene? */
export const isWorld = (json) => json?.kind === "world";

const NAME = /^[\w-]+$/;
const point = (v) => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(Number.isFinite);
const point3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

/** What's wrong with a world file: [{ path, message }] (empty: nothing). */
export function validateWorld(def) {
  const out = [], err = (path, message) => out.push({ path, message });
  if (!def || typeof def !== "object") return [{ path: "", message: "not a world" }];
  if (def.format !== 1) err("format", "must be 1");
  if (def.kind !== "world") err("kind", `must be "world"`);
  if (typeof def.base !== "string" || !def.base.endsWith(".json")) err("base", "the scene it starts from: a .json file");
  const names = new Set();
  const named = (x, where) => {
    if (typeof x?.name !== "string" || !NAME.test(x.name)) return err(`${where}.name`, "letters, numbers, _ and - (it goes in front of the scene's names)");
    if (names.has(x.name)) err(`${where}.name`, `${x.name} is there twice`);
    names.add(x.name);
  };
  (def.scenes || []).forEach((s, i) => {
    const where = `scenes[${i}]`;
    named(s, where);
    if (typeof s?.file !== "string" || !s.file.endsWith(".json")) err(`${where}.file`, "a scene: a .json file");
    if (!point(s?.at)) err(`${where}.at`, "[x, z] or [x, z, y], in metres");
    if (s?.turn != null && !Number.isFinite(s.turn)) err(`${where}.turn`, "degrees");
  });
  (def.links || []).forEach((l, i) => {
    for (const end of ["a", "b"]) if (typeof l?.[end] !== "string" || !l[end]) err(`links[${i}].${end}`, "a spot or a point of the paths");
  });
  (def.slots || []).forEach((s, i) => {
    const where = `slots[${i}]`;
    named(s, where);
    if (!point(s?.at)) err(`${where}.at`, "[x, z] or [x, z, y], in metres");
    for (const end of ["from", "dock"]) if (typeof s?.[end] !== "string" || !s[end]) err(`${where}.${end}`, "a point of the paths");
    if (s?.camera && !(def.cameraSpots || []).some((c) => c.name === s.camera)) err(`${where}.camera`, `there's no camera view called ${s.camera}`);
  });
  const views = new Set();
  (def.cameraSpots || []).forEach((c, i) => {
    const where = `cameraSpots[${i}]`;
    if (typeof c?.name !== "string" || !NAME.test(c.name)) err(`${where}.name`, "letters, numbers, _ and -");
    else if (views.has(c.name)) err(`${where}.name`, `${c.name} is there twice`);
    views.add(c?.name);
    if (!point3(c?.look)) err(`${where}.look`, "[x, y, z], in metres");
    if (c?.at != null && !point3(c.at)) err(`${where}.at`, "[x, y, z], in metres");
    if (c?.projection != null && !["iso", "perspective"].includes(c.projection)) err(`${where}.projection`, `"iso" or "perspective"`);
    if (c?.projection === "perspective" && c.at == null) err(`${where}.at`, "a perspective view needs where it stands");
    if (c?.projection === "iso" && c.at != null) err(`${where}.at`, "an iso view has no place of its own: take this out");
    if (c?.zoom != null && !(c.zoom > 0)) err(`${where}.zoom`, "more than 0");
    if (c?.tilt != null && !(c.tilt >= 0 && c.tilt <= 90)) err(`${where}.tilt`, "0 (a plan) to 90 degrees (from the side)");
    if (c?.fov != null && !(c.fov > 0 && c.fov < 180)) err(`${where}.fov`, "the lens, in degrees");
  });
  if (def.story != null) for (const p of validateScript(def.story)) err(`story${p.path ? `.${p.path}` : ""}`, p.message);
  // a plugin's things (🛣 roads…): a name each, then the plugin's own checks of its fields
  for (const { plugin, fields, field } of worldPlugins()) {
    if (!fields.some((k) => def[k] !== undefined)) continue;
    if (def[field] !== undefined && !Array.isArray(def[field])) { err(field, `a list of ${field}`); continue; }
    (def[field] || []).forEach((x, k) => { if (typeof x?.name !== "string" || !NAME.test(x.name)) err(`${field}[${k}].name`, "letters, numbers, _ and -"); });
    for (const p of validateScene(betweenScene(plugin, fields, def), {})) if (!p.warn && fields.some((k) => p.path === k || p.path.startsWith(`${k}[`) || p.path.startsWith(`${k}.`))) err(p.path, p.message);
  }
  return out;
}

/**
 * Play a world's story (its "story": boxes and arrows; its ▶ boxes play scripts) → { done, stop } (runScript's).
 * scripts(file) → the script's JSON, or a function (a script written as code: (world) → how it ended).
 * onStep: the story's own boxes; onInner: the boxes of the scripts it plays ({ ...step, script: file }).
 * random: () → 0…1, for 🎲 by chance (seededRandom(seed): the same every time it's played, a video).
 */
export function playStory(world, def, { scripts, onStep, onInner, random } = {}) {
  return runScript(world, def?.story || { nodes: [], links: [] }, { scripts, onStep, onInner, random });
}

/** Every scene file a world needs. */
export const worldFiles = (def) => [...new Set([def.base, ...(def.scenes || []).map((s) => s.file)])];

/**
 * Put a world file's scenes and links into a world made from its base. files: { file: the scene's JSON }. { only: [names] }:
 * just those scenes (an app that loads the rest when it needs them: call it again for those). A link is made once both
 * its ends are here. → the links that didn't work: [{ link, message }]
 */
export function applyWorld(world, def, files, { only = null } = {}) {
  const fresh = new Set();
  // a plugin's things between the scenes (🛣 roads…): a scene of their own each, their loose ends joined to what's near
  // them (once the scenes are in)
  const between = only ? [] : worldPlugins().filter(({ plugin, field }) => (def[field] || []).length && !world.names().scenes.includes(plugin.id));
  for (const s of def.scenes || []) {
    if (only && !only.includes(s.name)) continue;
    if (world.names().scenes.includes(s.name)) continue;
    world.load(s.name, files[s.file], { at: s.at, turn: s.turn || 0 });
    fresh.add(s.name);
  }
  const sceneOf = (end) => (end.includes(":") ? end.slice(0, end.indexOf(":")) : null);
  const here = (end) => { const s = sceneOf(end); return !s || world.names().scenes.includes(s); };
  world.camera?.setSpots(def.cameraSpots);
  const problems = [];
  for (const link of def.links || []) {
    if (!here(link.a) || !here(link.b)) continue;
    if (only && !fresh.has(sceneOf(link.a)) && !fresh.has(sceneOf(link.b))) continue;   // (made already)
    try { world.link(link.a, link.b, { road: link.road || false }); } catch (e) { problems.push({ link, message: e.message }); }
  }
  const PEOPLE = ["walk", "run", "cycle"];
  for (const { plugin, fields } of between) {
    const json = betweenScene(plugin, fields, def), id = plugin.id;
    world.load(id, json, { at: [0, 0] });
    const nodes = world.paths().nodes, names = Object.keys(nodes);
    // each loose end ("roads:road0_3"…) joined to a walking point near it, if people (or bikes) can go there: a car's
    // lane goes on along the roads only
    for (const { n, use } of resolveScene(json).ends) {
      if (!use.some((u) => PEOPLE.includes(u))) continue;
      const end = `${id}:${n}`, [x, z, y = 0] = nodes[end] || [];
      if (x === undefined) continue;
      let best = null, bd = 1.2;
      for (const m of names) {
        if (m.startsWith(`${id}:`)) continue;
        const q = nodes[m], d = Math.hypot(q[0] - x, q[1] - z, (q[2] ?? 0) - y);
        if (d < bd) { bd = d; best = m; }
      }
      if (best) try { world.link(end, best); } catch (e) { problems.push({ link: { a: end, b: best }, message: e.message }); }
    }
  }
  return problems;
}
