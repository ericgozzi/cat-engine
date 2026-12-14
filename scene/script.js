// A script: a piece of story as boxes joined by arrows, a file of its own (scripts/greet.json; the editor's 🧩
// Scripts). A world plays it: runScript(world, script). It reads top to bottom: a "when" box starts a chain (when the
// script is played, when something is tapped, every so often); each box after it does one thing (walk somewhere, do a
// move, say something, wait…) and then the boxes its arrows go to start (all of them: a chain can fork). Some boxes
// have more than one way out (if it's night: yes / no; walking: once they're there, and as they set off), and "wait
// for all" has more than one way in (it goes on once something's come in by each). 🏁 End: the script is done.
// scriptToJs(script) writes the same as plain JavaScript (the editor's ⤓ As code): scripts/greet.js.
//
//   {
//     "id": "greet", "badge": { "emoji": "👋" }, "label": "Greet",
//     "nodes": [
//       { "id": "start1", "type": "start", "at": [0, 0] },
//       { "id": "walk1", "type": "walk", "who": "fox", "to": "bench", "at": [0, 140] },
//       { "id": "say1", "type": "say", "who": "fox", "text": "What a day!", "at": [0, 280] }
//     ],
//     "links": [{ "from": "start1", "to": "walk1" }, { "from": "walk1", "to": "say1" }]
//   }
//
// A link says which way out ("out", else the box's first) and which way in ("in", else the first): { "from": "n",
// "out": "no", "to": "m" }, { "from": "a", "to": "all1", "in": "in2" }. at: where the editor draws the box.
//
// inputs: what the one who plays it says (a world's story, in its 📜 box), each with a default:
//   "inputs": [{ "name": "friend", "kind": "who", "default": "cat" }, { "name": "greeting", "kind": "text", "default": "Hi" }]
// A box's setting uses one with $: "who": "$friend" (the input itself), "text": "$greeting, $friend!" (in the text).
// scene: the scene it's made for ("scenes/house.json"): the editor tries it there.

import { badgeText } from "../core/badge.js";

const F = (key, label, kind, more = {}) => ({ key, label, kind, ...more });
/** Where on someone a thing can be attached (an Attach box's choices; person.bone takes them). */
export const BONES = ["right hand", "left hand", "head", "back", "hips", "right foot", "left foot"];
/** "hat: cowboy, top: hawaiian" → { hat: "cowboy", top: "hawaiian" } (a Wear box's clothes). */
export function clothesOf(text) {
  const out = {};
  for (const bit of String(text || "").split(/[,;]/)) { const [k, v] = bit.split(":").map((x) => x?.trim()); if (k && v) out[k] = v; }
  return out;
}
/**
 * What a box can be: its icon (Lucide's name), label, group (its colour: when / someone / world / camera / flow), its settings
 * (fields: key, label, kind, default; optional: it may be left empty; more: shown only when the box is opened up),
 * its ways out (outs: [{ id, label }]; none said: one, "next") and in (ins; none said: one, "in"; a "when": none).
 * A field's kind says what goes in it: "who" (someone: a cast member, an animal's name, anyone), "where" (a spot, a
 * place, a thing, a room, or "x, z"), "thing", "lamp", "move", "camera", "animal", "tappable", "text", "number",
 * "bool", "color".
 */
