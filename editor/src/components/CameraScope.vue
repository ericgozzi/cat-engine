<script setup>
// The camera's screen (the picked camera, StageProps.vue): all of it at a look, lines on black.
//   From above (left): the camera, the dot it looks at, what it sees (a cone as wide as its lens; iso: a band), how far
//   (metres); drag the camera or the dot to move them along the ground.
//   From the side (right): how high each is and how much it tilts; drag either up or down.
//   Its state on the screen: perspective or iso, the lens (degrees and the mm of a full-frame camera), its zoom, main,
//   live (looked through), keyed (each with its icon).
// Under it: a lens ring (drag it, or press a focal length: 14 … 135 mm), perspective or iso, zoom, the screen it's seen on
// (camshapes.js: what's outside is dimmed in the view through it; the cone above is as wide as it).
// The lock (on unless you open it): moving the camera takes what it looks at along (on the map, its height, its
// numbers), so it keeps looking the same way; aiming it (the dot) still moves only the dot.
// Its other settings (CAMERA_SETTINGS, each keyable: the timeline's key stores them all): roll, shake and how fast (ring
// knobs), exposure and the shift (faders), near and far.
// "change": (patch, what) for A.setCamera: { at }, { look }, { fov }, { projection }, { zoom }... One drag, one undo step.
import { ref, computed, watch } from "vue";
import { sender, drag } from "../controls.js";
import { CAMERA_FOV, CAMERA_SETTINGS } from "@engine/index.js";
import { state } from "../store.js";
import { CAM_SHAPES, shapeOf } from "../camshapes.js";
import RingKnob from "./RingKnob.vue";
import Seg from "./Seg.vue";
import Help from "./Help.vue";

const props = defineProps({ cam: { type: Object, required: true }, main: Boolean, live: Boolean, keyed: Boolean });
const emit = defineEmits(["change"]);
const at = ref([...props.cam.at]), look = ref([...props.cam.look]), fov = ref(props.cam.fov ?? CAMERA_FOV);
let dragging = false;
watch(() => [props.cam.at, props.cam.look, props.cam.fov], () => { if (dragging) return; at.value = [...props.cam.at]; look.value = [...props.cam.look]; fov.value = props.cam.fov ?? CAMERA_FOV; }, { deep: true });
const iso = computed(() => props.cam.projection === "iso");
const zoom = computed(() => props.cam.zoom ?? 1);
const r2 = (v) => Math.round(v * 100) / 100;
const lock = ref(true);
const setIso = (on) => { if (on !== iso.value) emit("change", { projection: on ? "iso" : "" }, `${props.cam.name}: ${on ? "iso (flat)" : "perspective"}`); };
const val = (k) => props.cam[k] ?? CAMERA_SETTINGS[k];
const setting = (k, v, what) => emit("change", { [k]: v === CAMERA_SETTINGS[k] ? undefined : v }, what);
// the look moved as the camera did (the lock)
const along = (n, from, lookFrom) => lookFrom.map((x, i) => r2(x + n[i] - from[i]));
let pending = null;
const { send, later } = sender((_, p) => p && emit("change", p.patch, p.what), () => pending);
const out = (patch, what) => { pending = { patch, what }; later(); };
const done = () => { send(); dragging = false; };

