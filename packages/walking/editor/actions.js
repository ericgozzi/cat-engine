// The walking network's edits (its frontend: the engine's docs/plugins.md): spots, places (one point or several),
// walking points and the links between them (who goes along each, which way), checking a walk, putting a spot, a
// place or a point onto a placed thing. Each one undo step (ed.change). The editor's api comes with setup(ed).
import { walkGraph, reframe } from "../index.js";
import { ui } from "./ui.js";

let ed = null;
/** The editor's api (the frontend's setup). */
export const useEd = (api) => { ed = api; };
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
const label = (it) => it.name || it.asset;
const localLabel = (l, i) => l?.name || `local ${i + 1}`;
export const CAST_ROUTES = { steps: "the first one", steps2: "the second one", solo: "one alone" };
/** A route's steps: the cast's (steps, steps2, solo) or a local's ("local:2"). */
export const routeOf = (s, key) => (key?.startsWith("local:") ? s.locals?.[Number(key.slice(6))]?.steps : CAST_ROUTES[key] ? s[key] : undefined);
const clone = (v) => JSON.parse(JSON.stringify(v));
/** Who has a spot or a place: a placed thing ({ item: i }), the scene ({ item: null }), or nobody. */
export function ownerOf(kind, name) {
  const key = kind === "place" ? "places" : "spots";
  const i = (ed.scene.layout || []).findIndex((it) => it[key]?.[name] !== undefined);
  if (i >= 0) return { item: i };
  const own = kind === "place" ? ed.scene.places?.[name] : ed.scene.spots?.[name];
  return own !== undefined ? { item: null } : undefined;
}
// scene numbers → a placed thing's own
function toItem(it, x, y, z, turn) {
  const t = it.turn || 0, c = Math.cos(t), s = Math.sin(t), dx = x - it.x, dz = z - it.z;
  return { x: r3(dx * c - dz * s), y: r3(y - (it.y || 0)), z: r3(dx * s + dz * c), turn: r3(turn - t) };
}
const oldHeight = (v) => { const a = Array.isArray(v) ? v : v?.at; return a?.length === 3 ? a[1] : 0; };
function placeValue(old, { x, y, z, turn }) {
  if (y === undefined) y = oldHeight(old);
  if (Array.isArray(old)) return old.length === 2 && !y ? [x, z] : [x, y, z];
  const v = { ...old, at: old?.at?.length === 2 && !y ? [x, z] : [x, y, z] };
  if (turn) v.turn = turn; else delete v.turn;
  return v;
}
/** Moved with the gizmo: where it is in the scene's numbers { x, y, z, turn }. */
export function movePlace(name, at) {
  const o = ownerOf("place", name);
  if (!o) return;
  ed.change(`moved place ${name}`, (s) => {
    if (o.item === null) s.places[name] = placeValue(s.places[name], at);
    else { const it = s.layout[o.item]; it.places[name] = placeValue(it.places[name], toItem(it, at.x, at.y, at.z, at.turn)); }
  });
}
export function moveSpot(name, at) {
  const o = ownerOf("spot", name);
  if (!o) return;
  ed.change(`moved spot ${name}`, (s) => writeSpot(s, o, name, at));
}
// a spot at { x, y, z, turn } (the scene's numbers; turn undefined: the way it faces stays)
function writeSpot(s, o, name, { x, y, z, turn }) {
  const it = o.item === null ? null : s.layout[o.item], sp = it ? it.spots[name] : s.spots[name];
  const l = it ? toItem(it, x, 0, z, turn ?? 0) : { x: r3(x), z: r3(z), turn: turn === undefined ? 0 : r3(turn) };
  sp.at = [l.x, l.z];
  if (turn !== undefined) { if (Math.abs(l.turn) > 1e-3 || (sp.face !== undefined && !it)) sp.face = l.turn; else delete sp.face; }
  // (its height: as said, else as it was; a caller that doesn't say doesn't put it on the ground floor)
  // (its height: below 0 too, a floor downstairs; about 0: none, the ground floor)
  if (y !== undefined) { if (Math.abs(y) > 0.005) sp.y = r3(y); else delete sp.y; }
}
// ── A place made of several points (candles, lights along a rail; the same name on several things adds them up):
// a point is picked by who has it (owner: a layout index, or null: the scene's own) and which one (k) ──
const placesOf = (s, owner) => (owner === null || owner === undefined ? s.places : s.layout[owner].places);
// a point's value with new numbers, in the form it had ([x, z], [x, y, z] or { at, … })
function pointValue(old, { x, y, z }) {
  if (y === undefined) y = oldHeight(old);
  if (Array.isArray(old)) return old.length === 2 && !y ? [x, z] : [x, y, z];
  return { ...old, at: old?.at?.length === 2 && !y ? [x, z] : [x, y, z] };
}
const ownerName = (owner) => (owner === null || owner === undefined ? "" : ` on ${ed.scene.layout[owner].name || ed.scene.layout[owner].asset}`);
/** Moved with the gizmo: where it is in the scene's numbers { x, y, z }. */
export function movePlacePoint(name, owner, k, at) {
  ed.change(`moved ${name}${ownerName(owner)}: point ${k + 1}`, (s) => {
    const pts = placesOf(s, owner)[name].points;
    const l = owner === null || owner === undefined ? { x: r3(at.x), y: r3(at.y), z: r3(at.z) } : toItem(s.layout[owner], at.x, at.y, at.z, 0);
    pts[k] = pointValue(pts[k], l);
  });
}
/** Another point like point k, a little to the side (in its owner's numbers), after it. */
export function addPlacePoint(name, owner, k) {
  ed.change(`a new point of ${name}${ownerName(owner)}`, (s) => {
    const pts = placesOf(s, owner)[name].points, p = clone(pts[k]);
    const at = Array.isArray(p) ? p : p.at;
    at[0] = r3(at[0] + 0.3);
    pts.splice(k + 1, 0, p);
  });
  ed.select({ kind: "place", name, owner, k: k + 1 });
}
export function removePlacePoint(name, owner, k) {
  if (placesOf(ed.scene, owner)[name].points.length <= 1) return ed.status(`${name}${ownerName(owner)} has one point left: the app needs it`, false);
  ed.change(`took out a point of ${name}${ownerName(owner)}`, (s) => { placesOf(s, owner)[name].points.splice(k, 1); });
  ed.select({ kind: "place", name, owner, k: Math.max(0, k - 1) });
}