export const SCRIPT_NODES = {
  // ── when: a chain starts ──
  start: { group: "when", icon: "play", label: "When it starts", fields: [] },
  tap: { group: "when", icon: "pointer", label: "When tapped", fields: [F("on", "What (empty: anything)", "tappable", { optional: true })] },
  every: { group: "when", icon: "repeat", label: "Every…", fields: [F("seconds", "Seconds", "number", { default: 10 })] },
  heard: { group: "when", icon: "radio", label: "When a signal comes", fields: [F("signal", "Signal", "text", { default: "go" })] },

  // ── someone ──
  appear: {
    group: "someone", only: "script", icon: "sparkles", label: "Someone comes in",
    fields: [F("who", "Who", "who"), F("where", "Where (empty: by the door)", "where", { optional: true }), F("animal", "As (an animal)", "animal", { optional: true, more: true }),
      F("model", "As a model (content/models/….glb)", "model", { optional: true, more: true })],
  },
  walk: {
    group: "someone", only: "script", icon: "footprints", label: "Walk to",
    fields: [F("who", "Who", "who"), F("to", "Where", "where"), F("run", "Run", "bool", { default: false }),
      F("by", "Going by", "choice", { options: ["walk", "run", "cycle", "drive"], optional: true, more: true }),   // (by: the paths and lanes for it; empty: as Run says)
      F("speed", "Speed (m/s; empty: as they go by)", "number", { optional: true, more: true }),
      F("do", "Doing there (empty: what the spot says)", "move", { optional: true })],
    outs: [{ id: "next", label: "there" }, { id: "off", label: "setting off" }],
  },
  wear: {
    group: "someone", only: "script", icon: "shirt", label: "Wear",
    fields: [F("who", "Who", "who"), F("clothes", "Clothes (hat: cowboy, top: hawaiian…)", "text", { default: "hat: cowboy" }), F("animal", "As (an animal)", "animal", { optional: true, more: true })],
  },
  leave: { group: "someone", only: "script", icon: "hand", label: "Leaves", fields: [F("who", "Who", "who"), F("to", "Walking to (empty: just goes)", "where", { optional: true })] },
  do: {
    group: "someone", only: "script", icon: "music", label: "Do a move",
    fields: [F("who", "Who", "who"), F("move", "Move (several, \"disco, groove\": one of them)", "move", { default: "wave" }), F("for", "For (s; empty: keeps at it)", "number", { default: 2, optional: true })],
  },
  say: {
    group: "someone", only: "script", icon: "message-circle", label: "Say",
    fields: [F("who", "Who", "who"), F("text", "What", "text", { default: "Hello!", optional: true }), F("for", "For (s; empty: long enough to read it)", "number", { optional: true, more: true })],
  },
  face: { group: "someone", only: "script", icon: "rotate-cw", label: "Turn to face", fields: [F("who", "Who", "who"), F("to", "Towards", "where")] },
  // (phase 10: looking, reaching, holding)
  look: {
    group: "someone", only: "script", icon: "scan-eye", label: "Keep looking at",
    fields: [F("who", "Who", "who"), F("to", "At (someone, a thing, camera; empty: ahead again)", "where", { optional: true })],
  },
  reach: {
    group: "someone", only: "script", icon: "hand", label: "Reach for",
    fields: [F("who", "Who", "who"), F("to", "What (or where)", "where"), F("hand", "Hand (empty: the nearer)", "choice", { options: ["right", "left"], optional: true, more: true })],
  },
  hold: {
    group: "someone", only: "script", icon: "hand-grab", label: "Pick up",
    fields: [F("who", "Who", "who"), F("thing", "Thing", "thing"), F("hand", "Hand (empty: the nearer)", "choice", { options: ["right", "left"], optional: true, more: true })],
  },
  letgo: { group: "someone", only: "script", icon: "hand-helping", label: "Let go", fields: [F("who", "Who", "who")] },

  // ── the world ──
  show: { group: "world", icon: "eye-off", label: "Show / hide a thing", fields: [F("thing", "Thing", "thing"), F("show", "Shown", "bool", { default: true })] },
  play: { group: "world", icon: "film", label: "Play its animation", fields: [F("thing", "Thing", "thing"), F("animation", "Animation", "text")] },
  lamp: {
    group: "world", icon: "lightbulb", label: "A lamp",
    fields: [F("lamp", "Lamp", "lamp"), F("on", "On", "bool", { default: true }), F("color", "Colour (empty: as it is)", "color", { optional: true, more: true })],
  },
  door: {
    group: "world", icon: "door-open", label: "A door",
    fields: [F("door", "Door (or gate, shutters)", "door"), F("act", "It", "choice", { options: ["open", "close", "toggle"], default: "open" })],
  },
  move: {
    group: "world", icon: "move", label: "Move a thing",
    fields: [F("thing", "Thing", "thing"), F("to", "To (empty: where it is)", "where", { optional: true }), F("turn", "Turned (degrees)", "number", { optional: true, more: true }),
      F("size", "Size (1: as built)", "number", { optional: true, more: true }), F("color", "Colour", "color", { optional: true, more: true }), F("over", "Over (s)", "number", { default: 1 })],
  },
  // (phase 10: constraints)
  attach: {
    group: "world", icon: "link", label: "Attach a thing",
    fields: [F("thing", "Thing", "thing"), F("to", "To (someone, a thing; empty: off again)", "who", { optional: true }),
      F("bone", "Where on them", "choice", { options: BONES, default: "right hand" })],
  },
  aim: { group: "world", icon: "crosshair", label: "Keep facing", fields: [F("thing", "Thing", "thing"), F("to", "Towards (empty: stop)", "where", { optional: true })] },
  near: {
    group: "world", icon: "magnet", label: "Keep near",
    fields: [F("thing", "Thing", "thing"), F("to", "Who or what (empty: stop)", "where", { optional: true }), F("distance", "No farther than (m)", "number", { default: 1.5, more: true })],
  },
  weather: { group: "world", icon: "cloud", label: "Weather", fields: [F("clouds", "Clouds (0 clear … 1 overcast)", "number", { default: 0.8 }), F("over", "Over (s)", "number", { default: 3, more: true })] },
  time: { group: "world", icon: "clock", label: "Time of day", fields: [F("time", "Time", "text", { default: "21:30" }), F("over", "Over (s)", "number", { default: 3, more: true })] },

  // ── the camera ──
  camera: {
    group: "camera", icon: "video", label: "The camera",
    fields: [F("shot", "A camera (empty: follow)", "camera", { optional: true }), F("follow", "Follow (someone; neither: home)", "who", { optional: true }),
      F("on", "Close on (someone)", "who", { optional: true, more: true }), F("frame", "How close", "choice", { options: ["closeup", "portrait", "full", "wide"], optional: true, more: true }),
      F("zoom", "Zoom (times)", "number", { optional: true, more: true }), F("turn", "Go round (degrees)", "number", { optional: true, more: true })],
  },

  // ── a world's story: the scripts, one after the other ──
  script: {
    group: "story", only: "world", icon: "scroll-text", label: "Play a script",
    fields: [F("script", "Script", "script")],   // (ways out: how it can end; the editor writes them in, ends: [names])
  },

  // ── wait / choose ──
  signal: { group: "flow", icon: "megaphone", label: "Send a signal", fields: [F("signal", "Signal", "text", { default: "go" })] },
  wait: { group: "flow", icon: "hourglass", label: "Wait", fields: [F("seconds", "Seconds", "number", { default: 1 })] },
  chance: { group: "flow", icon: "dices", label: "By chance", fields: [F("percent", "Yes, % of the time", "number", { default: 50 })], outs: [{ id: "yes", label: "yes" }, { id: "no", label: "no" }] },
  night: { group: "flow", icon: "moon", label: "If it's night", fields: [], outs: [{ id: "yes", label: "yes" }, { id: "no", label: "no" }] },
  // (an input as it was given: "If $guestHome is yes")
  if: {
    group: "flow", icon: "split", label: "If…",
    fields: [F("value", "This ($an input)", "text"), F("is", "Is", "text", { default: "yes", optional: true })],
    outs: [{ id: "yes", label: "yes" }, { id: "no", label: "no" }],
  },
  all: { group: "flow", icon: "pause", label: "Wait for all", fields: [F("count", "Ways in", "number", { default: 2 })], ins: "count" },
  end: { group: "flow", icon: "flag", label: "End", fields: [F("as", "How it ended (empty: done)", "text", { optional: true })], outs: [] },
};
export const SCRIPT_GROUPS = { when: "When", story: "Scripts", someone: "Someone", world: "The world", camera: "The camera", flow: "Wait / choose" };
/** The boxes a script has (for: "script"), or a world's story ("world"): only says which, else both. */
export const boxesFor = (kind) => Object.keys(SCRIPT_NODES).filter((t) => !SCRIPT_NODES[t].only || SCRIPT_NODES[t].only === kind);

