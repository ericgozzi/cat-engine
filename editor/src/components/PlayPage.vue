<script setup>
// :play: Play: the open scene alive, as an app has it (the engine's easy API: engine/api/), to rehearse in. On the left the
// world, on the right what to tell it: buttons for what's there (someone does a move, goes somewhere, says something;
// the camera's shots; the time of day), each one written down as a line of code if you like, examples made from this
// scene's names, and a script of your own (world is the scene; log(…) prints here): :play: Run (Ctrl Enter) plays it from
// the start, :square: Stop, ↺ Reset. :save: keeps it as a rehearsal of the scene, a file next to it (<scene>.play/<name>.js,
// engine/workshops/api.mjs) to run again, and to copy into the app. :film: Timeline: the scene's own timeline, played as
// Export plays it (engine/scene/player.js). It's the working copy that plays: what you haven't saved too.
import { hasPeople } from "../plugins.js";
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { state, clone, status } from "../store.js";
import * as api from "../api.js";
import { open } from "@engine/api/index.js";
import { createPlayer, defaultLook } from "@engine/index.js";
import { badgeText } from "@engine/core/badge.js";

const box = ref(null), code = ref(null);
const mode = ref("live");   // "live": the world (scripts, buttons) | "timeline": the scene's timeline
const out = ref([]), running = ref(false), names = ref(null);
const plays = ref([]), current = ref(null), saved = ref("");   // the rehearsals on disk; the one open (its name), as it was saved
const writeDown = ref(true), fromStart = ref(true);
const outBox = ref(null);
let world = null, player = null, epoch = 0, script = 0;   // epoch: the world's (a new one: what ran on the old says no more); script: the one :play: Run started

// what you were writing, kept while the editor is open (per scene), and the page closed and opened again
const drafts = globalThis.__playDrafts ??= new Map();
const draft = drafts.get(state.file);
const source = ref(draft?.code ?? "");
if (draft) current.value = draft.current;
watch([source, current], () => drafts.set(state.file, { code: source.value, current: current.value }));
const dirty = computed(() => current.value != null && source.value.trimEnd() !== saved.value.trimEnd());

// ── the world ──
const cast = computed(() => state.config?.cast || []);
const hasTimeline = computed(() => !!state.scene?.timeline);
async function build() {
  const mine = ++epoch;   // (a script still going on the old world: its waits fail, Interrupted, and it says nothing more)
  running.value = false;
  world?.dispose(); world = null;
  player?.dispose(); player = null;
  box.value.replaceChildren();
  if (mode.value === "timeline") {
    player = createPlayer(box.value, clone(state.scene), { cast: cast.value.map((c) => ({ id: c.id, look: defaultLook(c.id) })) });
    player.play();
    return;
  }
  try {
    const w = await open(box.value, clone(state.scene));
    if (mine !== epoch) return w.dispose();   // (another one since)
    world = w;
    window.world = world;   // (in the browser's console too)
    names.value = world.names();
  } catch (e) { say(`:x: ${e.message}`, "bad"); }
}
const say = (text, kind = "") => { out.value = [...out.value, { text, kind }].slice(-60); nextTick(() => { if (outBox.value) outBox.value.scrollTop = outBox.value.scrollHeight; }); };
const shown = (v) => (typeof v === "string" ? v : (() => { try { return JSON.stringify(v, null, 1).replace(/\n\s*/g, " "); } catch { return String(v); } })());