// ── The walking network: points (nodes: the scene's own, or on a thing: they move with it) and the links between them
// (edges); people walk along the links, and a spot says which point they come from ──
/** Who has the walking point: a layout index, null (the scene's own), undefined (nobody). */
export function nodeOwner(name) {
  const i = (ed.scene.layout || []).findIndex((it) => it.nodes?.[name] !== undefined);
  if (i >= 0) return i;
  return ed.scene.paths?.nodes?.[name] !== undefined ? null : undefined;
}
export const nodeNames = () => Object.keys(ed.resolve(ed.scene).nodes);
/** Moved with the gizmo: { x, z } in the scene's numbers. */
/** A walking point moved to x, z (and y, its height: not given, it stays). Saved as [x, z, y]. */
export function moveNode(name, { x, y, z }) {
  const o = nodeOwner(name);
  if (o === undefined) return;
  ed.change(`moved walking point ${name}`, (s) => {
    if (o === null) s.paths.nodes[name] = [r3(x), r3(z), r3(y ?? s.paths.nodes[name]?.[2] ?? 0) || 0];
    else { const it = s.layout[o], l = toItem(it, x, 0, z, 0); it.nodes[name] = [l.x, l.z]; }
  });
}
/** A name no walking point has yet: p1, p2… */
export function freeNodeName() {
  const taken = new Set(nodeNames());
  let n = 1;
  while (taken.has(`p${n}`)) n++;
  return `p${n}`;
}
/** A new walking point at [x, z] (the scene's own), linked to another one (from), if given. */
// :building: a walking point (or a spot) on the floor being worked on: at its height, unless it says its own ([x, z, y])
const pointAt = (at) => [r2(at[0]), r2(at[1]), r2(at[2] ?? ed.floor.y) || 0];   // (always [x, z, y]: where it is, how high)
/** The walking points on the floor being worked on (their height near its own): { name: [x, z, y?] }. */
export function nodesHere(nodes) {
  const y = ed.floor.y;
  return Object.fromEntries(Object.entries(nodes).filter(([, n]) => Math.abs((n[2] ?? 0) - y) < 1.2));
}
export function addNode(at, from = null) {
  const name = freeNodeName();
  ed.change(from ? `a walking point from ${from}` : `a walking point`, (s) => {
    const paths = (s.paths ??= {});
    (paths.nodes ??= {})[name] = pointAt(at);
    if (from) (paths.edges ??= []).push([from, name]);
  });
  ed.select({ kind: "node", name });
}
/** A new walking point at [x, z], linked to from (if given) → its name (it isn't picked: the tool goes on). */
export function addNodeFrom(at, from = null) {
  const name = freeNodeName();
  ed.change(from ? `a walking point from ${from}` : `a walking point`, (s) => {
    const paths = (s.paths ??= {});
    (paths.nodes ??= {})[name] = pointAt(at);
    if (from) (paths.edges ??= []).push(newLink(from, name));
  });
  return name;
}
/** The walking point (or a place on the network) within d of [x, z], or null. */
export function nodeNear([x, z], d = 0.15) {
  const nodes = nodesHere(ed.resolve(ed.scene).nodes);   // (:building: not one right above or below, on another floor)
  let best = null, bd = d;
  for (const [n, [nx, nz]] of Object.entries(nodes)) { const k = Math.hypot(nx - x, nz - z); if (k < bd) { best = n; bd = k; } }
  return best;
}
const linked = (edges, a, b) => (edges || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a));
// ── :compass: Checking the network: a walk from a point to another (by walking, running, cycling, driving), there and back;
// every point that can't be reached from the rest ──
/** The walking point nearest x, z on the floor worked on (or null). */
export function nodeAt([x, z]) {
  const nodes = nodesHere(ed.resolve(ed.scene).nodes);
  let best = null, bd = 1.5;
  for (const [n, [nx, nz]] of Object.entries(nodes)) { const d = Math.hypot(nx - x, nz - z); if (d < bd) { bd = d; best = n; } }
  return best;
}
/** The walk from a to b: { there: [names] | null, back: [names] | null, length (m) }. */
export function checkWalk(a, b, by = "walk") {
  const d = ed.resolve(ed.scene), g = walkGraph(d.nodes, d.edges);
  const there = g.route(a, b, { strict: true, by }), back = g.route(b, a, { strict: true, by });
  let length = 0;
  if (there) for (let k = 1; k < there.length; k++) { const p = d.nodes[there[k - 1]], q = d.nodes[there[k]]; length += Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] ?? 0) - (p[2] ?? 0)); }
  return { there, back, length, nodes: d.nodes };
}
/** :stethoscope: The whole network: the points that can't be reached from the biggest group of them (walking), and the one-way
 *  links that lead somewhere there's no way back from. → { groups, alone: [names], noWayBack: [[a, b]] } */
