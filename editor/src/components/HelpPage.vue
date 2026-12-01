<script setup>
// A help page (helppages.js), open over the editor: its sections, with a picture where it helps (drawn here, from the
// colour maths: color.js). Esc or a click outside closes it.
import { computed, onMounted, onBeforeUnmount } from "vue";
import { help, PAGES, closeHelpPage } from "../helppages.js";
import { oklchToHex, maxChroma } from "../color.js";

const page = computed(() => PAGES[help.page]);
// pictures: the usual rainbow (HSV) and OKLCH's at one lightness; the mountain's outline at a few lightnesses; albedo
const hsv = (h) => { const f = (n) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return `rgb(${f(5) * 255},${f(3) * 255},${f(1) * 255})`; };
const rainbowHSV = Array.from({ length: 48 }, (_, i) => hsv(i * 7.5));
const rainbowOK = Array.from({ length: 48 }, (_, i) => { const h = i * 7.5; return oklchToHex(0.72, Math.min(0.12, maxChroma(0.72, h)), h); });
const greyOf = (css) => { const m = css.match(/[\d.]+/g).map(Number); return `rgb(${Array(3).fill(Math.round(0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2])).join(",")})`; };
const greyHSV = rainbowHSV.map(greyOf);
const mountain = [0.3, 0.5, 0.7, 0.9].map((L) => ({ L, cells: Array.from({ length: 72 }, (_, i) => { const h = i * 5, c = maxChroma(L, h); return { c, hex: oklchToHex(L, c, h) }; }) }));
const ALBEDO = [["Charcoal", 0.04, "#3A3A3A"], ["Asphalt", 0.1, "#5A5A5A"], ["Oak", 0.3, "#9A7A5A"], ["Grass", 0.25, "#6A8A4A"], ["Concrete", 0.45, "#B0ADA6"], ["White paint", 0.8, "#EDEDEA"], ["Snow", 0.9, "#F7F7F7"]];
const key = (e) => { if (e.key === "Escape" && help.page) { e.stopPropagation(); closeHelpPage(); } };
onMounted(() => addEventListener("keydown", key, true));
onBeforeUnmount(() => removeEventListener("keydown", key, true));
</script>

<template>
  <Teleport to="body">
    <div v-if="page" class="hp-back" @pointerdown.self="closeHelpPage">
      <article class="hp" role="dialog" :aria-label="page.title">
        <header><Icon :name="page.icon" :size="16" /> <b>{{ page.title }}</b><button class="x" aria-label="Close (Esc)" title="Close (Esc)" @click="closeHelpPage"><Icon name="x" :size="15" /></button></header>
        <div class="scroll">
          <section v-for="s in page.sections" :key="s.h">
            <h3>{{ s.h }}</h3>
            <p v-for="(t, k) in s.p" :key="k">{{ t }}</p>
            <!-- pictures -->
            <div v-if="s.show === 'rainbows'" class="pic">
              <div class="lbl">The usual wheel (HSV): its colours, and how light each looks</div>
              <div class="strip"><i v-for="(c, k) in rainbowHSV" :key="`a${k}`" :style="{ background: c }" /></div>
              <div class="strip"><i v-for="(c, k) in greyHSV" :key="`b${k}`" :style="{ background: c }" /></div>
              <div class="lbl">OKLCH at one lightness: every hue looks as light</div>
              <div class="strip"><i v-for="(c, k) in rainbowOK" :key="`c${k}`" :style="{ background: c }" /></div>
            </div>
            <div v-if="s.show === 'mountain'" class="pic">
              <div v-for="m in mountain" :key="m.L" class="mrow"><span class="lbl">L {{ m.L }}</span><span class="bars"><i v-for="(c, k) in m.cells" :key="k" :style="{ background: c.hex, height: `${(c.c / 0.33) * 100}%` }" /></span></div>
              <div class="lbl">How vivid each hue can be, at four lightnesses: yellow peaks when light, blue when dark</div>
            </div>
            <div v-if="s.show === 'albedo'" class="pic alb">
              <div class="scale"><span v-for="[n, a, c] in ALBEDO" :key="n" class="mk" :style="{ left: `${(Math.log(a / 0.02) / Math.log(50)) * 100}%` }"><i :style="{ background: c }" /><small>{{ n }} {{ Math.round(a * 100) }}%</small></span></div>
            </div>
          </section>
        </div>
      </article>
    </div>
  </Teleport>
</template>

<style scoped>
.hp-back { position: fixed; inset: 0; z-index: 150; display: grid; place-items: center; background: rgba(0,0,0,.4); }
.hp { width: min(620px, 92vw); max-height: 86vh; display: flex; flex-direction: column; border-radius: 16px; background: var(--module); box-shadow: var(--module-shadow), var(--shadow); color: var(--ink); overflow: hidden; }
header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; font-size: 14px; }
.x { margin-left: auto; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: var(--key); color: var(--key-ink); box-shadow: var(--key-shadow); cursor: pointer; }
.scroll { overflow: auto; padding: 0 22px 20px; }
h3 { margin: 16px 0 6px; font-size: 13px; }
p { margin: 0 0 8px; font-size: 12.5px; line-height: 1.55; color: var(--ink-2); }
.pic { margin: 8px 0 4px; padding: 10px; border-radius: 10px; background: #000; display: grid; gap: 5px; }
.lbl { font: 500 9.5px var(--mono); color: #8A8A90; }
.strip { display: flex; height: 16px; border-radius: 4px; overflow: hidden; }
.strip i { flex: 1; }
.mrow { display: flex; align-items: flex-end; gap: 8px; height: 36px; }
.mrow .lbl { width: 36px; flex: none; }
.bars { flex: 1; display: flex; align-items: flex-end; height: 100%; }
.bars i { flex: 1; }
.alb .scale { position: relative; height: 54px; margin: 0 30px; border-bottom: 2px solid #2A2A2D; }
.mk { position: absolute; bottom: 0; transform: translateX(-50%); display: grid; justify-items: center; gap: 3px; }
.mk i { width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
.mk small { font: 500 8px var(--mono); color: #BDBDC2; white-space: nowrap; }
.mk:nth-child(even) small { transform: translateY(-34px); }
</style>
