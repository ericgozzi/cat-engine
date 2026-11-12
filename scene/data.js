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
// the scene's numbers → a layout item's own (placer's reverse)
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
function unplace(item, x, z) {
  const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t), dx = x - item.x, dz = z - item.z;
  return [r3(dx * c - dz * s), r3(dx * s + dz * c)];
}
const xz = (from, to, x, z) => { const [wx, wz] = from ? placer(from).at(x, z) : [x, z]; return to ? unplace(to, wx, wz) : [r3(wx), r3(wz)]; };
const turnOf = (it) => it?.turn || 0;
// a place's point ([x, z] | [x, y, z] | { at, … }) from one frame to another
function reframePoint(v, from, to) {
  const o = Array.isArray(v) ? { at: v } : v || {}, at = o.at || [0, 0];
  const [x, z] = xz(from, to, at[0], at[at.length - 1]), y = r3((at.length === 3 ? at[1] : 0) + (from?.y || 0) - (to?.y || 0));
  const next = !y ? [x, z] : [x, y, z];
  return Array.isArray(v) ? next : { ...o, at: next };
}
const REFRAME = {
  // (a spot's y is the scene's, on a thing too: see spot())
  spots: (v, from, to) => {
    const sp = { ...v, at: xz(from, to, ...(v.at || [0, 0])) };
    if (v.face !== undefined && v.face !== null) sp.face = r3(v.face + turnOf(from) - turnOf(to));
    return sp;
  },
  nodes: (v, from, to) => xz(from, to, v[0], v[1]),
  places: (v, from, to) => {
    // (a plain [x, z] keeps its plain form unless it would turn: then { at, turn }, so it faces the way it did)
    const turn = r3(turnOf(from) - turnOf(to));
    if (Array.isArray(v)) return turn ? { at: reframePoint(v, from, to), turn } : reframePoint(v, from, to);
    const out = { ...v };
    if (v.at || !v.points) out.at = reframePoint(v.at || [0, 0], from, to);
    if (v.points) out.points = v.points.map((p) => reframePoint(p, from, to));
    const t = r3((v.turn || 0) + turnOf(from) - turnOf(to));
    if (t) out.turn = t; else delete out.turn;
    return Object.keys(out).length === 1 && out.at ? out.at : out;   // (just where: plain again)
  },
};
/**
 * A spot, a walking point or a place (key: "spots" | "nodes" | "places", v: its value) moved from one frame to another
 * (from, to: a layout item, or null: the scene's own), staying where it is in the scene: a layout item's own carry
 * them in its numbers, so they move and turn with it (the editor's Ctrl P / Alt P).
 */
export const reframe = (key, v, from, to) => REFRAME[key](v, from || null, to || null);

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
// a spot: { at: [x, z], face, y, pose, act, node… } (the scene's own, or on a thing: in its numbers) → { x, z, y, rot,
// face (null: none given, they keep the way they came), pose, … }
function spot(v, P) {
  const { at = [0, 0], face = null, y = 0, pose = "stand", ...extra } = v;
  const [x, z] = P.at(at[0], at[1]);
  return { ...extra, x, z, y, rot: (face || 0) + P.turn, face: face === null ? null : face + P.turn, pose };
}
function addPlace(places, name, p) {
  const old = places[name];
  if (old) old.points.push(...p.points);   // the same name on several things: their points add up (candles everywhere)
  else places[name] = p;
}

