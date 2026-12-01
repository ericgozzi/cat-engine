// The panels round the view, and where each one is (roadmap phase 15). Three docks (left, right, bottom), each up to
// two stacks of tabs; a layout is that, plus the docks' sizes, one per workspace ("scene:layout", "material:nodes"),
// kept in this browser. A panel can also be in a window of its own (PanelWindow.vue): one stack per window, the same
// app and the same state, so it follows the tab in front. A panel is shown once: in a window, it's out of the docks.
import { reactive, computed, watch } from "vue";
import { state } from "./store.js";
import { workspaceNow } from "./workspaces.js";

/** The panels by name (their components: DockStack.vue): title, icon, the kinds of file it's for, where it goes when shown (home). */
export const PANELS = reactive({   // (reactive: a plugin's panels join it: plugins.js)
  outliner: { title: "Outliner", icon: "list-tree", home: "left", for: (d) => d !== "script" },
  inspector: { title: "Inspector", icon: "sliders", home: "right", for: (d) => d !== "script" },
  library: { title: "Library", icon: "library", home: "bottom", for: (d) => !!d && d !== "script" },
  sky: { title: "Sun & sky", icon: "sun", home: "right", for: (d) => d === "scene" },
  render: { title: "Render", icon: "gauge", home: "right", for: (d) => d === "scene" },
  timeline: { title: "Timeline", icon: "film", home: "bottom", for: (d) => d === "scene" || d === "asset" },
  nodes: { title: "Nodes", icon: "workflow", home: "bottom", for: (d) => d === "material" },
});
export const DOCKS = ["left", "right", "bottom"];
export const DOCK_LABEL = { left: "the left", right: "the right", bottom: "under the view" };
export const titleOf = (id) => (id === "timeline" && state.doc === "asset" ? "Animation" : PANELS[id]?.title || id);
const MIN = { left: 160, right: 240, bottom: 80 };

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
/** All the layouts, by workspace. */
export const layouts = reactive(load("editor-layouts", {}));
/** The windows: { id, tabs, on, from (the dock it came out of), bounds: [x, y, w, h] }. */
export const windows = reactive(load("editor-windows", []));
/** Each window now (not kept): { open, blocked } (blocked: the browser didn't let it open; a click opens it). */
export const live = reactive({});
let timer = 0;
watch([layouts, windows], () => { clearTimeout(timer); timer = setTimeout(() => { keep("editor-layouts", layouts); keep("editor-windows", windows); }, 200); }, { deep: true });

/** The layout's name: the file's kind and its workspace (no workspace matches: by what's under the view). */
export const layoutKey = computed(() => { const w = workspaceNow(); return `${state.doc}:${w ? w.id : `other-${state.bottom}`}`; });
/** A workspace's first layout: the Outliner left, the Inspector right, under the view what the workspace puts there. */
function firstLayout() {
  const old = load("editor-panels", {});   // (the sizes from before layouts)
  const w = workspaceNow(), b = (w?.set?.bottom ?? state.bottom);
  const under = b === "timeline" && PANELS.timeline.for(state.doc) ? "timeline" : b === "nodes" && PANELS.nodes.for(state.doc) ? "nodes" : null;
  return {
    left: [{ tabs: ["outliner"], on: "outliner" }],
    right: [{ tabs: ["inspector"], on: "inspector" }],
    bottom: under ? [{ tabs: [under], on: under }] : [],
    sizes: { left: old.left ?? 260, right: old.right ?? 340, bottom: under ? old.tall ?? 250 : old.bottom ?? 200 },
    split: { left: 0.5, right: 0.5, bottom: 0.5 },
  };
}
watch(layoutKey, (k) => { if (!layouts[k]) layouts[k] = firstLayout(); }, { immediate: true, flush: "sync" });
/** The layout in use. */
export const layout = computed(() => layouts[layoutKey.value] || firstLayout());

/** Is the panel in a window that's open (or waiting to be)? */
export const inWindow = (id) => windows.some((w) => w.tabs.includes(id));
/** Can the panel be shown in the docks now (for this file, not in a window)? */
export const avail = (id) => !!PANELS[id]?.for(state.doc) && !inWindow(id);
/** A dock's stacks with something to show: { i, tabs, on }. A script's page takes it all: no docks. */
export function stacksOf(dock) {
  if (state.doc === "script") return [];
  return (layout.value[dock] || []).map((s, i) => {
    const tabs = s.tabs.filter(avail);
    return { i, tabs, on: tabs.includes(s.on) ? s.on : tabs[0] };
  }).filter((s) => s.tabs.length);
}
/** Is the panel shown somewhere now (a dock of this layout or a window)? */
export const isShown = (id) => (inWindow(id) && !!PANELS[id]?.for(state.doc)) || DOCKS.some((d) => stacksOf(d).some((s) => s.tabs.includes(id)));

