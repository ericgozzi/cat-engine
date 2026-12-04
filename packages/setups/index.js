// 🎄 Setups: a scene in several versions. A setup is a named layer of changes over the scene, kept in its file
// (`setups`): the things it adds, the ones it moves or changes, the ones it hides, and the people in it (where they
// are, what they do). The page switches setups on and off (scene.plugin("setups").on("xmas")); several can be on at
// once, the later one winning where two change the same thing. In the editor a setup is previewed and edited: what you
// do while one is being edited goes into it, the scene underneath stays as it was (editor/).
//
//   "setups": {
//     "xmas": { "label": "Christmas", "icon": "tree-pine",
//               "add":    [{ "asset": "xmasTree", "x": 8.1, "z": 6.4, "size": 0.7 }, { "asset": "cake", "at": "cake" }],
//               "change": { "sofa": { "x": 9.2, "turn": 1.571 } },
//               "hide":   ["plant"],
//               "people": [{ "who": "cat", "look": "@cat", "at": [8.2, 5.65], "turn": 0, "act": "yoga", "spot": "mat0" }] }
//   }
//
// add: layout items (asset, x, y, z, turn, size, p), or at a place of the scene ("at": its name, "point": which of its
// points; turn: more than the place faces): it goes where the place is, with the setups on (a cake on the counter
// moves with the counter). change: a layout item's settings by its name (null: taken out). hide: layout items' names.
// people: as the scene's locals (look, at, turn, act, pose), and who (the page's someone) and spot (where the page sends
// them).
//
// A plugin of the Cat engine (docs/plugins.md): it imports nothing of the engine; what it builds with comes from
// build's api (place: a thing of the library built as a layout item is).

export const TRANSFORM = ["x", "y", "z", "turn"];
const KEYS = new Set(["label", "icon", "about", "add", "change", "hide", "people"]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const omit = (o, ks) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !ks.includes(k)));
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/** A scene's setups ({ name: setup }; none: {}). */
export const setupsOf = (json) => (isObj(json?.setups) ? json.setups : {});
/** Their names, in the file's order. */
export const setupNames = (json) => Object.keys(setupsOf(json));
/** A setup's label (its name, else). */
export const labelOf = (json, name) => setupsOf(json)[name]?.label || name;

/** Where a place is ({ name: { x, y, z, turn, points } }: resolveScene's), its point-th point if it has points → { x, y, z, turn }, or null. */
export function placeIn(places, name, point) {
  const p = places?.[name];
  if (!p) return null;
  const q = point != null && p.points?.[point] ? p.points[point] : p;
  return { x: q.x ?? 0, y: q.y ?? p.y ?? 0, z: q.z ?? 0, turn: p.turn ?? p.rot ?? 0 };
}
/** A setup's thing as a layout item: one at a place goes where the place is (placeOf(name, point) → { x, y, z, turn }). */
function placed(it, placeOf) {
  if (it.at === undefined) return clone(it);
  const x = omit(it, ["at", "point"]), p = placeOf?.(it.at, it.point);
  if (p) Object.assign(x, { x: p.x, y: p.y ?? 0, z: p.z, turn: (p.turn || 0) + (it.turn || 0) });
  return x;
}
/** Someone of a setup, as the scene's locals have people (who and spot are the page's). */
const localOf = (p) => omit(p, ["who", "spot"]);

/**
 * The scene with setups on (their names, in order: the later one wins): the layout with their changes and without
 * what they hide, then what they add; their people after the scene's locals. → a new scene (the file isn't changed).
 * mark: each layout item and local says where it comes from (_from: { base: i } | { add: [setup, k] } | { local: i } |
 *   { person: [setup, k] }): the editor's lens writes an edit back by it.
 * placeOf(name, point): where a place is (things added at a place); adds: false: only the changes (where the places are
 *   with those, to place what's added).
 */