// ── Roads ─────────────────────────────────────────────────────────────────────
// roads: [{ kind, points: [[x, z] or [x, z, y]], width, widths: [one a point], level }]: a line of points, its corners
// rounded, as wide as it says at each point (from a walkway to a small road: wider bit by bit). Its middle is a walking
// line (resolveScene: points "road0_3"…), and each end joins the nearest walking point within 0.8 m.
export const ROAD_KINDS = {
  walkway: { emoji: "🚶", label: "Walkway", width: 1, color: "#D9D4CC" },
  path: { emoji: "🌿", label: "Path", width: 1.3, color: "#C8B48C" },
  road: { emoji: "🛣", label: "Small road", width: 3.2, color: "#5A5E66" },
  street: { emoji: "🏙", label: "Street", width: 5, color: "#4F535A" },
};
export const roadKind = (r) => ROAD_KINDS[r?.kind] || ROAD_KINDS.walkway;
/** A road's line, its corners rounded: [{ x, z, y (or undefined: on the ground), w (its width there) }]. */
export function roadLine(r) {
  const base = roadKind(r).width;
  let pts = (r.points || []).map((p, k) => ({ x: p[0], z: p[1], y: p[2], w: r.widths?.[k] ?? r.width ?? base }));
  if (pts.length < 2) return pts;
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y == null || b.y == null ? undefined : a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t });
  for (let it = 0; it < 2; it++) {   // (Chaikin, twice: a corner gets round, the ends stay where they are)
    const out = [pts[0]];
    for (let k = 0; k < pts.length - 1; k++) {
      if (k > 0) out.push(mix(pts[k], pts[k + 1], 0.25));
      if (k < pts.length - 2) out.push(mix(pts[k], pts[k + 1], 0.75));
    }
    out.push(pts.at(-1));
    pts = out;
  }
  return pts;
}

// ── Floors (levels) ──────────────────────────────────────────────────────────
// A scene can have floors, one above the other: levels: [{ id, label, y, h }] (y: where its floor is, h: how high its
// walls are, else wallStyle's). Walls, rooms, slabs, stairs and roofs say which one they're on (level: id); without
// one they're on the ground floor (y 0). A scene without levels has just that one.
export const GROUND_LEVEL = { id: "ground", label: "Ground floor", y: 0 };
/** The scene's floors, lowest first: its own, or just the ground floor. */
export function levelsOf(json) {
  const list = Array.isArray(json?.levels) && json.levels.length ? json.levels : [GROUND_LEVEL];
  return [...list].sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
}
/** A floor by its id; no id (or one that isn't there): the ground floor (the one at y 0, else the lowest). */
export function levelOf(json, id) {
  const list = levelsOf(json);
  return (id != null && list.find((l) => l.id === id)) || list.find((l) => (l.y ?? 0) === 0) || list[0];
}
/** Where a thing on that floor stands: its floor's y (a thing with no level: the ground floor's, 0). */
export const levelY = (json, id) => (id == null ? 0 : levelOf(json, id).y ?? 0);
const floorAbove = (json, y) => levelsOf(json).find((l) => (l.y ?? 0) > y + 0.01) || null;
/** How high a floor's walls go: its own (h), else up to the floor above, else the scene's (wallStyle.extH, 2.6 m). */
export function floorHeight(json, id) {
  const l = levelOf(json, id), y = levelY(json, id);
  if (l.h > 0) return l.h;
  const next = floorAbove(json, y);
  return next ? (next.y ?? 0) - y : json?.wallStyle?.extH ?? 2.6;
}
/** How high a wall is: its own height (h), else up to the floor it says (to), else as high as its floor's walls. */
export function wallHeight(json, w) {
  if (w.h > 0) return w.h;
  const to = w.to != null && levelsOf(json).find((l) => l.id === w.to);
  if (to) return Math.max(0.3, (to.y ?? 0) - levelY(json, w.level));
  return floorHeight(json, w.level);
}
/** How high stairs go: their own rise, else up to the floor they say (to), else to the floor above (or a floor's height). */
export function stairsRise(json, st) {
  if (st.rise > 0) return st.rise;
  const to = st.to != null && levelsOf(json).find((l) => l.id === st.to);
  if (to) return Math.max(0.3, (to.y ?? 0) - levelY(json, st.level));
  return floorHeight(json, st.level);
}
/** How many steps: their own, else about 18 cm each. */
export const stairsSteps = (json, st) => (st.steps > 0 ? Math.round(st.steps) : Math.max(3, Math.round(stairsRise(json, st) / 0.18)));

