// Scripts (engine/scene/script.js): boxes and arrows played in a world frame by frame without a screen, and the same
// script as code (scriptToJs), played the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../api/index.js";
import { validateScript, runScript, scriptToJs, SCRIPT_NODES, SCRIPT_GROUPS, outsOf, insOf, endingsOf } from "../index.js";

// (a frame each task, as a browser has them: a chain goes on to its next box between frames)
const play = async (world, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) { world.tick(1 / 30); await new Promise(setImmediate); } };
const world = () => createWorld({ format: 1, id: "here", ground: { w: 8, d: 8 }, spots: { bench: { at: [2, 1] } } });
const chain = (...boxes) => ({
  id: "test",
  nodes: boxes.map((n, i) => ({ id: `n${i}`, ...n })),
  links: boxes.slice(1).map((_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
});
const steps = (run) => run.map(({ node, state }) => `${node.id}:${state}`);
const asCode = async (script) => (await import(`data:text/javascript;base64,${Buffer.from(scriptToJs(script)).toString("base64")}`)).default;

test("every box has a group with a colour, fields with a key, a label and a kind; ways in and out", () => {
  for (const [type, n] of Object.entries(SCRIPT_NODES)) {
    assert.ok(SCRIPT_GROUPS[n.group], type);
    for (const f of n.fields) assert.ok(f.key && f.label && f.kind, `${type}.${f.key}`);
  }
  assert.deepEqual(outsOf({ type: "night" }).map((o) => o.id), ["yes", "no"]);
  assert.deepEqual(outsOf({ type: "walk" }).map((o) => o.id), ["next", "off"]);
  assert.deepEqual(outsOf({ type: "end" }), []);
  assert.deepEqual(insOf({ type: "start" }), []);
  assert.deepEqual(insOf({ type: "say" }), ["in"]);
  assert.deepEqual(insOf({ type: "all", count: 3 }), ["in1", "in2", "in3"]);
  assert.deepEqual(endingsOf({ nodes: [{ type: "end", as: "ate" }, { type: "end" }] }), ["ate", "done"]);
});

test("played: they walk to the bench, then say something, in that order; done once it's all done", async () => {
  const w = world(), log = [];
  const run = runScript(w, chain({ type: "start" }, { type: "walk", who: "fox", to: "bench" }, { type: "say", who: "fox", text: "Hi" }), { onStep: (e) => log.push(e) });
  let how = null;
  run.done.then((h) => { how = h; });
  await play(w, 10);
  const p = w.character("fox").position;
  assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01, `at ${p.x}, ${p.z}`);
  assert.deepEqual(steps(log), ["n0:start", "n0:done", "n1:start", "n1:done", "n2:start", "n2:done"]);
  assert.equal(how, "done");
});

test("walking: setting off goes on at once, there once they're there", async () => {
  const w = world(), log = [];
  w.character("fox", { at: [-3, -3] });   // (else they come in at the first spot: the bench)
  runScript(w, {
    nodes: [{ id: "s", type: "start" }, { id: "go", type: "walk", who: "fox", to: "bench" }, { id: "hi", type: "say", who: "fox", text: "Off I go" }, { id: "ok", type: "wait", seconds: 0 }],
    links: [{ from: "s", to: "go" }, { from: "go", out: "off", to: "hi" }, { from: "go", to: "ok" }],
  }, { onStep: (e) => log.push(e) });
  await play(w, 0.3);
  assert.ok(steps(log).includes("hi:start"), "said as they set off");
  assert.ok(!steps(log).includes("ok:start"), "not there yet");
  await play(w, 10);
  assert.ok(steps(log).includes("ok:done"));
});

test("wait for all goes on once something's come in by each way; an end box says how it ended", async () => {
  const w = world(), log = [];
  const run = runScript(w, {
    nodes: [{ id: "s", type: "start" }, { id: "a", type: "wait", seconds: 0.5 }, { id: "b", type: "wait", seconds: 2 }, { id: "all", type: "all" }, { id: "end", type: "end", as: "together" }],
    links: [{ from: "s", to: "a" }, { from: "s", to: "b" }, { from: "a", to: "all", in: "in1" }, { from: "b", to: "all", in: "in2" }, { from: "all", to: "end" }],
  }, { onStep: (e) => log.push(e) });
  let how = null;
  run.done.then((h) => { how = h; });
  await play(w, 1);
  assert.equal(how, null, "b isn't there yet");
  await play(w, 2);
  assert.equal(how, "together");
});

test("an if box goes one way; a bad name stops its chain and says why", async () => {
  const w = world(), errors = [];
  runScript(w, {
    nodes: [{ id: "s", type: "start" }, { id: "if", type: "night" }, { id: "day", type: "do", who: "cat", move: "nosuchmove" }, { id: "dark", type: "say", who: "cat", text: "zz" }],
    links: [{ from: "s", to: "if" }, { from: "if", out: "no", to: "day" }, { from: "if", out: "yes", to: "dark" }],
  }, { onStep: (e) => { if (e.state === "error") errors.push(e); } });
  await play(w, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].node.id, "day");
  assert.match(errors[0].error.message, /nosuchmove/);
});

