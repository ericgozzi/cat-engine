// Number fields you drag (like a 3D tool's): press on any <input type="number"> and drag left or right to change it
// by its step (every 4 px), Shift: by a tenth of it, Ctrl: by ten steps, rounded. A click without a drag types into
// it as before. It's every number field in the page at once: the field gets "input" as it goes and "change" now and
// then (so @change fields show it live) and when let go; hooks.dragStart / dragEnd round it (an app with undo: one step).
import { hooks } from "./hooks.js";

const PX = 4;   // (px per step)
const decimals = (x) => { const s = String(x); return s.includes("e-") ? Number(s.split("e-")[1]) : (s.split(".")[1] || "").length; };

function draggable(el) {
  return el?.tagName === "INPUT" && el.type === "number" && !el.disabled && !el.readOnly && el.ownerDocument.activeElement !== el;
}

/** In this window, or another one a panel is in (PanelWindow.vue). */
const done = new WeakSet();   // (the windows it's in: once each)
export function installScrub(win = window) {
  if (done.has(win)) return;
  done.add(win);
  // (pressed without a drag: no focus yet, so a drag doesn't select text; a click focuses it after)
  win.addEventListener("mousedown", (e) => { if (e.button === 0 && draggable(e.target)) e.preventDefault(); }, { capture: true });
  win.addEventListener("pointerdown", (e) => {
    const el = e.target;
    if (e.button !== 0 || !draggable(el)) return;
    const html = el.ownerDocument.documentElement, x0 = e.clientX, start = el.value === "" ? Number(el.placeholder) || 0 : Number(el.value) || 0;
    const step = Number(el.step) > 0 ? Number(el.step) : 1, min = el.min === "" ? -Infinity : Number(el.min), max = el.max === "" ? Infinity : Number(el.max);
    let moved = false, last = el.value, sent = 0, timer = 0;
    el.setPointerCapture(e.pointerId);
    const send = () => { clearTimeout(timer); timer = 0; sent = performance.now(); el.dispatchEvent(new Event("change", { bubbles: true })); };
    const move = (ev) => {
      const dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 3) return;
      if (!moved) { moved = true; hooks.dragStart(); html.classList.add("scrubbing"); }
      const by = ev.shiftKey ? step / 10 : step;
      let v = start + Math.round(dx / PX) * by;
      if (ev.ctrlKey) v = Math.round(v / (step * 10)) * step * 10;
      v = Math.min(max, Math.max(min, v));
      const text = v.toFixed(Math.min(6, decimals(by)));
      if (text === last) return;
      el.value = last = String(Number(text));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      if (performance.now() - sent > 80) send(); else if (!timer) timer = setTimeout(send, 80);
    };
    const up = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      if (!moved) { el.focus(); el.select(); return; }
      if (timer || el.value !== String(start)) send();
      hooks.dragEnd();
      html.classList.remove("scrubbing");
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }, { capture: true });
}