/** A box's settings as they'll be used: its own, else its fields' defaults; with values: its $inputs, filled in. */
export function nodeSettings(node, values = null) {
  const out = {};
  for (const f of SCRIPT_NODES[node.type]?.fields || []) {
    const v = node[f.key] ?? older(node, f.key) ?? f.default;
    out[f.key] = values ? fill(v, values) : v;
  }
  return out;
}
// (Someone comes in's where and Time of day's time were "at" once, which is also where the editor draws a box: a file
// that says one in words, "at": "bench", still reads)
const OLDER = { appear: "where", time: "time" };
const older = (node, key) => (OLDER[node.type] === key && typeof node.at === "string" ? node.at : undefined);
const REF = /\$([A-Za-z_]\w*)/g;
/** A setting with $inputs in it, filled in: "$friend" → the input itself (a number stays one); "Hi $friend!" → text. */
export function fill(v, values) {
  if (typeof v !== "string" || !v.includes("$")) return v;
  const whole = /^\$([A-Za-z_]\w*)$/.exec(v);
  if (whole && whole[1] in values) return values[whole[1]];
  return v.replace(REF, (m, name) => (name in values && values[name] != null ? String(values[name]) : m));
}
/** The $inputs a setting uses: ["friend"] */
export const refsOf = (v) => (typeof v === "string" ? [...v.matchAll(REF)].map((m) => m[1]) : []);
/** A script's inputs: [{ name, kind, default }] */
export const inputsOf = (script) => (Array.isArray(script?.inputs) ? script.inputs.filter((i) => i && typeof i.name === "string") : []);
/** What a script plays with: its inputs' defaults, and what it's given (given: { name: value }; "" or none: the default). */
export function inputValues(script, given = {}) {
  const out = {};
  for (const i of inputsOf(script)) out[i.name] = given?.[i.name] !== undefined && given[i.name] !== "" ? given[i.name] : i.default ?? "";
  return out;
}
const INPUT_KINDS = ["who", "where", "thing", "lamp", "move", "camera", "animal", "door", "model", "text", "number"];
/** What a box still needs: the labels of its fields that aren't optional and aren't set (nor have a default). */
export function missingFields(node) {
  return (SCRIPT_NODES[node.type]?.fields || []).filter((f) => !f.optional && f.kind !== "bool" && (node[f.key] ?? f.default ?? "") === "").map((f) => f.label);
}
/** A box's ways out: [{ id, label }] (one: "next"; an end: none; ▶ a script: how it can end, its ends). */
export function outsOf(node) {
  if (node?.type === "script" && node.ends?.length > 1) return node.ends.map((e) => ({ id: e === "done" ? "next" : e, label: e }));
  return SCRIPT_NODES[node?.type]?.outs || [{ id: "next", label: "" }];
}
/** A box's ways in: ["in"], or ["in1", "in2", …] (wait for all: as many as it says), or [] (a when). */
export function insOf(node) {
  const def = SCRIPT_NODES[node?.type];
  if (!def || def.group === "when") return [];
  if (def.ins) return Array.from({ length: Math.max(2, Math.min(8, Math.round(Number(nodeSettings(node)[def.ins]) || 2))) }, (_, i) => `in${i + 1}`);
  return ["in"];
}
/** How a script can end: the names of its end boxes (none named: "done"). A world's ▶ box goes on by each. */
export function endingsOf(script) {
  const out = new Set();
  for (const n of script?.nodes || []) if (n.type === "end") out.add(n.as || "done");
  return out.size ? [...out] : ["done"];
}

/** Problems with a script: [{ path, message }] (the dev server checks the files with it, and the editor). */
export function validateScript(script) {
  const out = [];
  const err = (path, message) => out.push({ path, message });
  if (!script || typeof script !== "object" || Array.isArray(script)) return [{ path: "", message: "a script is { nodes: […], links: […] }" }];
  const nodes = Array.isArray(script.nodes) ? script.nodes : (err("nodes", "should be a list"), []);
  const ids = new Map();
  nodes.forEach((n, i) => {
    const p = `nodes[${i}]`;
    if (typeof n?.id !== "string" || !n.id) return err(`${p}.id`, "missing");
    if (ids.has(n.id)) err(`${p}.id`, `two boxes called ${n.id}`);
    ids.set(n.id, n);
    if (!SCRIPT_NODES[n.type]) err(`${p}.type`, `one of ${Object.keys(SCRIPT_NODES).join(", ")}`);
  });
  if (script.links !== undefined && !Array.isArray(script.links)) err("links", "should be a list");
  if (script.scene !== undefined && typeof script.scene !== "string") err("scene", "the scene it plays in: its file, \"scenes/house.json\"");
  // its inputs, and the $inputs the boxes use
  if (script.inputs !== undefined && !Array.isArray(script.inputs)) err("inputs", "should be a list: [{ name, kind, default }]");
  const inputs = new Set();
  (Array.isArray(script.inputs) ? script.inputs : []).forEach((i, k) => {
    if (typeof i?.name !== "string" || !/^[A-Za-z_]\w*$/.test(i.name)) return err(`inputs[${k}].name`, "letters, numbers and _ (a box uses it as $name)");
    if (inputs.has(i.name)) err(`inputs[${k}].name`, `two inputs called ${i.name}`);
    inputs.add(i.name);
    if (i.kind !== undefined && !INPUT_KINDS.includes(i.kind)) err(`inputs[${k}].kind`, `one of ${INPUT_KINDS.join(", ")}`);
  });
  nodes.forEach((n, i) => {
    for (const f of SCRIPT_NODES[n?.type]?.fields || []) for (const r of refsOf(n[f.key] ?? older(n, f.key))) if (!inputs.has(r)) err(`nodes[${i}].${f.key}`, `no input called ${r} (the script's inputs: ${[...inputs].join(", ") || "none"})`);
  });
  (Array.isArray(script.links) ? script.links : []).forEach((l, i) => {
    const p = `links[${i}]`;
    for (const end of ["from", "to"]) if (!ids.has(l?.[end])) err(`${p}.${end}`, `no box called ${l?.[end]}`);
    const from = ids.get(l?.from), to = ids.get(l?.to);
    if (from && SCRIPT_NODES[from.type] && l.out !== undefined && !outsOf(from).some((o) => o.id === l.out)) err(`${p}.out`, `${from.type} goes out by ${outsOf(from).map((o) => o.id).join(" or ") || "nothing (it's the end)"}`);
    if (to && SCRIPT_NODES[to.type]?.group === "when") err(`${p}.to`, "a when box starts a chain: nothing goes into it");
    else if (to && SCRIPT_NODES[to.type] && l.in !== undefined && !insOf(to).includes(l.in)) err(`${p}.in`, `${to.type} comes in by ${insOf(to).join(" or ")}`);
  });
  return out;
}