// ── running code: a script (world, log), its last line's value shown as a console would ──
const AsyncFunction = (async () => {}).constructor;
const STATEMENT = /^\s*(const|let|var|if|for|while|do|switch|try|return|throw|function|async function|class|import|export|[{}]|\/\/|\/\*|\*)/;
function compile(src) {
  const lines = src.trimEnd().split("\n");
  let i = lines.length - 1;
  while (i >= 0 && (!lines[i].trim() || lines[i].trim().startsWith("//"))) i--;
  if (i >= 0 && !STATEMENT.test(lines[i])) {
    try { return new AsyncFunction("world", "log", [...lines.slice(0, i), `return (${lines[i].replace(/;\s*$/, "")}\n);`, ...lines.slice(i + 1)].join("\n")); }
    catch { /* not an expression: as it is */ }
  }
  return new AsyncFunction("world", "log", src);
}
// (main: :play: Run's script, what :square: stops; else a button's line, on top of whatever is going on)
async function exec(src, { label = "", quiet = false, main = false } = {}) {
  if (mode.value !== "live") await setMode("live");
  if (!world) return;
  let fn;
  try { fn = compile(src); } catch (e) { say(`:x: ${e.message}`, "bad"); return; }
  const mine = epoch, w = world, id = main ? ++script : 0;
  const live = () => mine === epoch;
  if (main) running.value = true;
  if (label) say(label, "run");
  try {
    const v = await fn(w, (...a) => { if (live()) say(a.map(shown).join(" "), "log"); });
    if (!live()) return;
    if (!quiet || (v !== undefined && typeof v !== "boolean")) say(v === undefined || typeof v === "boolean" ? ":check: done" : `:check: ${shown(v)}`, "good");
    if (v && typeof v === "object") console.log(v);
  } catch (e) {
    if (!live()) return;
    if (e.name === "Interrupted") say(`:square: ${e.message}`);
    else { say(`:x: ${e.message}`, "bad"); console.error(e); }
  } finally { if (main && id === script && live()) running.value = false; }
}
async function runScript() {
  if (mode.value !== "live") await setMode("live");
  else if (fromStart.value || !world) await build();
  exec(source.value, { label: `:play: ${current.value || "the script"}`, main: true });
}
async function setMode(m) { mode.value = m; await build(); }
async function stop() { await build(); say(":square: Stopped: the scene from the start"); }
async function reset() { out.value = []; await build(); }

// ── the buttons: someone, the camera, the time ──
const q = ref({ who: "", move: "", spot: "", text: "Hello!", shot: "portrait", from: "front", camera: "" });
const people = computed(() => [...new Set([...cast.value.map((c) => c.id), ...(names.value?.characters || [])])]);
const moves = computed(() => (names.value?.moves || []).filter((m) => !["walk", "run", "swim"].includes(m)));
const spots = computed(() => (names.value?.spots || []).filter((s) => !s.startsWith("__")));
watch(names, (n) => {
  if (!n) return;
  const v = q.value;
  if (!people.value.includes(v.who)) v.who = people.value[0] || "";
  if (!moves.value.includes(v.move)) v.move = moves.value.find((m) => m === "dance") || moves.value[0] || "";
  if (!spots.value.includes(v.spot)) v.spot = spots.value[0] || "";
  if (!n.cameras.includes(v.camera)) v.camera = n.cameras[0] || "";
});
const S = JSON.stringify, who = () => `world.character(${S(q.value.who)})`;
const ACTIONS = {
  do: () => `${who()}.do(${S(q.value.move)});`,
  go: () => `await ${who()}.walkTo(${S(q.value.spot)});`,
  run: () => `await ${who()}.walkTo(${S(q.value.spot)}, { run: true });`,
  say: () => `${who()}.say(${S(q.value.text)});`,
  stand: () => `${who()}.stop();`,
  shot: () => `await world.camera.focus(${who()}, { shot: ${S(q.value.shot)}, from: ${S(q.value.from)} });`,
  follow: () => `await world.camera.follow(${who()}, { shot: ${S(q.value.shot)}, from: ${S(q.value.from)} });`,
  cut: () => `await world.camera.moveTo(${S(q.value.camera)});`,
  home: () => "await world.camera.home();",
  wait: () => "await world.wait(1);",
};
const TIMES = [["sunrise", "07:00"], ["sun", "12:00"], ["sunrise", "18:30"], ["moon", "22:00"]];
function act(what, arg) {
  const line = what === "time" ? `await world.time(${S(arg)}, { over: 2 });` : ACTIONS[what]();
  if (writeDown.value) source.value = source.value.trimEnd() ? `${source.value.trimEnd()}\n${line}` : line;
  if (what !== "wait") exec(line, { quiet: true });
  // (someone new: they're in the list from now on)
  if (world) names.value = world.names();
}