/**
 * Everything a scene says is where, in the scene's numbers:
 * { rooms: { id: { id, label, x, z, w, d, floor, tiles, material } }, spots: { name: { x, z, y, rot, face, pose, node, … } },
 *   nodes: { name: [x, z] }, edges: [[a, b]], places: { name: { x, y, z, turn, points: [{ x, y, z, … }], … } },
 *   placeNodes: [names], center: { x, z }, size: { w, d } }
 * A place can be a point of the walking network too: linked (an edge names it) or a spot's node, it's in nodes
 * (placeNodes says which).
 */
export function resolveScene(json) {
  const rooms = {};
  for (const [id, r] of Object.entries(json.rooms || {})) {
    const [x, z, w, d] = r.rect;
    rooms[id] = { id, label: r.label || id, x, z, w, d, floor: r.floor, tiles: !!r.tiles, material: r.material, level: r.level ?? null, y: levelY(json, r.level) };
  }
  const spots = {}, nodes = { ...json.paths?.nodes }, places = {};
  for (const [k, v] of Object.entries(json.spots || {})) spots[k] = spot(v, NONE);
  for (const [k, v] of Object.entries(json.places || {})) addPlace(places, k, place(v, NONE));
  for (const item of json.layout || []) {
    const P = placer(item);
    for (const [k, v] of Object.entries(item.spots || {})) spots[k] = spot(v, P);
    for (const [k, v] of Object.entries(item.nodes || {})) nodes[k] = P.at(...v);
    for (const [k, v] of Object.entries(item.places || {})) addPlace(places, k, place(v, P));
  }
  const edges = [...(json.paths?.edges || [])], placeNodes = [];
  // 🛣 roads: their middle is a walking line; each end joins the nearest walking point (or another road's) within 0.8 m
  const own = new Set();
  (json.roads || []).forEach((r, i) => {
    const line = roadLine(r).filter((p, k, a) => k === 0 || k === a.length - 1 || k % 2 === 0);   // (every other one: enough)
    line.forEach((p, k) => { const n = `road${i}_${k}`; nodes[n] = p.y == null ? [p.x, p.z] : [p.x, p.z, p.y]; own.add(n); if (k) edges.push([`road${i}_${k - 1}`, n]); });
  });
  (json.roads || []).forEach((r, i) => {
    const n = (r.points || []).length ? roadLine(r).filter((p, k, a) => k === 0 || k === a.length - 1 || k % 2 === 0).length : 0;
    for (const k of n > 1 ? [0, n - 1] : []) {
      const me = `road${i}_${k}`, [x, z, y = 0] = nodes[me];
      let best = null, bd = 0.8;
      for (const [name, q] of Object.entries(nodes)) {
        if (name.startsWith(`road${i}_`)) continue;
        const d = Math.hypot(q[0] - x, q[1] - z, (q[2] ?? 0) - y);
        if (d < bd) { bd = d; best = name; }
      }
      if (best && !edges.some(([a, b]) => (a === me && b === best) || (a === best && b === me))) edges.push([me, best]);
    }
  });
  for (const n of new Set([...edges.flat(), ...Object.values(spots).map((sp) => sp.node)])) {
    if (typeof n === "string" && !nodes[n] && places[n]) { nodes[n] = [places[n].x, places[n].z]; placeNodes.push(n); }
  }
  const [cx, cz] = json.view?.center || [0, 0], [w, d] = json.view?.size || [0, 0];
  return { rooms, spots, nodes, edges, places, placeNodes, center: { x: cx, z: cz }, size: { w, d } };
}

/**
 * Steps written out (a stay with its own at, face, pose, y: kit.js toData's, a timeline's, the island workshop's) →
 * { list: steps that name their spots, spots: the scene's own spots with theirs in }. A stay that names one of those
 * spots moves it; the same point, way and pose is the same spot; else a new one, called after what they do there
 * ("sip", "sip2"…; with a prefix: "baristaSip"…). One that names a spot that isn't the scene's own (a thing's) keeps it as it is.
 */
