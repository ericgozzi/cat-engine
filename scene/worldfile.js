// A world file: which scenes are in a world, where, and how their paths are joined. Plain data, like a scene, so it can
// be edited in a workshop (🌍 World) and read by an app:
//
//   { "format": 1, "kind": "world", "id": "home", "emoji": "🌍", "label": "Our world", "base": "scenes/house.json",
//     "scenes": [{ "name": "stops", "file": "scenes/stops.json", "at": [16.8, 6.5, -2.6], "turn": 0 }],
//     "links":  [{ "a": "stairsBottom", "b": "stops:roadEnd", "road": false }],
//     "slots":  [{ "name": "island0", "at": [28, 3.2, -2.6], "from": "stops:east", "dock": "stops:dockA" }] }
//
// base: the scene the world starts from (its names stay as they are, and its metres are the world's).
// scenes: what's loaded into it (world.load), at [x, z] or [x, z, y], turned in degrees.
// links: world.link's: a and b are spots or points of the paths, road: lay one (true, or a colour).
// slots: places kept free for a scene that comes and goes (an island, while someone's on it): from → dock is its road.

/** Is this file a world, not a scene? */
export const isWorld = (json) => json?.kind === "world";

const NAME = /^[\w-]+$/;
const point = (v) => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(Number.isFinite);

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
  });
  return out;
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
  for (const s of def.scenes || []) {
    if (only && !only.includes(s.name)) continue;
    if (world.names().scenes.includes(s.name)) continue;
    world.load(s.name, files[s.file], { at: s.at, turn: s.turn || 0 });
    fresh.add(s.name);
  }
  const sceneOf = (end) => (end.includes(":") ? end.slice(0, end.indexOf(":")) : null);
  const here = (end) => { const s = sceneOf(end); return !s || world.names().scenes.includes(s); };
  const problems = [];
  for (const link of def.links || []) {
    if (!here(link.a) || !here(link.b)) continue;
    if (only && !fresh.has(sceneOf(link.a)) && !fresh.has(sceneOf(link.b))) continue;   // (made already)
    try { world.link(link.a, link.b, { road: link.road || false }); } catch (e) { problems.push({ link, message: e.message }); }
  }
  return problems;
}
