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
  assert.deepEqual(nodeSettings(greet.nodes[2], inputValues(greet, { friend: "cat" })), { who: "cat", text: "Hi, I'm cat!", for: undefined });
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

test("If…: an input as it was given goes yes or no; walking there doing a move (boxes and as code alike)", async () => {
  const s = {
    id: "dinner", inputs: [{ name: "guest", kind: "who", default: "fox" }, { name: "guestHome", kind: "text", default: "yes" }],
    nodes: [{ id: "s", type: "start" }, { id: "home", type: "if", value: "$guestHome", is: "yes" },
      { id: "go", type: "walk", who: "$guest", to: "bench", do: "wave" }, { id: "no", type: "say", who: "$guest", text: "Not tonight" }],
    links: [{ from: "s", to: "home" }, { from: "home", out: "yes", to: "go" }, { from: "home", out: "no", to: "no" }],
  };
  assert.deepEqual(validateScript(s), []);
  assert.deepEqual(outsOf({ type: "if" }).map((o) => o.id), ["yes", "no"]);
  const code = scriptToJs(s);
  assert.match(code, /if \(String\(guestHome\)\.trim\(\) === String\("yes"\)\.trim\(\)\) \{/);
  assert.match(code, /walkTo\("bench", \{ do: "wave" \}\)/);
  for (const how of ["boxes", "code"]) {
    for (const [home, there] of [["yes", true], [" yes ", true], ["no", false]]) {
      const w = world(), log = [];
      w.character("fox", { at: [-3, -3] });
      if (how === "boxes") runScript(w, s, { inputs: { guestHome: home }, onStep: (e) => log.push(e) });
      else (await asCode(s))(w, { guestHome: home });
      await play(w, 10);
      const fox = w.character("fox"), p = fox.position;
      assert.equal(Math.hypot(p.x - 2, p.z - 1) < 0.01, there, `${how}, ${JSON.stringify(home)}: at ${p.x}, ${p.z}`);
      if (there) assert.equal(fox.doing, "wave", `${how}: waving once there`);
      if (how === "boxes") assert.equal(steps(log).includes("no:start"), !there);
    }
  }
});

test("restsOf: where a script leaves everyone, from its boxes (If… by the inputs, a walk's set-off first, a move that lasts, leaving)", async () => {
  const { restsOf } = await import("../index.js");
  const s = {
    inputs: [{ name: "first", default: "cat" }, { name: "second", default: "bunny" }, { name: "together", default: "yes" }, { name: "dock", default: "door" }],
    nodes: [{ id: "s", type: "start" },
      { id: "a", type: "walk", who: "$first", to: "hob", do: "stir" },
      { id: "t", type: "if", value: "$together", is: "yes" },
      { id: "b", type: "walk", who: "$second", to: "board", do: "chop" }, { id: "b2", type: "say", who: "$second", text: "Hi" },
      { id: "c", type: "walk", who: "$second", to: "1.5, 2" }, { id: "c2", type: "do", who: "$second", move: "wave", for: 2 },
      { id: "o", type: "walk", who: "fox", to: "bench" }, { id: "o2", type: "walk", who: "fox", to: "gate" }, { id: "o3", type: "leave", who: "fox", to: "$dock" },
      { id: "tap", type: "tap" }, { id: "x", type: "walk", who: "$first", to: "sofa" }],
    links: [{ from: "s", to: "a" }, { from: "s", to: "t" }, { from: "t", out: "yes", to: "b" }, { from: "b", to: "b2" }, { from: "t", out: "no", to: "c" }, { from: "c", to: "c2" },
      { from: "s", to: "o" }, { from: "o", out: "off", to: "o2" }, { from: "o", to: "o3" }, { from: "tap", to: "x" }],
  };
  assert.deepEqual(restsOf(s), {
    cat: { at: "hob", act: "stir", shown: true },
    bunny: { at: "board", act: "chop", shown: true },
    fox: { at: "door", act: null, shown: false },
  });
  assert.deepEqual(restsOf(s, { together: "no", first: "bunny", second: "cat", dock: "dock2" }), {
    bunny: { at: "hob", act: "stir", shown: true },
    cat: { at: [1.5, 2], act: "idle", shown: true },
    fox: { at: "dock2", act: null, shown: false },
  });
});

test("playScript plays boxes or code alike; scriptsIndexText lists a folder's scripts by name (the boxes win)", async () => {
  const { playScript, scriptsIndexText } = await import("../index.js");
  const w = world();
  const boxes = playScript(w, chain({ type: "start" }, { type: "walk", who: "fox", to: "bench" }, { type: "end", as: "there" }));
  const code = playScript(w, async (world, { who }) => { await world.character(who).walkTo("bench"); return "walked"; }, { inputs: { who: "cat" } });
  await play(w, 10);
  assert.equal(await boxes.done, "there");
  assert.equal(await code.done, "walked");
  const text = scriptsIndexText(["dinner.json", "raid.js", "dinner.js", "index.js", "notes.txt", "do.json"]);
  assert.match(text, /import dinner_ from "\.\/dinner\.json" with \{ type: "json" \};/);
  assert.match(text, /import raid_ from "\.\/raid\.js";/);
  assert.match(text, /export const SCRIPTS = \{ dinner: dinner_, do: do_, raid: raid_ \};/);
  assert.doesNotMatch(text, /dinner\.js"|index|notes/);
});

test("one of several moves (by random), saying for so long, walking at a speed; boxes and as code alike", async () => {
  const s = {
    inputs: [{ name: "dances", default: "dance, wave" }],
    nodes: [{ id: "s", type: "start" }, { id: "go", type: "walk", who: "fox", to: "bench", speed: 0.5 }, { id: "hi", type: "say", who: "fox", text: "Zzz", for: 4 }, { id: "d", type: "do", who: "fox", move: "$dances", for: 0 }],
    links: [{ from: "s", to: "go" }, { from: "go", to: "hi" }, { from: "hi", to: "d" }],
  };
  const code = scriptToJs(s);
  assert.match(code, /walkTo\("bench", \{ speed: 0\.5 \}\)/);
  assert.match(code, /say\("Zzz", \{ for: 4 \}\)/);
  assert.match(code, /\.do\(oneOf\(dances\)\)/);
  for (const [how, r] of [["boxes", 0.9], ["boxes", 0.1], ["code", null]]) {
    const w = world(), log = [];
    w.character("fox", { at: [0, 1] });   // (2 m from the bench: 4 s at 0.5 m/s)
    if (how === "boxes") runScript(w, s, { random: () => r, onStep: (e) => log.push(e) });
    else (await asCode(s))(w);
    await play(w, 3);
    assert.ok(Math.hypot(w.character("fox").position.x - 2, w.character("fox").position.z - 1) > 0.3, `${how}: still on the way at 0.5 m/s`);
    await play(w, 2.5);
    assert.equal(w.character("fox").doing, "idle", `${how}: there, saying it`);
    await play(w, 3);
    assert.equal(w.character("fox").doing, how === "code" ? w.character("fox").doing : r > 0.5 ? "wave" : "dance", `${how}: one of the dances after saying it 4 s`);
    if (how === "code") assert.ok(["dance", "wave"].includes(w.character("fox").doing));
  }
});

test("a loop that waits goes round for ever (past the guard for loops that don't); one that doesn't still stops", async () => {
  const w = world();
  let rounds = 0;
  runScript(w, { nodes: [{ id: "s", type: "start" }, { id: "a", type: "wait", seconds: 0.05 }, { id: "b", type: "signal", signal: "x" }, { id: "c", type: "wait", seconds: 0 }],
    links: [{ from: "s", to: "a" }, { from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }] });
  w.on("signal", () => { rounds++; });
  await play(w, 60);
  assert.ok(rounds > 300, `${rounds} rounds (the guard stopped it at 166)`);
  const w2 = world(), stuck = runScript(w2, { nodes: [{ id: "s", type: "start" }, { id: "a", type: "signal" }, { id: "b", type: "signal" }], links: [{ from: "s", to: "a" }, { from: "a", to: "b" }, { from: "b", to: "a" }] });
  await play(w2, 1);
  assert.equal(await stuck.done, "done");
});

test("a box's place in the editor (at) isn't its setting: someone comes in where it says, the time is the one it says (older files' at in words still read)", async () => {
  const w = world(), times = [];
  w.time = async (t) => { times.push(t); };
  runScript(w, { nodes: [{ id: "s", type: "start", at: [0, 0] }, { id: "a", type: "appear", who: "fox", where: "bench", at: [60, 110] },
    { id: "b", type: "appear", who: "cat", at: "1, 1" }, { id: "t", type: "time", time: "07:15", at: [300, 40] }, { id: "u", type: "time", at: [300, 200] }],
  links: [{ from: "s", to: "a" }, { from: "s", to: "b" }, { from: "s", to: "t" }, { from: "s", to: "u" }] });
  await play(w, 1);
  const fox = w.character("fox").position, cat = w.character("cat").position;
  assert.ok(Math.hypot(fox.x - 2, fox.z - 1) < 0.01, `the fox at the bench, not at the box's place (${fox.x}, ${fox.z})`);
  assert.ok(Math.hypot(cat.x - 1, cat.z - 1) < 0.01, `the cat at 1, 1 (an older file's at) (${cat.x}, ${cat.z})`);
  assert.deepEqual(times.sort(), ["07:15", "21:30"]);
  const code = scriptToJs({ nodes: [{ id: "s", type: "start", at: [0, 0] }, { id: "a", type: "appear", who: "fox", where: "bench", at: [60, 110] }], links: [{ from: "s", to: "a" }] });
  assert.match(code, /teleport\("bench"\)/);
});
