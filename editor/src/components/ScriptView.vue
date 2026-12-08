<script setup>
// :puzzle: A script (scripts/<id>.json, or a .js): a piece of story a world plays. On the left the scripts there are (＋ New).
// In the middle its graph (ScriptGraph.vue: the boxes to add, the boxes and arrows, read top to bottom), or its code:
// :clipboard: Code shows the graph as JavaScript, as it is now; ⤓ As code keeps that as scripts/<id>.js, a script of its own
// (the graph stays as it was). A script written as code is edited right here. On the right: its name, how it can
// end, and :play: Try: it plays in a scene you pick, in the lower half (the boxes light up above it as they go).
import { ref, computed, watch, onBeforeUnmount, nextTick } from "vue";
import { state, batch, open as openFile, askNew, clone, pickBadge } from "../store.js";
import * as api from "../api.js";
import { SCRIPT_NODES, endingsOf, validateScript, scriptToJs, runScript, nodeSettings, inputValues } from "@engine/index.js";
import { open as openWorld } from "@engine/api/index.js";
import * as S from "../script.js";
import ScriptGraph from "./ScriptGraph.vue";
import { badgeOf, badgeText } from "@engine/core/badge.js";

const isCode = computed(() => typeof state.scene?.code === "string");   // (a .js: written as code)
const doc = computed(() => (state.version, state.scene) || {});
const tab = ref("graph");   // "graph" | "code" (a graph's code, as it is now)
const scripts = computed(() => state.scripts);

// ── where it's tried: a scene (remembered); its names are what the boxes' settings suggest ──
const tryFile = ref((() => { try { return localStorage.getItem("script-try-scene"); } catch { return null; } })() || state.scenes[0]?.file || "");
watch(tryFile, (f) => { try { localStorage.setItem("script-try-scene", f); } catch {} });
// (a script that says its scene, "scene": "scenes/house.json", is tried there; picking another one says so in it)
watch(() => [state.file, state.scene?.scene], () => { const f = state.scene?.scene; if (f && state.scenes.some((s) => s.file === f)) tryFile.value = f; }, { immediate: true });
function pickScene() { if (!isCode.value && state.scene?.scene !== tryFile.value) S.setInfo({ scene: tryFile.value }); }
const tryScene = ref(null);
watch(tryFile, async (f) => { tryScene.value = f ? await api.readFile(f).catch(() => null) : null; }, { immediate: true });
const names = computed(() => S.withInputs(S.scriptNames(tryScene.value), doc.value.inputs || []));
// (the project's glTF characters, for an Appear box's model: once)
if (!state.models) api.getModels().then((m) => { state.models = m; }).catch(() => { state.models = []; });
// its inputs: what it's given by the one who plays it (a world's story), each with a default; a box uses one as $name
const INPUT_KINDS = { who: ":smile: someone", where: ":map-pin: somewhere", thing: ":armchair: a thing", lamp: ":lightbulb: a lamp", door: ":door-open: a door", move: ":music: a move", camera: ":video: a camera", animal: ":paw-print: an animal", model: ":box: a model", text: ":message: words", number: ":binary: a number" };
const inputs = computed(() => doc.value.inputs || []);
function rename(i, e) { if (!S.renameInput(i, e.target.value.trim())) e.target.value = inputs.value[i].name; }
const linkProblems = computed(() => (isCode.value ? [] : validateScript(doc.value).filter((p) => p.path.startsWith("links") || !p.path)));

// an empty script: the first of the cast, to the scene's first spot, waves, says hello, the end
function example({ next, ed }) {
  const who = names.value.who?.[0] || "cat", to = names.value.where?.[0];
  batch("an example", () => {
    let id = next("start");
    if (to) { id = next("walk", id); ed.setFields(id, { who, to }); }
    id = next("do", id); ed.setField(id, "who", who);
    id = next("say", id); ed.setField(id, "who", who);
    next("end", id);
  });
}