export function splitStays(list, spots = {}, prefix = "") {
  const out = { ...spots }, taken = new Set(Object.keys(out));
  const fresh = (act) => { const base = prefix ? prefix + act[0].toUpperCase() + act.slice(1) : act; let k = base, n = 2; while (taken.has(k)) k = `${base}${n++}`; taken.add(k); return k; };
  const steps = (list || []).map((st) => {
    if (st.stay === undefined || !st.at) return st;   // a go, or one that names its spot already
    const { at, face, pose, y, spot: name, ...rest } = st;
    const sp = { at: [at[0], at[1]] };
    if (face !== undefined && face !== null) sp.face = face;
    if (pose && pose !== "stand") sp.pose = pose;
    if (y) sp.y = y;
    let k = name;
    if (name && out[name]) {
      const { at: _a, face: _f, pose: _p, y: _y, ...keep } = out[name];   // (its node, act… stay)
      out[name] = { ...sp, ...keep };
    } else if (!name) {
      k = Object.keys(out).find((n) => JSON.stringify(out[n]) === JSON.stringify(sp)) || fresh(st.act || "stand");
      out[k] ??= sp;
    }
    return { ...rest, spot: k };
  });
  return { list: steps, spots: out };
}

/**
 * Where a route moves someone from one spot to another with nothing of its own between (two stays in a row, at two
 * different points): [{ i, from, to, path }], i = the second stay's index, path: the walking points from the one
 * spot's node to the other's, or null if the network doesn't link them (or one has no node): they can't go there.
 */
export function stayGaps(list, data) {
  const out = [];
  if (!list?.length || list.length < 2) return out;
  const graph = walkGraph(data.nodes, data.edges);
  list.forEach((st, i) => {
    const prev = list[(i - 1 + list.length) % list.length];
    if (st.stay === undefined || prev.stay === undefined || prev === st) return;
    const a = data.spots[prev.spot], b = data.spots[st.spot];
    if (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) <= 0.01) return;
    const linked = data.nodes[a.node] && data.nodes[b.node] ? graph.route(a.node, b.node, { strict: true }) : null;
    out.push({ i, from: prev.spot, to: st.spot, path: linked });
  });
  return out;
}

/**
 * A route, walked along the walking network (data: resolveScene's): between two stays in a row (nothing of their own
 * between them), they go from point to point, from the one spot's node to the next one's, as in the house; the stay
 * then takes them onto the spot. The steps put in are { go, via: true }. Two spots the network doesn't link: they
 * can't go there (that stay is left out; validateScene says so). A go of their own (a climb, a swim, a run): as it is.
 */
export function walkRoute(list, data) {
  const gaps = stayGaps(list, data);
  if (!gaps.length) return list;
  const at = new Map(gaps.map((g) => [g.i, g])), out = [];
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01;
  list.forEach((st, i) => {
    const g = at.get(i);
    if (g && !g.path) return;
    if (g) {
      const a = data.spots[g.from];
      let pos = [a.x, a.z];
      for (const p of g.path.map((n) => data.nodes[n])) if (far(p, pos)) { out.push({ go: [p[0], p[1]], via: true }); pos = p; }
    }
    out.push(st);
  });
  return out.length ? out : list;
}

/** Which room a point is in (rooms from resolveScene), or null. */
export const roomAt = (rooms, x, z) => Object.values(rooms).find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)?.id ?? null;

/**
 * The walking network (nodes, edges from resolveScene) → { route(from, to): [node names] (from, to if they aren't
 * linked: route(…, { strict: true }) gives null then), nearest(x, z): node name }
 */
