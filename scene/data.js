// A scene file as data (the format: engine/docs/scene-format.md): what's where, without building anything. Rooms,
// spots and places (gathered from the scene and from every layout item, moved and turned with it), the walking
// network and a way to walk it, and a check that a file makes sense. No three.js here: an app can read a scene
// before the 3D has loaded, and the dev server checks the files with it.

export const FORMAT = 1;

/** Where a point of a layout item ends up in the scene: [x, z] in its own numbers → the scene's, as its group is placed. */
export function placer(item) {
  const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t);
  return { turn: t, lift: item.y || 0, at: (x, z) => [item.x + x * c + z * s, item.z - x * s + z * c] };
}
const NONE = { turn: 0, lift: 0, at: (x, z) => [x, z] };

// a place's point, in a frame: [x, z] | [x, y, z] | { at, ...extra } → { x, y, z, ...extra }
function point(v, P) {
  const o = Array.isArray(v) ? { at: v } : v || {};
  const at = o.at || [0, 0];
  const [x, z] = P.at(at[0], at[at.length - 1]);
  const { at: _, ...extra } = o;
  return { ...extra, x, y: (at.length === 3 ? at[1] : 0) + P.lift, z };
}
// a place: [x, z] | [x, y, z] | { at?, turn?, points?: [point…], ...extra } → { x, y, z, turn, points, ...extra }
function place(v, P) {
  const o = Array.isArray(v) ? { at: v } : v || {};
  const { points, turn = 0, ...rest } = o;
  return { ...point(rest, P), turn: turn + P.turn, points: (points || []).map((p) => point(p, P)) };
}
// a spot: { x, z, rot } (the scene's own, as paths.js had them) or { at: [x, z], face } (on a thing), + pose, node, act…
function spot(v, P) {
  const { at, face, x, z, rot, pose = "stand", ...extra } = v;
  if (at) { const [sx, sz] = P.at(at[0], at[1]); return { ...extra, x: sx, z: sz, rot: (face || 0) + P.turn, pose }; }
  return { ...extra, x, z, rot: rot || 0, pose };
}
function addPlace(places, name, p) {
  const old = places[name];
  if (old) old.points.push(...p.points);   // the same name on several things: their points add up (candles everywhere)
  else places[name] = p;
}

/**
 * Everything a scene says is where, in the scene's numbers:
 * { rooms: { id: { id, label, x, z, w, d, floor, tiles, material } }, spots: { name: { x, z, rot, pose, node, … } },
 *   nodes: { name: [x, z] }, edges: [[a, b]], places: { name: { x, y, z, turn, points: [{ x, y, z, … }], … } },
 *   center: { x, z }, size: { w, d } }
 */
export function resolveScene(json) {
  const rooms = {};
  for (const [id, r] of Object.entries(json.rooms || {})) {
    const [x, z, w, d] = r.rect;
    rooms[id] = { id, label: r.label || id, x, z, w, d, floor: r.floor, tiles: !!r.tiles, material: r.material };
  }
  const spots = {}, nodes = { ...json.paths?.nodes }, places = {};
  for (const [k, v] of Object.entries(json.paths?.spots || {})) spots[k] = spot(v, NONE);
  for (const [k, v] of Object.entries(json.places || {})) addPlace(places, k, place(v, NONE));
  for (const item of json.layout || []) {
    const P = placer(item);
    for (const [k, v] of Object.entries(item.spots || {})) spots[k] = spot(v, P);
    for (const [k, v] of Object.entries(item.nodes || {})) nodes[k] = P.at(...v);
    for (const [k, v] of Object.entries(item.places || {})) addPlace(places, k, place(v, P));
  }
  const [cx, cz] = json.view?.center || [0, 0], [w, d] = json.view?.size || [0, 0];
  return { rooms, spots, nodes, edges: json.paths?.edges || [], places, center: { x: cx, z: cz }, size: { w, d } };
}

/** Which room a point is in (rooms from resolveScene), or null. */
export const roomAt = (rooms, x, z) => Object.values(rooms).find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)?.id ?? null;