// ── examples, made from this scene's names ──
const examples = computed(() => {
  const n = names.value;
  if (!n) return [];
  const [a, b] = hasPeople() ? people.value : [], sp = spots.value, mv = moves.value;   // (no one to draw them: no people's examples)
  const pickMove = (...want) => want.find((m) => mv.includes(m)) || mv[0];
  const list = [];
  if (a) {
    list.push([":hand: Hello", `const a = world.character(${S(a)});
${sp[0] ? `await a.walkTo(${S(sp[0])});\n` : ""}await a.do(${S(pickMove("wave", "cheer"))}, { for: 2 });
a.say("Hello!");`]);
    if (b && sp.length > 1) list.push([":footprints: Together", `const a = world.character(${S(a)});
const b = world.character(${S(b)});

b.walkTo(${S(sp[1])});          // no await: off they go, together
await a.walkTo(${S(sp[0])});    // await: wait until they're there
a.say("Here we are!");
await world.wait(1.5);
b.say("At last!");`]);
    list.push([":video: Shots", `const a = world.character(${S(a)});

for (const [shot, from] of [["portrait", "front"], ["closeup", "left"], ["full", "right"], ["wide", "back"]]) {
  log(shot, "from the", from);
  await world.camera.focus(a, { shot, from });
  await world.wait(1.5);
}
await world.camera.home();`]);
    if (mv.length) list.push([":music: Every move", `const a = world.character(${S(a)});
await world.camera.focus(a, { shot: "full", from: "front" });

for (const move of ${S(mv.slice(0, 8))}) {
  log(move);
  await a.do(move, { for: 2 });
}
await world.camera.home();`]);
  }
  list.push([":moon: Evening", `await world.time("21:30", { over: 3 });
${n.lamps.slice(0, 4).map((l) => `world.lamp(${S(l)}).on();`).join("\n")}`.trimEnd()]);
  if (n.cameras.length) list.push([":camera: Its cameras", `for (const name of ${S(n.cameras)}) {
  log(name);
  await world.camera.moveTo(name);
  await world.wait(1.5);
}
await world.camera.home();`]);
  list.push([":pointer: Taps", `world.on("tap", ({ thing, character, room }) => {
  if (character) character.say("Hi!");
  else if (thing) log("That's the", thing.name);
  else if (room) log("The", room);
});
"Now tap something in the scene"`]);
  list.push([":clipboard: Names", "// everything you can call by name\nworld.names()"]);
  return list;
});
function example([, src]) {
  if (dirty.value && !confirm(`"${current.value}" has changes that aren't saved. Leave them?`)) return;
  current.value = null; saved.value = "";
  source.value = src;
  runScript();
}

// ── :save: the rehearsals: files next to the scene ──
async function loadPlays() {
  try { plays.value = (await api.getPlays(state.file)).plays; }
  catch (e) { plays.value = []; say(`:x: The rehearsals: ${e.message}`, "bad"); }
}
function openPlay(p) {
  if (dirty.value && current.value !== p.name && !confirm(`"${current.value}" has changes that aren't saved. Leave them?`)) return;
  current.value = p.name; saved.value = p.code; source.value = p.code;
  runScript();
}
async function save(as = false) {
  let name = current.value;
  if (as || !name) {
    name = prompt("Keep this rehearsal as… (a name: coming home, dinner…)", as && name ? `${name} 2` : "");
    if (!name?.trim()) return;
  }
  try {
    const r = await api.savePlay(state.file, name, source.value);
    current.value = r.name; saved.value = source.value;
    status(`:save: ${r.file}`);
    say(`:save: Saved: ${r.file}`, "good");
    await loadPlays();
  } catch (e) { say(`:x: Not saved: ${e.message}`, "bad"); }
}
async function remove() {
  if (!current.value || !confirm(`Delete the rehearsal "${current.value}"? (its file)`)) return;
  try {
    const r = await api.savePlay(state.file, current.value, null);
    say(`:trash: ${r.file}`);
    current.value = null; saved.value = "";
    await loadPlays();
  } catch (e) { say(`:x: ${e.message}`, "bad"); }
}

// ── keys: Ctrl Enter runs, Ctrl S keeps it, Tab indents (in the script) ──
function keys(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === "Enter") { e.preventDefault(); runScript(); }
  else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(e.shiftKey); }
  else if (e.key === "Tab" && !mod && !e.shiftKey && e.target === code.value) {
    e.preventDefault();
    document.execCommand("insertText", false, "  ");   // (keeps undo)
  }
}
const close = () => { if (!dirty.value || confirm(`"${current.value}" has changes that aren't saved. Close all the same? (they're kept until the editor closes)`)) state.page = null; };

onMounted(async () => {
  addEventListener("keydown", keys, true);
  await build();
  await loadPlays();
  if (!source.value) source.value = examples.value[0]?.[1] || "world.names()";
});
onBeforeUnmount(() => { epoch++; removeEventListener("keydown", keys, true); world?.dispose(); player?.dispose(); if (window.world === world) delete window.world; });
</script>

