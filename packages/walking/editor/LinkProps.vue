<script setup>
// :link: A link between two walking points (clicked in the view, paths mode): which way it goes (both, or one way, either way
// round) and who goes along it (walking, running, cycling, driving), like a street's lanes. Part of the properties panel.
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import * as A from "./actions.js";
const ed = useEditor();

const sel = computed(() => ed.sel);
const edges = computed(() => (ed.version, ed.scene?.paths?.edges || []));
const way = computed(() => A.linkWay(edges.value, sel.value.a, sel.value.b));   // both | out (a → b) | in (b → a)
const use = computed(() => A.linkUse(edges.value, sel.value.a, sel.value.b));
const USES = [["walk", "footprints", "Walking"], ["run", "rabbit", "Running"], ["cycle", "bike", "Cycling"], ["drive", "car", "Driving"]];
const toggle = (u) => A.setLinkUse(sel.value.a, sel.value.b, use.value.includes(u) ? use.value.filter((x) => x !== u) : [...use.value, u]);
const point = (n) => ed.select({ kind: "node", name: n });
</script>

<template>
  <h2><Icon name="link" /> A link <small class="kind">{{ sel.a }} – {{ sel.b }}</small></h2>
  <div class="grid">
    <label>Way</label>
    <span class="row">
      <button class="btn" :class="{ on: way === 'both' }" title="Both ways" @click="A.setLinkWay(sel.a, sel.b, 'both')"><Icon name="arrow-left-right" /> both</button>
      <button class="btn" :class="{ on: way === 'out' }" :title="`Only from ${sel.a} to ${sel.b}`" @click="A.setLinkWay(sel.a, sel.b, 'out')"><Icon name="arrow-right" /></button>
      <button class="btn" :class="{ on: way === 'in' }" :title="`Only from ${sel.b} to ${sel.a}`" @click="A.setLinkWay(sel.a, sel.b, 'in')"><Icon name="arrow-left" /></button>
    </span>
    <label>Who</label>
    <span class="row">
      <button v-for="[u, ic, label] in USES" :key="u" class="btn" :class="{ on: use.includes(u) }" :title="label" @click="toggle(u)"><Icon :name="ic" /></button>
    </span>
  </div>
  <p class="hint pad">
    {{ way === "both" ? "Both ways" : way === "out" ? `One way: from ${sel.a} to ${sel.b}` : `One way: from ${sel.b} to ${sel.a}` }},
    for {{ use.map((u) => USES.find((x) => x[0] === u)[2].toLowerCase()).join(", ") }}. A character going a way it's not for
    (by: "drive", walkTo's) never takes it; the view's arrow shows a one-way link.
  </p>
  <div class="actions">
    <button class="btn" @click="point(sel.a)"><Icon name="dot" /> {{ sel.a }}</button>
    <button class="btn" @click="point(sel.b)"><Icon name="dot" /> {{ sel.b }}</button>
    <button class="btn danger" title="Del" @click="A.unlinkNodes(sel.a, sel.b); ed.select(null)"><Icon name="trash" /> Unlink them</button>
  </div>
</template>

<style scoped>
.row { display: flex; gap: 4px; }
.row .on { background: var(--pick); color: var(--pick-ink); }
</style>
