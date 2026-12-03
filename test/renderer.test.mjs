// The renderer (engine/core/renderer.js, docs/roadmap.md phase 5): what makes WebGPU's pictures match WebGL's.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { untoneMapped, acesFilmic, qualityOf } from "../core/renderer.js";

test("a background colour drawn through the tone mapping's inverse comes out as it was", () => {
  for (const hex of ["#F3EEE6", "#8FBF6A", "#1D1D1D", "#FFFFFF", "#000000", "#3D7DCA", "#E39B3C"]) {
    for (const exposure of [1, 1.05]) {
      const c = new THREE.Color(hex), u = untoneMapped(c, THREE.ACESFilmicToneMapping, exposure);
      const back = acesFilmic([u.r, u.g, u.b], exposure), want = [c.r, c.g, c.b].map((x) => Math.min(x, 0.995));
      back.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 2e-3, `${hex} ×${exposure}: ${back} vs ${want}`));
    }
  }
  // no tone mapping: as it is; linear: just the exposure undone
  assert.equal(untoneMapped(new THREE.Color(0.5, 0.25, 0.1), THREE.NoToneMapping).r, 0.5);
  assert.ok(Math.abs(untoneMapped(new THREE.Color(0.5, 0.5, 0.5), THREE.LinearToneMapping, 2).r - 0.25) < 1e-9);
});

test("quality levels", () => {
  assert.equal(qualityOf("low").pixelRatio, 1);
  assert.equal(qualityOf("low").antialias, false);
  assert.equal(qualityOf("high").shadowSize, 2048);
  assert.equal(qualityOf("nonsense").level, "high");
});

test("no 3D (?renderer=none, or a browser with neither WebGPU nor WebGL 2): a message, and nothing breaks", async () => {
  const { createRenderer, picture, record, NO_3D_MESSAGE } = await import("../core/renderer.js");
  const r = createRenderer({ backend: "none" });
  assert.equal(r.isNoRenderer, true);
  assert.equal(r.domElement.textContent, NO_3D_MESSAGE);
  // what views call on a renderer: nothing happens, nothing throws
  r.setSize(300, 200); r.setPixelRatio(2); r.render({}, {}); r.setAnimationLoop(() => {}); r.dispose();
  r.shadowMap.enabled = true;
  assert.equal(r.getRenderTarget(), null);
  assert.equal(await r.ready, null);
  await assert.rejects(picture(r, {}, {}), /can't draw 3D/);
  assert.equal(await record(r), null);
});
