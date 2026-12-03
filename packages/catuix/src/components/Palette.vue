<script setup>
// A menu to type in (Blender's Shift A and F3): its items by group, the ones whose words match what's typed; ↑ ↓ to
// go through them, Enter or a click does it, Esc (or a click elsewhere) closes it. at: where it opens (the mouse),
// else at the top in the middle.
import { computed, ref, watch, onMounted, nextTick } from "vue";
import { plainLabel } from "../icons.js";
import Icon from "./Icon.vue";
import Label from "./Label.vue";

const props = defineProps({ items: { type: Array, required: true }, title: { type: String, default: "" }, at: { type: Object, default: null }, placeholder: { type: String, default: "Find…" } });
const emit = defineEmits(["close"]);
const q = ref(""), on = ref(0), input = ref(null), listEl = ref(null), box = ref(null);

const shown = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (it) => { const t = `${plainLabel(it.group)} ${it.label} ${it.hint || ""} ${it.keys || ""}`.toLowerCase(); return words.every((w) => t.includes(w)); };
  // (each group together, in the order the groups first come)
  const order = new Map();
  for (const it of props.items) if (!order.has(it.group)) order.set(it.group, order.size);
  return props.items.filter(hit).sort((a, b) => order.get(a.group) - order.get(b.group)).slice(0, 150);
});
// (by group, in the order they come; the number is the item's place in shown)
const groups = computed(() => {
  const out = [];
  shown.value.forEach((it, k) => {
    if (out.at(-1)?.name !== it.group) out.push({ name: it.group, items: [] });
    out.at(-1).items.push({ it, k });
  });
  return out;
});
watch(q, () => { on.value = 0; });
watch(on, async () => { await nextTick(); listEl.value?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); });

function run(it) {
  emit("close");
  it?.run();
}
function keys(e) {
  const n = shown.value.length;
  if (e.key === "Escape") { e.preventDefault(); emit("close"); }
  else if (e.key === "ArrowDown") { e.preventDefault(); on.value = n ? (on.value + 1) % n : 0; }
  else if (e.key === "ArrowUp") { e.preventDefault(); on.value = n ? (on.value - 1 + n) % n : 0; }
  else if (e.key === "Enter") { e.preventDefault(); run(shown.value[on.value]); }
}
// where it opens: by the mouse, kept inside the window
const pos = ref({});
onMounted(async () => {
  input.value?.focus();
  if (!props.at) return;
  await nextTick();
  const w = box.value?.offsetWidth || 320, h = 420;
  pos.value = { left: `${Math.max(8, Math.min(props.at.x - 20, innerWidth - w - 8))}px`, top: `${Math.max(8, Math.min(props.at.y - 20, innerHeight - h - 8))}px` };
});
</script>

<template>
  <!-- (a click outside closes it; the right-click that opened it ends here too: not the browser's menu, and it stays) -->
  <div class="shade" @pointerdown.self="emit('close')" @contextmenu.prevent>
    <div ref="box" class="palette" :class="{ near: !!at }" :style="pos">
      <div v-if="title" class="title">{{ title }}</div>
      <input ref="input" v-model="q" type="text" :placeholder="placeholder" :aria-label="placeholder" @keydown="keys">
      <div ref="listEl" class="list">
        <template v-for="g in groups" :key="g.name">
          <div class="group"><Label :text="g.name" :size="12" /></div>
          <button v-for="{ it, k } in g.items" :key="k" class="item" :class="{ on: k === on }" @pointerenter="on = k" @click="run(it)">
            <span class="em"><slot name="icon" :item="it"><Icon :name="it.icon" :size="14" /></slot></span><span class="label">{{ it.label }}</span><small v-if="it.hint || it.keys">{{ it.keys || it.hint }}</small>
          </button>
        </template>
        <p v-if="!shown.length" class="none">Nothing like that</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shade { position: fixed; inset: 0; z-index: 50; }
.palette { position: absolute; left: 50%; top: 70px; transform: translateX(-50%); width: 440px; max-width: calc(100vw - 16px); display: flex; flex-direction: column;
  background: var(--panel); border: 1px solid var(--line); border-radius: 6px; box-shadow: 0 8px 30px rgba(0,0,0,.2); overflow: hidden; }
.palette.near { transform: none; width: 320px; }
.title { padding: 8px 12px 0; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
input { margin: 8px; width: auto; }
.list { max-height: 360px; overflow: auto; padding: 0 6px 6px; }
.group { padding: 8px 6px 3px; font-size: 11px; font-weight: 700; color: var(--ink-2); }
.item { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: none; padding: 5px 8px; border-radius: 7px; text-align: left; cursor: pointer; font: inherit; color: var(--ink); }
.item.on { background: var(--accent-soft); }
.em { width: 20px; text-align: center; }
.label { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item small { color: var(--ink-2); white-space: nowrap; }
.none { margin: 10px; color: var(--ink-2); font-size: 12px; }
</style>