export function applySetups(json, on = [], { mark = false, placeOf = null, adds = true } = {}) {
  const S = setupsOf(json), list = on.filter((n) => isObj(S[n]));
  const hidden = new Set(list.flatMap((n) => (Array.isArray(S[n].hide) ? S[n].hide : [])));
  const layout = [];
  (json.layout || []).forEach((it, i) => {
    if (it.name && hidden.has(it.name)) return;
    const x = { ...it };
    for (const n of list) {
      const ch = it.name && S[n].change?.[it.name];
      if (isObj(ch)) for (const [k, v] of Object.entries(ch)) { if (v === null) delete x[k]; else x[k] = clone(v); }
    }
    if (mark) x._from = { base: i };
    layout.push(x);
  });
  if (adds) for (const n of list) (Array.isArray(S[n].add) ? S[n].add : []).forEach((it, k) => layout.push({ ...placed(it, placeOf), ...(mark ? { _from: { add: [n, k] } } : {}) }));
  const out = { ...json, layout };
  const people = adds ? list.flatMap((n) => (Array.isArray(S[n].people) ? S[n].people : []).map((p, k) => ({ ...localOf(p), ...(mark ? { _from: { person: [n, k] } } : {}) }))) : [];
  if (json.locals || people.length) out.locals = [...(json.locals || []).map((l, i) => (mark ? { ...l, _from: { local: i } } : l)), ...people];
  if (!json.layout && !layout.length) delete out.layout;
  return out;
}

/** The people of the setups on, in order: [{ who, spot, at, turn, act, pose, look, setup }]. */
export function setupPeople(json, on = []) {
  const S = setupsOf(json);
  return on.filter((n) => isObj(S[n])).flatMap((n) => (Array.isArray(S[n].people) ? S[n].people : []).map((p) => ({ ...clone(p), setup: n })));
}

const keyOf = (m) => (!m ? null : m.base !== undefined ? `b${m.base}` : m.add ? `a${m.add[0]}\u0000${m.add[1]}` : m.local !== undefined ? `l${m.local}` : m.person ? `p${m.person[0]}\u0000${m.person[1]}` : null);
const DEL = Symbol("deleted");

/**
 * An edit of the scene as it's shown with setups on (applySetups(file, on, { mark: true }), then changed) written back
 * into the file → the file after it (a new one). editing: the setup being edited: what's added goes into it, a thing
 * of the scene moved, changed or deleted is its change or hide; none: what's added goes into the scene, a thing of a
 * setup is that setup's, a thing of the scene is changed in the scene (but a setting a setup on changes: in that one,
 * the last that does). What isn't the layout or the locals (walls, lights…) is the scene's. placeOf: as applySetups'.
 */
