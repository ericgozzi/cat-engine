// A phone (engine/core/renderer.js): it skips three's WebGPU build (2.3 MB) and draws with the WebGLRenderer, unless
// the address asks for WebGPU. (A file of its own: the choice is made once, when the module loads.)
import { test } from "node:test";
import assert from "node:assert/strict";

test("a phone doesn't load the WebGPU build; ?renderer=webgpu does", async () => {
  // a phone: a touch screen, 390 × 844
  globalThis.matchMedia = (q) => ({ matches: q === "(pointer: coarse)" });
  globalThis.screen = { width: 390, height: 844 };
  globalThis.location = { search: "" };
  const phone = await import("../core/renderer.js?phone");
  assert.equal(phone.PHONES_USE_WEBGL, true);
  assert.equal(phone.HAS_WEBGPU_BUILD, false);
  assert.equal(phone.qualityOf("auto").level, "low");
  // the same phone, asking for WebGPU in the address
  globalThis.location = { search: "?renderer=webgpu" };
  const asked = await import("../core/renderer.js?asked");
  assert.equal(asked.HAS_WEBGPU_BUILD, true);
  // a computer (a mouse, a big screen)
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.screen = { width: 1920, height: 1080 };
  globalThis.location = { search: "" };
  const desk = await import("../core/renderer.js?desk");
  assert.equal(desk.HAS_WEBGPU_BUILD, true);
  assert.equal(desk.qualityOf("auto").level, "high");
});
