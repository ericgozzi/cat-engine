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
import "../content/index.js";
import { createStage } from "../core/stage.js";
import { createWorld } from "./world.js";

export { createWorld };
export { Interrupted } from "./clock.js";

/**
 * open(el, scene, { latitude, time }) → the world, on the page.
 * el: an element or a selector ("#stage"); scene: a scene file's JSON, or its URL ("scenes/house.json").
 * time: "21:30" / a Date / "now" (default: the scene's own light).
 */
export async function open(el, scene, { latitude = 47.4, time } = {}) {
  const box = typeof el === "string" ? document.querySelector(el) : el;
  if (!box) throw new Error(`open: there's no element "${el}" on the page`);
  const json = typeof scene === "string" ? await load(scene) : scene;

  const size = json.view?.size || [6, 6];
  const stage = createStage(box, { fit: [Math.max(...size) * 1.02, (size[0] + size[1]) * 0.68], target: [0, 0.6, 0], azRange: Infinity });
  const world = createWorld(json, { latitude, sun: stage.sun, sky: stage.hemi });
  const { camera, controls } = stage, loaded = world.three.loaded;
  stage.scene.add(world.root);
  world.root.userData.tap = (hit) => world.tap(hit);

  const look = new THREE.Vector3();
  stage.onFrame((t, dt) => {
    world.tick(dt);
    loaded.faceCamera(camera.getWorldDirection(look), dt);   // (an interior's walls fold down when they face us)
  });

  // the camera: where it looks, how close, from which side
  const home = { target: controls.target.clone(), zoom: camera.zoom };
  function move(target, zoom, degrees, over) {
    const fromT = controls.target.clone(), fromZ = camera.zoom, off = camera.position.clone().sub(controls.target);
    const toT = target ?? fromT, toZ = zoom ?? fromZ, a = ((degrees || 0) * Math.PI) / 180;
    return world.clock.change("world.camera", over, (k) => {
      controls.target.lerpVectors(fromT, toT, k);
      camera.zoom = fromZ + (toZ - fromZ) * k;
      camera.position.copy(controls.target).add(off.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, a * k));
      camera.updateProjectionMatrix();
    });
  }
  world.camera = {
    /** Look at a room, thing, spot, someone, or [x, z]: { zoom (1: all of it), over: seconds } */
    focus(target, { zoom = 1.8, over = 0.9 } = {}) {
      const p = world.pointOf(target);
      return move(new THREE.Vector3(p.x, 0.6, p.z).add(world.root.position), zoom, 0, over);
    },
    /** Back to seeing it all */
    home({ over = 0.9 } = {}) { return move(home.target.clone(), home.zoom, 0, over); },
    /** Go round it, in degrees (+: to the left) */
    turn(degrees, { over = 0.8 } = {}) { return move(null, null, degrees, over); },
    zoom(z, { over = 0.6 } = {}) { return move(null, z, 0, over); },
    /** Let people turn and zoom it with the mouse / fingers (default: yes) */
    set controls(on) { controls.enabled = !!on; },
    get controls() { return controls.enabled; },
  };

  Object.assign(world.three, { stage, camera, controls, renderer: stage.renderer });
  const dispose = world.dispose;
  world.dispose = () => { dispose(); stage.dispose(); };
  /** Stop and go on (nothing moves while paused) */
  world.pause = (on = true) => stage.setPaused(on);

  if (time) world.time(time, { over: 0 });
  return world;
}

async function load(url) {
  const res = await fetch(new URL(url, document.baseURI));
  if (!res.ok) throw new Error(`open: couldn't load ${url} (${res.status})`);
  return res.json();
}