/** The walking network (nodes, edges from resolveScene) → { route(from, to): [node names], nearest(x, z): node name } */
export function walkGraph(nodes, edges) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const next = {};
  for (const [a, b] of edges) { (next[a] ??= []).push(b); (next[b] ??= []).push(a); }
  function route(from, to) { // Dijkstra on the little graph
    const d = { [from]: 0 }, prev = {}, open = new Set([from]);
    while (open.size) {
      let u = null;
      for (const n of open) if (u === null || d[n] < d[u]) u = n;
      open.delete(u);
      if (u === to) break;
      for (const v of next[u] || []) {
        const nd = d[u] + dist(nodes[u], nodes[v]);
        if (nd < (d[v] ?? Infinity)) { d[v] = nd; prev[v] = u; open.add(v); }
      }
    }
    const path = [to];
    while (path[0] !== from && prev[path[0]]) path.unshift(prev[path[0]]);
    return path[0] === from ? path : [from, to];
  }
  const nearest = (x, z) => Object.keys(nodes).reduce((best, n) => (dist(nodes[n], [x, z]) < dist(nodes[best], [x, z]) ? n : best));
  return { route, nearest };
}

/** An older scene file brought up to this format (format 1 is the first: nothing to do yet). */
export function upgradeScene(json) {
  return json.format ? json : { format: FORMAT, ...json };
}

// ── Checking a file ─────────────────────────────────────────────────────────
const KNOWN = new Set(["format", "id", "emoji", "label", "about", "view", "ground", "rooms", "slabs", "walls", "wallStyle", "layout",
  "groups", "parts", "meshes", "assets", "materials", "locals", "steps", "steps2", "solo", "props", "paths", "places", "motions", "timeline",
  "build", "routine"]);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isPt = (v, n = [2]) => Array.isArray(v) && n.includes(v.length) && v.every(isNum);

/**
 * Problems with a scene: [{ path, message, warn? }] (warn = it still works). assetIds: the ids the library has (to
 * check the layout's), characterIds: the characters there are (a local's look "@grandma"), if you have them.
 */
