// What the controls share: the hooks, a drag (one undo step), "change" now and then while dragged.
import { describe, it, expect, vi, afterEach } from "vitest";
import { hooks, configure } from "../src/hooks.js";
import { sender, drag, decimalsOf, arrow } from "../src/drag.js";

afterEach(() => { configure({ dragStart: null, dragEnd: null, openPage: null }); vi.useRealTimers(); });

describe("hooks", () => {
  it("configure sets some and keeps the others; leaving one out puts the default back", () => {
    const start = vi.fn();
    configure({ dragStart: start, colors: { palette: () => [{ hex: "#FFFFFF", n: 1 }] } });
    hooks.dragStart();
    expect(start).toHaveBeenCalledOnce();
    expect(hooks.colors.palette()).toHaveLength(1);
    expect(hooks.colors.light()).toBe(null);
    configure({ dragStart: null });
    expect(() => hooks.dragStart()).not.toThrow();
    expect(hooks.openPage).toBe(null);
  });
});

describe("helpers", () => {
  it("decimalsOf a step", () => {
    expect(decimalsOf(1)).toBe(0); expect(decimalsOf(0.05)).toBe(2); expect(decimalsOf(0.001)).toBe(3);
  });
  it("arrow keys: right and up +1, left and down −1, others 0", () => {
    expect(["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "Enter"].map((key) => arrow({ key }))).toEqual([1, 1, -1, -1, 0]);
  });
});

describe("sender", () => {
  it("sends at once, then at most every 80 ms while it moves, and the last value always", () => {
    vi.useFakeTimers();
    const emit = vi.fn();
    let v = 0;
    vi.advanceTimersByTime(1000);         // (the page has been open a while)
    const { send, later } = sender(emit, () => v);
    v = 1; later();                       // (long since the last: at once)
    expect(emit).toHaveBeenLastCalledWith("change", 1);
    v = 2; later(); v = 3; later();       // (too soon: one, later)
    expect(emit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(80);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith("change", 3);
    v = 4; send();
    expect(emit).toHaveBeenLastCalledWith("change", 4);
  });
});

describe("drag", () => {
  const pointer = (el, button = 0) => ({ button, pointerId: 1, currentTarget: el });
  it("a drag is one: dragStart, the moves, done, dragEnd; listeners gone after", () => {
    const order = [];
    configure({ dragStart: () => order.push("start"), dragEnd: () => order.push("end") });
    const el = document.createElement("div");
    expect(drag(pointer(el), () => order.push("move"), () => order.push("done"))).toBe(true);
    el.dispatchEvent(new Event("pointermove")); el.dispatchEvent(new Event("pointermove"));
    el.dispatchEvent(new Event("pointerup"));
    el.dispatchEvent(new Event("pointermove"));
    expect(order).toEqual(["start", "move", "move", "done", "end"]);
  });
  it("a cancelled pointer ends it too", () => {
    const end = vi.fn();
    configure({ dragEnd: end });
    const el = document.createElement("div");
    drag(pointer(el), () => {});
    el.dispatchEvent(new Event("pointercancel"));
    expect(end).toHaveBeenCalledOnce();
  });
  it("not the left button: no drag", () => {
    const start = vi.fn();
    configure({ dragStart: start });
    expect(drag(pointer(document.createElement("div"), 2), () => {})).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });
});