<template>
  <section class="play">
    <div class="ptabs">
      <span class="ptab on"><Icon name="play" /> Play <Badge :of="state.scene" kind="scene" /> {{ state.scene?.label || state.scene?.id }}</span>
      <button :class="{ on: mode === 'live' }" title="The scene alive: tell it what to do (the buttons, a script)" @click="setMode('live')"><Icon name="flask" /> Live</button>
      <button v-if="hasTimeline" :class="{ on: mode === 'timeline' }" title="The scene's timeline, played as Export plays it" @click="setMode('timeline')"><Icon name="film" /> Timeline</button>
      <span style="flex: 1" />
      <span class="note">the working copy plays: what isn't saved too</span>
      <button class="close" title="Back to the work (Esc)" @click="close"><Icon name="x" /> Close</button>
    </div>
    <div class="body">
      <div class="stagebox">
        <div ref="box" class="stage" />
        <div v-if="mode === 'timeline'" class="tbar">
          <button class="btn" @click="player?.playing ? player.pause() : player?.play()"><Icon name="play" /></button>
          <button class="btn" @click="player?.seek(0); player?.play()"><Icon name="skip-back" /> From the start</button>
          <span class="hint">{{ state.scene.timeline.length || 10 }} s{{ state.scene.timeline.loop !== false ? ", looping" : "" }}</span>
        </div>
      </div>

      <aside>
        <template v-if="mode === 'live'">
          <!-- :sliders: the buttons: each one plays at once (and goes in the script, if "write it down" is on) -->
          <div class="block">
            <h2><Icon name="sliders" /> Try</h2>
            <div class="row">
              <select v-model="q.who" title="Who"><option v-for="p in people" :key="p" :value="p">{{ badgeText(cast.find((c) => c.id === p)) }} {{ p }}</option></select>
            </div>
            <div class="row">
              <select v-model="q.move" title="A move"><option v-for="m in moves" :key="m">{{ m }}</option></select>
              <button class="btn" :disabled="!q.who || !q.move" title="They do it (and keep at it)" @click="act('do')"><Icon name="music" /> Do</button>
              <button class="btn" :disabled="!q.who" title="They stop and stand" @click="act('stand')"><Icon name="person" /></button>
            </div>
            <div v-if="spots.length" class="row">
              <select v-model="q.spot" title="A spot of the scene"><option v-for="s in spots" :key="s">{{ s }}</option></select>
              <button class="btn" :disabled="!q.who" @click="act('go')"><Icon name="footprints" /> Go</button>
              <button class="btn" :disabled="!q.who" @click="act('run')"><Icon name="rabbit" /></button>
            </div>
            <div class="row">
              <input v-model="q.text" type="text" title="What they say" @keydown.enter.stop="act('say')">
              <button class="btn" :disabled="!q.who" @click="act('say')"><Icon name="message" /> Say</button>
            </div>
            <div class="row">
              <select v-model="q.shot" title="The shot"><option value="closeup">close-up</option><option value="portrait">portrait</option><option value="full">full</option><option value="wide">wide</option></select>
              <select v-model="q.from" title="From"><option v-for="f in ['front', 'left', 'right', 'back', 'view']" :key="f">{{ f }}</option></select>
              <button class="btn" :disabled="!q.who" title="A shot of them" @click="act('shot')"><Icon name="video" /> Shot</button>
              <button class="btn" :disabled="!q.who" title="The camera goes along with them" @click="act('follow')"><Icon name="target" /></button>
              <button class="btn" title="Everything in view again" @click="act('home')"><Icon name="house" /></button>
            </div>
            <div class="row">
              <template v-if="names?.cameras.length">
                <select v-model="q.camera" title="The scene's cameras"><option v-for="c in names.cameras" :key="c">{{ c }}</option></select>
                <button class="btn" @click="act('cut')"><Icon name="camera" /></button>
              </template>
              <button v-for="[e, t] in TIMES" :key="t" class="btn" :title="`The time: ${t}`" @click="act('time', t)">{{ e }}</button>
              <button class="btn" title="A pause in the script (1 s)" :disabled="!writeDown" @click="act('wait')"><Icon name="timer" /></button>
            </div>
            <label class="check"><input v-model="writeDown" type="checkbox"> <Icon name="pen-line" /> Write each one down in the script</label>
          </div>

          <div class="block">
            <h2><Icon name="lightbulb" /> Examples</h2>
            <div class="chips"><button v-for="x in examples" :key="x[0]" class="chip" @click="example(x)">{{ x[0] }}</button></div>
            <h2><Icon name="save" /> This scene's rehearsals</h2>
            <div class="chips">
              <button v-for="p in plays" :key="p.name" class="chip" :class="{ on: current === p.name }" :title="p.file" @click="openPlay(p)"><Icon name="play" /> {{ p.name }}</button>
              <span v-if="!plays.length" class="hint">None yet: <Icon name="save" /> keeps the script as one.</span>
            </div>
          </div>

          <div class="script">
            <div class="shead">
              <b><Label :text="current ? `:play: ${current}` : 'Script'" /><i v-if="dirty"> <Icon name="dot" /></i></b>
              <span class="hint"><code>world</code> is the scene, <code>log(…)</code> prints below</span>
            </div>
            <textarea ref="code" v-model="source" spellcheck="false" />
            <div class="sbar">
              <button class="btn go" title="Ctrl Enter" @click="runScript"><Icon name="play" /> Run</button>
              <button class="btn" :disabled="!running" title="Stop it: the scene from the start" @click="stop"><Icon name="square" /></button>
              <button class="btn" title="The scene from the start" @click="reset"><Icon name="rotate-ccw" /></button>
              <label class="check" title="Off: it plays on from where the scene is now"><input v-model="fromStart" type="checkbox"> from the start</label>
              <span style="flex: 1" />
              <button class="btn" title="Keep it as a rehearsal (Ctrl S)" @click="save()"><Icon name="save" /> {{ current ? "Save" : "Keep…" }}</button>
              <button v-if="current" class="btn" title="Keep it under another name (Ctrl Shift S)" @click="save(true)">as…</button>
              <button v-if="current" class="btn danger" title="Delete this rehearsal" @click="remove"><Icon name="trash" /></button>
            </div>
          </div>
          <div ref="outBox" class="out"><div v-for="(o, i) in out" :key="i" :class="o.kind"><Label :text="o.text" :size="12" /></div></div>
        </template>
        <div v-else class="block">
          <h2><Icon name="film" /> The timeline</h2>
          <p class="hint">The scene's timeline, played by the engine as an exported page plays it: the cast following their tracks, the timeline's camera if it has one (drag the view to look round). Change it in the editor's <Icon name="clapperboard" /> Timeline; back to <Icon name="flask" /> Live to rehearse with the world.</p>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.play { display: flex; flex-direction: column; background: var(--panel); min-height: 0; }