test("every… fires again and again until stop()", async () => {
  const w = world();
  let waited = 0;
  const run = runScript(w, chain({ type: "every", seconds: 1 }, { type: "wait", seconds: 0 }), { onStep: (e) => { if (e.node.type === "wait" && e.state === "done") waited++; } });
  await play(w, 3.5);
  assert.equal(waited, 3);
  run.stop();
  await play(w, 3);
  assert.equal(waited, 3);
});

test("validateScript: a box that isn't one, two with one name, an arrow to nowhere, a way out or in it hasn't, an arrow into a when", () => {
  const bad = validateScript({
    nodes: [{ id: "a", type: "start" }, { id: "b", type: "dance!" }, { id: "c", type: "say" }, { id: "c", type: "wait" }, { id: "all", type: "all" }],
    links: [{ from: "a", to: "zz" }, { from: "c", out: "yes", to: "all" }, { from: "c", to: "a" }, { from: "a", to: "all", in: "in5" }],
  }).map((p) => `${p.path}: ${p.message}`);
  for (const want of ["nodes[1].type", "two boxes called c", "links[0].to", "links[1].out", "nothing goes into it", "links[3].in"]) assert.ok(bad.some((m) => m.includes(want)), `${want}\n${bad.join("\n")}`);
  assert.deepEqual(validateScript(chain({ type: "start" }, { type: "say", who: "x", text: "y" })), []);
});

test("as code: it reads, and does what the boxes do (in order, a choice, wait for all, how it ended)", async () => {
  const script = {
    id: "greet", label: "Greet",
    nodes: [
      { id: "s", type: "start" }, { id: "go", type: "walk", who: "Mr. Fox", to: "bench" }, { id: "if", type: "night" },
      { id: "dark", type: "say", who: "Mr. Fox", text: "Good night" }, { id: "day", type: "say", who: "Mr. Fox", text: "Good day" },
      { id: "w1", type: "wait", seconds: 0.2 }, { id: "all", type: "all" }, { id: "end", type: "end", as: "greeted" },
    ],
    links: [{ from: "s", to: "go" }, { from: "go", to: "if" }, { from: "if", out: "yes", to: "dark" }, { from: "if", out: "no", to: "day" },
      { from: "day", to: "all", in: "in1" }, { from: "s", to: "w1" }, { from: "w1", to: "all", in: "in2" }, { from: "all", to: "end" }],
  };
  const code = scriptToJs(script);
  assert.match(code, /export default async function greet\(world\)/);
  assert.match(code, /await who\("Mr\. Fox"\)\.walkTo\("bench"\);/);
  assert.match(code, /if \(world\.night > 0\.5\) \{/);
  const fn = await asCode(script), w = world();
  let how = null;
  fn(w).then((h) => { how = h; });
  await play(w, 12);
  const p = w.character("Mr. Fox").position;
  assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01, `at ${p.x}, ${p.z}`);
  assert.equal(how, "greeted");
});

test("as code: taps keep it going until an end box", async () => {
  const fn = await asCode({ id: "taps", nodes: [{ id: "t", type: "tap" }, { id: "e", type: "end", as: "tapped" }], links: [{ from: "t", to: "e" }] });
  const w = world();
  let how = null;
  fn(w).then((h) => { how = h; });
  await play(w, 0.5);
  assert.equal(how, null);
  w.emit("tap", { thing: null, character: null });
  await play(w, 0.2);
  assert.equal(how, "tapped");
});

