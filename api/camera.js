// The camera, the easy way: look at a room, a thing, someone; back to seeing it all; go round; zoom. For any
// camera and OrbitControls (open() gives the stage's; an app with its own: createWorld(json, { camera, controls })).
import * as THREE from "three";

const D2R = Math.PI / 180;
const out = (x) => 1 - Math.pow(1 - x, 3);   // (quick, then settling: it answers a tap)
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** → world.camera. Where the camera looks when it's made is "home". high: how high it looks at a place (m). */
export function makeCamera(world, camera, controls, { high = 0.6 } = {}) {
  const home = { target: controls.target.clone(), zoom: camera.zoom };
  const azimuth = () => { const o = camera.position.clone().sub(controls.target); return Math.atan2(o.x, o.z); };
  const homeAz = azimuth();

  function move(target, zoom, turn, over) {
    const fromT = controls.target.clone(), fromZ = camera.zoom, off = camera.position.clone().sub(controls.target);
    const toT = target ?? fromT, toZ = zoom ?? fromZ;
    return world.clock.change("world.camera", over, (k) => {
      controls.target.lerpVectors(fromT, toT, k);
      camera.zoom = fromZ + (toZ - fromZ) * k;
      camera.position.copy(controls.target).add(off.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn * k));
      camera.updateProjectionMatrix();
    }, out);
  }

  return {
    /** Look at a room, thing, spot, someone, or [x, z]: { zoom (1: as at home), from: degrees round from home's side
     *  (180: from the other side), raise: how far up the view it sits (0.2: a fifth higher, for a card over the
     *  bottom), high: how high to look (m), over: seconds } */
    focus(target, { zoom = 1.8, from, raise = 0, high: h = high, over = 0.9 } = {}) {
      const p = world.pointOf(target), to = new THREE.Vector3(p.x, h, p.z).add(world.root.position);
      if (raise && camera.isOrthographicCamera) {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        to.addScaledVector(up, -((camera.top - camera.bottom) / zoom) * raise);
      }
      return move(to, zoom, from == null ? 0 : wrap(homeAz + from * D2R - azimuth()), over);
    },
    /** Back to seeing it all */
    home({ over = 0.9 } = {}) { return move(home.target.clone(), home.zoom, 0, over); },
    /** Go round it, in degrees (+: to the left) */
    turn(degrees, { over = 0.8 } = {}) { return move(null, null, degrees * D2R, over); },
    zoom(z, { over = 0.6 } = {}) { return move(null, z, 0, over); },
    /** Let people turn and zoom it with the mouse / fingers (default: yes) */
    set controls(on) { controls.enabled = !!on; },
    get controls() { return controls.enabled; },
  };
}
