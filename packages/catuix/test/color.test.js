// The colour maths (OKLab / OKLCH, the gamut, tone mapping, harmonies): plain numbers, checked against known values.
import { describe, it, expect } from "vitest";
import {
  hexToOklch, oklchToHex, oklchToLinear, inGamut, maxChroma, clampToGamut, difference, albedo,
  litHex, scheme, HARMONIES, sceneColors, kelvinHex, MOODS, toLinear, toGamma,
} from "../src/color.js";

describe("OKLCH", () => {
  it("knows white, black and sRGB red (Ottosson's values)", () => {
    const w = hexToOklch("#FFFFFF"), k = hexToOklch("#000000"), r = hexToOklch("#FF0000");
    expect(w.L).toBeCloseTo(1, 3); expect(w.C).toBeLessThan(1e-3);
    expect(k.L).toBeCloseTo(0, 6);
    expect(r.L).toBeCloseTo(0.628, 3); expect(r.C).toBeCloseTo(0.2577, 3); expect(r.H).toBeCloseTo(29.23, 1);
  });
  it("goes there and back: a colour comes back as itself", () => {
    for (const hex of ["#FF0000", "#00FF00", "#0000FF", "#F3EDE1", "#1F2433", "#E8813A", "#808080", "#123456"]) {
      const { L, C, H } = hexToOklch(hex);
      expect(oklchToHex(L, C, H)).toBe(hex);
    }
  });
  it("greys have no hue", () => { expect(hexToOklch("#777777").H).toBe(0); });
  it("sRGB gamma and linear are inverses", () => {
    for (const c of [0, 0.002, 0.04, 0.2, 0.5, 1]) expect(toGamma(toLinear(c))).toBeCloseTo(c, 9);
  });
});

describe("the gamut", () => {
  it("maxChroma is on the screen and a little more is not", () => {
    for (const [L, H] of [[0.5, 30], [0.7, 145], [0.4, 265], [0.9, 90]]) {
      const c = maxChroma(L, H);
      expect(inGamut(oklchToLinear(L, c, H))).toBe(true);
      expect(inGamut(oklchToLinear(L, c + 0.01, H))).toBe(false);
    }
  });
  it("clampToGamut keeps a colour that's there and brings one in that isn't", () => {
    expect(clampToGamut(0.6, 0.05, 200)).toBe(0.05);
    const c = clampToGamut(0.6, 0.4, 200);
    expect(c).toBeLessThan(0.4);
    expect(inGamut(oklchToLinear(0.6, c, 200))).toBe(true);
  });
});

describe("how colours look", () => {
  it("difference: nothing between a colour and itself, about 1 between black and white", () => {
    expect(difference("#E8813A", "#E8813A")).toBe(0);
    expect(difference("#000000", "#FFFFFF")).toBeCloseTo(1, 2);
    expect(difference("#808080", "#818181")).toBeLessThan(0.02);
  });
  it("albedo: white reflects all, black none, green more than blue", () => {
    expect(albedo("#FFFFFF")).toBeCloseTo(1, 6);
    expect(albedo("#000000")).toBe(0);
    expect(albedo("#00FF00")).toBeGreaterThan(albedo("#0000FF"));
  });
  it("litHex: no light is black; more light is lighter; both tone curves give a colour", () => {
    expect(litHex("#E8813A", [1, 1, 1], 0)).toBe("#000000");
    expect(albedo(litHex("#808080", [1, 1, 1], 2))).toBeGreaterThan(albedo(litHex("#808080", [1, 1, 1], 0.5)));
    for (const tone of ["aces", "agx"]) expect(litHex("#808080", [1, 0.9, 0.8], 1, tone)).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("harmonies", () => {
  const base = hexToOklch("#E8813A");
  it("each harmony gives its hues, all on the screen", () => {
    for (const h of Object.keys(HARMONIES)) {
      const out = scheme(base, h);
      expect(out).toHaveLength(HARMONIES[h].tints ? 5 : HARMONIES[h].offsets.length);
      for (const hex of out) expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
  it("a triad is three hues about 120° apart (as far as the screen keeps them)", () => {
    const hues = scheme(base, "triad").map((h) => hexToOklch(h).H);
    const gap = (a, b) => ((b - a) % 360 + 360) % 360;
    for (const g of [gap(hues[0], hues[1]), gap(hues[1], hues[2])]) { expect(g).toBeGreaterThan(105); expect(g).toBeLessThan(135); }
  });
  it("tints go from light to dark", () => {
    const Ls = scheme(base, "tints").map((h) => hexToOklch(h).L);
    for (let i = 1; i < Ls.length; i++) expect(Ls[i]).toBeLessThan(Ls[i - 1]);
  });
  it("an unknown harmony is a triad", () => { expect(scheme(base, "nope")).toEqual(scheme(base, "triad")); });
});

describe("a scene's colours and lights", () => {
  it("sceneColors: every hex, upper case, the most used first, at most max", () => {
    const json = { a: "#ff0000", b: ["#FF0000", "#00ff00", { c: "#FF0000", d: "#00FF00", e: "#0000ff" }], f: "red", g: "#fff" };
    expect(sceneColors(json)).toEqual([{ hex: "#FF0000", n: 3 }, { hex: "#00FF00", n: 2 }, { hex: "#0000FF", n: 1 }]);
    expect(sceneColors(json, 1)).toHaveLength(1);
  });
  it("kelvinHex: a candle is warm, daylight near white, a blue sky blue", () => {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [r1, , b1] = rgb(kelvinHex(1900)); expect(r1).toBeGreaterThan(b1 + 150);
    for (const c of rgb(kelvinHex(6500))) expect(c).toBeGreaterThan(240);
    const [r3, , b3] = rgb(kelvinHex(10000)); expect(b3).toBeGreaterThan(r3);
  });
  it("the moods go from warm to cool", () => {
    for (let i = 1; i < MOODS.length; i++) expect(MOODS[i].k).toBeGreaterThan(MOODS[i - 1].k);
  });
});