export function validateScene(json, { assetIds = null, characterIds = null } = {}) {
  const out = [];
  const err = (path, message) => out.push({ path, message });
  const warn = (path, message) => out.push({ path, message, warn: true });
  if (!json || typeof json !== "object" || Array.isArray(json)) return [{ path: "", message: "a scene is a { … } object" }];
  if (json.format !== FORMAT) err("format", `should be ${FORMAT}`);
  if (typeof json.id !== "string" || !json.id) err("id", "missing");
  for (const k of Object.keys(json)) if (!KNOWN.has(k)) warn(k, "not a scene setting (left over?)");
  for (const [id, r] of Object.entries(json.rooms || {})) {
    if (!isPt(r.rect, [4]) || r.rect[2] <= 0 || r.rect[3] <= 0) err(`rooms.${id}.rect`, "should be [x, z, width, depth]");
  }
  (json.slabs || []).forEach((s, i) => { if (!isPt(s.rect, [4])) err(`slabs[${i}].rect`, "should be [x, z, width, depth]"); });
  (json.walls || []).forEach((w, i) => {
    if (!isPt(w.a) || !isPt(w.b)) return err(`walls[${i}]`, "a and b should be [x, z]");
    if (w.kind !== "ext" && w.kind !== "int") err(`walls[${i}].kind`, "ext or int");
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    (w.openings || []).forEach((o, j) => {
      const p = `walls[${i}].openings[${j}]`;
      if (!isNum(o.from) || !isNum(o.to) || o.to <= o.from) err(p, "to should be after from");
      else if (o.from < -0.01 || o.to > len + 0.01) err(p, `goes past the wall's ends (it's ${len.toFixed(2)} m long)`);
      if (o.type !== "door" && o.type !== "window") err(`${p}.type`, "door or window");
    });
  });
  const data = (() => { try { return resolveScene(json); } catch (e) { err("", `can't read it: ${e.message}`); return null; } })();
  (json.layout || []).forEach((it, i) => {
    const p = `layout[${i}]`;
    if (typeof it.asset !== "string") err(`${p}.asset`, "missing");
    else if (assetIds && !assetIds.has(it.asset) && !json.assets?.[it.asset]) err(`${p}.asset`, `no asset called ${it.asset}`);
    if (!isNum(it.x ?? 0) || !isNum(it.z ?? 0)) err(p, "x and z should be numbers");
  });
  // its own parts, in groups (a group in a group: never in itself, however far up)
  const groups = json.groups || {};
  (json.parts || []).forEach((p, i) => { if (p.in && !groups[p.in]) err(`parts[${i}].in`, `no group called ${p.in}`); });
  for (const [g, d] of Object.entries(groups)) {
    if (d.in && !groups[d.in]) { err(`groups.${g}.in`, `no group called ${d.in}`); continue; }
    for (let n = d.in, k = 0; n; n = groups[n]?.in, k++) if (n === g || k > 50) { err(`groups.${g}.in`, "it ends up in itself"); break; }
  }
  // what moves on its own: by name (a part, a group, a local, what a local holds, a placed thing)
  const held = (json.locals || []).flatMap((l) => [...Object.keys(l.groups || {}), ...(l.parts || []).map((p) => p.name)]);
  const known = new Set([...Object.keys(groups), ...(json.parts || []).map((p) => p.name), ...(json.locals || []).map((l) => l.name), ...held, ...(json.layout || []).map((it) => it.name)].filter(Boolean));
  (json.motions || []).forEach((m, i) => { for (const n of [].concat(m.what ?? [])) if (!known.has(n)) warn(`motions[${i}].what`, `nothing called ${n}`); });
  // routes: { go: [x, z] } or { stay: seconds, at: [x, z] }
  const checkSteps = (list, path) => (Array.isArray(list) ? list : []).forEach((st, j) => {
    if (st.go !== undefined ? !isPt(st.go) : !isNum(st.stay) || !isPt(st.at)) err(`${path}[${j}]`, "a step is { go: [x, z] } or { stay: seconds, at: [x, z] }");
  });
  for (const k of ["steps", "steps2", "solo"]) checkSteps(json[k], k);
  (json.locals || []).forEach((l, i) => {
    checkSteps(l.steps, `locals[${i}].steps`);
    if (typeof l.look === "string" && (!l.look.startsWith("@") || (characterIds && !characterIds.has(l.look.slice(1))))) err(`locals[${i}].look`, `no character called ${l.look.replace(/^@/, "")} (a look is "@name", a number or { animal, … })`);
  });
  timelineProblems(json.timeline, err);
  const names = (json.layout || []).map((it) => it.name).filter(Boolean);
  names.forEach((n, i) => { if (names.indexOf(n) !== i) warn(`layout`, `two things called ${n}`); });
  if (data) {
    for (const [a, b] of data.edges) for (const n of [a, b]) if (!data.nodes[n]) err("paths.edges", `no node called ${n}`);
    for (const [k, s] of Object.entries(data.spots)) {
      if (!isNum(s.x) || !isNum(s.z)) err(`spots.${k}`, "no position");
      if (s.node && !data.nodes[s.node]) err(`spots.${k}.node`, `no node called ${s.node}`);
    }
  }
  return out;
}

// a timeline's tracks and keys (engine/scene/timeline.js plays them; its TIMELINE_PROPS: the same names)
const TL_PROPS = ["x", "y", "z", "turnX", "turnY", "turnZ", "scale", "show"];
/** Problems with a timeline (validateScene's). */
function timelineProblems(tl, err) {
  if (tl === null || tl === undefined) return;
  if (typeof tl !== "object" || Array.isArray(tl)) return err("timeline", "should be { length, loop, tracks: […] } (or null)");
  if (!(tl.length > 0)) err("timeline.length", "should be a number of seconds");
  (tl.tracks || []).forEach((tr, i) => {
    const p = `timeline.tracks[${i}]`;
    if (typeof tr.target !== "string") return err(`${p}.target`, "missing");
    const person = /^(cast|local):/.test(tr.target);
    if (person) (tr.clips || []).forEach((k, j) => { if (typeof k.at !== "number" || (k.go === undefined && k.act === undefined)) err(`${p}.clips[${j}]`, "a clip is { at, go } or { at, act, for }"); });
    else if (tr.target !== "camera" && !TL_PROPS.includes(tr.prop)) err(`${p}.prop`, `one of ${TL_PROPS.join(", ")}`);
    if (!person) (tr.keys || []).forEach((k, j) => { if (!Array.isArray(k) || typeof k[0] !== "number") err(`${p}.keys[${j}]`, "a key is [seconds, value]"); });
  });
}