/** Out of everywhere (this layout and the windows); stacks left empty go. */
function take(id) {
  const L = layout.value;
  for (const d of DOCKS) {
    for (const s of L[d]) { s.tabs = s.tabs.filter((t) => t !== id); if (s.on === id) s.on = s.tabs[0]; }
    L[d] = L[d].filter((s) => s.tabs.length);
  }
  for (let k = windows.length - 1; k >= 0; k--) {
    const w = windows[k];
    w.tabs = w.tabs.filter((t) => t !== id);
    if (w.on === id) w.on = w.tabs[0];
    if (!w.tabs.length) windows.splice(k, 1);
  }
}
/**
 * The panel moved: { dock, stack } a tab in that stack; { dock, at } a new stack there (0: first, 1: second; a dock
 * has two at most, so a third goes in as a tab); { window: true } a window of its own.
 */
export function movePanel(id, to) {
  if (!PANELS[id]) return;
  const from = homeNow(id);
  take(id);
  if (to.window) return void windows.push({ id: `w${Date.now().toString(36)}`, tabs: [id], on: id, from: from || PANELS[id].home, bounds: null });
  const L = layout.value, list = L[to.dock];
  if (to.stack != null && list[to.stack]) { list[to.stack].tabs.push(id); list[to.stack].on = id; return; }
  if (list.length >= 2) { const s = list[Math.min(to.at ?? 1, 1)]; s.tabs.push(id); s.on = id; return; }
  list.splice(Math.max(0, Math.min(to.at ?? list.length, list.length)), 0, { tabs: [id], on: id });
}
/** Where it is in this layout's docks (or null). */
function homeNow(id) { return DOCKS.find((d) => layout.value[d].some((s) => s.tabs.includes(id))) || null; }
/** The panel shown: in front where it is, else into its home dock (a second stack there, or a tab). */
export function showPanel(id) {
  const w = windows.find((x) => x.tabs.includes(id));
  if (w) { w.on = id; live[w.id]?.win?.focus(); return; }
  const d = homeNow(id);
  if (d) { const s = layout.value[d].find((x) => x.tabs.includes(id)); s.on = id; return; }
  const home = PANELS[id].home, list = layout.value[home];
  movePanel(id, list.length === 1 && (home === "right" || home === "left") && list[0].tabs.some(avail) ? { dock: home, at: 1 } : list.length ? { dock: home, stack: list.length - 1 } : { dock: home, at: 0 });
}
export const closePanel = (id) => take(id);
export const popOut = (id) => movePanel(id, { window: true });
/** A window's panels back into the editor, where they came from. */
export function dockBack(w) {
  const k = windows.indexOf(w);
  if (k < 0) return;
  windows.splice(k, 1);
  const dock = DOCKS.includes(w.from) ? w.from : "right", list = layout.value[dock];
  for (const id of w.tabs) {
    if (homeNow(id)) continue;
    if (list.length) { list[list.length - 1].tabs.push(id); list[list.length - 1].on = id; } else list.push({ tabs: [id], on: id });
  }
}
/** A tab in front in its stack (a dock's, or a window's). */
export function front(where, i, id) {
  if (where === "window") { const w = windows.find((x) => x.id === i); if (w) w.on = id; return; }
  const s = layout.value[where]?.[i];
  if (s) s.on = id;
}
/** This workspace's layout as it first was (its windows stay as they are). */
export function resetLayout() { layouts[layoutKey.value] = firstLayout(); }
/** Every workspace's layout as it first was (Settings' reset). */
export function resetAll() { for (const k of Object.keys(layouts)) delete layouts[k]; layouts[layoutKey.value] = firstLayout(); }
/** A dock's size (px), dragged. */
export function setSize(dock, px) {
  const max = dock === "bottom" ? innerHeight * 0.7 : innerWidth * (dock === "left" ? 0.4 : 0.45);
  layout.value.sizes[dock] = Math.round(Math.max(MIN[dock], Math.min(max, px)));
}
export const unsize = (dock) => { layout.value.sizes[dock] = firstLayout().sizes[dock]; };