// the arrows by where they come from: id → { out → [{ to, in }] }
function wiring(script) {
  const nodes = new Map((script?.nodes || []).map((n) => [n.id, n]));
  const after = new Map();
  for (const l of script?.links || []) {
    const from = nodes.get(l.from), to = nodes.get(l.to);
    if (!from || !to) continue;
    const out = l.out ?? outsOf(from)[0]?.id ?? "next", ways = after.get(l.from) || {};
    (ways[out] ??= []).push({ to: l.to, in: l.in ?? insOf(to)[0] ?? "in" });
    after.set(l.from, ways);
  }
  return { nodes, after };
}

/**
 * Play a script in a world (the easy API's: engine/api/world.js) → { done, stop() }. done: a promise of how it
 * ended (an end box's name, else "done" once every chain it started has stopped); its tap and every boxes stop
 * then too. Every box that's started: onStep({ node, state: "start" | "done" | "error", error }) (a log, the editor
 * lighting it up). A box that fails (a name that isn't there) stops its chain there and says why; the others go on.
 * One that's interrupted (someone was told something newer) stops quietly.
 */
export function runScript(world, script, { onStep = () => {}, scripts = null, onInner = null, inputs = {}, random = Math.random } = {}) {
  const values = inputValues(script, inputs);
  const { nodes, after } = wiring(script);
  let stopped = false, running = 0, finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const offs = [], arrived = new Map();   // (wait for all: id → the ways in something's come by)
  const ctx = { scripts, onInner, random, children: new Set() };   // (▶ a script: the ones playing now, stopped with this one)
  // (the frames gone by: a loop that waits for something, a wait, a walk, goes on for ever; one that doesn't, stops)
  let frames = 0;
  const counting = world.every(() => { frames++; });
  const end = (how) => {
    if (stopped) return;
    stopped = true;
    counting?.();
    for (const off of offs) off();
    offs.length = 0;
    for (const c of ctx.children) c.stop();
    finish(how);
  };
  const settle = () => { if (!stopped && running === 0 && !offs.length) end("done"); };

  const go = (id, out, depth) => { for (const w of after.get(id)?.[out] || []) run(w.to, w.in, depth + 1); };
  async function run(id, way, depth = 0) {
    const node = nodes.get(id);
    if (stopped || !node || depth > 500) return;   // (a loop of boxes with nothing to wait on: stops; depth: boxes since a frame went by)
    if (node.type === "all") {
      const got = arrived.get(id) || new Set();
      got.add(way);
      arrived.set(id, got);
      if (!insOf(node).every((i) => got.has(i))) return;
      arrived.delete(id);
    }
    running++;
    onStep({ node, state: "start" });
    try {
      if (node.type === "end") { onStep({ node, state: "done" }); return end(node.as || "done"); }
      const before = frames;
      const out = await act(world, node, nodeSettings(node, values), (early) => go(id, early, depth), ctx);
      if (stopped) return;
      onStep({ node, state: "done" });
      go(id, out ?? outsOf(node)[0]?.id, frames > before ? 0 : depth);
    } catch (error) {
      if (!stopped && error?.name !== "Interrupted") { onStep({ node, state: "error", error }); console.warn(`script: ${node.type} (${node.id}): ${error.message}`); }
    } finally { running--; queueMicrotask(settle); }
  }
  const fire = (node) => { if (stopped) return; onStep({ node, state: "start" }); onStep({ node, state: "done" }); go(node.id, "next", 0); };

  for (const node of nodes.values()) {
    const s = nodeSettings(node, values);
    if (node.type === "tap") offs.push(world.on("tap", (e) => { if (!s.on || e.thing?.name === s.on || e.character?.name === s.on) fire(node); }));
    if (node.type === "heard") offs.push(world.on("signal", (e) => { if (e?.name === (s.signal || "go")) fire(node); }));   // (📡 another script's 📣, or the app's world.emit("signal", { name }))
    if (node.type === "every") {
      const secs = Math.max(0.1, Number(s.seconds) || 10);
      let t = 0;
      offs.push(world.every((dt) => { t += dt; if (t >= secs) { t -= secs; fire(node); } }));
    }
  }
  // (the first frame: everyone's there); nothing to start and nothing to wait for: it's done at once
  const starts = [...nodes.values()].filter((n) => n.type === "start");
  running++;
  world.wait(0).then(() => { for (const n of starts) fire(n); running--; queueMicrotask(settle); });
  return { done, stop: () => end("stopped") };
}