// ── as code ──
const code = computed(() => (isCode.value ? "" : scriptToJs(doc.value, { name: doc.value.id })));
const codeFile = computed(() => `${state.config?.content?.scripts || "scripts"}/${doc.value.id}.js`);
const hasCodeFile = computed(() => state.scripts.some((s) => s.file === codeFile.value));
async function saveAsCode() {
  if (hasCodeFile.value && !confirm(`${codeFile.value} is there already: write over it with this graph's code?`)) return;
  try {
    const { file } = await api.saveScriptCode(doc.value.id, code.value);
    await refresh();
    state.status = { ok: true, text: `Saved as code: ${file} (the graph stays as it was)` };
  } catch (e) { state.status = { ok: false, text: `Couldn't save the code: ${e.message}` }; }
}
// a script written as code: edited here, :save: (Ctrl S) saves it
const draft = ref(isCode.value ? state.scene.code : "");
const codeDirty = computed(() => isCode.value && draft.value.trimEnd() !== (state.scene.code || "").trimEnd());
watch(() => state.scene?.code, (c) => { if (isCode.value && c !== undefined && !codeDirty.value) draft.value = c; });
async function saveCode() {
  try {
    await api.saveScriptCode(doc.value.id, draft.value);
    state.scene.code = draft.value;
    state.status = { ok: true, text: `Saved ${state.file}` };
  } catch (e) { state.status = { ok: false, text: `Not saved: ${e.message}` }; }
}
const codeKeys = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveCode(); } };

// ── the list: open one, make one ──
async function refresh() { state.scripts = await api.getScripts().catch(() => state.scripts); }
const openScript = (f) => { if (f !== state.file) openFile(f); };
async function setBadge() { const b = await pickBadge(doc.value, `A badge for ${doc.value.label || doc.value.id}`, "script"); if (b) S.setInfo({ emoji: undefined, badge: badgeOf({ badge: b }) || undefined }); }

// ── :play: Try: the scene picked, alive, the script playing in it (from the start); ✕ stops ──
const trying = ref(false), stage = ref(null), log = ref([]), live = ref(new Set());
let world = null, run = null, tries = 0;
const say = (text, kind = "") => { log.value = [...log.value, { text, kind }].slice(-80); };
async function tryIt() {
  stopTry();
  if (!tryFile.value) return;
  const mine = ++tries;
  trying.value = true;
  log.value = [];
  await nextTick();
  try {
    const json = await api.readFile(tryFile.value);
    const w = await openWorld(stage.value, json);
    if (mine !== tries) return w.dispose();
    world = w;
    window.world = w;   // (in the browser's console too)
    say(`:play: ${doc.value.label || doc.value.id} in ${json.label || json.id}`, "run");
    if (isCode.value) {
      const how = await (await S.codeOf(draft.value))(w);
      if (mine === tries) say(`:flag: ${how ?? "done"}`, "good");
      return;
    }
    run = runScript(w, clone(state.scene), {
      scripts: S.editorScript,
      onStep: ({ node, state: st, error }) => {
        if (mine !== tries) return;
        const on = new Set(live.value);
        if (st === "start") on.add(node.id); else on.delete(node.id);
        live.value = on;
        if (st === "error") say(`:x: ${node.id}: ${error.message}`, "bad");
        else if (st === "start" && SCRIPT_NODES[node.type]?.group !== "when") say(`:${SCRIPT_NODES[node.type]?.icon || "dot"}: ${node.id}${node.type === "say" ? `: ${node.who}: “${node.text ?? ""}”` : ""}`);
      },
    });
    const how = await run.done;
    if (mine === tries && how !== "stopped") say(`:flag: ${how}`, "good");
  } catch (e) { if (mine === tries && e?.name !== "Interrupted") say(`:x: ${e.message}`, "bad"); }
}
function stopTry() {
  tries++;
  run?.stop(); run = null;
  world?.dispose(); world = null;
  stage.value?.replaceChildren();
  live.value = new Set();
}
function closeTry() { stopTry(); trying.value = false; }
// the signals its When a signal comes boxes wait for (with its inputs' defaults): a key each while trying, to send it as a page would
const signals = computed(() => isCode.value ? [] : [...new Set((state.scene?.nodes || []).filter((n) => n.type === "heard")
  .map((n) => String(nodeSettings(n, inputValues(state.scene)).signal || "go")))]);
function sendSignal(name) {
  if (!world) return;
  say(`:radio: ${name}`, "run");
  world.emit("signal", { name });
}
onBeforeUnmount(stopTry);
</script>

