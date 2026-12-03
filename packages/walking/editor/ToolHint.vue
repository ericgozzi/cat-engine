<script setup>
// The status line while a walking tool is on: how the links drawn now go (• and :link:), or the walk checked (:compass:).
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { ui } from "./ui.js";
import { chainFrom, showWalk, checkNetwork } from "./tools.js";

const ed = useEditor();
const tool = computed(() => ed.tool);
const from = computed(() => chainFrom(ed));
const USES = [["walk", "footprints"], ["run", "rabbit"], ["cycle", "bike"], ["drive", "car"]];
const uses = computed(() => ui.linkUse || ["walk", "run", "cycle"]);
const toggleUse = (u) => { const next = uses.value.includes(u) ? uses.value.filter((x) => x !== u) : [...uses.value, u]; if (next.length) ui.linkUse = next; };
const by = (u) => { ui.walk.by = u; showWalk(ed); };
// :stethoscope: the whole network: what's cut off, the one-way links with no way back
const net = computed(() => {
  const r = ui.networkResult;
  if (!r) return "";
  const bits = [];
  if (r.alone.length) bits.push(`${r.alone.length} point${r.alone.length > 1 ? "s" : ""} cut off (${r.alone.slice(0, 4).join(", ")}${r.alone.length > 4 ? "…" : ""})`);
  if (r.noWayBack.length) bits.push(`${r.noWayBack.length} one-way link${r.noWayBack.length > 1 ? "s" : ""} with no way back (${r.noWayBack.slice(0, 3).map(([a, b]) => `${a} → ${b}`).join(", ")})`);
  return bits.length ? `:warning: ${bits.join(" · ")}: red rings` : ":check: Every point can be reached, and every one-way link has a way back";
});
</script>

<template>
  <template v-if="tool === 'node' || tool === 'link'">
    <span class="linkset" title="The links you draw now"><button class="hb" :class="{ on: !ui.linkOneWay }" title="Both ways" @click="ui.linkOneWay = false"><Icon name="arrow-left-right" /></button><button class="hb" :class="{ on: ui.linkOneWay }" title="One way: from the point before to the next" @click="ui.linkOneWay = true"><Icon name="arrow-right" /></button><button v-for="[u, ic] in USES" :key="u" class="hb" :class="{ on: uses.includes(u) }" :title="`For ${u === 'drive' ? 'cars' : u === 'cycle' ? 'bikes' : u === 'walk' ? 'walking' : 'running'}`" @click="toggleUse(u)"><Icon :name="ic" /></button></span>
    <template v-if="tool === 'node'">{{ from ? `Click where the next walking point goes (linked to ${from}), or an existing one to link to it` : "Click where the first walking point goes (or an existing one, to go on from it)" }} · <kbd>Esc</kbd> {{ from ? "ends the line" : "stops" }}</template>
    <template v-else>{{ from ? `Click the point to link ${from} to` : "Click a walking point (or a place) to link from" }} · <kbd>Esc</kbd> {{ from ? "ends" : "stops" }}</template>
  </template>
  <span v-else-if="tool === 'walkcheck'" class="walkcheck">
    <button v-for="[u, ic] in USES" :key="u" class="hb" :class="{ on: ui.walk.by === u }" :title="`Going by ${u}`" @click="by(u)"><Icon :name="ic" /></button>
    <template v-if="ui.walkResult">
      <b v-if="ui.walkResult.there"><Icon name="check" /> {{ ui.walk.from }} <Icon name="arrow-right" /> {{ ui.walk.to }}: {{ ui.walkResult.length.toFixed(1) }} m, {{ ui.walkResult.there.length }} points</b>
      <b v-else class="bad"><Icon name="x" /> No way from {{ ui.walk.from }} to {{ ui.walk.to }}</b>
      · back: <b :class="{ bad: !ui.walkResult.back }">{{ ui.walkResult.back ? "yes" : "no way back (a one-way link?)" }}</b>
    </template>
    <span v-else-if="net">{{ net }}</span>
    <span v-else>{{ ui.walk.from ? `From ${ui.walk.from}: click where to` : "Click the walking point to start from" }}</span>
    · <button class="hb" title="Check the whole network: points cut off, one-way links with no way back" @click="checkNetwork(ed)"><Icon name="stethoscope" /> Check it all</button>
  </span>
</template>

<style scoped>
.hb { display: inline-flex; flex: none; align-items: center; gap: 5px; height: 28px; min-width: 28px; padding: 0 9px; border: 0; border-radius: 8px; background: none; color: var(--ink); font-weight: 500; cursor: pointer; white-space: nowrap; }
.hb.on { background: var(--on); color: var(--on-ink); box-shadow: var(--on-shadow); }
.linkset { display: inline-flex; gap: 2px; align-items: center; margin-right: 8px; }
.walkcheck { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.bad { color: #D33A2C; }
</style>