export function checkNetwork(by = "walk") {
  const d = ed.resolve(ed.scene), names = Object.keys(d.nodes), next = {};
  for (const [a, b, m] of d.edges) {
    if (m?.use ? !m.use.includes(by) : by === "drive") continue;
    (next[a] ??= new Set()).add(b);
    if (!m?.oneWay) (next[b] ??= new Set()).add(a);
  }
  // the groups, linked either way (a one-way link still joins them)
  const both = {};
  for (const [a, b, m] of d.edges) { if (m?.use ? !m.use.includes(by) : by === "drive") continue; (both[a] ??= new Set()).add(b); (both[b] ??= new Set()).add(a); }
  const seen = new Set(), groups = [];
  for (const n of names) {
    if (seen.has(n)) continue;
    const g = [], stack = [n];
    seen.add(n);
    while (stack.length) { const u = stack.pop(); g.push(u); for (const v of both[u] || []) if (!seen.has(v)) { seen.add(v); stack.push(v); } }
    groups.push(g);
  }
  groups.sort((p, q) => q.length - p.length);
  const alone = groups.slice(1).flat();
  const g = walkGraph(d.nodes, d.edges), noWayBack = [];
  for (const [a, b, m] of d.edges) if (m?.oneWay && (!m.use || m.use.includes(by)) && !g.route(b, a, { strict: true, by })) noWayBack.push([a, b]);
  return { groups: groups.length, alone, noWayBack, nodes: d.nodes };
}