test("a world's story: ▶ a script, then by how it ended, another (a graph, then one written as code)", async () => {
  const { playStory, validateWorld } = await import("../api/index.js");
  const greet = { id: "greet", nodes: [{ id: "s", type: "start" }, { id: "go", type: "walk", who: "fox", to: "bench" }, { id: "e", type: "end", as: "greeted" }], links: [{ from: "s", to: "go" }, { from: "go", to: "e" }] };
  const bye = async (w) => { await w.character("fox").say("Bye"); return "done"; };
  const files = { "scripts/greet.json": greet, "scripts/bye.js": bye };
  const def = {
    format: 1, kind: "world", id: "home", base: "scenes/here.json",
    story: {
      nodes: [{ id: "s", type: "start" }, { id: "a", type: "script", script: "scripts/greet.json", ends: ["greeted", "done"] }, { id: "b", type: "script", script: "scripts/bye.js" }, { id: "no", type: "wait", seconds: 99 }, { id: "z", type: "end", as: "the end" }],
      links: [{ from: "s", to: "a" }, { from: "a", out: "greeted", to: "b" }, { from: "a", to: "no" }, { from: "b", to: "z" }],
    },
  };
  assert.deepEqual(validateWorld(def), []);
  const w = world(), inner = [];
  w.character("fox", { at: [-3, -3] });
  const run = playStory(w, def, { scripts: async (f) => files[f], onInner: (e) => inner.push(`${e.script}:${e.node.id}:${e.state}`) });
  let how = null;
  run.done.then((h) => { how = h; });
  await play(w, 15);
  assert.equal(how, "the end");
  assert.ok(inner.includes("scripts/greet.json:go:done"), inner.join(" "));
  const p = w.character("fox").position;
  assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01);
});

test("a world's story: stop() stops the script it's playing too", async () => {
  const { playStory } = await import("../api/index.js");
  const slow = { nodes: [{ id: "s", type: "start" }, { id: "w", type: "wait", seconds: 5 }, { id: "x", type: "say", who: "fox", text: "late" }], links: [{ from: "s", to: "w" }, { from: "w", to: "x" }] };
  const w = world(), inner = [];
  const run = playStory(w, { story: { nodes: [{ id: "s", type: "start" }, { id: "a", type: "script", script: "slow" }], links: [{ from: "s", to: "a" }] } }, { scripts: async () => slow, onInner: (e) => inner.push(e.node.id) });
  await play(w, 1);
  run.stop();
  await play(w, 6);
  assert.ok(!inner.includes("x"), inner.join(" "));
});

test("inputs: a script says what it needs ($friend), its defaults fill in, what it's given wins", async () => {
  const greet = {
    id: "greet", inputs: [{ name: "friend", kind: "who", default: "fox" }, { name: "greeting", kind: "text", default: "Hi" }, { name: "spot", kind: "where", default: "bench" }],
    nodes: [{ id: "s", type: "start" }, { id: "go", type: "walk", who: "$friend", to: "$spot" }, { id: "hi", type: "say", who: "$friend", text: "$greeting, I'm $friend!" }],
    links: [{ from: "s", to: "go" }, { from: "go", to: "hi" }],
  };
  assert.deepEqual(validateScript(greet), []);
  const said = [];
  const w = world();
  runScript(w, greet, { inputs: { friend: "cat", greeting: "" }, onStep: (e) => { if (e.node.id === "hi" && e.state === "start") said.push(e.node); } });
  await play(w, 10);
  const p = w.character("cat").position;
  assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01, "the cat walked (the default was the fox)");
  assert.equal(w.characters.length, 1, "nobody else came in");
  const { nodeSettings, inputValues } = await import("../index.js");
  assert.deepEqual(nodeSettings(greet.nodes[2], inputValues(greet, { friend: "cat" })), { who: "cat", text: "Hi, I'm cat!" });
  assert.deepEqual(nodeSettings({ type: "wait", seconds: "$n" }, { n: 3 }), { seconds: 3 });
});

