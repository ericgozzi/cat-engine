// A floating island with characters on it, doing what the island says: lengths in the pool, treadmill → weights →
// bag at the gym, up the trail to the summit and back… Each island is plain data (a ground, its things, its locals,
// the cast's steps: made in the island workshop, guide: engine/README.md) or code (build, routine). This shows one at
// a time, runs the routines and the locals, day and night (lamps, windows and screens light up after dark), and the
// things they carry. Islands are built at character scale (≈ 4 units across).
import * as THREE from "three";
import { group } from "../core/kit.js";
import { buildCharacter, disposeCharacter } from "../characters/character.js";
import { makeWalker, startWalker, stepWalker, addProps } from "../characters/walker.js";
import { normalizeLook, lookKey } from "../looks.js";
import { KIT, tickLocals, buildGround, buildScene, buildLayout, routineOf } from "./kit.js";
import { createStage } from "../core/stage.js";
import { sunAt } from "../core/sun.js";

const PI = Math.PI;

// one number per name, 0 … 1 (someone's place in a shared routine, when seeds doesn't say)
const seedOf = (kind) => { let h = 7; for (const ch of String(kind)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

/**
 * createIslandView(el, { islands: { id: island }, latitude, onTap, seeds: { kind: 0 … 1 } }) →
 * { show(islandId, kinds, looks) (null = none; kinds: who's there, ["cat"] / ["bunny", "cat"]…; looks: { kind: look }),
 *   setTime(date|null), setPaused, reset, stage, island(), dispose }
 */
export function createIslandView(container, { islands = {}, latitude = 47.4, onTap, seeds = {} } = {}) {
  const stage = createStage(container, { fit: [5.8, 6.2], target: [0, 0.45, 0] });
  const root = group(stage.scene, 0, 0, 0);
  root.userData.tap = () => onTap?.();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.8, 40), new THREE.ShadowMaterial({ opacity: 0.1 }));
  shadow.rotation.x = -PI / 2; shadow.position.y = -1.9; shadow.receiveShadow = true;
  root.add(shadow);

  const built = {}; // island id → { outer, g, def, ticks, lights, glows, who }
  function island(id) {
    if (built[id]) return built[id];
    const def = islands[id];
    const outer = group(root, 0, 0, 0);
    const g = group(outer, 0, 0, 0);
    const isl = { id, def, outer, g, ticks: [], lights: [], glows: [], who: {} };
    const ctx = {
      tick: (fn) => isl.ticks.push(fn),
      light(x, y, z, color, intensity, distance) {
        const l = new THREE.PointLight(color, 0, distance, 1.4);
        l.position.set(x, y, z);
        l.userData = { max: intensity, flicker: 1 };
        g.add(l);
        isl.lights.push(l);
        return l;
      },
      glow: (m, day, night) => isl.glows.push({ m, day, night }),
    };
    // an island: its ground (if it has one), its own code (if any), its own things (parts, locals), then what the
    // builder placed (layout)
    if (def.ground) buildGround(g, def.ground);
    def.build?.({ g, ctx }, KIT);
    buildScene(g, ctx, def);
    buildLayout(g, ctx, def.layout);
    outer.visible = false;
    return (built[id] = isl);
  }

  // whoever has been on an island (made the first time they're there)
  const people = {};
  function person(kind) {
    if (people[kind]) return people[kind];
    const c = buildCharacter(root, kind);
    c.root.visible = false;
    return (people[kind] = Object.assign(makeWalker(c, { seed: seeds[kind] ?? seedOf(kind), extra: addProps(c) }), { n: -1 }));
  }

  let current = null, key = "";
  let el = 1, night = 0, override = null; // override: a time picked in the preview panel
  const env = () => { el = sunAt(override || new Date(), latitude).el; };
  env();
  const envTimer = setInterval(env, 60e3);

  stage.onFrame((t, dt) => {
    const day = THREE.MathUtils.smoothstep(el, -0.15, 0.2), dark = el < 0.03;
    night += ((dark ? 1 : 0) - night) * Math.min(1, dt * 2);
    stage.sun.intensity = 0.25 + 2.1 * day;
    stage.sun.color.set(day > 0.4 ? "#FFF1DC" : "#A9BCFF");
    stage.hemi.intensity = 0.45 + 1.05 * day;
    stage.hemi.color.set(day > 0.4 ? "#FFFFFF" : "#7F8CC4");
    if (!current) return;
    current.outer.position.y = Math.sin(t * 0.8) * 0.05;
    for (const l of current.lights) l.intensity = night * l.userData.max * l.userData.flicker;
    for (const gl of current.glows) gl.m.emissiveIntensity = gl.day + (gl.night - gl.day) * night;
    current.who.swing = false;
    const def = current.def;
    for (const p of Object.values(people)) {
      p.c.root.visible = p.n >= 0;
      if (p.n < 0) continue;
      // follow the routine (engine/characters/walker.js); what they carry: the step's things, else the island's
      const st = stepWalker(p, t, dt, { props: def.props });
      if (st.act === "swing") current.who.swing = true;
    }
    tickLocals(current.g, t, dt);
    for (const fn of current.ticks) fn(t, night > 0.5, current.who);
  });

  const api = {
    /** an island by its id (null = none), with who's there: kinds = ["cat"] / ["bunny", "cat"]… */
    show(id, kinds = [], lookOf = {}) {
      const o = id ? { kinds, looks: lookOf } : null;
      const looks = o ? o.kinds.map((kind) => lookKey(normalizeLook(o.looks?.[kind], kind))) : [];
      const k = o ? `${id}|${o.kinds.join(",")}|${looks.join(",")}` : "";
      if (k === key) return;
      key = k;
      if (current) current.outer.visible = false;
      current = id ? island(id) : null;
      if (current) current.outer.visible = true;
      const solo = !o || o.kinds.length < 2;
      for (const kind of o?.kinds || []) person(kind);
      for (const [kind, p] of Object.entries(people)) {
        p.n = o ? o.kinds.indexOf(kind) : -1;
        if (p.n < 0) continue;
        const look = normalizeLook(o.looks?.[kind], kind);
        if (lookKey(look) !== p.c.key) { // restyled: a new character (with its own outing things)
          disposeCharacter(p.c);
          p.c = buildCharacter(root, kind, look);
          p.extra = addProps(p.c);
        }
        current.g.add(p.c.root);
        // their steps: the island's steps (data), else its routine() code, else standing in the middle
        const steps = routineOf(current.def, { n: p.n, solo });
        // the second one is somewhere else in the same routine (with their own steps2, from its start)
        startWalker(p, steps, p.n && !current.def.steps2 && steps.length > 2 ? Math.floor(steps.length / 2) : 0);
      }
    },
    /** Preview another time of day (Date), or null for now. */
    setTime(d) { override = d; env(); },
    setPaused: stage.setPaused,
    reset: stage.reset,
    stage,
    /** the island on screen (for the workshop): { id, g (its group), def (its file's object) }, or null */
    island: () => current && { id: current.id, g: current.g, def: current.def },
    /** stop and free everything (the workshop rebuilds after each save) */
    dispose() { clearInterval(envTimer); stage.dispose(); },
  };
  return api;
}
