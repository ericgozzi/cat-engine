// 🚶 The walking network, a plugin of the Cat engine (roadmap phase 18; the engine's docs/plugins.md): a scene's spots
// (where someone stands, sits, does something), its places (where things go: a candle, a cup), and its paths (walking
// points and the lines between them, who goes along each), gathered from the scene and from every placed thing (moved
// and turned with it), with what other plugins add (a road's lanes, the stairs' lines: their paths hooks, handed over
// by the core), their loose ends joined to what they meet. A way to walk it (walkGraph), and routes from spot to spot
// along it (walkRoute). It imports nothing of the engine: what it uses comes in the api the core hands it.

// Who goes along an edge (an edge's meta.use; none: people, not cars).
export const USES = ["walk", "run", "cycle", "drive"];
const PEOPLE = ["walk", "run", "cycle"];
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

/**
 * The scene's spots, places and walking network, in the scene's numbers: { spots, places, nodes: { name: [x, z, y?] },
 * edges: [[a, b, meta?]], placeNodes: [names], ends: [{ n, use }] }. api: { placer(item) (a placed thing's frame),
 * paths(json) → what the others add: [{ nodes, edges, uses, ends }] }. A place can be a point of the network too:
 * linked (an edge names it) or a spot's node, it's in nodes (placeNodes says which).
 */
