<script setup>
// A rotary selector (W2 in the HUD mockups: a mode dial, as a camera's): its choices round a knob, a small light at each,
// lit at the one it's on; the knob points there. Click a choice, or turn the knob (it clicks into place at each), or
// the wheel or the arrow keys (once it has the focus) step it. options: [{ id, label, icon?, tip? }]; arc: how far
// round they go (degrees, centred at the top); "change": the id it's turned to.
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import Icon from "./Icon.vue";

const props = defineProps({
  value: { type: [String, Number, null], default: null }, options: { type: Array, required: true },
  label: { type: String, default: "" }, arc: { type: Number, default: 270 }, size: { type: Number, default: 64 },
  width: { type: Number, default: 0 }, height: { type: Number, default: 0 },   // (width 0: as wide as where it is)
});
const emit = defineEmits(["change"]);
const n = computed(() => props.options.length);
const step = computed(() => (n.value > 1 ? (props.arc >= 360 ? 360 / n.value : props.arc / (n.value - 1)) : 0));
const angleOf = (k) => (props.arc >= 360 ? k * step.value : -props.arc / 2 + k * step.value);   // (0: the top, clockwise)
const idx = computed(() => props.options.findIndex((o) => o.id === props.value));   // (−1: none of them; the knob rests at the first)
const turning = ref(null);   // (an angle while the knob is dragged)
const knobAngle = computed(() => turning.value ?? angleOf(Math.max(0, idx.value)));
const box = ref(null), measured = ref(260);
let ro = null;
onMounted(() => { ro = new ResizeObserver(([e]) => { const w = Math.max(160, e.contentRect.width); requestAnimationFrame(() => { if (Math.abs(w - measured.value) > 0.5) measured.value = w; }); }); ro.observe(box.value.parentElement); });   // (a frame later: no resize loop)
onBeforeUnmount(() => ro?.disconnect());
const Wd = computed(() => Math.min(props.width || Infinity, measured.value));
const H = computed(() => props.height || props.size + 86);
const cx = computed(() => Wd.value / 2), cy = computed(() => H.value / 2 + 4);
const R = computed(() => props.size / 2 + 16);   // (the lights)
const place = (k) => {
  const a = (angleOf(k) * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
  const lx = cx.value + s * R.value, ly = cy.value - c * R.value;
  const tx = cx.value + s * (R.value + 12), ty = cy.value - c * (R.value + 10);
  const align = s > 0.25 ? "left" : s < -0.25 ? "right" : "center";
  return { lx, ly, tx, ty, align };
};
const choose = (k) => { const o = props.options[(k + n.value) % n.value]; if (o && o.id !== props.value) emit("change", o.id); };
function turn(e) {
  if (e.button !== 0) return;
  const el = e.currentTarget, r = box.value.getBoundingClientRect();
  el.setPointerCapture(e.pointerId);
  const at = (ev) => {
    let a = (Math.atan2(ev.clientX - (r.left + cx.value), -(ev.clientY - (r.top + cy.value))) * 180) / Math.PI;
    if (props.arc < 360) a = Math.max(-props.arc / 2, Math.min(props.arc / 2, a));
    turning.value = a;
    // the nearest choice (round, for a full circle)
    let best = 0, bd = Infinity;
    props.options.forEach((_, k) => { let d = Math.abs(angleOf(k) - a); if (props.arc >= 360) d = Math.min(d, 360 - d); if (d < bd) { bd = d; best = k; } });
    choose(best);
  };
  const up = () => { el.removeEventListener("pointermove", at); el.removeEventListener("pointerup", up); turning.value = null; };
  el.addEventListener("pointermove", at); el.addEventListener("pointerup", up);
}
function key(e) {
  const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!k) return;
  e.preventDefault();
  const j = Math.max(0, idx.value) + (idx.value < 0 ? 0 : k);
  if (props.arc >= 360 || (j >= 0 && j < n.value)) choose(j);
}
function wheel(e) { if (document.activeElement !== e.currentTarget) return; e.preventDefault(); key({ key: e.deltaY < 0 ? "ArrowRight" : "ArrowLeft", preventDefault() {} }); }
</script>

<template>
  <div ref="box" class="rotary" :style="{ width: `${Wd}px`, height: `${H}px`, '--side': `${Math.max(50, Wd / 2 - R - 16)}px` }" role="radiogroup" :aria-label="label">
    <!-- the lights and the choices round it -->
    <template v-for="(o, k) in options" :key="String(o.id)">
      <i class="led" :class="{ on: k === idx }" :style="{ left: `${place(k).lx}px`, top: `${place(k).ly}px` }" />
      <button type="button" class="opt" :class="[place(k).align, { on: k === idx }]" role="radio" :aria-checked="k === idx" :title="o.tip || o.label"
        :style="{ left: `${place(k).tx}px`, top: `${place(k).ty}px` }" @click="choose(k)">
        <Icon v-if="o.icon" :name="o.icon" :size="12" /><span>{{ o.label }}</span>
      </button>
    </template>
    <!-- the knob -->
    <button type="button" class="knob" :style="{ width: `${size}px`, height: `${size}px`, left: `${cx - size / 2}px`, top: `${cy - size / 2}px` }"
      :aria-label="`${label}: ${options[idx]?.label || 'none'} (turn it, or the arrow keys)`" :title="`${label}: turn it`" @pointerdown="turn" @keydown="key" @wheel="wheel">
      <span class="grip" :style="{ transform: `rotate(${knobAngle}deg)`, transition: turning === null ? 'transform .18s cubic-bezier(.3,1.6,.5,1)' : 'none' }"><i /></span>
    </button>
  </div>
</template>

<style scoped>
.rotary { position: relative; flex: none; margin: 0 auto; user-select: none; }
.led { position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: #3A3A3D; }
.led.on { background: var(--active); box-shadow: 0 0 6px var(--active); }
:root:not([data-theme="dark"]) .led { background: #D9CFBD; }
.opt { position: absolute; display: inline-flex; align-items: center; gap: 3px; max-width: var(--side); padding: 1px 3px; border: 0; border-radius: 5px; background: none; color: var(--ink-3); font-size: 10.5px; font-weight: 600; line-height: 1.15; cursor: pointer; transform: translate(-50%, -50%); }
.opt span { white-space: normal; }   /* (a long name: two lines, kept inside) */
.opt.right { text-align: right; }
.opt.left { transform: translate(0, -50%); }
.opt.right { transform: translate(-100%, -50%); }
.opt:hover { color: var(--ink); }
.opt.on { color: var(--on-ink); }
.opt:focus-visible, .knob:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
.knob { position: absolute; padding: 0; border: 0; border-radius: 50%; background: var(--groove); box-shadow: var(--groove-shadow); cursor: grab; touch-action: none; }
.knob:active { cursor: grabbing; }
.grip { position: absolute; inset: 6px; border-radius: 50%; background: radial-gradient(circle at 40% 32%, #4E4E52, #333336 62%, #262628); box-shadow: 0 6px 10px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.18); }
:root:not([data-theme="dark"]) .grip { background: radial-gradient(circle at 40% 32%, #FFFFFF, #E8E1D3 70%); box-shadow: 0 2px 4px rgba(31,36,51,.2), inset 0 0 0 1px #DCCFB6; }
.grip i { position: absolute; left: calc(50% - 2px); top: 5px; width: 4px; height: 26%; border-radius: 2px; background: var(--active); }
</style>
