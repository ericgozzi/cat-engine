<script setup>
// The tokens: what every control is painted with, in the theme Histoire's switch picks (Graphite: dark; Storybook: light).
const GROUPS = [
  { name: "Ground and panels", keys: ["--bg", "--panel", "--panel-2", "--panel-3", "--module", "--float"] },
  { name: "Ink", keys: ["--ink", "--ink-2", "--ink-3", "--line", "--line-2"] },
  { name: "Keys", keys: ["--key", "--key-down", "--on", "--cap"] },
  { name: "Screens and grooves", keys: ["--screen", "--screen-ink", "--groove", "--field"] },
  { name: "What's picked, what's active", keys: ["--pick", "--pick-ink", "--accent", "--active", "--hot"] },
  { name: "Signals", keys: ["--red", "--yellow", "--good", "--blue", "--x", "--y", "--z"] },
];
import { ref, onBeforeUnmount } from "vue";
// (read again when the theme changes)
const theme = ref(document.documentElement.dataset.theme);
const watcher = new MutationObserver(() => { theme.value = document.documentElement.dataset.theme; });
watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
onBeforeUnmount(() => watcher.disconnect());
const value = (k) => (theme.value, getComputedStyle(document.documentElement).getPropertyValue(k).trim());
</script>

<template>
  <Story title="Tokens" group="foundations" :layout="{ type: 'single', iframe: true }">
    <div class="cx-stage">
      <section v-for="g in GROUPS" :key="g.name" class="cx-col">
        <span class="cx-cap">{{ g.name }}</span>
        <div class="cx-row">
          <figure v-for="k in g.keys" :key="k" class="tok">
            <span class="chip" :style="{ background: `var(${k})` }" />
            <figcaption><code>{{ k }}</code><small>{{ value(k).slice(0, 28) }}</small></figcaption>
          </figure>
        </div>
      </section>
    </div>
  </Story>
</template>

<docs lang="md">
# Tokens

catUIX paints everything with CSS custom properties, set twice: once for **Storybook** (light, the default when
`<html>` has no `data-theme`) and once for **Graphite** (`<html data-theme="dark">`). Components never use a colour of
their own; restyle an app by overriding tokens after `catuix/styles.css`.

- `--key`, `--key-down`: a key, and one held down. `--on`, `--on-ink`, `--on-shadow`: a key that's **on is pressed in**
  (sunk, its label lit), never a grey cap.
- `--cap`: what you drag (a fader's cap), and only that.
- `--screen`: fields and readouts, black OLED screens in Graphite.
- `--active`: the one thing in use (orange in Graphite).
</docs>

<style scoped>
.tok { display: grid; grid-template-columns: 34px auto; align-items: center; gap: 8px; margin: 0; min-width: 190px; }
.chip { width: 34px; height: 26px; border-radius: 7px; box-shadow: inset 0 0 0 1px var(--line-2); }
figcaption { display: grid; gap: 1px; }
figcaption small { font: 9.5px var(--mono); color: var(--ink-3); }
</style>
