<script setup>
// Picked stairs, in the inspector (the Stairs plugin's part: the engine's docs/plugins.md): their screen (plan and side,
// step by step), their floor, shape and the way they turn, how many steps and which way they face, how wide and long,
// how high (up to a floor, or their own), their railings, whether people walk up them, what they're made of, where
// their foot is; delete them. Every change: one undo step (ed.change).
import { computed } from "vue";
import { useEditor } from "@cat-engine/editor-api";
import { stairsRise, stairsSteps } from "../index.js";
import StairsScope from "./StairsScope.vue";

const ed = useEditor();
const sel = computed(() => ed.picked.find((p) => p.kind === "stairs") || null);
const st = computed(() => (ed.version, sel.value ? ed.scene?.stairs?.[sel.value.i] || null : null));
const r2 = (x) => Math.round(x * 100) / 100;
const D = 180 / Math.PI;
const set = (patch, what = "changed the stairs") => { const i = sel.value.i; ed.change(what, (s) => { const x = s.stairs[i]; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "") delete x[k]; else x[k] = v; } }); };
function remove() { const { i } = sel.value; ed.select(null); ed.change("deleted the stairs", (s) => { s.stairs.splice(i, 1); if (!s.stairs.length) delete s.stairs; }); }
const num = (e) => { const v = Number(e.target.value); return Number.isFinite(v) ? r2(v) : undefined; };

// their floor (a file with several), and how high they go: up to the floor above (auto), up to one, or their own
const floors = computed(() => (ed.version, ed.floors));
const ground = computed(() => floors.value.find((f) => f.ground)?.id ?? floors.value[0]?.id);
const floorOpts = computed(() => floors.value.map((f) => ({ id: f.id, label: f.label })));
const myY = computed(() => floors.value.find((f) => f.id === (st.value?.level ?? ground.value))?.y ?? 0);
const above = computed(() => floors.value.filter((f) => f.y > myY.value + 0.01));
const how = computed(() => (st.value.rise > 0 ? "own" : st.value.to ?? "auto"));
const heightOpts = computed(() => [
  { id: "auto", icon: "wand-sparkles", label: "Auto", tip: `Auto: ${above.value[0] ? `up to the floor above (${above.value[0].label})` : "as high as their floor"}` },
  ...above.value.map((f) => ({ id: f.id, icon: "arrow-up-to-line", label: f.label, tip: `Up to ${f.label}` })),
  { id: "own", icon: "ruler", label: "Own", tip: "Their own height" },
]);
const setHow = (v) => set(v === "own" ? { rise: r2(stairsRise(ed.scene, st.value)), to: undefined } : v === "auto" ? { rise: undefined, to: undefined } : { to: v, rise: undefined }, "the stairs: how high");
// (a material: its own colour, till they're tinted)
const setMaterial = (v) => set({ material: v || undefined, ...(v ? { color: undefined } : {}) }, "the stairs: what they're made of");

const SHAPES = [{ id: "straight", icon: "move-up", label: "Straight" }, { id: "L", icon: "corner-up-right", label: "L", tip: "L: a landing and a turn" }, { id: "U", icon: "undo-2", label: "U", tip: "U: a landing and back beside it" }, { id: "spiral", icon: "rotate-cw", label: "Spiral", tip: "Spiral: round a pole (x, z: its middle)" }];
const SIDES = [{ id: "left", icon: "corner-up-left", label: "Left" }, { id: "right", icon: "corner-up-right", label: "Right" }];
const RAILINGS = [{ id: "both", label: "Both" }, { id: "outside", label: "Outside" }, { id: "none", label: "None" }];
const WOOD = ["#C9A27A", "#D8B48A", "#C08A5B", "#8C5E3C", "#E6CFA8", "#A9A39A", "#F0EAE0"];
</script>