// :link: what a new link is (the • and :link: tools' settings): one way or both, and who goes along it (null: people)
const PEOPLE = ["walk", "run", "cycle"];
export function newLink(a, b) {
  const meta = {};
  if (ui.linkOneWay) meta.oneWay = true;
  const use = ui.linkUse;
  if (use && !(use.length === PEOPLE.length && PEOPLE.every((u) => use.includes(u)))) meta.use = [...use];
  return Object.keys(meta).length ? [a, b, meta] : [a, b];
}
export function linkNodes(a, b) {
  if (a === b) return ed.status("A point can't be linked to itself", false);
  if (linked(ed.scene.paths?.edges, a, b)) return ed.status(`${a} and ${b} are linked already`, false);
  ed.change(`linked ${a} and ${b}`, (s) => { ((s.paths ??= {}).edges ??= []).push(newLink(a, b)); });
}
/** Who goes along a link (what it says, else people: walking, running, cycling). */
export function linkUse(edges, a, b) {
  const e = (edges || []).find(([p, q]) => (p === a && q === b) || (p === b && q === a));
  return e?.[2]?.use || PEOPLE;
}
/** Who goes along it: a list of walk, run, cycle, drive (people's: none said). Its way stays. */
export function setLinkUse(a, b, use) {
  if (!use.length) return ed.status("Someone has to be able to go along it", false);
  ed.change(`${a} – ${b}: who goes along it`, (s) => {
    const k = s.paths.edges.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
    if (k < 0) return;
    const [p, q, meta = {}] = s.paths.edges[k], { use: _, ...rest } = meta;
    const m = use.length === PEOPLE.length && PEOPLE.every((u) => use.includes(u)) ? rest : { ...rest, use: LANE_ORDER.filter((u) => use.includes(u)) };
    s.paths.edges[k] = Object.keys(m).length ? [p, q, m] : [p, q];
  });
}
const LANE_ORDER = ["walk", "run", "cycle", "drive"];
/** Which way a link goes, seen from here: "both", "out" (only from here to there), "in" (only from there to here). */
export function linkWay(edges, here, there) {
  const e = (edges || []).find(([p, q]) => (p === here && q === there) || (p === there && q === here));
  if (!e?.[2]?.oneWay) return "both";
  return e[0] === here ? "out" : "in";
}
/** A link one way or both: "both", "out" (here → there only), "in" (there → here only). Who goes along it stays. */
export function setLinkWay(here, there, way) {
  ed.change(way === "both" ? `${here} – ${there}: both ways` : way === "out" ? `${here} → ${there}: one way` : `${there} → ${here}: one way`, (s) => {
    const k = s.paths.edges.findIndex(([p, q]) => (p === here && q === there) || (p === there && q === here));
    if (k < 0) return;
    const { oneWay, ...rest } = s.paths.edges[k][2] || {};
    const meta = way === "both" ? rest : { ...rest, oneWay: true };
    const [a, b] = way === "in" ? [there, here] : [here, there];
    s.paths.edges[k] = Object.keys(meta).length ? [a, b, meta] : [a, b];
  });
}
export function unlinkNodes(a, b) {
  ed.change(`unlinked ${a} and ${b}`, (s) => { s.paths.edges = s.paths.edges.filter(([p, q]) => !((p === a && q === b) || (p === b && q === a))); });
}
// the spots that come from a walking point (theirs, and the things')
const spotsFrom = (s, name) => [...Object.entries(s.spots || {}), ...(s.layout || []).flatMap((it) => Object.entries(it.spots || {}))].filter(([, sp]) => sp.node === name).map(([k]) => k);
/** A new name: its links and the spots that come from it follow. */
export function renameNode(name, to) {
  if (to === name) return;
  if (!/^[A-Za-z][\w-]*$/.test(to) || nodeNames().includes(to)) return ed.status(`"${to}": a walking point's name is letters and numbers, and one no other has`, false);
  const o = nodeOwner(name);
  ed.change(`renamed walking point ${name} to ${to}`, (s) => {
    const holder = o === null ? s.paths : s.layout[o];
    holder.nodes = Object.fromEntries(Object.entries(holder.nodes).map(([k, v]) => [k === name ? to : k, v]));
    if (s.paths?.edges) s.paths.edges = s.paths.edges.map((e) => e.map((n) => (n === name ? to : n)));
    for (const sp of [...Object.values(s.spots || {}), ...(s.layout || []).flatMap((it) => Object.values(it.spots || {}))]) if (sp.node === name) sp.node = to;
  });
  ed.select({ kind: "node", name: to });
}
export function removeNode(name) {
  const used = spotsFrom(ed.scene, name), o = nodeOwner(name);
  if (used.length) return ed.status(`${used.join(", ")} come${used.length > 1 ? "" : "s"} from ${name}: give ${used.length > 1 ? "them" : "it"} another walking point first`, false);
  if (o !== null) return ed.status(`${name} is ${ed.scene.layout[o].name}'s: it goes with it`, false);
  ed.select(null);
  ed.change(`deleted walking point ${name}`, (s) => {
    delete s.paths.nodes[name];
    if (s.paths.edges) s.paths.edges = s.paths.edges.filter(([p, q]) => p !== name && q !== name);
  });
}

