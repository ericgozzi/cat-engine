// The engine, the easy way: open a scene on the page and tell it what to do.
//
//   import { open } from "./engine/api/index.js";
//   const world = await open("#stage", "scenes/house.json");
//   const cat = world.character("cat");
//   await cat.walkTo("sofa0");
//   cat.do("read");
//   world.lamp("floorLamp").set({ color: "#FF6FAE", power: 3 });
//   world.time("21:30");
//
// Guide: engine/api/README.md. Everything here is built on the engine's own modules (engine/index.js); world.three
// has what they built, for what this doesn't do.
import * as THREE from "three";
import { readyFor } from "../core/plugins.js";
import "../content/index.js";
import { ISLANDS } from "../content/islands/index.js";
import { createStage } from "../core/stage.js";
import { atMost } from "../core/renderer.js";
import { createWorld } from "./world.js";
import { notFound } from "./names.js";

export { createWorld };
export { applyWorld, validateWorld, worldFiles, isWorld } from "../scene/worldfile.js";
import { playStory as playWorldStory } from "../scene/worldfile.js";
export { Interrupted } from "./clock.js";
export { runScript, scriptToJs, seededRandom, SCRIPT_NODES } from "../scene/script.js";

/**
 * open(el, scene, { latitude, time, around, lighting }) → the world, on the page.
 * el: an element or a selector ("#stage"); scene: a scene file's JSON, its URL ("scenes/house.json"), or the name of
 * one of the starter pack's ("park").
 * time: "21:30" / a Date / "now" (default: the scene's own light).
 * around: how far people may turn it, in degrees to each side (default: all the way round; a diorama made to be seen
 * from the front: 40). lighting: a sun and sky of your own (see createWorld). The view is the scene's (the editor's
 * view: fit, target), else all of it. characters: true: someone can be brought in (world.character) though the scene
 * has nobody of its own (a scene with people, its cast's routes or tracks: always).
 */
export async function open(el, scene, { latitude, time, around = Infinity, lighting, characters = false } = {}) {
  const box = typeof el === "string" ? document.querySelector(el) : el;
  if (!box) throw new Error(`open: there's no element "${el}" on the page`);
  const json = typeof scene !== "string" ? scene : /[./]/.test(scene) ? await load(scene) : starter(scene);
  await readyFor(json, { people: characters });   // (the plugins it needs: the Characters plugin when it has people)

  const view = json.view || {}, size = view.size || [6, 6], [cx, cz] = view.center || [0, 0];
  const stage = createStage(box, {
    fit: view.fit || [Math.max(...size) * 1.02, (size[0] + size[1]) * 0.68],
    target: view.target ? [view.target[0] - cx, view.target[1], view.target[2] - cz] : [0, 0.6, 0],   // (the scene's middle is the stage's)
    azRange: (around * Math.PI) / 180,
    quality: atMost("auto", json.look?.quality),   // (the scene's look: the most it's drawn at)
  });
  await stage.renderer.ready;   // (WebGPU: its device, a moment; engine/core/renderer.js)
  const { camera, controls } = stage;
  const world = createWorld(json, { latitude, sun: stage.sun, sky: stage.hemi, camera, controls, lighting, renderer: stage.renderer });
  const loaded = world.three.loaded;
  stage.scene.add(world.root);
  world.root.userData.tap = (hit) => world.tap(hit);
  const looks = stage.setLook(json, world.root);   // (its sky, HDRI, fog: scene/look.js; dark as world.time makes it)

  const look = new THREE.Vector3();
  stage.setKeyTime(() => world.timeline.sceneTime);   // (the look's keys: where world.timeline is)
  stage.setView(() => world.camera.view);   // (the flat view, or a shot's camera)
  stage.setFilters(() => world.camera.filters, (name) => thingAt(world, name));   // (a scene camera's filters, in a shot from it)
  stage.onFrame((t, dt) => {
    world.tick(dt);
    stage.setNight(world.night);
    loaded.faceCamera(world.camera.view.getWorldDirection(look), dt, controls.target);   // (an interior's walls in the way lower to their cut)
  });

  Object.assign(world.three, { stage, camera, controls, renderer: stage.renderer });
  const dispose = world.dispose;
  world.dispose = () => { dispose(); stage.dispose(); };
  /** Stop and go on (nothing moves while paused) */
  world.pause = (on = true) => stage.setPaused(on);

  if (time) world.time(time, { over: 0 });
  await looks;
  return world;
}

/**
 * Play a world file's story in a world (its ▶ boxes play the scripts, one after the other) → { done, stop }.
 * scripts: (file) → the script (default: fetched from the page's site; a .js is imported, its default export).
 *   const { done } = playStory(world, worldFile);   await done   // → how it ended
 */
export function playStory(world, def, { scripts = loadScript, onStep, onInner, random } = {}) {
  return playWorldStory(world, def, { scripts, onStep, onInner, random });
}
/** A script file, by its path: a graph (.json) as JSON, a .js as its default export (a function). */
export async function loadScript(file) {
  const url = new URL(file, document.baseURI);
  if (file.endsWith(".js")) return (await import(/* @vite-ignore */ url.href)).default;
  return load(url.href);
}

// a scene of the starter pack, by its name: open("#stage", "park")
function starter(name) {
  if (!ISLANDS[name]) throw notFound("starter scene", name, Object.keys(ISLANDS));
  return ISLANDS[name];
}

async function load(url) {
  const res = await fetch(new URL(url, document.baseURI));
  if (!res.ok) throw new Error(`open: couldn't load ${url} (${res.status})`);
  return res.json();
}

// where a thing or someone is (the world's numbers), for a filter that follows one; null: there's none of that name
function thingAt(world, name) {
  const who = world.characters?.find((p) => p.name === name)?.three?.root;
  if (who) return who.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.4, 0));
  try { return world.thing(name).three.getWorldPosition(new THREE.Vector3()); } catch { return null; }
}