export function recordEdit(shown, file, { on = [], editing = null, placeOf = null } = {}) {
  const prev = applySetups(file, on, { mark: true, placeOf });
  const out = clone(file);
  for (const k of new Set([...Object.keys(shown), ...Object.keys(prev)])) {
    if (k === "layout" || k === "locals" || same(shown[k], prev[k])) continue;
    if (shown[k] === undefined) delete out[k]; else out[k] = clone(shown[k]);
  }
  const S = setupsOf(out), list = on.filter((n) => isObj(S[n]));
  const target = editing && isObj(S[editing]) ? editing : null;
  const L = (out.layout ||= []);
  const names = new Set(L.map((it) => it.name).filter(Boolean));
  const nameOf = (b) => {   // (a thing of the scene a setup changes or hides: it needs a name; one made from its asset)
    const it = L[b];
    if (!it.name) { let k = 1; while (names.has(`${it.asset}${k}`)) k++; it.name = `${it.asset}${k}`; names.add(it.name); }
    return it.name;
  };
  const sameOr = (v) => (v === undefined ? null : clone(v));

  // ── the layout ──
  const prevBy = new Map((prev.layout || []).map((x) => [keyOf(x._from), x]));
  const seen = new Set(), fresh = [];
  for (const item of shown.layout || []) {
    const key = keyOf(item._from), x = omit(item, ["_from"]);
    if (!key || seen.has(key) || !prevBy.has(key)) { fresh.push(x); continue; }   // (new, or a copy of one: Ctrl D)
    seen.add(key);
    const p = omit(prevBy.get(key), ["_from"]);
    if (same(x, p)) continue;
    const changed = [...new Set([...Object.keys(x), ...Object.keys(p)])].filter((k) => !same(x[k], p[k]));
    const m = item._from;
    if (m.base !== undefined) {
      const it = L[m.base];
      if (target) {
        const name = nameOf(m.base), ch = (S[target].change ||= {}), c = (ch[name] ||= {});
        for (const k of changed) { if (same(x[k], it[k])) delete c[k]; else c[k] = sameOr(x[k]); }
        if (!Object.keys(c).length) delete ch[name];
        if (!Object.keys(ch).length) delete S[target].change;
      } else {
        for (const k of changed) {
          const owner = it.name ? [...list].reverse().find((n) => isObj(S[n].change?.[it.name]) && k in S[n].change[it.name]) : null;
          if (owner) S[owner].change[it.name][k] = sameOr(x[k]);
          else if (x[k] === undefined) delete it[k]; else it[k] = clone(x[k]);
        }
      }
    } else if (m.add) {
      const [n, k] = m.add, adds = S[n]?.add, stored = adds?.[k];
      if (!stored) { fresh.push(x); continue; }
      if (stored.at !== undefined && !changed.some((c) => TRANSFORM.includes(c))) {
        const y = { ...stored };   // (still at its place: only its other settings)
        for (const c of changed) { if (x[c] === undefined) delete y[c]; else y[c] = clone(x[c]); }
        adds[k] = y;
      } else adds[k] = x;   // (moved off its place: where it is now)
    }
  }
  for (const [key, p] of prevBy) {
    if (seen.has(key)) continue;
    const m = p._from;
    if (m.base !== undefined) {
      if (target) { const name = nameOf(m.base), hide = (S[target].hide ||= []); if (!hide.includes(name)) hide.push(name); }
      else L[m.base] = DEL;
    } else if (m.add && S[m.add[0]]?.add) S[m.add[0]].add[m.add[1]] = DEL;
  }
  for (const x of fresh) { if (target) (S[target].add ||= []).push(x); else L.push(x); }

  // ── the people ──
  const prevL = new Map((prev.locals || []).map((x) => [keyOf(x._from), x]));
  const seenL = new Set(), freshL = [];
  const locals = out.locals ? out.locals : (out.locals = []);
  for (const item of shown.locals || []) {
    const key = keyOf(item._from), x = omit(item, ["_from"]);
    if (!key || seenL.has(key) || !prevL.has(key)) { freshL.push(x); continue; }
    seenL.add(key);
    const p = omit(prevL.get(key), ["_from"]);
    if (same(x, p)) continue;
    const m = item._from;
    if (m.local !== undefined) locals[m.local] = x;
    else if (m.person) {
      const [n, k] = m.person, ppl = S[n]?.people, stored = ppl?.[k];
      if (!stored) { freshL.push(x); continue; }
      const y = { ...stored };
      for (const c of new Set([...Object.keys(x), ...Object.keys(p)])) {
        if (same(x[c], p[c])) continue;
        if (x[c] === undefined) delete y[c]; else y[c] = clone(x[c]);
        if (c === "at") delete y.spot;   // (moved off the spot it was at)
      }
      ppl[k] = y;
    }
  }
  for (const [key, p] of prevL) {
    if (seenL.has(key)) continue;
    const m = p._from;
    if (m.local !== undefined) locals[m.local] = DEL;
    else if (m.person && S[m.person[0]]?.people) S[m.person[0]].people[m.person[1]] = DEL;
  }
  for (const x of freshL) { if (target) (S[target].people ||= []).push(x); else locals.push(x); }

  // the deleted ones out, and what's empty
  out.layout = L.filter((x) => x !== DEL);
  out.locals = locals.filter((x) => x !== DEL);
  if (!file.locals && !out.locals.length) delete out.locals;
  if (!file.layout && !out.layout.length) delete out.layout;
  for (const s of Object.values(S)) {
    if (!isObj(s)) continue;
    for (const k of ["add", "people"]) if (Array.isArray(s[k])) s[k] = s[k].filter((x) => x !== DEL);
  }
  return out;
}