<template>
  <template v-if="st">
    <h2><Icon name="stairs" /> Stairs {{ sel.i + 1 }} <small class="kind">{{ stairsSteps(ed.scene, st) }} steps · {{ r2(stairsRise(ed.scene, st)) }} m up</small></h2>
    <StairsScope :i="sel.i" />
    <div class="ctl">
      <div v-if="floors.length > 1" class="r"><span class="l">Floor</span><Seg :value="st.level ?? ground" :options="floorOpts" label="Floor" @change="(id) => ed.moveToFloor(sel, id)" /></div>
      <div class="r col"><span class="l">Shape</span><Seg :value="st.shape || 'straight'" :options="SHAPES" label="Shape" @change="(v) => set({ shape: v === 'straight' ? undefined : v }, 'the stairs: their shape')" /></div>
      <div v-if="st.shape && st.shape !== 'straight'" class="r"><span class="l">Turning</span><Seg :value="st.side || 'right'" :options="SIDES" label="Turning" @change="(v) => set({ side: v === 'right' ? undefined : 'left' })" /></div>
      <div class="knobs">
        <div class="kn"><Encoder :value="stairsSteps(ed.scene, st)" :min="2" :max="60" color="#FF7A45" label="steps" @change="(v) => set({ steps: v }, 'the stairs: how many steps')" /><button v-if="st.steps" class="mini" title="As many as make about 18 cm a step" @click="set({ steps: undefined })">auto</button></div>
        <div class="kn"><Knob :value="Math.round((st.turn || 0) * D)" :step="15" label="turn" @change="(v) => set({ turn: v / D || undefined }, 'the stairs: which way')" /></div>
        <RingKnob v-if="st.shape === 'spiral'" :value="st.angle ?? 300" :min="90" :max="720" :step="15" color="#FF7A45" label="round °" @change="(v) => set({ angle: v })" />
      </div>
      <div class="r"><span class="l">Wide</span><Fader :value="st.width || 0.9" :min="0.5" :max="3" :step="0.05" unit="m" label="Wide" @change="(v) => set({ width: v })" /></div>
      <div v-if="st.shape !== 'spiral'" class="r"><span class="l">Long</span><Fader :value="st.length || 3" :min="0.5" :max="8" :step="0.05" unit="m" label="Long" @change="(v) => set({ length: v })" /></div>
      <div v-if="st.shape === 'L' || st.shape === 'U'" class="r"><span class="l" title="The run after the landing">Then</span><Fader :value="st.length2 ?? st.length ?? 2" :min="0.5" :max="8" :step="0.05" unit="m" label="Then" @change="(v) => set({ length2: v })" /></div>
      <div v-if="st.shape === 'U'" class="r"><span class="l" title="Between the two runs">Gap</span><Fader look="slot" :value="st.gap ?? 0.1" :min="0" :max="1" :step="0.05" unit="m" label="Gap" @change="(v) => set({ gap: v })" /></div>
      <div class="r col"><span class="l" title="Up to a floor: they follow it if it moves">Up to</span><Seg :value="how" :options="heightOpts" label="Up to" @change="setHow" /></div>
      <div v-if="how === 'own'" class="r"><span class="l" /><Fader :value="r2(stairsRise(ed.scene, st))" :min="0.2" :max="8" :step="0.05" unit="m" label="How high" @change="(v) => set({ rise: v })" /></div>
      <div class="r"><span class="l">Railings</span><Seg :value="st.railing || 'both'" :options="RAILINGS" label="Railings" @change="(v) => set({ railing: v === 'both' ? undefined : v })" /></div>
      <div class="r"><span class="l" /><Toggle :value="st.walk !== false" label="People walk up them" tip="Walking points up their middle, joined to the floors at the foot and the top" @change="(v) => set({ walk: v ? undefined : false })" /></div>
      <div class="r"><span class="l">Made of</span><MaterialPick :value="st.material || ''" none="— a colour" :tint="st.color || ''" @pick="setMaterial" /></div>
      <div class="r"><span class="l">{{ st.material ? "Tint" : "Colour" }}</span><Swatches :value="st.color || '#C9A27A'" :palette="WOOD" label="Stairs colour" @change="(c) => set({ color: c })" /></div>
    </div>
    <h2>Their foot</h2>
    <div class="grid">
      <label>x</label><input type="number" step="0.05" :value="st.at[0]" @change="set({ at: [num($event) ?? st.at[0], st.at[1]] }, 'moved the stairs')">
      <label>z</label><input type="number" step="0.05" :value="st.at[1]" @change="set({ at: [st.at[0], num($event) ?? st.at[1]] }, 'moved the stairs')">
    </div>
    <div class="keys"><span class="sp" /><button class="btn small danger" title="Delete the stairs (Del)" aria-label="Delete the stairs" @click="remove"><Icon name="trash" /></button></div>
  </template>
</template>

<style scoped>
.kind { font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--ink-2); }
.ctl { display: grid; gap: 8px; padding: 2px 12px 8px; }
.r { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r > :not(.l):not(.mini) { flex: 1; min-width: 0; }
.r.col { align-items: flex-start; }
.r.col .l { padding-top: 7px; }
.l { flex: none; width: 62px; font-size: 11px; font-weight: 600; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.knobs { display: flex; justify-content: space-around; align-items: flex-start; gap: 8px; padding: 2px 0; }
.kn { display: grid; justify-items: center; gap: 4px; }
.mini { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 24px; padding: 0 8px; border: 0; border-radius: 7px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.grid { display: grid; grid-template-columns: 34px 1fr 38px 1fr; gap: 4px 8px; align-items: center; padding: 0 12px; }
.grid label { font-weight: 600; font-size: 12px; color: var(--ink-2); }
.keys { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin: 8px 12px 4px; }
.sp { flex: 1; }
</style>