// one box: what it does → its way out (a box with two: which one), or nothing (its first). early(out): its other
// way out, now (walking: as they set off). ctx: what a world's story plays its scripts with
async function act(world, node, s, early, ctx) {
  const who = () => world.character(need(s.who, "who"));
  switch (node.type) {
    case "appear": {
      const p = world.character(need(s.who, "who"), { ...(s.animal ? { animal: s.animal } : {}), ...(s.model ? { model: s.model } : {}), ...(s.where ? { at: where(s.where) } : {}) });
      if (s.where) p.teleport(where(s.where));
      return void (await p.show());
    }
    case "walk": {
      const w = who().walkTo(where(need(s.to, "where")), { by: s.by || (s.run ? "run" : "walk"), ...(Number(s.speed) > 0 ? { speed: Number(s.speed) } : {}), ...(s.do ? { do: s.do } : {}) });
      early("off");
      return void (await w);
    }
    case "wear": { const look = clothesOf(s.clothes); if (s.animal) look.animal = s.animal; return void who().wear(look); }
    case "leave": { const p = who(); if (s.to) await p.walkTo(where(s.to)); return void (await p.hide()); }
    case "do": return void (await who().do(oneOf(need(s.move, "which move"), ctx.random), Number(s.for) > 0 ? { for: Number(s.for) } : {}));
    case "say": return void (await who().say(s.text ?? "", Number(s.for) > 0 ? { for: Number(s.for) } : {}));
    case "face": return void (await who().face(where(need(s.to, "at what"))));
    case "look": return void who().lookAt(s.to ? where(s.to) : null);
    case "reach": return void (await who().reach(where(need(s.to, "what")), { hand: s.hand || undefined }));
    case "hold": return void (await who().hold(need(s.thing, "which thing"), { hand: s.hand || undefined }));
    case "letgo": return void (await who().letGo());
    case "attach": { const t = world.thing(need(s.thing, "which thing")); return void (s.to ? t.attachTo(s.to, { bone: s.bone || "right hand" }) : t.detach()); }
    case "aim": return void world.thing(need(s.thing, "which thing")).aimAt(s.to ? where(s.to) : null);
    case "near": { const far = Number(s.distance) > 0 ? Number(s.distance) : 1.5; return void world.thing(need(s.thing, "which thing")).keepNear(s.to ? where(s.to) : null, { max: far, min: far / 2 }); }
    case "show": { const t = world.thing(need(s.thing, "which thing")); return void (await (s.show === false ? t.hide() : t.show())); }
    case "play": return void world.thing(need(s.thing, "which thing")).play(need(s.animation, "which animation"));
    case "lamp": {
      const l = world.lamp(need(s.lamp, "which lamp"));
      if (s.on === false) return void (await l.off());
      if (s.color) await l.set({ color: s.color, over: 0 });
      return void (await l.on());
    }
    case "time": return void (await world.time(need(s.time, "what time"), { over: Number(s.over) || 0 }));
    case "door": { const d = world.door(need(s.door, "which door")); return void (s.act === "close" ? d.close() : s.act === "toggle" ? d.toggle() : d.open()); }
    case "move": {
      const t = world.thing(need(s.thing, "which thing")), over = Math.max(0, Number(s.over) || 0), all = [];
      if (s.to) all.push(t.moveTo(where(s.to), { over }));
      if (s.turn !== undefined && s.turn !== "") all.push(t.turnTo(Number(s.turn), { over }));
      if (Number(s.size) > 0) all.push(t.scaleTo(Number(s.size), { over }));
      if (s.color) all.push(t.color(s.color, { over }));
      return void (await Promise.all(all));
    }
    case "weather": return void (await world.clouds(Math.min(1, Math.max(0, Number(s.clouds) || 0)), { over: Number(s.over) || 0 }));
    case "signal": return void world.emit("signal", { name: s.signal || "go" });
    case "camera": {
      if (!world.camera) return;   // (a world with no screen)
      if (s.shot) return void (await world.camera.goTo(s.shot));
      if (s.on) return void (await world.camera.focus(world.character(s.on), { shot: s.frame || "portrait" }));   // (🎥 close on someone)
      if (s.follow) return void world.camera.follow(world.character(s.follow));
      if (Number(s.zoom) > 0 || Number(s.turn)) { const all = []; if (Number(s.zoom) > 0) all.push(world.camera.zoom(Number(s.zoom))); if (Number(s.turn)) all.push(world.camera.turn(Number(s.turn))); return void (await Promise.all(all)); }
      return void (await world.camera.home());
    }
    case "wait": return void (await world.wait(Math.max(0, Number(s.seconds) || 0)));
    case "chance": return ctx.random() * 100 < (Number.isFinite(Number(s.percent)) ? Number(s.percent) : 50) ? "yes" : "no";
    case "night": return world.night > 0.5 ? "yes" : "no";
    case "if": return same(s.value, s.is) ? "yes" : "no";
    case "all": return;
    case "script": {
      const file = need(s.script, "which script");
      if (!ctx.scripts) throw new Error("this world can't load scripts (runScript's scripts: file → the script)");
      const it = await ctx.scripts(file);
      let how;
      const given = node.with || {};   // (what it's given: its inputs)
      if (typeof it === "function") how = await it(world, inputValues({ inputs: Object.keys(given).map((name) => ({ name })) }, given));   // (a script written as code)
      else {
        const r = runScript(world, it, { scripts: ctx.scripts, onInner: ctx.onInner, random: ctx.random, inputs: given, onStep: (e) => ctx.onInner?.({ ...e, script: file }) });
        ctx.children.add(r);
        try { how = await r.done; } finally { ctx.children.delete(r); }
        if (how === "stopped") throw Object.assign(new Error(`${file}: stopped`), { name: "Interrupted" });
      }
      const ways = outsOf(node).map((o) => o.id), id = (how ?? "done") === "done" ? "next" : how;
      return ways.includes(id) ? id : ways[0];
    }
    default: throw new Error(`no box called ${node.type}`);
  }
}
/**
 * Where a script leaves everyone, worked out from its boxes without playing it (a page that puts people straight where
 * a script would have walked them: a house opened in the middle of dinner, a cut in a film) → { [who]: { at, act,
 * shown } }. at: where they are (a spot's name, [x, z], or as the input gave it; none: where they were); act: what
 * they keep doing (null: what the spot says; "idle" after a move that lasts so long); shown: false once they've left.
 * It follows the arrows from the When it starts boxes with these inputs: If… as they say, By chance the likelier way
 * (yes at 50 %), If it's night by `night`; walking, what they do as they set off comes before where they end up. Taps
 * and every… are left out (they happen later, if ever), and so are the scripts a ▶ box plays.
 */
export function restsOf(script, inputs = {}, { night = false } = {}) {
  const values = inputValues(script, inputs), { nodes, after } = wiring(script), out = {}, seen = new Set();
  const put = (who, bits) => { if (who) out[who] = { at: null, act: null, shown: true, ...out[who], ...bits }; };
  const visit = (id) => {
    const n = nodes.get(id);
    if (!n || seen.has(id)) return;
    seen.add(id);
    const s = nodeSettings(n, values);
    let ways = outsOf(n).map((o) => o.id);
    switch (n.type) {
      case "appear": put(s.who, { shown: true, ...(s.where ? { at: where(s.where) } : {}) }); break;
      case "walk": ways = ["off", "next"]; put(s.who, { at: where(s.to), act: s.do || null, shown: true }); break;
      case "leave": put(s.who, { ...(s.to ? { at: where(s.to) } : {}), shown: false }); break;
      case "do": put(s.who, { act: Number(s.for) > 0 ? "idle" : oneOf(s.move, () => 0) }); break;
      case "if": ways = [same(s.value, s.is) ? "yes" : "no"]; break;
      case "chance": ways = [(Number.isFinite(Number(s.percent)) ? Number(s.percent) : 50) >= 50 ? "yes" : "no"]; break;
      case "night": ways = [night ? "yes" : "no"]; break;
      case "end": return;
    }
    for (const w of ways) for (const l of after.get(id)?.[w] || []) visit(l.to);
  };
  for (const n of nodes.values()) if (n.type === "start") for (const l of after.get(n.id)?.next || []) visit(l.to);
  return out;
}
/**
 * Play a script, boxes or code (a script's file as a page imports it: the .json's object, or the .js's function) →
 * { done, stop() }, as runScript. Code can't be stopped half way: stop() only says it's done.
 */