// ── its checks ──
function checkSetups(value, json, { err, warn, isNum }) {
  if (!isObj(value)) return err("setups", "an object: { name: { label, add, change, hide, people } }");
  const names = new Set((json.layout || []).map((it) => it.name).filter(Boolean));
  for (const [n, s] of Object.entries(value)) {
    const p = `setups.${n}`;
    if (!/^[A-Za-z][\w-]*$/.test(n)) err(p, "a setup's name: letters, numbers, _ and -, a letter first");
    if (!isObj(s)) { err(p, "an object: { label, add, change, hide, people }"); continue; }
    for (const k of Object.keys(s)) if (!KEYS.has(k)) warn(`${p}.${k}`, "not a setup's setting (left over?)");
    for (const k of ["label", "icon", "about"]) if (s[k] !== undefined && typeof s[k] !== "string") err(`${p}.${k}`, "words");
    if (s.add !== undefined) {
      if (!Array.isArray(s.add)) err(`${p}.add`, "a list of things (as the layout's)");
      else s.add.forEach((it, k) => {
        const q = `${p}.add[${k}]`;
        if (!isObj(it) || typeof it.asset !== "string") return err(q, "a thing: { asset, x, z } or { asset, at: a place }");
        if (it.at !== undefined && typeof it.at !== "string") err(`${q}.at`, "a place's name");
        if (it.at === undefined && (!isNum(it.x ?? 0) || !isNum(it.z ?? 0))) err(q, "x and z should be numbers");
        if (it.point !== undefined && !(Number.isInteger(it.point) && it.point >= 0)) err(`${q}.point`, "which of the place's points: 0, 1…");
        if (it.size !== undefined && !(isNum(it.size) && it.size > 0)) err(`${q}.size`, "a number over 0 (1: as it's made)");
      });
    }
    if (s.change !== undefined) {
      if (!isObj(s.change)) err(`${p}.change`, "{ a thing's name: { its settings } }");
      else for (const [name, c] of Object.entries(s.change)) {
        if (!isObj(c)) err(`${p}.change.${name}`, "its settings: { x, z, turn… }");
        if (!names.has(name)) warn(`${p}.change.${name}`, `there's no thing called ${name}`);
      }
    }
    if (s.hide !== undefined) {
      if (!Array.isArray(s.hide) || s.hide.some((h) => typeof h !== "string")) err(`${p}.hide`, "a list of things' names");
      else for (const h of s.hide) if (!names.has(h)) warn(`${p}.hide`, `there's no thing called ${h}`);
    }
    if (s.people !== undefined) {
      if (!Array.isArray(s.people)) err(`${p}.people`, "a list of people: { who, look, at: [x, z], act }");
      else s.people.forEach((q, k) => {
        if (!isObj(q)) return err(`${p}.people[${k}]`, "someone: { who, look, at: [x, z], act }");
        if (!Array.isArray(q.at) || !isNum(q.at[0]) || !isNum(q.at[1])) err(`${p}.people[${k}].at`, "where: [x, z]");
        for (const c of ["who", "spot", "act", "pose"]) if (q[c] !== undefined && typeof q[c] !== "string") err(`${p}.people[${k}].${c}`, "a name");
      });
    }
  }
}
/** Its look at the whole scene: the places what it adds goes to are there. */
function checkScene(json, { warn, data }) {
  for (const [n, s] of Object.entries(setupsOf(json))) {
    (Array.isArray(s?.add) ? s.add : []).forEach((it, k) => {
      if (typeof it?.at !== "string" || !data) return;
      const pl = data.places?.[it.at];
      if (!pl) warn(`setups.${n}.add[${k}].at`, `there's no place called ${it.at}`);
      else if (it.point != null && !pl.points?.[it.point]) warn(`setups.${n}.add[${k}].point`, `${it.at} has ${pl.points?.length || 0} points`);
    });
  }
}

// ── on a page: setups switched on and off ──
const POP = 0.35;   // (seconds: a thing popping in or out)
const ease = (t) => 1 - (1 - t) ** 3;
/**
 * The setups of a built scene, switched (scene.plugin("setups"), world.plugin("setups")). root: the scene's group;
 * place(item): a thing built as a layout item is (build's api). Nothing changes until one is on.
 */