// ── the lens ── (the vertical fov and a full-frame camera's mm: 24 mm tall)
const mmOf = (f) => 12 / Math.tan((f * Math.PI) / 360);
const fovOf = (mm) => Math.round((360 / Math.PI) * Math.atan(12 / mm));
const mm = computed(() => Math.round(mmOf(fov.value)));
const hfov = computed(() => (2 * Math.atan(Math.tan((fov.value * Math.PI) / 360) * (shapeOf(state.camShape).aspect ?? 16 / 9)) * 180) / Math.PI);   // (across the screen it's seen on; the view's own: a 16:9 picture)
const MARKS = [14, 18, 24, 35, 50, 85, 135];
const LMIN = Math.log(12), LMAX = Math.log(140);
const mmX = (m) => ((Math.log(m) - LMIN) / (LMAX - LMIN)) * 100;   // (% along the ring)
const ring = ref(null);
function lensDrag(e) {
  const r = ring.value.getBoundingClientRect();
  const set = (ev) => {
    const k = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), m = Math.exp(LMIN + k * (LMAX - LMIN));
    const f = Math.min(90, Math.max(10, fovOf(m)));
    if (f !== fov.value) { fov.value = f; out({ fov: f === CAMERA_FOV ? undefined : f }, "how wide it sees"); }
  };
  if (drag(e, set, done)) { dragging = true; set(e); }
}
function lensKey(e) {
  const k = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key];   // (left: wider)
  if (!k) return;
  e.preventDefault();
  const f = Math.min(90, Math.max(10, fov.value + k * (e.shiftKey ? 5 : 1)));
  fov.value = f; emit("change", { fov: f === CAMERA_FOV ? undefined : f }, "how wide it sees");
}
function typed(which, k, e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  const n = [...(which === "at" ? at.value : look.value)]; n[k] = r2(v);
  if (which === "at" && lock.value) return emit("change", { at: n, look: along(n, at.value, look.value) }, "where the camera is (and where it looks, locked)");
  emit("change", { [which]: n }, which === "at" ? "where the camera is" : "where it looks");
}
const pickMM = (m) => { const f = fovOf(m); fov.value = f; emit("change", { fov: f === CAMERA_FOV ? undefined : f }, `a ${m} mm lens`); };

// ── from above ── (the screen: 300 × 180; above: x 0 … 196; the side: 204 … 300)
const PW = 196, H = 180, PAD = 26;
const frame = ref(null);   // (fixed while dragging, so it doesn't run away)
const fit = () => {
  const xs = [at.value[0], look.value[0]], zs = [at.value[2], look.value[2]];
  const cx = (xs[0] + xs[1]) / 2, cz = (zs[0] + zs[1]) / 2;
  const span = Math.max(4, Math.abs(xs[0] - xs[1]) * 1.25, Math.abs(zs[0] - zs[1]) * 1.25 * (PW / H));
  return { cx, cz, s: (PW - PAD * 2) / span };
};
const F = computed(() => frame.value || fit());
const sx = (x) => PW / 2 + (x - F.value.cx) * F.value.s;
const sz = (z) => H / 2 + 6 + (z - F.value.cz) * F.value.s;
const toWorld = (px, py) => [F.value.cx + (px - PW / 2) / F.value.s, F.value.cz + (py - H / 2 - 6) / F.value.s];
const dist = computed(() => Math.hypot(look.value[0] - at.value[0], look.value[1] - at.value[1], look.value[2] - at.value[2]));
const ground = computed(() => Math.hypot(look.value[0] - at.value[0], look.value[2] - at.value[2]));
const heading = computed(() => Math.atan2(look.value[2] - at.value[2], look.value[0] - at.value[0]));   // (on the screen: atan2(dz, dx))
const cone = computed(() => {
  const L = Math.max(ground.value * F.value.s * 1.15, 60), a = heading.value, x0 = sx(at.value[0]), y0 = sz(at.value[2]);
  if (iso.value) {
    const half = (Math.max(2, ground.value * 0.6) / zoom.value) * F.value.s / 2, nx = -Math.sin(a), ny = Math.cos(a);
    const p = (k, d) => [x0 + Math.cos(a) * d + nx * half * k, y0 + Math.sin(a) * d + ny * half * k];
    const [a1, a2, a3, a4] = [p(-1, 0), p(-1, L), p(1, L), p(1, 0)];
    return `M${a1} L${a2} L${a3} L${a4} Z`.replace(/,/g, " ");
  }
  const h = ((hfov.value / zoom.value) * Math.PI) / 360;
  const e1 = [x0 + Math.cos(a - h) * L, y0 + Math.sin(a - h) * L], e2 = [x0 + Math.cos(a + h) * L, y0 + Math.sin(a + h) * L];
  return `M${x0} ${y0} L${e1[0]} ${e1[1]} A${L} ${L} 0 0 1 ${e2[0]} ${e2[1]} Z`;
});
const camDeg = computed(() => (heading.value * 180) / Math.PI);
const svg = ref(null);
const toSvg = (e) => { const r = svg.value.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * H]; };
function grab(which, e) {
  frame.value = fit();
  const at0 = [...at.value], look0 = [...look.value], locked = which === "at" && lock.value;
  const set = (ev) => {
    const [px, py] = toSvg(ev), [x, z] = toWorld(px, py), p = which === "at" ? at : look, n = [r2(x), p.value[1], r2(z)];
    p.value = n;
    if (locked) { look.value = along(n, at0, look0); out({ at: n, look: look.value }, "where the camera is (and where it looks, locked)"); }
    else out({ [which]: n }, which === "at" ? "where the camera is" : "where it looks");
  };
  if (drag(e, set, () => { done(); frame.value = null; })) dragging = true;
}

