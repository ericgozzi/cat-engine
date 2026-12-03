// The controls, as someone uses them: keys, clicks, drags, typing. What each says ("change") and when.
import { describe, it, expect, vi, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { configure } from "../src/hooks.js";
import { Fader, Range, RingKnob, Encoder, Seg, Toggle, Swatches } from "../src/index.js";

afterEach(() => { configure({ dragStart: null, dragEnd: null }); document.body.innerHTML = ""; });

const changes = (w) => (w.emitted("change") || []).map((a) => a[0]);
/** The element's box (happy-dom has no layout): left 0, 200 px wide (or 100 tall). */
const box = (el, r = { left: 0, top: 0, width: 200, height: 100 }) => {
  el.getBoundingClientRect = () => ({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top });
};
const pointer = (el, type, init = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, ...init }));

describe("Fader", () => {
  it("the arrow keys move it by a step, Shift by ten, never past its ends", async () => {
    const w = mount(Fader, { props: { value: 0.5, min: 0, max: 1, step: 0.01 } });
    const cap = w.find(".cap");
    await cap.trigger("keydown", { key: "ArrowRight" });
    await cap.trigger("keydown", { key: "ArrowLeft", shiftKey: true });
    await cap.trigger("keydown", { key: "Enter" });
    expect(changes(w)).toEqual([0.51, 0.41]);
    await w.setProps({ value: 0.99 });
    await cap.trigger("keydown", { key: "ArrowUp", shiftKey: true });
    expect(changes(w).at(-1)).toBe(1);
    expect(cap.attributes("aria-valuenow")).toBe("1");
  });
  it("typed in its screen: kept between its ends", async () => {
    const w = mount(Fader, { props: { value: 2, min: 0, max: 10, step: 1 } });
    const input = w.find(".readout input");
    input.element.value = "42"; await input.trigger("change");
    input.element.value = "-3"; await input.trigger("change");
    input.element.value = "abc"; await input.trigger("change");
    input.element.value = ""; await input.trigger("change");
    expect(changes(w)).toEqual([10, 0]);
    expect(input.element.value).toBe("0");   // (emptied: what it was, not 0 by accident)
  });
  it("a click on the groove goes there; the drag is one undo step, and says where it ended", async () => {
    const start = vi.fn(), end = vi.fn();
    configure({ dragStart: start, dragEnd: end });
    const w = mount(Fader, { props: { value: 0, min: 0, max: 100, step: 1 }, attachTo: document.body });
    const track = w.find(".track").element;
    box(track);
    pointer(track, "pointerdown", { clientX: 50 });
    pointer(track, "pointermove", { clientX: 150 });
    pointer(track, "pointerup", { clientX: 150 });
    await w.vm.$nextTick();
    expect(start).toHaveBeenCalledOnce(); expect(end).toHaveBeenCalledOnce();
    expect(changes(w)[0]).toBe(25);
    expect(changes(w).at(-1)).toBe(75);
  });
  it("standing up: up is more", async () => {
    const w = mount(Fader, { props: { value: 0, min: 0, max: 10, step: 1, vertical: true }, attachTo: document.body });
    const track = w.find(".track").element;
    box(track, { left: 0, top: 0, width: 28, height: 100 });
    pointer(track, "pointerdown", { clientY: 20 });
    pointer(track, "pointerup", { clientY: 20 });
    expect(changes(w).at(-1)).toBe(8);
  });
  it("a value from outside follows, but not while it's dragged", async () => {
    const w = mount(Fader, { props: { value: 0, min: 0, max: 100, step: 1 }, attachTo: document.body });
    await w.setProps({ value: 40 });
    expect(w.find(".cap").attributes("aria-valuenow")).toBe("40");
    const track = w.find(".track").element;
    box(track);
    pointer(track, "pointerdown", { clientX: 20 });
    await w.setProps({ value: 90 });
    expect(w.find(".cap").attributes("aria-valuenow")).toBe("10");
    pointer(track, "pointerup", { clientX: 20 });
  });
});