export function createSetups(root, json, place) {
  let scene = null;
  const on = [];
  const built = new Map();   // a thing's line as it's shown → its group (what a setup adds; one of the scene's, changed)
  const home = new Map();    // a thing of the scene's group → where it was built ({ x, y, z, turn, size })
  const anims = new Map();   // group → { from, to, t, size } (popping in or out)
  const ours = new Set();    // every group a setup has shown or hidden
  const groupOf = (i) => root.children.find((c) => c.userData.layoutItem === i) || null;
  const sizeOf = (g) => (home.get(g)?.size ?? g.userData.setupSize ?? 1);
  function showIt(g, yes, pop) {
    ours.add(g);
    const want = yes ? 1 : 0, now = anims.get(g)?.to ?? (g.visible ? 1 : 0);
    if (want === now) return;
    if (!pop) { anims.delete(g); g.visible = yes; g.scale.setScalar(sizeOf(g)); return; }
    anims.set(g, { from: yes ? 0 : 1, to: want, t: 0 });
    g.visible = true;
    if (yes) g.scale.setScalar(sizeOf(g) * 0.01);
  }
  function lamps() {   // (lamps of the scene's that aren't in their thing's group: with it)
    root.traverse((l) => { if (l.isLight && l.userData.lampIn) l.visible = l.userData.lampIn.visible; });
  }
  function apply({ pop = true } = {}) {
    const S = setupsOf(json), list = on.filter((n) => isObj(S[n]));
    // where the places are with the setups' changes (what's added at a place goes there), then everything
    const bare = applySetups(json, list, { adds: false });
    if (scene?.restate && list.length) scene.restate(bare);
    const places = scene?.places;
    const full = applySetups(json, list, { mark: true, placeOf: (name, point) => placeIn(places, name, point) });
    if (scene?.restate) scene.restate(applySetups(json, list, { placeOf: (name, point) => placeIn(places, name, point) }));
    const showing = new Set();
    for (const item of full.layout || []) {
      const m = item._from, x = omit(item, ["_from"]);
      if (m.base !== undefined) {
        const g = groupOf(m.base), orig = (json.layout || [])[m.base];
        if (!g) continue;
        if (!home.has(g)) home.set(g, { x: g.position.x, y: g.position.y, z: g.position.z, turn: g.rotation.y, size: g.scale.x });
        const other = Object.keys({ ...x, ...orig }).some((k) => !TRANSFORM.includes(k) && k !== "size" && !same(x[k], orig[k]));
        if (other) { showing.add(builtOf(x)); continue; }   // (its colours or its kind changed: built so, the scene's hidden)
        g.position.set(x.x || 0, x.y || 0, x.z || 0);   // (as the scene builds it)
        g.rotation.y = x.turn || 0;
        home.set(g, { ...home.get(g), size: x.size ?? 1 });
        if (!anims.has(g)) g.scale.setScalar(x.size ?? 1);
        g.updateMatrix();
        showing.add(g);
      } else if (m.add) {
        const g = builtOf(x);
        if (g) showing.add(g);
      }
    }
    // the scene's things a setup hides (and the ones shown changed), and what setups add that's off now
    (json.layout || []).forEach((_, i) => { const g = groupOf(i); if (g && (!showing.has(g) || ours.has(g))) showIt(g, showing.has(g), pop); });
    for (const g of built.values()) showIt(g, showing.has(g), pop);
    lamps();
  }
  function builtOf(item) {
    const key = JSON.stringify(item);
    if (!built.has(key)) {
      const g = place(item);
      if (!g) return null;
      g.userData.setupSize = item.size ?? 1;
      g.visible = false;
      built.set(key, g);
    }
    return built.get(key);
  }
  const names = () => setupNames(json);
  const api = {
    /** The setups there are: [{ name, label, icon }]. */
    list: () => names().map((n) => ({ name: n, label: labelOf(json, n), icon: setupsOf(json)[n].icon || null })),
    /** The ones on, in the order they came on. */
    active: () => [...on],
    isOn: (name) => on.includes(name),
    /** One on (last: it wins over the others where they change the same thing); pop: false: at once. */
    on(name, { pop = true } = {}) { if (!on.includes(name) && setupsOf(json)[name]) { on.push(name); apply({ pop }); } return api; },
    off(name, { pop = true } = {}) { const i = on.indexOf(name); if (i >= 0) { on.splice(i, 1); apply({ pop }); } return api; },
    /** on or off by yes */
    toggle(name, yes = !on.includes(name), o) { return yes ? api.on(name, o) : api.off(name, o); },
    /** exactly these on, in this order */
    set(list, { pop = true } = {}) { const next = (list || []).filter((n) => setupsOf(json)[n]); if (!same(next, on)) { on.splice(0, on.length, ...next); apply({ pop }); } return api; },
    /** the people of the setups on: [{ who, spot, at, turn, act, pose, look, setup }] */
    people: () => setupPeople(json, on),
  };
  return {
    api,
    ready(s) { scene = s; },
    tick(t, dt) {
      for (const [g, a] of anims) {
        a.t = Math.min(1, a.t + dt / POP);
        const k = a.to ? ease(a.t) : 1 - ease(a.t);
        g.scale.setScalar(sizeOf(g) * Math.max(0.01, k));
        if (a.t >= 1) { anims.delete(g); g.visible = !!a.to; g.scale.setScalar(sizeOf(g)); lamps(); }
      }
    },
  };
}

export default {
  id: "setups",
  fields: { setups: { check: checkSetups } },
  check: checkScene,
  build(root, json, api) { return createSetups(root, json, (item) => api.place(item)); },
};