test("inputs: a box using one the script hasn't says so", () => {
  const bad = validateScript({ inputs: [{ name: "a" }, { name: "a" }, { name: "2x" }], nodes: [{ id: "x", type: "say", who: "$nobody", text: "hi" }], links: [] }).map((p) => `${p.path}: ${p.message}`);
  for (const want of ["two inputs called a", "inputs[2].name", "nodes[0].who: no input called nobody"]) assert.ok(bad.some((m) => m.includes(want)), `${want}\n${bad.join("\n")}`);
});

test("inputs, as code: the second argument, with the defaults; text with them in it", async () => {
  const s = { id: "greet", inputs: [{ name: "friend", kind: "who", default: "fox" }, { name: "do", kind: "move", default: "wave" }],
    nodes: [{ id: "s", type: "start" }, { id: "go", type: "walk", who: "$friend", to: "bench" }, { id: "hi", type: "say", who: "$friend", text: "I'm $friend" }, { id: "m", type: "do", who: "$friend", move: "$do", for: 0.5 }],
    links: [{ from: "s", to: "go" }, { from: "go", to: "hi" }, { from: "hi", to: "m" }] };
  const code = scriptToJs(s);
  assert.match(code, /export default async function greet\(world, \{ friend = "fox", do: do_ = "wave" \} = \{\}\)/);
  assert.match(code, /await who\(friend\)\.say\(`I'm \$\{friend\}`\);/);
  const fn = await asCode(s), w = world();
  fn(w, { friend: "cat" });
  await play(w, 10);
  const p = w.character("cat").position;
  assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01);
});

test("a world's story gives a script its inputs (with), and chance can be the same every time (random)", async () => {
  const { playStory } = await import("../api/index.js");
  const greet = { inputs: [{ name: "friend", default: "fox" }], nodes: [{ id: "s", type: "start" }, { id: "c", type: "chance", percent: 50 }, { id: "go", type: "walk", who: "$friend", to: "bench" }], links: [{ from: "s", to: "c" }, { from: "c", out: "yes", to: "go" }] };
  const w = world();
  playStory(w, { story: { nodes: [{ id: "s", type: "start" }, { id: "a", type: "script", script: "g", with: { friend: "owl" } }], links: [{ from: "s", to: "a" }] } }, { scripts: async () => greet, random: () => 0.1 });
  await play(w, 10);
  assert.deepEqual(w.characters.map((c) => c.name), ["owl"]);
});

test("phase 10's boxes: look at a cup, pick it up, carry it to the bench, let go; boxes and as code alike", async () => {
  const THREE = await import("three");
  const script = chain({ type: "start" }, { type: "look", who: "fox", to: "cup", at: [0, 140] }, { type: "hold", who: "fox", thing: "cup" },
    { type: "walk", who: "fox", to: "bench" }, { type: "letgo", who: "fox" }, { type: "look", who: "fox" },
    { type: "attach", thing: "cup", to: "fox", bone: "head" }, { type: "near", thing: "pet", to: "fox", distance: 1 });
  assert.deepEqual(validateScript(script), []);
  assert.match(scriptToJs(script), /await who\("fox"\)\.hold\("cup"\);/);
  assert.match(scriptToJs(script), /world\.thing\("cup"\)\.attachTo\("fox", \{ bone: "head" \}\);/);
  for (const run of [(w) => runScript(w, script).done, async (w) => (await asCode(script))(w)]) {
    const w = world(), box = (name, at, y) => {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08)));
      const t = w.attach(o, { at, name, show: false });
      o.visible = true;
      o.position.y = y;
      return t;
    };
    const cup = box("cup", [0.2, 0.3], 0.8), pet = box("pet", [-3, -3], 0);
    w.character("fox", { at: [0, 0] });
    let done = false;
    run(w).then(() => { done = true; });
    await play(w, 10);
    assert.ok(done, "it ended");
    assert.equal(cup.three.parent, w.character("fox").bone("head"), "on their head at the end");
    const p = w.character("fox").position;
    assert.ok(Math.hypot(p.x - 2, p.z - 1) < 0.01, "at the bench");
    assert.ok(Math.hypot(pet.three.position.x - 2, pet.three.position.z - 1) < 1.3, "the pet came near");
  }
});
