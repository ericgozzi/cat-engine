// The script boxes for what the API had but the editor didn't: a door, going by bike, signals between scripts, moving a
// thing, the weather, the camera close on someone, wearing, leaving. Played, and played as code.   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../api/index.js";
import { runScript, scriptToJs, validateScript, clothesOf } from "../index.js";

const play = async (world, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) { world.tick(1 / 30); await new Promise(setImmediate); } };
const scene = () => ({
  format: 1, id: "yard", ground: { w: 20, d: 20 },
  rooms: { hall: { rect: [0, 0, 6, 4], floor: "#D8B48A" } },
  walls: [{ a: [0, 0], b: [6, 0], kind: "ext", openings: [{ from: 1.5, to: 2.4, type: "door", style: "single", name: "front" }] }],
  spots: { bench: { at: [4, 2] } },
  layout: [{ asset: "chair", name: "chair", x: 1, z: 2 }],
});
const chain = (...boxes) => ({ id: "t", nodes: boxes.map((n, i) => ({ id: `n${i}`, ...n })), links: boxes.slice(1).map((_, i) => ({ from: `n${i}`, to: `n${i + 1}` })) });
const asCode = async (script) => (await import(`data:text/javascript;base64,${Buffer.from(scriptToJs(script)).toString("base64")}`)).default;

for (const how of ["boxes", "code"]) {
  test(`(${how}) a door opens, a thing moves and grows, the weather turns, someone cycles there, wears a hat, leaves`, async () => {
    const w = createWorld(scene());
    const script = chain(
      { type: "start" },
      { type: "door", door: "front", act: "open" },
      { type: "move", thing: "chair", to: "3, 3", size: 1.5, over: 0.5 },
      { type: "weather", clouds: 1, over: 0.5 },
      { type: "appear", who: "fox", at: "1, 1" },
      { type: "walk", who: "fox", to: "bench", by: "cycle" },
      { type: "wear", who: "fox", clothes: "hat: cowboy" },
      { type: "leave", who: "fox" },
    );
    assert.deepEqual(validateScript(script), []);
    let ended = null;
    if (how === "boxes") runScript(w, script).done.then((h) => { ended = h; });
    else (await asCode(script))(w).then((h) => { ended = h; });
    await play(w, 6);
    assert.equal(ended, "done");
    assert.equal(w.door("front").opened, 1);
    const chair = w.thing("chair").three.position;
    assert.ok(Math.abs(chair.x - 3) < 0.05 && Math.abs(chair.z - 3) < 0.05, `the chair at ${chair.x}, ${chair.z}`);
    assert.ok(Math.abs(w.thing("chair").three.scale.x - 1.5) < 0.05);
    assert.equal(w.cloudy, 1);
    assert.equal(w.character("fox").look.hat, "cowboy");
    assert.equal(w.character("fox").visible, false);
  });
}

test("a signal: one script's 📣 starts another's 📡 (as code too)", async () => {
  for (const how of ["boxes", "code"]) {
    const w = createWorld(scene()), said = [];
    const listener = { id: "l", nodes: [{ id: "h", type: "heard", signal: "dinner" }, { id: "s", type: "say", who: "cat", text: "Coming!" }], links: [{ from: "h", to: "s" }] };
    const sender = chain({ type: "start" }, { type: "wait", seconds: 0.5 }, { type: "signal", signal: "dinner" });
    if (how === "boxes") { runScript(w, listener, { onStep: (e) => said.push(`${e.node.id}:${e.state}`) }); runScript(w, sender); }
    else { (await asCode(listener))(w); (await asCode(sender))(w); }
    await play(w, 0.3);
    if (how === "boxes") assert.ok(!said.includes("s:done"), "not before the signal");
    await play(w, 4);   // (the cat's bubble: about two seconds)
    if (how === "boxes") assert.ok(said.includes("s:done"), "after it");
    assert.ok(w.character("cat"), "the cat came in to say it");
  }
  assert.deepEqual(clothesOf("hat: cowboy, top: hawaiian"), { hat: "cowboy", top: "hawaiian" });
});