export function playScript(world, script, opts = {}) {
  if (typeof script !== "function") return runScript(world, script, opts);
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  Promise.resolve().then(() => script(world, inputValues({ inputs: Object.keys(opts.inputs || {}).map((name) => ({ name })) }, opts.inputs || {})))
    .then((how) => finish(how ?? "done"), (e) => { if (e?.name !== "Interrupted") console.warn(`script: ${e?.message || e}`); finish("failed"); });
  return { done, stop: () => finish("stopped") };
}
/**
 * A project's scripts/index.js, from the files in the folder (["dinner.json", "raid.js"]): each one imported, and
 * SCRIPTS by name, for its pages (playScript(world, SCRIPTS.dinner)). A name with both: the boxes (.json). The engine's
 * server writes it again when the folder changes; `cat-engine test` checks it's as it should be.
 */
export function scriptsIndexText(files) {
  const byId = new Map();
  for (const f of [...files].sort()) {
    const m = /^([A-Za-z_$][\w$]*)\.(json|js)$/.exec(f);
    if (!m || f === "index.js") continue;
    if (!byId.has(m[1]) || m[2] === "json") byId.set(m[1], m[2]);
  }
  const ids = [...byId.keys()].sort(), local = (id) => `${id}_`;
  return [
    "// The project's scripts (this folder), by name: what its pages play, playScript(world, SCRIPTS.dinner, { inputs }).",
    "// Written by the engine's server whenever a script is added, renamed or deleted: don't change it by hand.",
    ...ids.map((id) => `import ${local(id)} from "./${id}.${byId.get(id)}"${byId.get(id) === "json" ? ' with { type: "json" }' : ""};`),
    "",
    `export const SCRIPTS = { ${ids.map((id) => `${id}: ${local(id)}`).join(", ")} };`,
    "",
  ].join("\n");
}
/** A random() that's the same every time for a seed (🎲 by chance, in a video: it plays the same way each time). */
export function seededRandom(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A move, or one of several ("disco, groove, twist": one of them, by random()). */
export function oneOf(moves, random = Math.random) {
  const list = String(moves).split(",").map((m) => m.trim()).filter(Boolean);
  return list.length > 1 ? list[Math.min(list.length - 1, Math.floor(random() * list.length))] : list[0] ?? moves;
}
/** If…: the same, as text ("yes" and " yes", 2 and "2"; nothing and ""). */
export const same = (a, b) => String(a ?? "").trim() === String(b ?? "").trim();
const need = (v, what) => { if (v === undefined || v === null || v === "") throw new Error(`${what}? (nothing's said)`); return v; };
// ("1.5, 2": a point [x, z]; else a name)
const where = (v) => (typeof v === "string" && /^\s*-?[\d.]+\s*,\s*-?[\d.]+\s*$/.test(v) ? v.split(",").map(Number) : v);

// ── as code ──

/**
 * The script as plain JavaScript (scripts/<id>.js): export default async function (world) { … }, which does what
 * runScript does, the easy API's way (await fox.walkTo("bench")). → the code. A chain is lines one after the other;
 * a fork, things at once (Promise.all); a choice, if / else; a box more than one arrow comes into, a function of its
 * own (called from each). Taps and every…: listeners, taken off once it's done. Run it: await greet(world).
 */
export function scriptToJs(script, { name = script?.id || "script" } = {}) {
  const { nodes, after } = wiring(script);
  const into = new Map();
  for (const ways of after.values()) for (const list of Object.values(ways)) for (const w of list) into.set(w.to, (into.get(w.to) || 0) + 1);
  const fn = (id) => `box_${String(id).replace(/\W/g, "_")}`;
  const own = new Set([...nodes.values()].filter((n) => into.get(n.id) > 1 || n.type === "all").map((n) => n.id));   // (a function of its own)
  const ins = inputsOf(script), param = new Map(ins.map((i, k) => [i.name, jsName(i.name, k)]));
  // a setting as an expression: "$friend" → friend, "Hi $friend!" → `Hi ${friend}!`, else as it is
  const S = (v) => {
    if (typeof v !== "string" || !refsOf(v).some((r) => param.has(r))) return JSON.stringify(v);
    const whole = /^\$([A-Za-z_]\w*)$/.exec(v);
    if (whole && param.has(whole[1])) return param.get(whole[1]);
    return "`" + v.replace(/[`\\]/g, "\\$&").replace(/\$\{/g, "\\${").replace(/\$([A-Za-z_]\w*)/g, (m, r) => (param.has(r) ? "${" + param.get(r) + "}" : m)) + "`";
  };
  const lines = [], defs = [];
  const v = (n) => nodeSettings(n);
  // walkTo's options: { by } or { run }, and { do }
  const walkOpts = (s) => {
    const o = [...(s.by && s.by !== "walk" ? [`by: ${S(s.by)}`] : s.run ? ["run: true"] : []), ...(Number(s.speed) > 0 ? [`speed: ${Number(s.speed)}`] : []), ...(s.do ? [`do: ${S(s.do)}`] : [])];
    return o.length ? `, { ${o.join(", ")} }` : "";
  };

  // what one box does, as lines (ind: its indent)
  function action(n, ind) {
    const s = v(n), who = `who(${S(n.who ?? "")})`, at = (x) => (refsOf(x).length ? S(x) : S(where(x)));
    const say = (t) => lines.push(`${ind}${t}`);
    switch (n.type) {
      case "appear":
        if (s.model) say(`world.character(${S(n.who ?? "")}, { model: ${S(s.model)} });`);
        say(`${who}${s.animal ? ".wear({ animal: " + S(s.animal) + " })" : ""};`);
        if (s.where) say(`${who}.teleport(${at(s.where)});`);
        return say(`await ${who}.show();`);
      case "walk": return say(`await ${who}.walkTo(${at(s.to)}${walkOpts(s)});`);
      case "wear": { const look = { ...clothesOf(s.clothes), ...(s.animal ? { animal: s.animal } : {}) }; return say(`${who}.wear(${JSON.stringify(look)});`); }
      case "leave": if (s.to) say(`await ${who}.walkTo(${at(s.to)});`); return say(`await ${who}.hide();`);
      case "door": return say(`world.door(${S(s.door)}).${s.act === "close" ? "close" : s.act === "toggle" ? "toggle" : "open"}();`);
      case "move": {
        const t = `world.thing(${S(s.thing)})`, o = `{ over: ${Number(s.over) || 0} }`, all = [];
        if (s.to) all.push(`${t}.moveTo(${at(s.to)}, ${o})`);
        if (s.turn !== undefined && s.turn !== "") all.push(`${t}.turnTo(${Number(s.turn)}, ${o})`);
        if (Number(s.size) > 0) all.push(`${t}.scaleTo(${Number(s.size)}, ${o})`);
        if (s.color) all.push(`${t}.color(${S(s.color)}, ${o})`);
        return say(all.length > 1 ? `await Promise.all([${all.join(", ")}]);` : all.length ? `await ${all[0]};` : `// (it says nothing to do)`);
      }
      case "weather": return say(`await world.clouds(${Number(s.clouds) || 0}, { over: ${Number(s.over) || 0} });`);
      case "signal": return say(`world.emit("signal", { name: ${S(s.signal || "go")} });`);
      case "do": {
        const move = refsOf(s.move).length || String(s.move).includes(",") ? `oneOf(${S(s.move)})` : S(s.move);   // (one of several: an input may be a list)
        return say(`await ${who}.do(${move}${Number(s.for) > 0 ? `, { for: ${Number(s.for)} }` : ""});`);
      }
      case "say": return say(`await ${who}.say(${S(s.text ?? "")}${Number(s.for) > 0 ? `, { for: ${Number(s.for)} }` : ""});`);
      case "face": return say(`await ${who}.face(${at(s.to)});`);
      case "look": return say(`${who}.lookAt(${s.to ? at(s.to) : "null"});`);
      case "reach": return say(`await ${who}.reach(${at(s.to)}${s.hand ? `, { hand: ${S(s.hand)} }` : ""});`);
      case "hold": return say(`await ${who}.hold(${S(s.thing)}${s.hand ? `, { hand: ${S(s.hand)} }` : ""});`);
      case "letgo": return say(`await ${who}.letGo();`);
      case "attach": return say(s.to ? `world.thing(${S(s.thing)}).attachTo(${S(s.to)}, { bone: ${S(s.bone || "right hand")} });` : `world.thing(${S(s.thing)}).detach();`);
      case "aim": return say(`world.thing(${S(s.thing)}).aimAt(${s.to ? at(s.to) : "null"});`);
      case "near": { const far = Number(s.distance) > 0 ? Number(s.distance) : 1.5; return say(`world.thing(${S(s.thing)}).keepNear(${s.to ? at(s.to) : "null"}, { max: ${far}, min: ${far / 2} });`); }
      case "show": return say(`await world.thing(${S(s.thing)}).${s.show === false ? "hide" : "show"}();`);
      case "play": return say(`world.thing(${S(s.thing)}).play(${S(s.animation)});`);
      case "lamp":
        if (s.on === false) return say(`await world.lamp(${S(s.lamp)}).off();`);
        if (s.color) say(`await world.lamp(${S(s.lamp)}).set({ color: ${S(s.color)}, over: 0 });`);
        return say(`await world.lamp(${S(s.lamp)}).on();`);
      case "time": return say(`await world.time(${S(s.time)}, { over: ${Number(s.over) || 0} });`);
      case "camera":
        if (s.shot) return say(`await world.camera?.goTo(${S(s.shot)});`);
        if (s.on) return say(`await world.camera?.focus(who(${S(s.on)}), { shot: ${S(s.frame || "portrait")} });`);
        if (s.follow) return say(`world.camera?.follow(who(${S(s.follow)}));`);
        if (Number(s.zoom) > 0 || Number(s.turn)) return say(`await Promise.all([${[Number(s.zoom) > 0 ? `world.camera?.zoom(${Number(s.zoom)})` : "", Number(s.turn) ? `world.camera?.turn(${Number(s.turn)})` : ""].filter(Boolean).join(", ")}]);`);
        return say(`await world.camera?.home();`);
      case "wait": return say(`await world.wait(${Number(s.seconds) || 0});`);
      case "end": return say(`return end(${S(n.as || "done")});`);
      case "script": return say(`await play(${S(s.script ?? "")}${n.with && Object.keys(n.with).length ? `, ${JSON.stringify(n.with)}` : ""});`);
      default: return;
    }
  }
  // a box, then what comes after it (a chain: its lines; a fork: at once; a choice: if / else)
  function chain(id, ind, seen) {
    const n = nodes.get(id);
    if (!n) return;
    if (seen.has(id)) { lines.push(`${ind}await ${fn(id)}();   // (again)`); own.add(id); return; }
    seen = new Set(seen).add(id);
    lines.push(`${ind}// ${SCRIPT_NODES[n.type]?.label || n.type}`);
    const outs = after.get(id) || {};
    if (n.type === "chance" || n.type === "night" || n.type === "if") {
      const test = n.type === "night" ? "world.night > 0.5"
        : n.type === "if" ? `String(${S(v(n).value ?? "")}).trim() === String(${S(v(n).is ?? "")}).trim()`
        : `Math.random() * 100 < ${refsOf(v(n).percent).length ? `Number(${S(v(n).percent)})` : Number(v(n).percent)}`;
      lines.push(`${ind}if (${test}) {`);
      next(outs.yes, ind + "  ", seen);
      lines.push(`${ind}} else {`);
      next(outs.no, ind + "  ", seen);
      return lines.push(`${ind}}`);
    }
    if (n.type === "walk" && outs.off?.length) {   // (as they set off, and once they're there)
      const s = v(n);
      lines.push(`${ind}const ${fn(id)}_walk = who(${S(n.who ?? "")}).walkTo(${refsOf(s.to).length ? S(s.to) : S(where(s.to))}${walkOpts(s)});`);
      lines.push(`${ind}await Promise.all([`, `${ind}  ${fn(id)}_walk,`, `${ind}  (async () => {`);
      next(outs.off, ind + "    ", seen);
      lines.push(`${ind}  })(),`, `${ind}]);`);
    } else action(n, ind);
    next(outs.next, ind, seen);
  }
  function next(list = [], ind, seen) {
    const step = (w, i2) => (own.has(w.to) ? lines.push(`${i2}await ${fn(w.to)}(${nodes.get(w.to)?.type === "all" ? S(w.in) : ""});`) : chain(w.to, i2, seen));
    if (list.length === 1) return step(list[0], ind);
    if (!list.length) return;
    lines.push(`${ind}await Promise.all([`);
    for (const w of list) { lines.push(`${ind}  (async () => {`); step(w, ind + "    "); lines.push(`${ind}  })(),`); }
    lines.push(`${ind}]);`);
  }
  const body = (build) => { const at = lines.length; build(); return lines.splice(at); };

  // the boxes with a function of their own (more than one arrow in, a loop, wait for all): first, so the chains can call them
  const ownBody = (id) => {
    const n = nodes.get(id);
    if (n.type === "all") {
      const ins = insOf(n);
      return [`  // ⏸ Wait for all: on once something's come in by each (${ins.join(", ")})`, `  const ${fn(id)}_in = new Set();`, `  async function ${fn(id)}(way) {`,
        `    ${fn(id)}_in.add(way);`, `    if (${S(ins)}.some((w) => !${fn(id)}_in.has(w))) return;`, `    ${fn(id)}_in.clear();`,
        ...body(() => next(after.get(id)?.next, "    ", new Set([id]))), "  }"];
    }
    return [`  async function ${fn(id)}() {`, ...body(() => chain(id, "    ", new Set())), "  }"];
  };
  const starts = [...nodes.values()].filter((n) => n.type === "start");
  const triggers = [...nodes.values()].filter((n) => n.type === "tap" || n.type === "every" || n.type === "heard");
  const main = body(() => { for (const n of starts) next(after.get(n.id)?.next, "    ", new Set([n.id])); });
  const listen = triggers.flatMap((n) => {
    const s = v(n), b = body(() => next(after.get(n.id)?.next, "      ", new Set([n.id])));
    if (n.type === "heard") return [`  // When the signal ${S(s.signal || "go")} comes`, `  offs.push(world.on("signal", (e) => {`, `    if (e?.name !== ${S(s.signal || "go")}) return;`, "    (async () => {", ...b, "    })().catch(fail);", "  }));"];
    if (n.type === "tap") return [`  // When tapped${s.on ? `: ${s.on}` : ""}`, `  offs.push(world.on("tap", (e) => {`,
      ...(s.on ? [`    if (e.thing?.name !== ${S(s.on)} && e.character?.name !== ${S(s.on)}) return;`] : []), "    (async () => {", ...b, "    })().catch(fail);", "  }));"];
    return [`  // Every ${Number(s.seconds) || 10} s`, "  {", "    let t = 0;", `    offs.push(world.every((dt) => {`, `      t += dt;`, `      if (t < ${Number(s.seconds) || 10}) return;`, `      t -= ${Number(s.seconds) || 10};`,
      "      (async () => {", ...b.map((l) => "  " + l), "      })().catch(fail);", "    }));", "  }"];
  });
  // (a function's body can find a loop, and so another box with a function of its own: until there's none left)
  for (const made = new Set(); [...own].some((id) => !made.has(id));) {
    for (const id of [...own]) if (!made.has(id)) { made.add(id); defs.push(...ownBody(id)); }
  }

  const label = script?.label || name;
  return [
    `// ${badgeText(script) ? `${badgeText(script)} ` : ""}${label} · a script, as code (from ${name}.json: the editor's ⤓ As code). It does what the`,
    "// boxes do, with the engine's easy API (engine/api/README.md): change it as you like. A world plays it:",
    `//   import ${jsName(name)} from "./scripts/${name}.js";`,
    `//   const how = await ${jsName(name)}(world);   // ("done", or how its end box says it ended)`,
    // (a world's story: play(file) plays one of its scripts, → how it ended)
    // (its inputs: the second argument, each with its default)
    ...(ins.length ? [`// Its inputs: ${ins.map((i) => `${i.name}${i.kind ? ` (${i.kind})` : ""}`).join(", ")}. await ${jsName(name)}(world, { ${ins.map((i) => `${i.name}: …`).join(", ")} })`] : []),
    `export default async function ${jsName(name)}(world${ins.length ? `, { ${ins.map((i) => `${i.name === param.get(i.name) ? i.name : `${i.name}: ${param.get(i.name)}`} = ${JSON.stringify(i.default ?? "")}`).join(", ")} } = {}` : [...nodes.values()].some((n) => n.type === "script") ? ", { play }" : ""}) {`,
    "  const offs = [];   // (taps, every…: taken off once it's done)",
    "  let ended = null;",
    "  const end = (how) => { ended ??= how; for (const off of offs.splice(0)) off(); return ended; };",
    "  const fail = (e) => { if (e?.name !== \"Interrupted\") console.warn(e); };",
    "  const who = (name) => world.character(name);   // (someone: they come in the first time)",
    ...([...nodes.values()].some((n) => n.type === "do") ? ["  // (a move, or one of several: \"disco, groove\")", "  const oneOf = (moves) => { const l = String(moves).split(\",\").map((m) => m.trim()).filter(Boolean); return l[Math.floor(Math.random() * l.length)] ?? moves; };"] : []),
    ...defs,
    ...listen,
    ...(main.length ? ["  // ▶ When it's played", "  await (async () => {", ...main, "  })().catch(fail);"] : []),
    ...(triggers.length ? ["  // (it goes on hearing taps and every… until an end box: done then)", "  if (!ended) await new Promise((resolve) => offs.push(resolve));"] : []),
    "  return end(\"done\");",
    "}",
    "",
  ].join("\n");
}
// a name JavaScript allows, from someone's or a script's ("Mr. Fox" → mrFox)
function jsName(s, i = 0) {
  const n = String(s).replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")).replace(/^[^A-Za-z_$]+/, "");
  const RESERVED = /^(do|if|in|for|new|try|var|case|else|this|void|with|break|catch|class|const|super|throw|while|yield|delete|export|import|return|switch|typeof|default|extends|finally|continue|debugger|function|world|end|offs|fail|ended|who|oneOf)$/;
  return !n ? `someone${i + 1}` : RESERVED.test(n) ? `${n}_` : n[0].toLowerCase() + n.slice(1);
}