// ── New spots and places, and taking them out ──
const unused = (taken, base) => { let k = base, n = 1; while (taken.has(k)) k = `${base}${++n}`; return k; };
/** A new spot of the scene's own at [x, z]; node: the walking point they come from (else the nearest one, if any). */
export function addSpot(at, node = null) {
  const d = ed.resolve(ed.scene), name = unused(new Set(Object.keys(d.spots)), "spot");
  const here = nodesHere(d.nodes), y = r3(at[2] ?? ed.floor.y);   // (:building: on this floor, from a walking point on it)
  const from = node ?? (Object.keys(here).length ? walkGraph(here, d.edges.filter(([a, b]) => here[a] && here[b])).nearest(at[0], at[1]) : null);
  ed.change(`a new spot ${name}`, (s) => { (s.spots ??= {})[name] = { at: [r3(at[0]), r3(at[1])], ...(Math.abs(y) > 0.005 ? { y } : {}), ...(from ? { node: from } : {}) }; });
  ed.select({ kind: "spot", name });
}
// who uses a spot: the routes' steps that stay there, the timeline's clips that go there
function spotUsers(s, name) {
  const out = [];
  for (const key of [...Object.keys(CAST_ROUTES), ...(s.locals || []).map((_, i) => `local:${i}`)]) {
    (routeOf(s, key) || []).forEach((st, j) => { if (st.spot === name) out.push(`${key.startsWith("local:") ? localLabel(s.locals[Number(key.slice(6))], Number(key.slice(6))) : key} step ${j + 1}`); });
  }
  (s.timeline?.tracks || []).forEach((tr) => (tr.clips || []).forEach((k) => { if (k.go === name) out.push(`the timeline (${tr.target})`); }));
  return out;
}
export function removeSpot(name) {
  const o = ownerOf("spot", name), used = spotUsers(ed.scene, name);
  if (!o) return;
  if (used.length) return ed.status(`${used.join(", ")} stay${used.length > 1 ? "" : "s"} at ${name}: give ${used.length > 1 ? "them" : "it"} another spot first`, false);
  ed.select(null);
  ed.change(`deleted spot ${name}`, (s) => {
    const holder = o.item === null ? s : s.layout[o.item];
    delete holder.spots[name];
    if (!Object.keys(holder.spots).length) delete holder.spots;
  });
}
/** A new place of the scene's own at { x, y, z }. */
export function addPlace(at) {
  const name = unused(new Set(Object.keys(ed.resolve(ed.scene).places)), "place");
  ed.change(`a new place ${name}`, (s) => { (s.places ??= {})[name] = [r3(at.x), r3(at.y || 0), r3(at.z)]; });
  ed.select({ kind: "place", name });
}
/** A place out (the scene's own and the things'), and its links on the walking network. */
export function removePlace(name) {
  const d = ed.resolve(ed.scene), from = Object.entries(d.spots).filter(([, sp]) => sp.node === name).map(([k]) => k);
  if (from.length) return ed.status(`${from.join(", ")} come${from.length > 1 ? "" : "s"} from ${name}: give ${from.length > 1 ? "them" : "it"} another walking point first`, false);
  ed.select(null);
  ed.change(`deleted place ${name}`, (s) => {
    for (const holder of [s, ...(s.layout || [])]) if (holder.places?.[name] !== undefined) { delete holder.places[name]; if (!Object.keys(holder.places).length) delete holder.places; }
    if (s.paths?.edges) s.paths.edges = s.paths.edges.filter((e) => !e.includes(name));
  });
}