// ── from the side ── (x 210 … 292: the camera on the left, what it looks at on the right; the ground at 158)
const SX0 = 214, SX1 = 290, GY = 158;
const top = computed(() => Math.max(2, at.value[1], look.value[1]) * 1.2);
const hy = (y) => GY - (y / top.value) * 118;
const tilt = computed(() => Math.round((Math.atan2(look.value[1] - at.value[1], Math.max(0.01, ground.value)) * 180) / Math.PI));
function lift(which, e) {
  const t0 = top.value, at0 = [...at.value], look0 = [...look.value], locked = which === "at" && lock.value;
  const set = (ev) => {
    const [, py] = toSvg(ev), y = r2(Math.max(0, ((GY - py) / 118) * t0)), p = which === "at" ? at : look, n = [p.value[0], y, p.value[2]];
    p.value = n;
    if (locked) { look.value = along(n, at0, look0); out({ at: n, look: look.value }, "how high the camera is (and where it looks, locked)"); }
    else out({ [which]: n }, which === "at" ? "how high the camera is" : "how high it looks");
  };
  if (drag(e, set, done)) dragging = true;
}
</script>

<template>
  <div class="camscope">
    <div class="screen">
      <svg ref="svg" viewBox="0 0 300 180" role="img" :aria-label="`${cam.name}: ${iso ? 'iso' : `${fov}°, ${mm} mm`}, ${r2(dist)} m from what it looks at, tilted ${tilt}°`">
        <!-- from above -->
        <g class="grid"><line v-for="k in 9" :key="`g${k}`" :x1="k * 22" y1="14" :x2="k * 22" :y2="H - 6" /></g>
        <line :x1="sx(0) - 5" :y1="sz(0)" :x2="sx(0) + 5" :y2="sz(0)" stroke="#5A5A5E" /><line :x1="sx(0)" :y1="sz(0) - 5" :x2="sx(0)" :y2="sz(0) + 5" stroke="#5A5A5E" />
        <path :d="cone" fill="rgba(94,212,232,.08)" stroke="#5ED4E8" stroke-width="1" />
        <line :x1="sx(at[0])" :y1="sz(at[2])" :x2="sx(look[0])" :y2="sz(look[2])" stroke="#5ED4E8" stroke-width=".8" stroke-dasharray="3 3" />
        <text :x="(sx(at[0]) + sx(look[0])) / 2 + 4" :y="(sz(at[2]) + sz(look[2])) / 2 - 4" class="t" fill="#5ED4E8">{{ r2(dist) }} m</text>
        <g class="grab" :transform="`translate(${sx(at[0])} ${sz(at[2])}) rotate(${camDeg})`" @pointerdown="grab('at', $event)">
          <circle r="14" fill="transparent" />
          <rect x="-9" y="-6" width="12" height="12" rx="2" fill="#000" stroke="#ECECEE" stroke-width="1.6" />
          <path d="M3 -4 L9 -7 L9 7 L3 4 Z" fill="#ECECEE" />
        </g>
        <g class="grab" @pointerdown="grab('look', $event)">
          <circle :cx="sx(look[0])" :cy="sz(look[2])" r="12" fill="transparent" />
          <circle :cx="sx(look[0])" :cy="sz(look[2])" r="5" fill="none" stroke="#FF7A45" stroke-width="1.6" />
          <circle :cx="sx(look[0])" :cy="sz(look[2])" r="1.8" fill="#FF7A45" />
        </g>
        <!-- from the side -->
        <rect x="202" y="10" width="94" height="164" rx="6" fill="#050506" stroke="#1E1E21" />
        <line :x1="SX0 - 8" :y1="GY" :x2="SX1 + 6" :y2="GY" stroke="#5A5A5E" />
        <line :x1="SX0" :y1="hy(at[1])" :x2="SX1" :y2="hy(look[1])" stroke="#5ED4E8" stroke-width=".8" stroke-dasharray="3 3" />
        <line :x1="SX0" :y1="GY" :x2="SX0" :y2="hy(at[1])" stroke="#ECECEE" stroke-width=".6" opacity=".5" />
        <line :x1="SX1" :y1="GY" :x2="SX1" :y2="hy(look[1])" stroke="#FF7A45" stroke-width=".6" opacity=".5" />
        <g class="grabv" @pointerdown="lift('at', $event)">
          <circle :cx="SX0" :cy="hy(at[1])" r="12" fill="transparent" />
          <rect :x="SX0 - 6" :y="hy(at[1]) - 5" width="12" height="10" rx="2" fill="#000" stroke="#ECECEE" stroke-width="1.5" />
        </g>
        <g class="grabv" @pointerdown="lift('look', $event)">
          <circle :cx="SX1" :cy="hy(look[1])" r="12" fill="transparent" />
          <circle :cx="SX1" :cy="hy(look[1])" r="4.5" fill="none" stroke="#FF7A45" stroke-width="1.5" />
        </g>
        <text :x="SX0 + 2" :y="hy(at[1]) - 9" class="t" fill="#ECECEE">{{ r2(at[1]) }} m</text>
        <text :x="SX1" :y="hy(look[1]) + 16" class="t end" fill="#FF7A45">{{ r2(look[1]) }} m</text>
        <text x="249" y="22" class="t mid" fill="#8A8A90">SIDE · TILT {{ tilt }}°</text>
      </svg>
      <span class="ro tl">{{ iso ? "ISO" : `${fov}° · ${mm} MM` }}{{ zoom !== 1 ? ` · ×${zoom}` : "" }}{{ val("roll") ? ` · ROLL ${val("roll")}°` : "" }}{{ val("shake") ? ` · SHAKE ${val("shake")}` : "" }}</span>
      <button class="lock" :class="{ on: lock }" :aria-pressed="lock" :title="lock ? 'Locked: moving the camera takes where it looks along (click: move them apart)' : 'Open: the camera and where it looks move apart (click: lock them)'" :aria-label="lock ? 'Unlock the camera from its target' : 'Lock the camera to its target'" @click="lock = !lock"><Icon :name="lock ? 'lock' : 'lock-open'" :size="12" /></button>
      <span class="ro bl"><b v-if="main" class="star"><Icon name="star" :size="10" /> MAIN</b><b v-if="live" class="live"><Icon name="eye" :size="10" /> LIVE</b><b v-if="keyed" class="keyed"><Icon name="diamond" :size="10" /> KEYED</b></span>
    </div>

    <!-- the lens ring -->
    <div class="lens" :class="{ off: iso }">
      <div class="marks"><button v-for="m in MARKS" :key="m" :class="{ on: Math.abs(mm - m) <= 1 }" :style="{ left: `${mmX(m)}%` }" :aria-pressed="Math.abs(mm - m) <= 1" :title="`A ${m} mm lens (${fovOf(m)}°)`" @click="pickMM(m)">{{ m }}</button></div>
      <div ref="ring" class="ring" role="slider" tabindex="0" aria-label="The lens: how wide it sees" :aria-valuenow="fov" :aria-valuetext="`${mm} mm, ${fov}°`" title="Drag the ring: wide on the left, long on the right (or the arrow keys)" @pointerdown="lensDrag" @keydown="lensKey">
        <span class="idx" :style="{ left: `${mmX(mm)}%` }" />
      </div>
    </div>

    <div class="row">
      <!-- a slide switch: perspective on the left, iso on the right -->
      <span class="switch">
        <button type="button" class="side" :class="{ lit: !iso }" title="Perspective: through a lens, far things smaller" @click="setIso(false)"><Icon name="cone" :size="13" /> Persp</button>
        <button type="button" class="slide" :class="{ right: iso }" role="switch" :aria-checked="iso" :aria-label="iso ? 'Iso: flat (switch to perspective)' : 'Perspective (switch to iso: flat)'"
          :title="iso ? 'Iso: flat, nothing gets smaller with distance (click: perspective)' : 'Perspective (click: iso, flat)'" @click="setIso(!iso)"><i /></button>
        <button type="button" class="side" :class="{ lit: iso }" title="Iso: flat, nothing gets smaller with distance" @click="setIso(true)">Iso <Icon name="box" :size="13" /></button>
      </span>
      <Fader class="zoom" :value="zoom" :min="0.25" :max="4" :step="0.05" unit="×" label="Zoom" @change="(v) => emit('change', { zoom: v === 1 ? '' : v }, 'its zoom')" />
    </div>

    <div class="shape">
      <span class="h">Screen</span><Seg compact :value="state.camShape" :options="CAM_SHAPES" label="The screen it's seen on" @change="(id) => (state.camShape = id)" />
      <Help tip="What each screen sees through it" title="The screen it's seen on">
        <p>Look through the camera (the eye): the view shows what that screen shows, and dims the rest. It's only for you: nothing is saved in the scene.</p>
        <p>A lens is set from top to bottom, so a phone held upright sees much less to the sides than a wide screen. If one picture can't do both, make a second camera for the phone.</p>
      </Help>
    </div>

    <div class="nums">
      <span /><b class="cx">x</b><b class="cy">y</b><b class="cz">z</b>
      <span class="h">at</span><input v-for="k in 3" :key="`a${k}`" type="number" step="0.1" :value="at[k - 1]" :aria-label="`where it is, ${'xyz'[k - 1]}`" @change="typed('at', k - 1, $event)">
      <span class="h">looks</span><input v-for="k in 3" :key="`l${k}`" type="number" step="0.1" :value="look[k - 1]" :aria-label="`where it looks, ${'xyz'[k - 1]}`" @change="typed('look', k - 1, $event)">
    </div>

    <!-- its other settings: each keyable (Key it stores them all) -->
    <div class="h3"><Icon name="sliders-horizontal" :size="12" /> Feel</div>
    <div class="knobs">
      <RingKnob :size="58" :value="val('roll')" :min="-45" :max="45" :step="1" color="#5ED4E8" label="roll °" @change="(v) => setting('roll', v, 'its roll')" />
      <RingKnob :size="58" :value="val('shake')" :min="0" :max="1" :step="0.05" color="#FF5C85" label="shake" @change="(v) => setting('shake', v, 'its shake')" />
      <RingKnob :size="58" :value="val('shakeSpeed')" :min="0.2" :max="4" :step="0.1" color="#FF5C85" label="speed" @change="(v) => setting('shakeSpeed', v, 'how fast it shakes')" />
    </div>
    <div class="sets">
      <label>Exposure</label><Fader :value="val('exposure')" :min="0.25" :max="4" :step="0.05" unit="×" color="#FFD23F" label="Exposure" @change="(v) => setting('exposure', v, 'its exposure')" />
      <label title="The picture moved sideways, the camera not turned (an architect's lens)">Shift x</label><Fader :value="val('shiftX')" :min="-0.5" :max="0.5" :step="0.01" label="Shift x" @change="(v) => setting('shiftX', v, 'its shift')" />
      <label title="The picture moved up or down, the camera not turned: straight walls stay straight">Shift y</label><Fader :value="val('shiftY')" :min="-0.5" :max="0.5" :step="0.01" label="Shift y" @change="(v) => setting('shiftY', v, 'its shift')" />
    </div>
    <div class="nums n2">
      <span class="h" title="What's nearer (m) isn't drawn">near</span><input type="number" step="0.05" min="0.001" :value="val('near')" aria-label="Near, metres" @change="setting('near', Math.max(0.001, Number($event.target.value) || CAMERA_SETTINGS.near), 'how near it draws')">
      <span class="h" title="What's further (m) isn't drawn">far</span><input type="number" step="10" min="1" :value="val('far')" aria-label="Far, metres" @change="setting('far', Math.max(1, Number($event.target.value) || CAMERA_SETTINGS.far), 'how far it draws')">
    </div>
  </div>