export function walkGraph(nodes, edges) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const next = {};
  for (const [a, b] of edges) { (next[a] ??= []).push(b); (next[b] ??= []).push(a); }
  function route(from, to, { strict = false } = {}) { // Dijkstra on the little graph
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
    return path[0] === from ? path : strict ? null : [from, to];
  }
  const nearest = (x, z) => Object.keys(nodes).reduce((best, n) => (dist(nodes[n], [x, z]) < dist(nodes[best], [x, z]) ? n : best));
  return { route, nearest };
}

/** An older scene file brought up to this format (format 1 is the first: nothing to do yet). */
export function upgradeScene(json) {
  return json.format ? json : { format: FORMAT, ...json };
}

// ── Checking a file ─────────────────────────────────────────────────────────
const KNOWN = new Set(["format", "id", "emoji", "label", "about", "view", "ground", "levels", "roads", "rooms", "slabs", "walls", "wallStyle", "roofs", "stairs", "camera", "cameras", "lighting", "lights", "layout",
  "groups", "parts", "meshes", "assets", "materials", "locals", "steps", "steps2", "solo", "props", "paths", "spots", "places", "motions", "timeline",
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
  // the floors: each with its own id and a height; what's on one names it
  const levelIds = new Set();
  if (json.levels !== undefined) {
    if (!Array.isArray(json.levels)) err("levels", "should be a list of floors: [{ id, label, y }]");
    else json.levels.forEach((l, i) => {
      if (typeof l?.id !== "string" || !l.id) err(`levels[${i}].id`, "missing");
      else if (levelIds.has(l.id)) err(`levels[${i}].id`, `"${l.id}" twice`);
      else levelIds.add(l.id);
      if (l?.y !== undefined && !isNum(l.y)) err(`levels[${i}].y`, "should be a number: where its floor is (m)");
      if (l?.h !== undefined && !(isNum(l.h) && l.h > 0)) err(`levels[${i}].h`, "should be a number above 0: how high its walls are");
    });
  }
  const onLevel = (path, x) => { if (x?.level != null && !levelIds.has(x.level)) err(`${path}.level`, `no floor called "${x.level}" (levels)`); };
  for (const [id, r] of Object.entries(json.rooms || {})) onLevel(`rooms.${id}`, r);
  // a wall or stairs up to a floor: one that's there
  for (const [k, list] of [["walls", json.walls], ["stairs", json.stairs]]) (list || []).forEach((x, i) => {
    if (x?.to != null && !levelIds.has(x.to)) err(`${k}[${i}].to`, `no floor called "${x.to}" (levels)`);
  });
  (json.walls || []).forEach((w, i) => { if (w?.h !== undefined && !(isNum(w.h) && w.h > 0)) err(`walls[${i}].h`, "should be a number above 0: how high it is (m)"); });
  // 🛣 roads: two points at least, a kind there is, a width for each point if any
  if (json.roads !== undefined && !Array.isArray(json.roads)) err("roads", "should be a list of roads");
  else (json.roads || []).forEach((r, i) => {
    if (!Array.isArray(r?.points) || r.points.length < 2 || !r.points.every((p) => isPt(p, [2, 3]))) err(`roads[${i}].points`, "should be two points or more: [x, z] or [x, z, y]");
    if (r?.kind !== undefined && !ROAD_KINDS[r.kind]) err(`roads[${i}].kind`, Object.keys(ROAD_KINDS).join(", "));
    if (r?.width !== undefined && !(isNum(r.width) && r.width > 0)) err(`roads[${i}].width`, "should be a number above 0 (m)");
    if (r?.widths !== undefined && (!Array.isArray(r.widths) || r.widths.length !== (r.points || []).length || !r.widths.every((w) => isNum(w) && w > 0))) err(`roads[${i}].widths`, "one width (m) for each point");
    onLevel(`roads[${i}]`, r);
  });
  for (const [k, list] of [["slabs", json.slabs], ["walls", json.walls], ["roofs", json.roofs], ["stairs", json.stairs]]) (list || []).forEach((x, i) => onLevel(`${k}[${i}]`, x));
  for (const [id, r] of Object.entries(json.rooms || {})) {
    if (!isPt(r.rect, [4]) || r.rect[2] <= 0 || r.rect[3] <= 0) err(`rooms.${id}.rect`, "should be [x, z, width, depth]");
  }
  (json.slabs || []).forEach((s, i) => { if (!isPt(s.rect, [4])) err(`slabs[${i}].rect`, "should be [x, z, width, depth]"); });
  const is3 = (v) => isPt(v, [3]);
  const camProblems = (c, p) => {
    if (!is3(c.at) || !is3(c.look)) err(p, "at and look should be [x, y, z]");
    if (c.fov !== undefined && !(isNum(c.fov) && c.fov > 1 && c.fov < 170)) err(`${p}.fov`, "degrees, between 1 and 170");
  };
  if (json.camera) camProblems(json.camera, "camera");
  const camNames = new Set();
  (json.cameras || []).forEach((c, i) => {
    camProblems(c, `cameras[${i}]`);
    if (typeof c.name !== "string" || !c.name) err(`cameras[${i}].name`, "missing (its track and the cuts find it by it)");
    else if (camNames.has(c.name)) err(`cameras[${i}].name`, `${c.name} twice`);
    camNames.add(c.name);
  });
  if (json.camera && json.cameras) warn("camera", "an older file's camera, besides cameras: left out");
  for (const k of ["at", "look"]) if (json.lighting?.sun?.[k] !== undefined && !is3(json.lighting.sun[k])) err(`lighting.sun.${k}`, "should be [x, y, z]");
  (json.lights || []).forEach((l, i) => {
    if (!is3(l.at)) err(`lights[${i}].at`, "should be [x, y, z]");
    if (l.type !== undefined && l.type !== "point" && l.type !== "spot") err(`lights[${i}].type`, "point or spot");
    if (l.look !== undefined && !is3(l.look)) err(`lights[${i}].look`, "should be [x, y, z]");
  });
  (json.roofs || []).forEach((r, i) => {
    if (!isPt(r.rect, [4]) || r.rect[2] <= 0 || r.rect[3] <= 0) err(`roofs[${i}].rect`, "should be [x, z, width, depth]");
    if (r.style !== undefined && !["gable", "hip", "flat"].includes(r.style)) err(`roofs[${i}].style`, "gable, hip or flat");
  });
  (json.stairs || []).forEach((st, i) => {
    if (!isPt(st.at)) err(`stairs[${i}].at`, "should be [x, z]: the foot of the stairs");
    for (const k of ["width", "length", "rise", "steps"]) if (st[k] !== undefined && !(isNum(st[k]) && st[k] > 0)) err(`stairs[${i}].${k}`, "should be a number above 0");
  });
  (json.walls || []).forEach((w, i) => {
    if (!isPt(w.a) || !isPt(w.b)) return err(`walls[${i}]`, "a and b should be [x, z]");
    if (w.kind !== "ext" && w.kind !== "int") err(`walls[${i}].kind`, "ext or int");
    if (w.show !== undefined && !["auto", "full", "cutaway", "cut"].includes(w.show)) err(`walls[${i}].show`, "auto, full, cutaway or cut");
    if (w.cutH !== undefined && !(isNum(w.cutH) && w.cutH >= 0)) err(`walls[${i}].cutH`, "should be a number: where it's cut (m)");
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
  // routes: { go: [x, z] } or { stay: seconds, spot: "<a spot's name>" }
  const checkSteps = (list, path) => (Array.isArray(list) ? list : []).forEach((st, j) => {
    if (st.go !== undefined ? !isPt(st.go) : !isNum(st.stay) || typeof st.spot !== "string") return err(`${path}[${j}]`, "a step is { go: [x, z] } or { stay: seconds, spot: \"<a spot>\" }");
    if (st.stay !== undefined && data && !data.spots[st.spot]) err(`${path}[${j}].spot`, `no spot called ${st.spot}`);
  });
  // (from one spot to the next: along the walking network, or a go of their own)
  const checkWays = (list, path) => data && Array.isArray(list) && stayGaps(list, data).forEach((g) => {
    if (!g.path) err(`${path}[${g.i}]`, `no way from ${g.from} to ${g.to}: link their walking points (or put a go step between)`);
  });
  for (const k of ["steps", "steps2", "solo"]) checkWays(json[k], k);
  (json.locals || []).forEach((l, i) => checkWays(l.steps, `locals[${i}].steps`));
  for (const k of ["steps", "steps2", "solo"]) checkSteps(json[k], k);
  (json.locals || []).forEach((l, i) => {
    checkSteps(l.steps, `locals[${i}].steps`);
    if (typeof l.look === "string" && (!l.look.startsWith("@") || (characterIds && !characterIds.has(l.look.slice(1))))) err(`locals[${i}].look`, `no character called ${l.look.replace(/^@/, "")} (a look is "@name", a number or { animal, … })`);
  });
  timelineProblems(json.timeline, err, new Set([...(json.cameras || []).map((c) => c.name), ...(json.camera ? ["camera"] : [])]));
  const names = (json.layout || []).map((it) => it.name).filter(Boolean);
  names.forEach((n, i) => { if (names.indexOf(n) !== i) warn(`layout`, `two things called ${n}`); });
  if (data) {
    for (const [a, b] of data.edges) for (const n of [a, b]) if (!data.nodes[n]) err("paths.edges", `no node called ${n}`);
    for (const [k, s] of Object.entries(data.spots)) {
      if (!isNum(s.x) || !isNum(s.z)) err(`spots.${k}`, "no position");
      if (s.node && !data.nodes[s.node]) err(`spots.${k}.node`, `no node called ${s.node}`);
    }
    for (const n of Object.keys(json.paths?.nodes || {})) if (data.places[n]) warn(`paths.nodes.${n}`, `a place is called ${n} too (the walking point wins)`);
    if (json.paths?.spots) err("paths.spots", "spots are the scene's own `spots` now ({ at: [x, z], face, … })");
  }
  return out;
}

// a timeline's tracks and keys (engine/scene/timeline.js plays them; its TIMELINE_PROPS: the same names)
const TL_PROPS = ["x", "y", "z", "turnX", "turnY", "turnZ", "scale", "show", "power"];
/** Problems with a timeline (validateScene's). */
function timelineProblems(tl, err, cameras = new Set()) {
  if (tl === null || tl === undefined) return;
  if (typeof tl !== "object" || Array.isArray(tl)) return err("timeline", "should be { length, loop, tracks: […] } (or null)");
  if (!(tl.length > 0)) err("timeline.length", "should be a number of seconds");
  (tl.tracks || []).forEach((tr, i) => {
    const p = `timeline.tracks[${i}]`;
    if (typeof tr.target !== "string") return err(`${p}.target`, "missing");
    const person = /^(cast|local):/.test(tr.target);
    if (person) (tr.clips || []).forEach((k, j) => { if (typeof k.at !== "number" || (k.go === undefined && k.act === undefined)) err(`${p}.clips[${j}]`, "a clip is { at, go } or { at, act, for }"); });
    else if (tr.target === "cuts") (tr.keys || []).forEach((k, j) => { if (!cameras.has(k?.[1])) err(`${p}.keys[${j}]`, `a cut is [seconds, a camera's name] (${[...cameras].join(", ") || "no cameras"})`); });
    else if (tr.target !== "camera" && !cameras.has(tr.target) && !TL_PROPS.includes(tr.prop)) err(`${p}.prop`, `one of ${TL_PROPS.join(", ")}`);
    if (!person) (tr.keys || []).forEach((k, j) => { if (!Array.isArray(k) || typeof k[0] !== "number") err(`${p}.keys[${j}]`, "a key is [seconds, value]"); });
  });
}