export function resolve(json, api) {
  const spots = {}, nodes = { ...json.paths?.nodes }, places = {};
  for (const [k, v] of Object.entries(json.spots || {})) spots[k] = spot(v, NONE);
  for (const [k, v] of Object.entries(json.places || {})) addPlace(places, k, place(v, NONE));
  for (const item of json.layout || []) {
    const P = api.placer(item);
    for (const [k, v] of Object.entries(item.spots || {})) spots[k] = spot(v, P);
    for (const [k, v] of Object.entries(item.nodes || {})) nodes[k] = P.at(...v);
    for (const [k, v] of Object.entries(item.places || {})) addPlace(places, k, place(v, P));
  }
  const edges = [...(json.paths?.edges || [])], placeNodes = [];
  // what the others add (🛣 roads' lanes, 🪜 the stairs' lines…); their loose ends are joined at the end, to what they
  // meet then
  const uses = {}, ends = [];
  for (const got of api.paths(json)) {
    Object.assign(nodes, got.nodes);
    edges.push(...(got.edges || []));
    Object.assign(uses, got.uses);
    ends.push(...(got.ends || []));
  }
  // each loose end joins the nearest point that someone who goes there can use too (a walking point: people): within
  // 1.2 m, or (flat: a height) within 1.2 m across and that much up or down
  for (const { n: me, skip, flat } of ends) {
    const [x, z, y = 0] = nodes[me], mine = uses[me] || PEOPLE;
    let best = null, bd = 1.2, both = null;
    for (const [name, q] of Object.entries(nodes)) {
      if (name === me || skip?.(name)) continue;
      const theirs = uses[name] || PEOPLE, common = mine.filter((u) => theirs.includes(u));
      if (!common.length) continue;
      if (flat != null && Math.abs((q[2] ?? 0) - y) > flat) continue;
      const d = flat != null ? Math.hypot(q[0] - x, q[1] - z) : Math.hypot(q[0] - x, q[1] - z, (q[2] ?? 0) - y);
      if (d < bd) { bd = d; best = name; both = common; }
    }
    if (!best || edges.some(([a, b]) => (a === me && b === best) || (a === best && b === me))) continue;
    edges.push(uses[me] || uses[best] ? [me, best, { use: both }] : [me, best]);   // (people to people: a plain line)
  }
  for (const n of new Set([...edges.flat(), ...Object.values(spots).map((sp) => sp.node)])) {
    if (typeof n === "string" && !nodes[n] && places[n]) { nodes[n] = [places[n].x, places[n].z]; placeNodes.push(n); }
  }
  return { spots, nodes, edges, places, placeNodes, ends: ends.map(({ n }) => ({ n, use: uses[n] || PEOPLE })) };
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
 * A route, walked along the walking network (data: resolve's): between two stays in a row (nothing of their own
 * between them), they go from point to point, from the one spot's node to the next one's, as in the house; the stay
 * then takes them onto the spot. The steps put in are { go, via: true }. Two spots the network doesn't link: they
 * can't go there (that stay is left out; the checks say so). A go of their own (a climb, a swim, a run): as it is.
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

/**
 * The walking network (nodes, edges from resolve) → { route(from, to): [node names] (from, to if they aren't linked:
 * route(…, { strict: true }) gives null then), nearest(x, z): node name }
 */
export function walkGraph(nodes, edges) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // (who goes where: an edge that says who uses it, for them; one that doesn't, for people, not cars; one way where it says)
  const ways = {};
  const nextFor = (by) => (ways[by] ??= (() => {
    const next = {};
    for (const [a, b, meta] of edges) {
      if (meta?.use ? !meta.use.includes(by) : by === "drive") continue;
      (next[a] ??= []).push(b);
      if (!meta?.oneWay) (next[b] ??= []).push(a);
    }
    return next;
  })());
  /** by: how they go: "walk" (the default), "run", "cycle", "drive" */
  function route(from, to, { strict = false, by = "walk" } = {}) { // Dijkstra on the little graph
    const next = nextFor(by);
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
  /** The point nearest x, z (by: one that way of going can use, if there's any). */
  const nearest = (x, z, by = null) => {
    const ok = by && Object.keys(nextFor(by)).length ? Object.keys(nodes).filter((n) => nextFor(by)[n]) : Object.keys(nodes);
    return ok.reduce((best, n) => (dist(nodes[n], [x, z]) < dist(nodes[best], [x, z]) ? n : best), ok[0] ?? null);
  };
  return { route, nearest };
}

// ── Checks ───────────────────────────────────────────────────────────────────
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function checkPaths(v, json, { err }) {
  if (!isObj(v)) return err("paths", "{ nodes: { name: [x, z] }, edges: [[a, b]] }");
  if (v.spots) err("paths.spots", "spots are the scene's own `spots` now ({ at: [x, z], face, … })");
  (v.edges || []).forEach((e, i) => {
    const m = e?.[2];
    if (m === undefined) return;
    if (!isObj(m)) err(`paths.edges[${i}]`, "a third part is { oneWay: true }: only from the first point to the second");
    else {
      if (m.oneWay !== undefined && typeof m.oneWay !== "boolean") err(`paths.edges[${i}].oneWay`, "true (only from the first point to the second) or false");
      if (m.use !== undefined && (!Array.isArray(m.use) || !m.use.every((u) => USES.includes(u)))) err(`paths.edges[${i}].use`, `who goes along it: ${USES.join(", ")}`);
    }
  });
}
const checkObj = (key) => (v, json, { err }) => { if (!isObj(v)) err(key, `{ name: … }`); };
/** The whole scene's (its spots, places, network, from the file and its placed things): resolve's data, checked. */
function check(json, { err, warn, isNum, data }) {
  if (!data) return;
  for (const [a, b] of data.edges) for (const n of [a, b]) if (!data.nodes[n]) err("paths.edges", `no node called ${n}`);
  for (const [k, s] of Object.entries(data.spots)) {
    if (!isNum(s.x) || !isNum(s.z)) err(`spots.${k}`, "no position");
    if (s.node && !data.nodes[s.node]) err(`spots.${k}.node`, `no node called ${s.node}`);
  }
  for (const n of Object.keys(json.paths?.nodes || {})) if (data.places[n]) warn(`paths.nodes.${n}`, `a place is called ${n} too (the walking point wins)`);
}

// ── The plugin ───────────────────────────────────────────────────────────────
// (no build: nothing drawn; the editor draws the paths, the spots and the places over the view)
// ── a spot, a walking point or a place from one frame to another (a placed thing's own, or the scene's) ──
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
function unplace(item, x, z) {
  const t = item.turn || 0, c = Math.cos(t), s = Math.sin(t), dx = x - item.x, dz = z - item.z;
  return [r3(dx * c - dz * s), r3(dx * s + dz * c)];
}
const placeAt = (it, x, z) => { const t = it.turn || 0, c = Math.cos(t), s = Math.sin(t); return [it.x + x * c + z * s, it.z - x * s + z * c]; };
const xz = (from, to, x, z) => { const [wx, wz] = from ? placeAt(from, x, z) : [x, z]; return to ? unplace(to, wx, wz) : [r3(wx), r3(wz)]; };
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

export default {
  id: "walking", label: "Walking network",
  fields: { paths: { check: checkPaths }, spots: { check: checkObj("spots") }, places: { check: checkObj("places") } },
  check,
  provides: { walking: { resolve, walkGraph, walkRoute, stayGaps, splitStays, USES } },
};