/** The Panels menu's items (the workspace bar's key, the command search). */
export function panelItems() {
  const items = Object.keys(PANELS).filter((id) => PANELS[id].for(state.doc)).map((id) => ({
    group: ":panels-top-left: Panels", icon: PANELS[id].icon, label: `${isShown(id) ? "Go to" : "Show"} ${titleOf(id)}`,
    hint: inWindow(id) ? "in its window" : isShown(id) ? DOCK_LABEL[homeNow(id)] : "", run: () => showPanel(id),
  }));
  const shown = Object.keys(PANELS).filter((id) => PANELS[id].for(state.doc) && isShown(id));
  return [
    ...items,
    ...shown.filter((id) => !inWindow(id)).map((id) => ({ group: ":app-window: Own window", icon: "app-window", label: `${titleOf(id)} in a window of its own`, run: () => popOut(id) })),
    ...windows.map((w) => ({ group: ":app-window: Own window", icon: "panel-bottom-close", label: `${w.tabs.map(titleOf).join(", ")} back into the editor`, run: () => dockBack(w) })),
    { group: ":panels-top-left: Panels", icon: "rotate-ccw", label: "Reset this workspace's panels", hint: "as they first were", run: resetLayout },
  ];
}
/** A tab's right-click menu: where it can go. */
export function tabItems(id) {
  const here = homeNow(id);
  return [
    ...DOCKS.filter((d) => d !== here).map((d) => ({ group: ":move: Move", icon: { left: "panel-left", right: "panel-right", bottom: "panel-bottom" }[d], label: `To ${DOCK_LABEL[d]}`, run: () => movePanel(id, { dock: d, at: layout.value[d].length }) })),
    { group: ":move: Move", icon: "app-window", label: "Into a window of its own", run: () => popOut(id) },
    { group: ":move: Move", icon: "x", label: "Close", hint: "the Panels key brings it back", run: () => closePanel(id) },
  ];
}

// ── dragging a tab ──
/** The tab being dragged: { id, x, y, to (where it would go), box (the drop zone's rect) }. */
export const drag = reactive({ id: null, x: 0, y: 0, to: null, box: null });
const EDGE = 0.3;
/** Where a tab let go at (x, y) goes, and the zone to light: a stack's middle (a tab), its edge (a new stack), the
 *  view's edge (an empty dock), outside the window (its own window). */
function target(x, y) {
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { to: { window: true }, box: null };
  for (const el of document.querySelectorAll("[data-stack]")) {
    const r = el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const [dock, i] = el.dataset.stack.split(":"), n = layout.value[dock].length, k = Number(i);
    if (n < 2) {
      const across = dock === "bottom" ? (x - r.left) / r.width : (y - r.top) / r.height;
      const half = (a) => (dock === "bottom" ? { left: a ? r.left + r.width / 2 : r.left, top: r.top, width: r.width / 2, height: r.height } : { left: r.left, top: a ? r.top + r.height / 2 : r.top, width: r.width, height: r.height / 2 });
      if (across < EDGE) return { to: { dock, at: 0 }, box: half(0) };
      if (across > 1 - EDGE) return { to: { dock, at: 1 }, box: half(1) };
    }
    return { to: { dock, stack: k }, box: { left: r.left, top: r.top, width: r.width, height: r.height } };
  }
  const v = document.querySelector("[data-view]")?.getBoundingClientRect();
  if (v && x >= v.left && x <= v.right && y >= v.top && y <= v.bottom) {
    const fx = (x - v.left) / v.width, fy = (y - v.top) / v.height;
    const empty = (d) => !stacksOf(d).length;
    if (fx < 0.2 && empty("left")) return { to: { dock: "left", at: 0 }, box: { left: v.left, top: v.top, width: 260, height: v.height } };
    if (fx > 0.8 && empty("right")) return { to: { dock: "right", at: 0 }, box: { left: v.right - 340, top: v.top, width: 340, height: v.height } };
    if (fy > 0.7 && empty("bottom")) return { to: { dock: "bottom", at: 0 }, box: { left: v.left, top: v.bottom - 200, width: v.width, height: 200 } };
  }
  return { to: null, box: null };
}
/** A tab pressed: past 5 px it's a drag; let go, it goes where it was over. → false if not a drag (a click). */
export function startDrag(id, e, onClick) {
  if (e.button !== 0) return;
  const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY;
  el.setPointerCapture(e.pointerId);
  let on = false;
  const move = (ev) => {
    if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
    on = true;
    Object.assign(drag, { id, x: ev.clientX, y: ev.clientY }, target(ev.clientX, ev.clientY));
  };
  let done = false;
  const up = (ev) => {
    if (done) return;
    done = true;
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("lostpointercapture", up);
    if (!on) return onClick?.();
    const t = ev.type === "pointerup" ? target(ev.clientX, ev.clientY).to : null;
    Object.assign(drag, { id: null, to: null, box: null });
    if (t) movePanel(id, t);
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("lostpointercapture", up);   // (let go anywhere, even where the page doesn't hear it: the drag ends)
}
