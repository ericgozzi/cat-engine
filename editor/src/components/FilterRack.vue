<script setup>
// :sliders-horizontal: A camera's filters (engine/scene/filters.js), part of its inspector: a rack of modules, one per
// filter, in its order. Each: its power key (pressed in: on), its name and a "?", up / down, take it off; its numbers on
// faders, each with a diamond (a key of it at the playhead); a colour; the focus ones, a thing to follow. Under them, a
// key per kind not on it yet: add it. The view shows them in the Look view (the camera looked through, else the main one).
import { computed } from "vue";
import { state, tlOf } from "../store.js";
import * as A from "../actions.js";
import { view } from "../viewapi.js";
import { FILTERS, FILTER_KINDS, filtersAt, canFilter } from "@engine/index.js";

const props = defineProps({ cam: { type: Object, required: true }, i: { type: Number, required: true } });
const list = computed(() => (state.version, filtersAt(state.scene, props.cam, state.tl.t)));
const raw = (kind) => props.cam.filters?.find((f) => f.kind === kind) || {};
const missing = computed(() => FILTER_KINDS.filter((k) => !list.value.some((f) => f.kind === k)));
const keyed = computed(() => !!tlOf());
const plain = (label) => label.replace(/^:[\w-]+:\s*/, "");
const iconOf = (kind) => FILTERS[kind].label.match(/^:([\w-]+):/)?.[1] || "sparkles";
// things a filter can follow (by their name)
const things = computed(() => (state.version, A.trackTargets().filter((x) => !x.person && !x.camera && !x.cuts && !x.look).map((x) => x.target)));
const set = (kind, patch, what) => A.setFilter(props.i, kind, patch, what);
const key = (f, k) => A.keyFilter(props.cam.name, `filter.${f.kind}.${k}`, f[k], state.tl.t);
// (what the view can show: the old WebGL renderer has no filters)
const noFilters = computed(() => view.vp && !canFilter(view.vp.renderer));
const inLook = computed(() => !!state.look);
</script>

