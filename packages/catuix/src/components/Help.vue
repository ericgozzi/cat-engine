<script setup>
// Explanations, in the app (the app-wide way): a small "?" next to what it explains.
//   tip: a short one, in a comic speech bubble when the mouse is on the "?" (or it has the focus);
//   the slot: a longer one, in a small popover when the "?" is clicked (Esc or a click away closes it);
//   page: the name of one of the app's help pages (hooks.openPage opens it), from the popover or straight away; no
//   hook: no page.
// The bubble and the popover float over everything (teleported to the page), beside the "?", kept on the screen.
import { ref, computed, useSlots, onBeforeUnmount, nextTick } from "vue";
import { hooks } from "../hooks.js";
import Icon from "./Icon.vue";

const openHelpPage = (id) => hooks.openPage?.(id);

const props = defineProps({ tip: { type: String, default: "" }, title: { type: String, default: "" }, page: { type: String, default: "" }, size: { type: Number, default: 14 } });
const slots = useSlots();
const btn = ref(null), pop = ref(null);
const bubble = ref(false), open = ref(false), at = ref({ x: 0, y: 0, below: true });
const page = computed(() => (hooks.openPage ? props.page : ""));
const hasMore = computed(() => !!slots.default || !!page.value);
function place(w = 260, h = 120) {
  const r = btn.value.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  const below = r.bottom + h + 14 < vh;
  at.value = { x: Math.min(vw - w - 8, Math.max(8, r.left + r.width / 2 - 24)), y: below ? r.bottom + 10 : r.top - 10, below, tail: r.left + r.width / 2 };
}
function show() { if (!props.tip || open.value) return; place(240, 70); bubble.value = true; }
const hide = () => { bubble.value = false; };
function click(e) {
  e.stopPropagation();
  if (!slots.default && page.value) return openHelpPage(page.value);
  if (!hasMore.value) { bubble.value ? hide() : show(); return; }
  bubble.value = false;
  open.value = !open.value;
  if (open.value) { place(300, 220); nextTick(() => { addEventListener("pointerdown", away, true); addEventListener("keydown", esc, true); }); }
  else stop();
}
const away = (e) => { if (!pop.value?.contains(e.target) && !btn.value?.contains(e.target)) { open.value = false; stop(); } };
const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); open.value = false; stop(); } };
const stop = () => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", esc, true); };
onBeforeUnmount(stop);
const more = () => { open.value = false; stop(); openHelpPage(props.page); };
</script>

<template>
  <button ref="btn" type="button" class="help" :class="{ on: open }" :style="{ width: `${size + 2}px`, height: `${size + 2}px` }" :aria-label="title || tip || 'What is this?'" :aria-expanded="hasMore ? open : undefined"
    @mouseenter="show" @mouseleave="hide" @focus="show" @blur="hide" @click="click">?</button>
  <Teleport to="body">
    <!-- a short one: a speech bubble -->
    <div v-if="bubble && tip" class="bubble" :class="{ above: !at.below }" role="tooltip" :style="{ left: `${at.x}px`, top: `${at.y}px`, '--tail': `${at.tail - at.x}px` }">{{ tip }}</div>
    <!-- a longer one: a popover -->
    <div v-if="open" ref="pop" class="helppop" :class="{ above: !at.below }" role="dialog" :aria-label="title || 'Help'" :style="{ left: `${at.x}px`, top: `${at.y}px`, '--tail': `${at.tail - at.x}px` }">
      <b v-if="title" class="t">{{ title }}</b>
      <p v-if="tip" class="lead">{{ tip }}</p>
      <div class="body"><slot /></div>
      <button v-if="page" type="button" class="more" @click="more"><Icon name="book-open" :size="13" /> More about it</button>
    </div>
  </Teleport>
</template>

<style scoped>
.help { display: inline-grid; place-items: center; flex: none; padding: 0; border: 0; border-radius: 50%; background: var(--key); color: var(--ink-2); box-shadow: var(--key-shadow); font: 700 9.5px Inter, sans-serif; line-height: 1; cursor: help; vertical-align: middle; }
.help:hover, .help.on { color: var(--on-ink); }
.help.on { background: var(--on); box-shadow: var(--on-shadow); }
.help:focus-visible { outline: 1.5px solid var(--active); outline-offset: 2px; }
</style>
<style>
/* (teleported: not scoped) a comic speech bubble, and a small popover with a tail */
.bubble, .helppop { position: fixed; z-index: 200; transform: translateY(0); }
.bubble.above, .helppop.above { transform: translateY(-100%); }
.bubble { max-width: 240px; padding: 7px 11px; border-radius: 14px; background: #FFFDF6; color: #1F2433; border: 2px solid #1F2433; box-shadow: 3px 3px 0 #1F2433; font: 600 11.5px/1.35 Inter, sans-serif; pointer-events: none; }
.bubble::before { content: ""; position: absolute; top: -9px; left: calc(var(--tail) - 7px); border: 7px solid transparent; border-bottom-color: #1F2433; border-top: 0; }
.bubble::after { content: ""; position: absolute; top: -5px; left: calc(var(--tail) - 5px); border: 5px solid transparent; border-bottom-color: #FFFDF6; border-top: 0; }
.bubble.above::before { top: auto; bottom: -9px; border: 7px solid transparent; border-top-color: #1F2433; border-bottom: 0; }
.bubble.above::after { top: auto; bottom: -5px; border: 5px solid transparent; border-top-color: #FFFDF6; border-bottom: 0; }
.helppop { width: 300px; max-height: 60vh; overflow: auto; padding: 12px 14px; border-radius: 12px; background: var(--float); color: var(--ink); box-shadow: var(--module-shadow), var(--shadow); font: 12px/1.5 Inter, sans-serif; }
.helppop .t { display: block; font-size: 12.5px; margin-bottom: 4px; }
.helppop .lead { margin: 0 0 6px; font-weight: 600; color: var(--ink); }
.helppop .body { color: var(--ink-2); }
.helppop .body p { margin: 0 0 6px; }
.helppop .more { display: inline-flex; align-items: center; gap: 5px; margin-top: 6px; padding: 4px 10px; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 11px; font-weight: 600; cursor: pointer; }
</style>