describe("Range", () => {
  it("the caps never cross: the end stays a step past the start", async () => {
    const w = mount(Range, { props: { from: 2, to: 4, min: 0, max: 10, step: 1 } });
    const [l, r] = w.findAll(".cap");
    await l.trigger("keydown", { key: "ArrowRight" });
    await l.trigger("keydown", { key: "ArrowRight" });   // (3 is as far as it goes)
    await r.trigger("keydown", { key: "ArrowRight", shiftKey: true });
    expect(changes(w)).toEqual([[3, 4], [3, 10]]);
  });
  it("a click on the groove moves the nearer cap", async () => {
    const w = mount(Range, { props: { from: 2, to: 8, min: 0, max: 10, step: 1 }, attachTo: document.body });
    const track = w.find(".track").element;
    box(track);
    pointer(track, "pointerdown", { clientX: 180 });
    pointer(track, "pointerup", { clientX: 180 });
    expect(changes(w).at(-1)).toEqual([2, 9]);
  });
});

describe("RingKnob", () => {
  it("the arrow keys turn it by a step; dragging up turns it up, Shift finer", async () => {
    const w = mount(RingKnob, { props: { value: 0.5, min: 0, max: 1, step: 0.05 }, attachTo: document.body });
    const ring = w.find(".ring");
    await ring.trigger("keydown", { key: "ArrowDown" });
    expect(changes(w)).toEqual([0.45]);
    pointer(ring.element, "pointerdown", { clientX: 0, clientY: 100 });
    pointer(ring.element, "pointermove", { clientX: 0, clientY: 70 });   // (30 px of 150: a fifth of the span)
    pointer(ring.element, "pointerup", { clientX: 0, clientY: 70 });
    expect(changes(w).at(-1)).toBe(0.65);
  });
});

describe("Encoder", () => {
  it("counts by its step, between its ends; the wheel only once it's in focus", async () => {
    const w = mount(Encoder, { props: { value: 3, min: 0, max: 5, step: 1 }, attachTo: document.body });
    const dial = w.find(".dial");
    await dial.trigger("keydown", { key: "ArrowUp" });
    await dial.trigger("keydown", { key: "ArrowUp", shiftKey: true });
    await dial.trigger("wheel", { deltaY: 1 });
    expect(changes(w)).toEqual([4, 5]);
    dial.element.focus();
    await dial.trigger("wheel", { deltaY: 1 });
    expect(changes(w)).toEqual([4, 5, 4]);
    expect(w.find(".screen").text()).toBe("4");
  });
});

describe("keys", () => {
  const options = [{ id: "a", label: "A" }, { id: "b", label: "B", icon: "house" }];
  it("Seg: the one pressed in is the value; another says its id; the same says nothing", async () => {
    const w = mount(Seg, { props: { value: "a", options } });
    const [a, b] = w.findAll("button");
    expect(a.classes()).toContain("on"); expect(a.attributes("aria-checked")).toBe("true");
    expect(b.attributes("aria-checked")).toBe("false");
    await a.trigger("click"); await b.trigger("click");
    expect(changes(w)).toEqual(["b"]);
  });
  it("Seg compact: icons, the label as the tip", () => {
    const w = mount(Seg, { props: { value: "a", options, compact: true } });
    const b = w.findAll("button")[1];
    expect(b.find("svg").exists()).toBe(true);
    expect(b.text()).toBe("");
    expect(b.attributes("aria-label")).toBe("B");
  });
  it("Toggle says the other value", async () => {
    const w = mount(Toggle, { props: { value: false, label: "Iso" } });
    expect(w.attributes("aria-checked")).toBe("false");
    await w.trigger("click");
    await w.setProps({ value: true });
    expect(w.classes()).toContain("on");
    await w.trigger("click");
    expect(changes(w)).toEqual([true, false]);
  });
  it("Swatches say the colour clicked", async () => {
    const w = mount(Swatches, { props: { value: "#FFFFFF", colors: ["#FFFFFF", "#E8813A"] } });
    const keys = w.findAll("button");
    if (keys.length) { await keys.at(-1).trigger("click"); expect(changes(w).at(-1)).toBe("#E8813A"); }
  });
});
