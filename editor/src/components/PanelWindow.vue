<script setup>
// A panel stack in a window of its own (panels.js's windows): the same app drawn into it (Vue's Teleport), so it's the
// same state: it follows the tab in front, picking there is picking here. Its page gets the editor's styles and theme
// (and keeps them as they change), its keys go on to the editor's (Ctrl Z, Del, F3… but not while typing), its number
// fields drag (scrub.js). Closed by hand: its panels go back into the editor. The editor closing (or reloading)
// closes it, and it comes back next time where it was. A browser that won't open it without a click: the workspace
// bar's ⧉ key (live[id].blocked) opens it.
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { live, dockBack, titleOf } from "../panels.js";
import { installScrub } from "../scrub.js";
import DockStack from "./DockStack.vue";

const props = defineProps({ win: { type: Object, required: true } });
const target = ref(null);
let child = null, tick = 0, leaving = false;
const watchers = [];

function open() {
  const w = props.win, b = w.bounds;
  const size = `width=${b?.[2] || 420},height=${b?.[3] || 640}`, at = b ? `,left=${b[0]},top=${b[1]}` : "";
  child = window.open("", `cat-panel-${w.id}`, `popup=yes,${size}${at}`);
  if (!child) { live[w.id] = { open: false, blocked: true }; return; }
  live[w.id] = { open: true, blocked: false, win: child };
  const d = child.document;
  d.open(); d.write("<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>"); d.close();
  const base = d.createElement("base"); base.href = location.href; d.head.appendChild(base);
  // the editor's styles (Vite adds and changes <style>s as it goes: copied again when they do)
  const copyStyles = () => {
    for (const n of d.head.querySelectorAll("[data-copied]")) n.remove();
    for (const n of document.head.querySelectorAll("style, link[rel=stylesheet]")) { const c = n.cloneNode(true); c.setAttribute("data-copied", ""); d.head.appendChild(c); }
  };
  copyStyles();
  const heads = new MutationObserver(copyStyles); heads.observe(document.head, { childList: true, subtree: true, characterData: true });
  // the theme and the html's classes (scrubbing…)
  const theme = () => { d.documentElement.dataset.theme = document.documentElement.dataset.theme || ""; d.documentElement.className = document.documentElement.className; };
  theme();
  const html = new MutationObserver(theme); html.observe(document.documentElement, { attributes: true });
  watchers.push(() => heads.disconnect(), () => html.disconnect());
  d.body.className = "pwin-body";
  const root = d.createElement("div"); root.className = "pwin"; d.body.appendChild(root);
  // its keys: on to the editor's (not while typing in a field)
  child.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const k = new KeyboardEvent("keydown", { key: e.key, code: e.code, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat, bubbles: true, cancelable: true });
    window.dispatchEvent(k);
    if (k.defaultPrevented) e.preventDefault();
  });
  installScrub(child);
  child.addEventListener("beforeunload", () => { if (!leaving) setTimeout(closed); });
  // (its place kept as it moves; closed by hand: back into the editor)
  tick = setInterval(() => {
    if (!child || child.closed) return closed();
    const now = [child.screenX, child.screenY, child.outerWidth, child.outerHeight];
    if (String(now) !== String(w.bounds)) w.bounds = now;
  }, 700);
  target.value = root;
  d.title = `${titleOf(w.on || w.tabs[0])} · Cat engine`;
}
function closed() {
  if (leaving || (child && !child.closed)) return;   // (not gone yet: the next tick looks again)
  clearInterval(tick); tick = 0;
  target.value = null;
  dockBack(props.win);
}
// (the editor going: its windows close, and stay in the list for next time)
const bye = () => { leaving = true; try { child?.close(); } catch {} };
addEventListener("beforeunload", bye);
onMounted(open);
// (the workspace bar's key, after the browser wouldn't: once more, from a click)
watch(() => live[props.win.id]?.retry, (r) => { if (r && !live[props.win.id]?.open) open(); });
watch(() => [props.win.on, ...props.win.tabs], () => { if (child && !child.closed) child.document.title = `${titleOf(props.win.on || props.win.tabs[0])} · Cat engine`; }, { immediate: true, flush: "post" });
onBeforeUnmount(() => {
  removeEventListener("beforeunload", bye);
  leaving = true;
  clearInterval(tick);
  for (const u of watchers) u();
  target.value = null;
  try { child?.close(); } catch {}
  delete live[props.win.id];
});
</script>

<template>
  <Teleport v-if="target" :to="target">
    <DockStack where="window" :stack="win" class="pwin-stack" />
  </Teleport>
</template>