// ── Parenting (Blender's Ctrl P / Alt P): a spot, a place or a walking point onto a placed thing (in its numbers from
// then on: it moves and turns with it) or back to the scene's own, staying where it is ──
const MARK_KEY = { spot: "spots", node: "nodes", place: "places" };
const MARK_WORD = { spot: "spot", node: "walking point", place: "place" };
// who holds a spot, a place or a walking point: a layout index, null (the scene's own), undefined (nobody)
function markHolder(s, kind, name) {
  const key = MARK_KEY[kind], i = (s.layout || []).findIndex((it) => it[key]?.[name] !== undefined);
  if (i >= 0) return i;
  const own = kind === "node" ? s.paths?.nodes : s[key];
  return own?.[name] !== undefined ? null : undefined;
}
// the scene's own of a kind (walking points: in paths)
const ownOf = (s, kind, make) => (kind === "node" ? (make ? ((s.paths ??= {}).nodes ??= {}) : s.paths?.nodes) : make ? (s[MARK_KEY[kind]] ??= {}) : s[MARK_KEY[kind]]);
/** Is it a spot, a place or a walking point (what Ctrl P can put on a thing)? */
export const isMark = (sel) => !!MARK_KEY[sel?.kind] && sel.k === undefined;
/** Onto placed thing `to` (a layout index; null: the scene's own again), staying where it is. → did it? */
export function setMarkOwner(kind, name, to, s0 = ed.scene) {
  const from = markHolder(s0, kind, name), key = MARK_KEY[kind];
  if (from === undefined || from === to) return false;
  if ((s0.layout || []).filter((it) => it.places?.[name] !== undefined).length + (s0.places?.[name] !== undefined ? 1 : 0) > 1)
    return ed.status(`${name} has points on several things: move its points one thing at a time`, false), false;
  const target = to === null ? ownOf(s0, kind) : s0.layout[to][key];
  if (target?.[name] !== undefined) return ed.status(`${to === null ? "The scene" : label(s0.layout[to])} has a ${MARK_WORD[kind]} ${name} already`, false), false;
  ed.change(to === null ? `took ${MARK_WORD[kind]} ${name} off ${label(s0.layout[from])}` : `put ${MARK_WORD[kind]} ${name} on ${label(s0.layout[to])}`, (s) => {
    const a = from === null ? null : s.layout[from], b = to === null ? null : s.layout[to];
    const holder = a ? a[key] : ownOf(s, kind), v = reframe(key, holder[name], a, b);
    delete holder[name];
    if (!Object.keys(holder).length) { if (a) delete a[key]; else if (kind === "node") delete s.paths.nodes; else delete s[key]; }
    (b ? (b[key] ??= {}) : ownOf(s, kind, true))[name] = v;
  });
  return true;
}
/** Ctrl P: what's picked onto (into) the active one: spots, places and walking points onto a placed thing; parts and groups into a group. */
export function renameSpot(name, to) {
  if (to === name) return;
  if (!/^[A-Za-z][\w-]*$/.test(to) || ed.resolve(ed.scene).spots[to]) return ed.status(`"${to}": a spot's name is letters and numbers, and one no other has`, false);
  const o = ownerOf("spot", name);
  if (!o) return;
  ed.change(`renamed spot ${name} to ${to}`, (s) => {
    const holder = o.item === null ? s : s.layout[o.item];
    holder.spots = Object.fromEntries(Object.entries(holder.spots).map(([k, v]) => [k === name ? to : k, v]));
    for (const list of [s.steps, s.steps2, s.solo, ...(s.locals || []).map((l) => l.steps)]) for (const st of list || []) if (st.spot === name) st.spot = to;
    for (const tr of s.timeline?.tracks || []) for (const k of tr.clips || []) if (k.go === name) k.go = to;
  });
  ed.select({ kind: "spot", name: to });
}
/** A spot's other settings (pose, node, act…). */
export function setSpot(name, patch) {
  const o = ownerOf("spot", name);
  if (!o) return;
  ed.change(`spot ${name}`, (s) => {
    const sp = o.item === null ? s.spots[name] : s.layout[o.item].spots[name];
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete sp[k]; else sp[k] = v; }
  });
}

