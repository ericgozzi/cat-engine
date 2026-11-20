<script setup>
// ⤓ Export a scene: :camera: a picture, :clapperboard: a video (it plays, recorded: .webm), :globe: a web page (a folder that plays it, with the
// engine: exports/<id>/). The preview is the engine's own player (engine/scene/player.js): no grid, no handles, the cast
// in it, its timeline playing, through the scene's camera (the live one: keyed, cut to), or from the view.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { state, clone, status } from "../store.js";
import * as api from "../api.js";
import { view } from "../viewapi.js";
import { createPlayer, defaultLook, cameraAt } from "@engine/index.js";

const emit = defineEmits(["close"]);
const SIZES = { "1280×720": [1280, 720], "1920×1080": [1920, 1080], "1080×1080 (square)": [1080, 1080], "1080×1920 (portrait)": [1080, 1920] };
const size = ref("1280×720");
const tl = computed(() => state.scene?.timeline || null);
const hasCam = computed(() => !!cameraAt(state.scene, 0));
const follow = ref(hasCam.value);
const from = ref(state.tl.t || 0);
const seconds = ref(tl.value?.length || 10);
const box = ref(null);
const busy = ref(""), progress = ref(0), page = ref(null);
let player = null;

const id = () => state.scene?.id || "scene";
function make() {
  player?.dispose();
  const cast = (state.config?.cast || []).map((c) => ({ id: c.id, look: defaultLook(c.id) }));
  player = createPlayer(box.value, clone(state.scene), { cast, size: SIZES[size.value], view: follow.value && hasCam.value ? cameraAt(state.scene, from.value) : view.vp?.cameraPose(), follow: follow.value });
  player.seek(from.value);
}
const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); emit("close"); } };
onMounted(() => { nextTick(make); addEventListener("keydown", esc, true); });
onBeforeUnmount(() => { player?.dispose(); removeEventListener("keydown", esc, true); });
watch([size, follow], make);
watch(from, (t) => { player?.pause(); player?.seek(Number(t) || 0); });

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// :camera: the scene at the moment chosen, as the preview shows it
function picture() {
  player.pause();
  player.seek(Number(from.value) || 0);
  player.picture("image/png").then((b) => { download(b, `${id()}-${(+from.value).toFixed(1)}s.png`); status(`:camera: ${id()}.png`); }, (e) => status(`No picture: ${e.message}`, false));
}
// :clapperboard: it plays from the moment chosen, recorded as it goes (real time)
function video() {
  const kind = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!kind) return status("This browser can't record a video", false);
  player.seek(Number(from.value) || 0);
  const rec = new MediaRecorder(player.canvas.captureStream(30), { mimeType: kind, videoBitsPerSecond: 8e6 }), chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => { busy.value = ""; player.pause(); download(new Blob(chunks, { type: "video/webm" }), `${id()}.webm`); status(`:clapperboard: ${id()}.webm · ${seconds.value} s`); };
  const len = Math.max(1, Number(seconds.value) || 10), t0 = performance.now();
  busy.value = "video";
  rec.start(250);
  player.play();
  const tick = () => {
    progress.value = Math.min(1, (performance.now() - t0) / 1000 / len);
    if (progress.value >= 1) rec.stop(); else requestAnimationFrame(tick);
  };
  tick();
}
// :globe: a folder that plays it, with the engine (exports/<id>/)
async function webPage() {
  busy.value = "page";
  try { page.value = await api.exportScene(state.file); status(`:globe: ${page.value.dir}/`); }
  catch (e) { status(`Couldn't export it: ${e.message}`, false); }
  busy.value = "";
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <div class="dialog">
      <header>
        <b><Icon name="download" /> Export <Badge :of="state.scene" kind="scene" /> {{ state.scene?.label }}</b>
        <button class="x" title="Close (Esc)" @click="emit('close')"><Icon name="x" /></button>
      </header>
      <div ref="box" class="preview" />
      <div class="grid">
        <label>Size</label>
        <select v-model="size"><option v-for="(v, k) in SIZES" :key="k">{{ k }}</option></select>
        <label>From</label>
        <span class="inline"><input v-model.number="from" type="number" min="0" step="0.5"> s <small>(the scene at that moment)</small></span>
        <template v-if="hasCam">
          <label>Camera</label>
          <label class="check"><input v-model="follow" type="checkbox"> <Icon name="camera" /> through the scene's camera (as keyed and cut; else from the view, as it is now)</label>
        </template>
      </div>
      <div class="ways">
        <section>
          <h3><Icon name="camera" /> A picture</h3>
          <p>The scene at that moment, from the camera above (drag the preview to look round), as a .png.</p>
          <button class="btn" :disabled="!!busy" @click="picture"><Icon name="camera" /> Save the picture</button>
        </section>
        <section>
          <h3><Icon name="clapperboard" /> A video</h3>
          <p>It plays from that moment, recorded as it goes (.webm): <input v-model.number="seconds" type="number" min="1" max="600" step="1" class="secs"> s{{ tl ? " (the timeline's length)" : "" }}.</p>
          <button class="btn" :disabled="!!busy" @click="video"><Label :text="busy === 'video' ? `Recording… ${Math.round(progress * 100)} %` : ':clapperboard: Record it'" /></button>
          <div v-if="busy === 'video'" class="bar"><i :style="{ width: `${progress * 100}%` }" /></div>
        </section>
        <section>
          <h3><Icon name="globe" /> A web page</h3>
          <p>A folder that plays it (the engine, its content, the scene): open it with any static server, or put it online.</p>
          <button class="btn" :disabled="!!busy" @click="webPage"><Label :text="busy === 'page' ? 'Making it…' : ':globe: Make the page'" /></button>
          <p v-if="page" class="done"><Icon name="check" /> <code>{{ page.dir }}/</code> · <a :href="`/${page.page}`" target="_blank">open it</a> · elsewhere: <code>npx serve {{ page.dir }}</code></p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; background: rgba(31, 36, 51, .35); display: grid; place-items: center; z-index: 50; }
.dialog { width: min(980px, 94vw); max-height: 94vh; overflow: auto; background: var(--panel); border-radius: 6px; box-shadow: 0 10px 40px rgba(0,0,0,.25); padding: 14px 16px 16px; display: grid; gap: 12px; }
header { display: flex; align-items: center; justify-content: space-between; font-size: 15px; }
.x { border: 0; background: none; font-size: 16px; cursor: pointer; color: var(--ink-2); }
.preview { max-height: 46vh; overflow: hidden; border-radius: 6px; border: 1px solid var(--line); display: grid; place-items: center; background: var(--stage); }
.preview :deep(canvas) { max-height: 46vh; width: auto !important; max-width: 100%; height: auto; }
.grid { display: grid; grid-template-columns: 70px 1fr; gap: 6px 10px; align-items: center; font-size: 13px; }
.grid > label { font-weight: 600; color: var(--ink-2); }
.inline { display: flex; gap: 6px; align-items: center; }
.inline input { width: 80px; }
.check { display: flex; gap: 6px; align-items: center; }
.ways { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.ways section { border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; display: grid; gap: 8px; align-content: start; font-size: 13px; }
.ways h3 { margin: 0; font-size: 14px; }
.ways p { margin: 0; color: var(--ink-2); }
.secs { width: 64px; }
.bar { height: 6px; background: var(--panel-2); border-radius: 3px; overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--accent); }
.done { color: var(--good) !important; }
@media (max-width: 760px) { .ways { grid-template-columns: 1fr; } }
</style>