<template>
  <section class="sview">
    <aside class="left">
      <div class="head"><h2><Icon name="puzzle" /> Scripts</h2><button class="btn" title="A new script: a piece of story (boxes and arrows)" @click="askNew('script')"><Icon name="plus" /> New</button></div>
      <button v-for="s in scripts" :key="s.file" class="item" :class="{ on: s.file === state.file }" :title="s.file" @click="openScript(s.file)">
        <Badge :of="s" kind="script" /> {{ s.label }} <small v-if="s.code">.js</small>
      </button>
      <p class="hint">Pieces of story. A world plays them, one after the other: <Icon name="earth" /> World → <Icon name="clapperboard" /> Story.</p>
    </aside>

    <div class="middle">
      <div class="ptabs">
        <template v-if="!isCode">
          <button :class="{ on: tab === 'graph' }" title="Its boxes and arrows" @click="tab = 'graph'"><Icon name="puzzle" /> Graph</button>
          <button :class="{ on: tab === 'code' }" title="The same, as JavaScript (as it is now)" @click="tab = 'code'"><Icon name="clipboard" /> Code</button>
        </template>
        <span v-else class="ptab on"><Icon name="script" /> Code</span>
        <span style="flex: 1" />
        <span class="note">{{ isCode ? "a script written as code: change it here, then Ctrl S" : tab === "code" ? "what the graph does, as code: read it, copy it, or ⤓ keep it as a script of its own" : "read top to bottom: drag a box's bottom dot onto another's top dot to join them; Del takes out what's picked" }}</span>
      </div>
      <ScriptGraph v-if="!isCode" v-show="tab === 'graph'" id="script-graph" class="graphbox" :doc="doc" :editor="S.scriptEditor" kind="script"
        :names="names" :live="live" :follow="trying" :follow-at="0.225" @example="example" />
      <pre v-if="!isCode && tab === 'code'" class="code">{{ code }}</pre>
      <textarea v-if="isCode" v-model="draft" class="code edit" spellcheck="false" @keydown="codeKeys" />

      <!-- :play: Try: the lower half (the graph stays in view above it: its boxes light up as they go) -->
      <div v-show="trying" class="try">
        <div ref="stage" class="stage" />
        <div class="tlog">
          <div class="tbar">
            <b><Icon name="play" /> Trying it</b>
            <button class="btn" title="From the start again" @click="tryIt"><Icon name="rotate-ccw" /> Again</button>
            <button class="btn" title="Stop, and back to the graph" @click="closeTry"><Icon name="x" /> Close</button>
          </div>
          <div v-if="signals.length" class="tbar signals">
            <span class="sub">Send</span>
            <button v-for="s in signals" :key="s" class="btn" :title="`The signal ${s}, as a page sends it (world.emit('signal', { name: '${s}' }))`" @click="sendSignal(s)"><Icon name="radio" /> {{ s }}</button>
          </div>
          <div class="out"><div v-for="(l, i) in log" :key="i" :class="l.kind"><Label :text="l.text" :size="12" /></div></div>
        </div>
      </div>
    </div>

    <aside class="right">
      <div class="namerow">
        <button class="emoji" title="Its emoji" :disabled="isCode" @click="setBadge"><Badge :of="doc" kind="script" :size="18" /></button>
        <input v-if="!isCode" :value="doc.label || ''" :placeholder="doc.id" title="Its name" @change="S.setInfo({ label: $event.target.value.trim() })">
        <b v-else>{{ doc.id }}.js</b>
      </div>
      <code class="file">{{ state.file }}</code>

      <template v-if="!isCode">
        <h3>Its inputs</h3>
        <div v-for="(inp, i) in inputs" :key="i" class="input">
          <div class="irow">
            <span class="dollar">$</span><input :value="inp.name" title="Its name: a box uses it as $name (renamed: the boxes follow)" @change="rename(i, $event)">
            <button class="x" title="Take it out" @click="S.dropInput(i)"><Icon name="x" /></button>
          </div>
          <div class="irow">
            <select :value="inp.kind || 'text'" title="What it is" @change="S.setInput(i, { kind: $event.target.value })">
              <option v-for="(label, k) in INPUT_KINDS" :key="k" :value="k">{{ label }}</option>
            </select>
            <input :value="inp.default ?? ''" :type="inp.kind === 'number' ? 'number' : 'text'" :list="names[inp.kind] ? `script-names-${inp.kind}` : undefined" placeholder="its default" title="What it is when it's not said (Try plays with these)"
              @change="S.setInput(i, { default: inp.kind === 'number' ? Number($event.target.value) : $event.target.value.trim() })">
          </div>
        </div>
        <button class="btn" title="Something the one who plays it says: someone, somewhere, words…" @click="S.addInput('who')"><Icon name="plus" /> An input</button>
        <p class="hint">A box uses one as <code>$friend</code>, or in words: <code>Hi $friend!</code>. A world's <Icon name="script" /> box for this script fills them in.</p>
      </template>

      <h3><Icon name="play" /> Try it</h3>
      <select v-model="tryFile" title="The scene it plays in (its names are what the boxes suggest; the script remembers it)" @change="pickScene">
        <option v-for="s in state.scenes" :key="s.file" :value="s.file">{{ badgeText(s) }} {{ s.label }}</option>
      </select>
      <button class="btn go" :disabled="!tryFile" @click="tryIt"><Icon name="play" /> Try it there</button>
      <p class="hint">It plays from the start in that scene, as a world would play it. The boxes light up as they go.</p>

      <template v-if="!isCode">
        <h3>How it ends</h3>
        <p class="hint"><Label :text="endingsOf(doc).map((e) => `:flag: ${e}`).join(' · ')" /><br>A world's <Icon name="script" /> box for it goes on by each of these (an end box: how; none: once everything it started is done).</p>

        <h3>As code</h3>
        <button class="btn" :title="`Keeps this graph's code as ${codeFile}: a script of its own, to change as you like (the graph stays)`" @click="saveAsCode"><Icon name="download" /> As code: {{ doc.id }}.js</button>
        <button v-if="hasCodeFile" class="btn" @click="openScript(codeFile)"><Icon name="script" /> Open {{ doc.id }}.js</button>
        <p class="hint">Any time: the graph stays as it is, the code is a script of its own (a world plays either). Code doesn't turn back into a graph.</p>

        <template v-if="linkProblems.length">
          <h3><Icon name="warning" /> To fix</h3>
          <p v-for="(p, i) in linkProblems" :key="i" class="bad">{{ p.path }}: {{ p.message }}</p>
        </template>
      </template>
      <template v-else>
        <button class="btn go" :disabled="!codeDirty" @click="saveCode"><Icon name="save" /> Save</button>
        <p class="hint">export default async function (world) { … }: the engine's easy API (engine/api/README.md). A world plays it, as it plays a graph.</p>
      </template>
    </aside>
  </section>
