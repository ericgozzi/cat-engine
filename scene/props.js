// Props: things an app shows now and then (a Christmas tree in December, the plates at breakfast, a reminder): an asset
// of the library put at a place, popping in and out with a little spring. The asset's motions run while it's there
// (a fan's blades, the flames of a cake), its glowing parts glow by day or at night, as its `bright` says.
import * as THREE from "three";
import { group } from "../core/kit.js";
import { LIBRARY_BY_ID } from "../registry.js";
import { buildAsset, paramsOf } from "./kit.js";

/**
 * createProps(parent) → { add(what, at, options) → prop, tick(t, dt, { dark }), list }
 * what: an asset's id, an asset, or build(g) (made in code: a string of lights along points).
 * at: { x, y, z, turn } (a place of a scene: they have those).
 * options: { p: the asset's settings, scale (when it's all there), lift (metres it drops in from), stiff (the
 *   spring: higher is snappier), phase (seconds: its motions run that much ahead, so copies don't move as one),
 *   offset: [x, y, z] from the place, in its numbers (turned and grown with it: a place setting on a table),
 *   anim: which of its animations it plays ("still": none; nothing: its default) }
 * prop: { obj, show(on), shown, recolor(name, color) (the parts called name: a mug in someone's colour),
 *   play(name) (another of its animations: a door that opens) }
 */
export function createProps(parent) {
  const list = [];
  function add(what, at, { p = {}, scale = 1, lift = 0.4, stiff = 220, phase = 0, offset = null, anim } = {}) {
    const P = { x: 0, y: 0, z: 0, turn: 0, ...at };
    const g = group(parent, P.x, P.y, P.z);
    g.rotation.y = P.turn || 0;
    const into = offset ? group(g, ...offset) : g;
    const ticks = [], glows = [];
    if (typeof what === "function") what(into);
    else {
      const asset = typeof what === "string" ? LIBRARY_BY_ID[what] : what;
      if (!asset) console.warn(`props: no such asset: ${what}`);
      else buildAsset(into, {
        tick: (fn) => ticks.push(fn),
        glow: (m, day, night) => glows.push({ m, day, night }),
        light: (x, y, z, color, power, reach, part) => {
          const l = new THREE.PointLight(color, power, reach, part?.decay ?? 2);
          l.position.set(x, y, z);
          into.add(l);
          return l;
        },
        on: () => {},
      }, asset, paramsOf(asset, { p }), { anim });
    }
    g.visible = false;
    g.scale.setScalar(0.0001);
    const prop = {
      obj: g, s: 0, v: 0, target: 0, baseY: g.position.y, scale, lift, stiff, phase, ticks, glows,
      get shown() { return this.target === 1; },
      show(on) { this.target = on ? 1 : 0; },
      recolor(name, color) { g.traverse((o) => { if (o.name === name && o.material) o.material.color.set(color); }); },
      play(name) { into.userData.animator?.play(name); },
    };
    list.push(prop);
    return prop;
  }
  return {
    add, list,
    /** Every frame: the springs, and what moves on the ones that are there. */
    tick(t, dt, { dark = false } = {}) {
      for (const sp of list) {
        sp.v += (sp.target - sp.s) * sp.stiff * dt;
        sp.v *= Math.exp(-14 * dt);
        sp.s += sp.v * dt;
        if (sp.target === 0 && sp.s < 0.02) { sp.s = 0; sp.v = 0; }
        sp.obj.visible = sp.s > 0.005;
        sp.obj.scale.setScalar(Math.max(0.0001, sp.s * sp.scale));
        sp.obj.position.y = sp.baseY + (1 - Math.min(1, sp.s)) * sp.lift * sp.target;
        if (!sp.obj.visible) continue;
        for (const gl of sp.glows) gl.m.emissiveIntensity = dark ? gl.night : gl.day;
        for (const fn of sp.ticks) fn(t + sp.phase, dark);
      }
    },
  };
}
