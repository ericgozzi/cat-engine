// The colour picker's state, and how it opens: a click on any colour field in the editor (an <input type="color">: in
// every panel, a Swatches' own chip) opens ColorPicker.vue beside it instead of the system's picker. What's picked goes
// into that field as if it had been picked there ("input" now, "change" now and then while dragging and when let go),
// so every panel's own @change keeps working. A drag in the picker is one drag (hooks.dragStart / dragEnd). Esc puts the colour back.
import { reactive } from "vue";
import { hooks } from "./hooks.js";

const RECENT_KEY = "editor-recent-colors";   // (the editor's name, kept: its recent colours stay)
const load = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
export const picker = reactive({ open: false, hex: "#FFFFFF", before: "#FFFFFF", at: { x: 0, y: 0, w: 0, h: 0 }, recent: load(), label: "" });
let field = null, timer = 0, sent = 0, lastSent = "";

const send = () => {
  clearTimeout(timer); timer = 0; sent = performance.now();
  if (!field || lastSent === picker.hex) return;
  lastSent = picker.hex;
  field.value = picker.hex.toLowerCase();
  field.dispatchEvent(new Event("change", { bubbles: true }));
};
/** A colour picked (live: while dragging, sent now and then; else at once). */
export function setPicked(hex, live = false) {
  picker.hex = hex.toUpperCase();
  if (!field) return;
  field.value = picker.hex.toLowerCase();
  field.dispatchEvent(new Event("input", { bubbles: true }));
  if (!live) return send();
  if (performance.now() - sent > 90) send(); else if (!timer) timer = setTimeout(send, 90);
}
/** A drag in the picker: one undo step all of it. */
export const dragOn = () => hooks.dragStart();
export const dragOff = () => { send(); hooks.dragEnd(); };

export function openPicker(input) {
  field = input;
  const r = input.getBoundingClientRect();
  const hex = (input.value || "#ffffff").toUpperCase();
  Object.assign(picker, { open: true, hex, before: hex, at: { x: r.left, y: r.top, w: r.width, h: r.height }, label: input.getAttribute("aria-label") || input.title || "" });
  lastSent = hex;
}
/** Done: keep it (and remember it among the recent ones), or (Esc) put back what it was. */
export function closePicker(keep = true) {
  if (!picker.open) return;
  if (!keep && field && picker.hex !== picker.before) setPicked(picker.before);
  else send();
  if (keep && picker.hex !== picker.before) {
    picker.recent = [picker.hex, ...picker.recent.filter((c) => c !== picker.hex)].slice(0, 12);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(picker.recent)); } catch {}
  }
  picker.open = false; field = null;
}
/** Every colour field in the page opens the picker (data-native-color on a field, or round it: the system's, as before). */
let installed = false;
export function installColorPicker() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  addEventListener("click", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== "color" || el.disabled || el.closest("[data-native-color]")) return;
    e.preventDefault();
    if (picker.open) closePicker(true);
    openPicker(el);
  }, true);
}
