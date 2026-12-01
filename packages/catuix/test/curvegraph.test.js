// The graph of curves: eases as beziers, and what it says as keys and handles are dragged, typed and clicked.
import { describe, it, expect, vi, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { configure } from "../src/hooks.js";
import { CurveGraph, EASES, BEZIER_OF, eased, toBezier, cubicBezier } from "../src/index.js";

afterEach(() => { configure({ dragStart: null, dragEnd: null }); document.body.innerHTML = ""; });

describe("eases", () => {
  it("every named ease is its bezier exactly (a handle dragged starts from the same curve)", () => {
    for (const [name, b] of Object.entries(BEZIER_OF)) {
      for (const f of [0.1, 0.25, 0.5, 0.8, 0.95]) expect(cubicBezier(...b, f)).toBeCloseTo(EASES[name](f), 6);
    }
  });
  it("toBezier: a bezier as it is, a name as its bezier, hold none, an unknown one smooth", () => {
    expect(toBezier([0.1, 0.2, 0.3, 0.4])).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(toBezier("linear")).toEqual(BEZIER_OF.linear);
    expect(toBezier("hold")).toBe(null);
    expect(toBezier(undefined)).toEqual(BEZIER_OF.smooth);
    expect(eased("nope", 0.5)).toBe(0.5);
  });
});

// (no layout in happy-dom: the graph is 600 × 220; its ground x 46 … 586, y 12 … 198)
const L = 10, X = (t) => 46 + (t / L) * 540;
const tracks = () => [
  { id: "a", label: "door", keys: [[0, 0, "linear"], [5, 10], [10, 0, "hold"]] },
  { id: "b", keys: [[2, 1], [8, 3]] },
];
function graph(props = {}) {
  const w = mount(CurveGraph, { props: { tracks: tracks(), length: L, ...props }, attachTo: document.body });
  const svg = w.find("svg").element;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, right: 600, bottom: 220, width: 600, height: 220, x: 0, y: 0 });
  return w;
}
const pointer = (el, type, init = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, ...init }));
const said = (w, name) => (w.emitted(name) || []).map((a) => a[0]);

describe("CurveGraph", () => {
  it("draws a curve a track and a key a key (values that aren't numbers left out)", () => {
    const w = graph({ tracks: [...tracks(), { id: "c", keys: [[0, "x"], [1, "y"]] }] });
    expect(w.findAll("path.curve")).toHaveLength(3);
    expect(w.findAll("path.curve")[2].attributes("d")).toBe("");
    expect(w.findAll(".key")).toHaveLength(5);
    expect(w.findAll(".key.hold")).toHaveLength(1);
  });
  it("one scale: numbers up the left; each fitted: none", async () => {
    const w = graph();
    expect(w.findAll(".grid text").length).toBeGreaterThan(4);
    await w.setProps({ normalize: true });
    expect(w.find(".fitted").exists()).toBe(true);
  });
  it("a key dragged: picked at once, said where it ended when let go, one undo step", async () => {
    const start = vi.fn(), end = vi.fn();
    configure({ dragStart: start, dragEnd: end });
    const w = graph();
    const key = w.findAll(".key")[1].element;   // (a's key at 5 s)
    const y = Number(key.getAttribute("y")) + 5;
    pointer(key, "pointerdown", { clientX: X(5), clientY: y });
    pointer(key, "pointermove", { clientX: X(6), clientY: y - 10 });
    pointer(key, "pointerup", { clientX: X(6), clientY: y - 10 });
    await w.vm.$nextTick();
    expect(said(w, "select")[0]).toEqual({ track: "a", i: 1 });
    const m = said(w, "move");
    expect(m).toHaveLength(1);
    expect(m[0].track).toBe("a"); expect(m[0].i).toBe(1); expect(m[0].t).toBe(6);
    expect(m[0].v).toBeGreaterThan(10);   // (higher up: more than it was)
    expect(start).toHaveBeenCalledOnce(); expect(end).toHaveBeenCalledOnce();
  });
  it("Shift: only how much, not when; a click without a drag moves nothing", () => {
    const w = graph();
    const key = w.findAll(".key")[1].element;
    pointer(key, "pointerdown", { clientX: X(5), clientY: 100 });
    pointer(key, "pointermove", { clientX: X(7), clientY: 50, shiftKey: true });
    pointer(key, "pointerup");
    expect(said(w, "move")[0].t).toBe(5);
    pointer(key, "pointerdown", { clientX: X(5), clientY: 100 });
    pointer(key, "pointerup");
    expect(said(w, "move")).toHaveLength(1);
  });
  it("the picked key's handles: the stretch it leaves on and the one it arrives on; none from a hold", () => {
    expect(graph({ selected: { track: "a", i: 1 } }).findAll(".handle")).toHaveLength(2);
    expect(graph({ selected: { track: "a", i: 0 } }).findAll(".handle")).toHaveLength(1);
    expect(graph({ selected: { track: "a", i: 2 } }).findAll(".handle")).toHaveLength(1);   // (it arrives; it leaves on nothing)
  });
  it("a handle dragged makes that stretch a bezier, from the curve it was", () => {
    const w = graph({ selected: { track: "a", i: 0 } });
    const h = w.find(".handle circle").element;   // (a's first stretch: linear, 0 → 10 over 0 … 5 s)
    pointer(h, "pointerdown", { clientX: Number(h.getAttribute("cx")), clientY: Number(h.getAttribute("cy")) });
    pointer(h, "pointermove", { clientX: X(2.5), clientY: Number(h.getAttribute("cy")) });
    pointer(h, "pointerup");
    const e = said(w, "ease");
    expect(e).toHaveLength(1);
    expect(e[0].track).toBe("a"); expect(e[0].i).toBe(0);
    expect(e[0].ease[0]).toBeCloseTo(0.5, 2);
    expect(e[0].ease[1]).toBeCloseTo(1 / 3, 2);   // (its height kept)
    expect(e[0].ease.slice(2)).toEqual([0.667, 0.667]);
  });
  it("the ground: a click is the playhead, a double-click a key on the picked track", async () => {
    const w = graph({ selected: { track: "b", i: 0 } });
    const g = w.find("rect.ground");
    pointer(g.element, "pointerdown", { clientX: X(4) });
    pointer(g.element, "pointerup");
    expect(said(w, "seek")[0]).toBe(4);
    await g.trigger("dblclick", { clientX: X(3), clientY: 105 });
    const a = said(w, "add")[0];
    expect(a.track).toBe("b"); expect(a.t).toBe(3);
  });
  it("a key in focus: the arrows move it, Delete takes it out", async () => {
    const w = graph();
    const key = w.findAll(".key")[3];   // (b's at 2 s)
    await key.trigger("keydown", { key: "ArrowRight" });
    await key.trigger("keydown", { key: "ArrowUp", shiftKey: true });
    await key.trigger("keydown", { key: "Delete" });
    const m = said(w, "move");
    expect(m[0]).toMatchObject({ track: "b", i: 0, t: 2.1, v: 1 });
    expect(m[1].t).toBe(2); expect(m[1].v).toBeGreaterThan(1);
    expect(said(w, "remove")).toEqual([{ track: "b", i: 0 }]);
  });
  it("a key it handles doesn't reach the page too (an app's own Delete would take out a second key)", () => {
    const w = graph(), heard = vi.fn();
    window.addEventListener("keydown", heard);
    w.findAll(".key")[0].element.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    w.findAll(".key")[0].element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    window.removeEventListener("keydown", heard);
    expect(heard).not.toHaveBeenCalled();
  });
});