<template>
  <h2><Icon name="sliders-horizontal" /> Filters <small class="kind">{{ list.length ? `${list.filter((f) => f.on).length} of ${list.length} on` : "none yet" }}</small>
    <Help title="Camera filters" tip="What the picture goes through after the scene is drawn. Seen in the Look view.">
      <p>Each camera has its own filters. The ones that work on the light (shade, focus, tilt-shift, glow) come first, in that order; then the ones on the picture (lines, colour, vignette, grain, pixels, halftone), in the rack's order.</p>
      <p>The view shows them in its <b>Look</b> view: the camera you look through, else the main one. Pages show them through that camera. Phones and the old WebGL renderer draw without them.</p>
      <p>Every number has a diamond: a key at the playhead, so a filter can change over time.</p>
    </Help>
  </h2>
  <p v-if="list.length && !inLook" class="note"><Icon name="info" :size="12" /> Shown in the <button class="link" @click="state.look = true">Look view</button></p>
  <p v-if="noFilters" class="note"><Icon name="triangle-alert" :size="12" /> This view draws with WebGL: no filters</p>

  <div class="rack">
    <section v-for="(f, n) in list" :key="f.kind" class="mod" :class="{ off: !f.on }">
      <header>
        <button class="pw" :class="{ on: f.on }" :aria-pressed="f.on" :title="f.on ? 'On: click to switch it off (kept)' : 'Off: click to switch it on'" :aria-label="`${plain(FILTERS[f.kind].label)} on`"
          @click="set(f.kind, { on: !f.on }, `${plain(FILTERS[f.kind].label).toLowerCase()} ${f.on ? 'off' : 'on'}`)"><Icon :name="iconOf(f.kind)" :size="14" /></button>
        <b>{{ plain(FILTERS[f.kind].label) }}</b>
        <Help :tip="FILTERS[f.kind].tip" :size="13" />
        <span class="sp" />
        <button class="mini" :disabled="n === 0" title="Up the rack" aria-label="Up" @click="A.moveFilter(i, f.kind, -1)"><Icon name="chevron-up" :size="13" /></button>
        <button class="mini" :disabled="n === list.length - 1" title="Down the rack" aria-label="Down" @click="A.moveFilter(i, f.kind, 1)"><Icon name="chevron-down" :size="13" /></button>
        <button class="mini danger" title="Take it off (and its keys)" aria-label="Take it off" @click="A.removeFilter(i, f.kind)"><Icon name="x" :size="13" /></button>
      </header>
      <div class="rows">
        <template v-if="FILTERS[f.kind].thing">
          <label>Follows</label>
          <select :value="f.focus || ''" title="A thing to keep in focus, wherever it goes" @change="set(f.kind, { focus: $event.target.value || undefined }, $event.target.value ? `${plain(FILTERS[f.kind].label).toLowerCase()} on ${$event.target.value}` : 'no thing to follow')">
            <option value="">{{ f.kind === "focus" ? "a distance" : "a height on the screen" }}</option>
            <option v-for="t in things" :key="t" :value="t">{{ t }}</option>
          </select>
        </template>
        <template v-for="(K, k) in FILTERS[f.kind].keys" :key="k">
          <template v-if="!(f.focus && (k === 'distance' || k === 'at'))">
            <label>{{ K.label }}</label>
            <div class="row">
              <Fader :value="f[k]" :min="K.min" :max="K.max" :step="K.step" :unit="K.unit || ''" :label="`${plain(FILTERS[f.kind].label)} ${K.label.toLowerCase()}`"
                @change="(v) => set(f.kind, { [k]: v }, `${plain(FILTERS[f.kind].label).toLowerCase()}: ${K.label.toLowerCase()}`)" />
              <button v-if="keyed" class="kb" title="A key of it at the playhead" :aria-label="`Key ${K.label}`" @click="key(f, k)"><Icon name="diamond" :size="12" /></button>
            </div>
          </template>
        </template>
        <template v-for="(d, k) in FILTERS[f.kind].colors || {}" :key="k">
          <label>Colour</label>
          <div class="row"><input type="color" :value="f[k]" :aria-label="`${plain(FILTERS[f.kind].label)} colour`" @change="set(f.kind, { [k]: $event.target.value.toUpperCase() }, `${plain(FILTERS[f.kind].label).toLowerCase()}: its colour`)">
            <button v-if="raw(f.kind)[k]" class="mini" title="As usual" aria-label="Colour as usual" @click="set(f.kind, { [k]: undefined })"><Icon name="rotate-ccw" :size="12" /></button></div>
        </template>
      </div>
    </section>
  </div>

  <div v-if="missing.length" class="add">
    <span class="sub">Add</span>
    <button v-for="k in missing" :key="k" class="ak" :title="`${plain(FILTERS[k].label)}: ${FILTERS[k].tip}`" :aria-label="`Add ${plain(FILTERS[k].label)}`" @click="A.addFilter(i, k)"><Icon :name="iconOf(k)" :size="14" /></button>
  </div>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.note { display: flex; gap: 5px; align-items: center; margin: 0 12px 6px; font-size: 11px; color: var(--ink-2); }
.link { padding: 0; border: 0; background: none; color: var(--accent, #E39B3C); font: inherit; cursor: pointer; text-decoration: underline; }
.rack { display: grid; gap: 6px; padding: 0 12px 8px; }
.mod { border-radius: 8px; background: var(--well, rgba(0, 0, 0, .12)); box-shadow: inset 0 1px 2px rgba(0, 0, 0, .25); padding: 6px 8px 8px; }
.mod.off .rows { opacity: .45; }
.mod header { display: flex; gap: 6px; align-items: center; }
.mod header b { font-size: 12px; }
.sp { flex: 1; }
.pw, .ak { display: grid; place-items: center; width: 26px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.pw.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.mini { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 5px; background: none; color: var(--ink-2); cursor: pointer; }
.mini:hover:not(:disabled) { color: var(--ink); background: var(--key); }
.mini:disabled { opacity: .3; cursor: default; }
.mini.danger:hover { color: var(--red); }
.rows { display: grid; grid-template-columns: 62px 1fr; gap: 4px 8px; align-items: center; margin-top: 6px; }
.rows label { font-weight: 600; font-size: 11px; color: var(--ink-2); }
.row { display: flex; gap: 6px; align-items: center; min-width: 0; }
.row > :first-child { flex: 1; min-width: 0; }
.rows select { min-width: 0; }
.kb { flex: none; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.kb:hover { color: var(--hot, #E39B3C); }
.add { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; padding: 0 12px 10px; }
.add .sub { font-size: 10.5px; font-weight: 600; color: var(--ink-2); margin-right: 2px; text-transform: uppercase; letter-spacing: .04em; }
</style>
