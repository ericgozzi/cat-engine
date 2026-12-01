// What the hardware controls (Fader, RingKnob, Range, Encoder: components/) share: a drag (hooks.dragStart / dragEnd
// round it, as a dragged number field: an app with undo makes it one step), and saying what they're at now and then while
// dragged and when let go.
import { hooks } from "./hooks.js";

/** emit("change", value()) at most every 80 ms while it moves (later), and at once (send). */
export function sender(emit, value) {
  let sent = 0, timer = 0;
  const send = () => { clearTimeout(timer); timer = 0; sent = performance.now(); emit("change", value()); };
  const later = () => { if (performance.now() - sent > 80) send(); else if (!timer) timer = setTimeout(send, 80); };
  return { send, later };
}

/** A drag from a pointerdown: move(ev) while it goes, done() when let go; one drag all of it (the hooks). → false if not the left button. */
export function drag(e, move, done) {
  if (e.button !== 0) return false;
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  hooks.dragStart();
  const up = () => {
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    done?.();
    hooks.dragEnd();
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  return true;
}

/** The number of decimals a step has (0.05 → 2). */
export const decimalsOf = (step) => (String(step).split(".")[1] || "").length;
/** The arrow keys' way: +1, −1 or 0. */
export const arrow = (e) => ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key] || 0);
