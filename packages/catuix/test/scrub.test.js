// Number fields you drag: every <input type="number"> in the page, by its step, one undo step a drag.
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { installScrub } from "../src/scrub.js";
import { configure } from "../src/hooks.js";

beforeAll(() => installScrub(window));
afterEach(() => { configure({ dragStart: null, dragEnd: null }); document.body.innerHTML = ""; });

function field(attrs) {
  const el = document.createElement("input");
  el.type = "number";
  Object.assign(el, attrs);
  document.body.append(el);
  return el;
}
const pointer = (el, type, init = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, ...init }));

describe("scrub", () => {
  it("dragging right counts up by its step every 4 px, kept between min and max; one drag, one step", () => {
    const start = vi.fn(), end = vi.fn(), changed = vi.fn();
    configure({ dragStart: start, dragEnd: end });
    const el = field({ value: "1", step: "0.5", min: "0", max: "4" });
    el.addEventListener("change", changed);
    pointer(el, "pointerdown", { clientX: 100 });
    pointer(el, "pointermove", { clientX: 112 });
    expect(el.value).toBe("2.5");
    pointer(el, "pointermove", { clientX: 200 });
    expect(el.value).toBe("4");
    pointer(el, "pointerup", { clientX: 200 });
    expect(start).toHaveBeenCalledOnce(); expect(end).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalled();
    expect(document.documentElement.classList.contains("scrubbing")).toBe(false);
  });
  it("Shift: a tenth of a step; Ctrl: rounded to ten steps", () => {
    const el = field({ value: "0", step: "1" });
    pointer(el, "pointerdown", { clientX: 0 });
    pointer(el, "pointermove", { clientX: 12, shiftKey: true });
    expect(el.value).toBe("0.3");
    pointer(el, "pointermove", { clientX: 28, ctrlKey: true });
    expect(el.value).toBe("10");
    pointer(el, "pointerup");
  });
  it("a click without a drag types into it, as before (no drag, no change)", () => {
    const start = vi.fn(), changed = vi.fn();
    configure({ dragStart: start });
    const el = field({ value: "5" });
    el.addEventListener("change", changed);
    pointer(el, "pointerdown", { clientX: 10 });
    pointer(el, "pointermove", { clientX: 12 });   // (under 3 px: still a click)
    pointer(el, "pointerup", { clientX: 12 });
    expect(start).not.toHaveBeenCalled(); expect(changed).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(el);
    expect(el.value).toBe("5");
  });
  it("leaves disabled, read-only and focused fields alone", () => {
    for (const attrs of [{ disabled: true }, { readOnly: true }]) {
      const el = field({ value: "1", ...attrs });
      pointer(el, "pointerdown", { clientX: 0 }); pointer(el, "pointermove", { clientX: 40 }); pointer(el, "pointerup");
      expect(el.value).toBe("1");
    }
    const el = field({ value: "1" });
    el.focus();
    pointer(el, "pointerdown", { clientX: 0 }); pointer(el, "pointermove", { clientX: 40 }); pointer(el, "pointerup");
    expect(el.value).toBe("1");
  });
});
