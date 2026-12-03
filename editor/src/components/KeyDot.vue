<script setup>
// A number's key (◆), beside its control (the look's numbers, the render's, a camera filter's, a light's power): it
// shows whether the number is keyed, as Blender does: hollow, no track; green, it has a track (it changes over
// time); yellow and full, a key at the playhead. The fader beside it takes the same colour (style.css: .row:has(.keydot)).
// Click: a key of it at the playhead (the panel's own: "key"). Right-click: key it here, take out the key here, take
// out all its keys, show its track on the timeline.
import { computed, ref, onBeforeUnmount } from "vue";
import { state, select, tlOf } from "../store.js";
import * as A from "../actions.js";

const props = defineProps({ target: { type: String, required: true }, prop: { type: String, default: undefined }, tip: { type: String, default: "A key of it at the playhead" } });
const emit = defineEmits(["key"]);
const t = computed(() => (tlOf()?.tracks || []).findIndex((tr) => tr.target === props.target && tr.prop === props.prop && Array.isArray(tr.keys)));
const track = computed(() => (t.value >= 0 ? tlOf().tracks[t.value] : null));
const here = computed(() => track.value?.keys?.findIndex((k) => Math.abs(k[0] - state.tl.t) < 0.02) ?? -1);
const look = computed(() => (!track.value?.keys?.length ? "" : here.value >= 0 ? "here" : "track"));
const title = computed(() => `${props.tip}${look.value === "here" ? " (it has one here)" : look.value === "track" ? ` (it's keyed: ${track.value.keys.length} key${track.value.keys.length > 1 ? "s" : ""})` : ""} · right-click: more`);

const menu = ref(null), el = ref(null);
let off = null;
function open(e) {
  e.preventDefault();
  const doc = el.value?.ownerDocument || document;   // (a panel in a window of its own: that window's)
  const win = doc.defaultView || window, W = 220, H = 4 * 34 + 16;   // (it stays inside the window: a ◆ is at a panel's right edge)
  menu.value = { x: Math.max(4, Math.min(e.clientX, win.innerWidth - W - 4)), y: Math.max(4, Math.min(e.clientY, win.innerHeight - H - 4)) };
  const away = (ev) => { if (ev.type === "keydown" ? ev.key === "Escape" : !ev.target.closest?.(".keymenu")) close(); };
  doc.addEventListener("pointerdown", away, true); doc.addEventListener("keydown", away, true);
  off = () => { doc.removeEventListener("pointerdown", away, true); doc.removeEventListener("keydown", away, true); };
}
function close() { menu.value = null; off?.(); off = null; }
onBeforeUnmount(close);
function act(fn) { close(); fn(); }
function showTrack() {
  state.bottom = "timeline";
  state.tl.view = "keys";
  if (!state.tl.open.includes(props.target)) state.tl.open = [...state.tl.open, props.target];   // (its row unfolded)
  select({ kind: "track", t: t.value });
}
</script>

<template>
  <span ref="el" class="keydot" :class="look">
    <button type="button" class="kd" :title="title" :aria-label="title" @click="emit('key')" @contextmenu="open"><Icon name="diamond" :size="12" /></button>
    <div v-if="menu" class="dropmenu keymenu" :style="{ position: 'fixed', left: `${menu.x}px`, top: `${menu.y}px` }" role="menu">
      <button role="menuitem" @click="act(() => emit('key'))"><Icon name="diamond" /> Key it here ({{ state.tl.t }} s)</button>
      <button v-if="here >= 0" role="menuitem" @click="act(() => A.removeTlKey(t, here))"><Icon name="x" /> Take out the key here</button>
      <button v-if="track" role="menuitem" @click="act(() => A.removeTrack(t))"><Icon name="trash" /> Take out all its keys</button>
      <button v-if="track" role="menuitem" @click="act(showTrack)"><Icon name="film" /> Show its track</button>
    </div>
  </span>
</template>

<style scoped>
.keydot { flex: none; display: inline-grid; }
.kd { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.kd:hover { color: var(--active); }
.track .kd { color: var(--good); }
.here .kd { color: var(--yellow); }
.here .kd :deep(svg) { fill: currentColor; }
.keymenu { min-width: 200px; }
</style>