</template>

<style scoped>
.sview { display: grid; grid-template-columns: 190px minmax(0, 1fr) 260px; min-height: 0; background: var(--panel); }
aside { min-height: 0; overflow: auto; padding: 8px 10px 12px; display: flex; flex-direction: column; gap: 3px; }
.left { border-right: 1px solid var(--line); }
.right { border-left: 1px solid var(--line); gap: 6px; }
.head { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 2px 0; font-size: 12.5px; }
h3 { margin: 8px 0 1px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-2); }
.item { text-align: left; border: 0; background: none; padding: 4px 6px; border-radius: 6px; cursor: pointer; color: var(--ink); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item:hover { background: var(--panel-2); }
.item.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.item small { color: var(--ink-3); }
.left .hint { margin-top: 10px; }
.middle { position: relative; display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.graphbox { flex: 1; }
.note { align-self: center; color: var(--ink-3); font-size: 11px; padding: 0 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.code { flex: 1; min-height: 0; margin: 0; overflow: auto; padding: 12px 16px; background: var(--panel-3); font: 12px/1.55 var(--mono); tab-size: 2; white-space: pre; color: var(--ink); }
.code.edit { border: 0; resize: none; outline: none; }
.try { position: absolute; left: 0; right: 0; bottom: 0; height: 55%; z-index: 20; display: grid; grid-template-columns: minmax(0, 1fr) 280px; background: var(--stage); border-top: 2px solid var(--accent); }
.stage { position: relative; min-height: 0; overflow: hidden; }
.stage :deep(canvas) { display: block; width: 100% !important; height: 100% !important; }
.tlog { display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--line); background: var(--panel); }
.tbar { display: flex; gap: 6px; align-items: center; padding: 6px 10px; border-bottom: 1px solid var(--line); }
.tbar b { flex: 1; }
.tbar.signals { flex-wrap: wrap; }
.tbar .sub { color: var(--ink-3); font-size: 11px; }
.out { flex: 1; overflow: auto; padding: 6px 10px; font: 11.5px/1.5 var(--mono); background: var(--panel-2); }
.out .run { color: var(--ink-3); } .out .bad { color: var(--red); } .out .good { color: var(--accent); }
.namerow { display: flex; gap: 6px; align-items: center; }
.namerow input { flex: 1; font-weight: 600; }
.emoji { font-size: 20px; border: 1px solid var(--line-2); background: var(--field); border-radius: 6px; width: 36px; height: 32px; cursor: pointer; }
.file { color: var(--ink-3); font-size: 11px; }
.hint { margin: 0; color: var(--ink-3); font-size: 11.5px; }
.input { display: grid; gap: 3px; padding: 5px 6px; border: 1px solid var(--line-2); border-radius: 6px; }
.irow { display: flex; gap: 4px; align-items: center; }
.irow input, .irow select { flex: 1; min-width: 0; }
.dollar { color: var(--ink-3); font: 600 13px var(--mono); }
.x { border: 0; background: none; color: var(--ink-3); cursor: pointer; }
.bad { margin: 0; color: var(--red); font-size: 11.5px; }
.btn.go { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
</style>