.close { border: 0; background: none; color: var(--ink-2); cursor: pointer; padding: 0 12px; font-weight: 600; }
.note { align-self: center; color: var(--ink-3); font-size: 11px; padding: 0 8px; }
.body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 400px; }
.stagebox { position: relative; min-height: 0; background: var(--stage); display: flex; flex-direction: column; }
.stage { flex: 1; min-height: 0; position: relative; overflow: hidden; }
.stage :deep(canvas) { display: block; width: 100% !important; height: 100% !important; }
.tbar { display: flex; gap: 6px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); background: var(--panel); }
aside { border-left: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.block { padding: 8px 12px; border-bottom: 1px solid var(--line); display: grid; gap: 5px; }
.block h2 { margin: 2px 0 0; }
.row { display: flex; gap: 4px; align-items: center; }
.row select, .row input { flex: 1; }
.row .btn { flex: none; }
.check { display: flex; gap: 5px; align-items: center; color: var(--ink-2); font-size: 11.5px; white-space: nowrap; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { border: 1px solid var(--line-2); background: var(--field); border-radius: 99px; padding: 2px 9px; cursor: pointer; }
.chip:hover { border-color: var(--accent); }
.chip.on { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.script { display: flex; flex-direction: column; flex: 1; min-height: 220px; padding: 8px 12px 6px; gap: 5px; }
.shead { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.shead i { color: var(--red); font-style: normal; }
textarea { flex: 1; height: auto; min-height: 160px; resize: none; padding: 8px 10px; border-radius: 4px; background: var(--panel-3);
  font: 12px/1.55 var(--mono); tab-size: 2; white-space: pre; }
.sbar { display: flex; gap: 4px; align-items: center; }
.btn.go { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.out { flex: none; height: 120px; overflow: auto; padding: 6px 12px; border-top: 1px solid var(--line); background: var(--panel-2); font: 11.5px/1.5 var(--mono); }
.out div { white-space: pre-wrap; word-break: break-word; }
.out .run { color: var(--ink-3); }
.out .good { color: var(--good); }
.out .bad { color: var(--red); }
.out .log { color: var(--ink); }
@media (max-width: 900px) { .body { grid-template-columns: 1fr; grid-template-rows: 45vh minmax(0, 1fr); } aside { border-left: 0; border-top: 1px solid var(--line); } }
</style>