</template>

<style scoped>
.camscope { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 4px 12px 8px; }
.screen { position: relative; aspect-ratio: 300 / 180; border-radius: 12px; background: #000; box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #18181A, 0 1px 0 4px rgba(255,255,255,.05); overflow: hidden; user-select: none; touch-action: none; }
:root:not([data-theme="dark"]) .screen { box-shadow: inset 0 3px 10px rgba(0,0,0,.95), 0 0 0 4px #E6DCC8; }
.screen > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.grid line { stroke: #141416; }
.grab { cursor: move; }
.grabv { cursor: ns-resize; }
.t { font: 500 8px var(--mono); }
.t.end { text-anchor: end; } .t.mid { text-anchor: middle; }
.ro { position: absolute; left: 10px; font: 500 9px var(--mono); letter-spacing: .06em; pointer-events: none; }
.ro.tl { top: 7px; color: #5ED4E8; }
.ro.bl { bottom: 6px; display: flex; gap: 8px; }
.ro b { display: inline-flex; align-items: center; gap: 3px; font-weight: 600; }
.star { color: #FFD23F; } .live { color: #FF5C85; } .keyed { color: #B98CFF; }
.lens { display: grid; gap: 3px; }
.lens.off { opacity: .4; pointer-events: none; }
.marks { position: relative; height: 18px; margin: 0 10px; }
.marks button { position: absolute; transform: translateX(-50%); padding: 1px 4px; border: 0; border-radius: 4px; background: none; color: var(--ink-3); font: 600 9.5px var(--mono); cursor: pointer; }
.marks button.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.ring { position: relative; height: 26px; border-radius: 6px; cursor: ew-resize; touch-action: none;
  background: repeating-linear-gradient(90deg, #43474C 0 3px, #26292C 3px 6px); box-shadow: inset 0 1px 0 rgba(255,255,255,.18), inset 0 -2px 3px rgba(0,0,0,.5), 0 2px 4px rgba(0,0,0,.5); }
:root:not([data-theme="dark"]) .ring { background: repeating-linear-gradient(90deg, #FFFFFF 0 3px, #DCCFB6 3px 6px); box-shadow: inset 0 0 0 1px #CDBE9F; }
.ring:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.idx { position: absolute; top: -3px; bottom: -3px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--active); box-shadow: 0 0 6px var(--active); }
.row { display: flex; align-items: center; gap: 10px; }
.shape { display: flex; align-items: center; gap: 8px; }
.shape .h { flex: none; font-size: 10.5px; font-weight: 600; color: var(--ink-3); }
.shape .seg { flex: 1; min-width: 0; }
.switch { display: flex; align-items: center; gap: 4px; flex: none; }
.switch .side { display: inline-flex; align-items: center; gap: 3px; padding: 0 2px; border: 0; background: none; color: var(--ink-3); font: 700 9.5px var(--mono); letter-spacing: .04em; text-transform: uppercase; cursor: pointer; }
.switch .side.lit { color: var(--on-ink); text-shadow: 0 0 6px color-mix(in srgb, var(--on-ink) 50%, transparent); }
.slide { position: relative; width: 46px; height: 24px; padding: 0; border: 0; border-radius: 12px; background: var(--groove); box-shadow: var(--groove-shadow); cursor: pointer; }
.slide i { position: absolute; top: 3px; left: 3px; width: 22px; height: 18px; border-radius: 9px; background: var(--cap); box-shadow: var(--cap-shadow); transition: left .16s ease-out; }
.slide i::after { content: ""; position: absolute; left: 10px; top: 4px; width: 2px; height: 10px; border-radius: 1px; background: var(--active); }
.slide.right i { left: 21px; }
.slide:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.lock { position: absolute; right: 36%; bottom: 6px; display: grid; place-items: center; width: 24px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: rgba(30,30,33,.95); color: #8A8A90; box-shadow: inset 0 1px 0 rgba(255,255,255,.1), 0 2px 0 #000; cursor: pointer; }
.lock.on { color: #FF7A45; background: #161618; box-shadow: inset 0 2px 4px rgba(0,0,0,.9); }
.h3 { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); }
.knobs { display: flex; justify-content: space-around; }
.sets { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 6px 8px; align-items: center; }
.sets label { font-size: 11px; color: var(--ink-2); }
.nums.n2 { grid-template-columns: 40px minmax(0, 1fr) 40px minmax(0, 1fr); }
.nums { display: grid; grid-template-columns: 40px repeat(3, minmax(0, 1fr)); gap: 4px 5px; align-items: center; }
.nums b { font-size: 9.5px; font-weight: 700; text-align: center; }
.nums b.cx { color: var(--x); } .nums b.cy { color: var(--y); } .nums b.cz { color: var(--z); }
.nums .h { font-size: 10.5px; font-weight: 600; color: var(--ink-3); }
.nums input { text-align: center; padding: 2px 4px; }
.zoom { flex: 1; min-width: 0; }
</style>
