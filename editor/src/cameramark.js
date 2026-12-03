// What a camera looks like in the editor, in :clapperboard: Scenes and in :earth: World: a little film camera with a lens, the shape of what
// it sees in front of it (narrowing to the lens in perspective; a straight box in iso, where nothing gets smaller with
// distance), and a bright arrow out of the lens: where it's pointing. It's built facing +z, so group.lookAt(a point)
// aims it. Drawn on top of everything, so a camera is never lost behind a wall.
import * as THREE from "three";

const onTop = (color) => ({ color, depthTest: false, transparent: true });
const solid = (group, geometry, color, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial(onTop(color)));
  m.position.set(x, y, z);
  m.renderOrder = 13;
  group.add(m);
  return m;
};

/**
 * @param {object} o
 * @param {number} [o.fov]  The lens, in degrees (how wide the shape in front of it is).
 * @param {"perspective"|"iso"} [o.projection]
 * @param {string} [o.color]  The body and what it sees.
 * @param {string} [o.arrow]  The arrow.
 * @param {number} [o.size]  Bigger or smaller (1: as a small real camera, for a scene seen up close).
 * @returns {THREE.Group} The camera, facing +z. Its solid parts can be picked: set userData.pick on group.userData.solids.
 */
export function cameraShape({ fov = 35, projection = "perspective", color = "#24459A", arrow = "#F0A81E", size = 1 } = {}) {
  const g = new THREE.Group(), iso = projection === "iso", solids = [];
  const add = (...a) => { const m = solid(g, ...a); solids.push(m); return m; };

  // the body, its two film reels on top, and the lens, narrower towards the front
  add(new THREE.BoxGeometry(0.2, 0.26, 0.42), color);
  for (const z of [-0.12, 0.12]) {
    const reel = add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 18), color, 0, 0.2, z);
    reel.rotation.z = Math.PI / 2;
  }
  const lens = add(new THREE.CylinderGeometry(0.05, 0.09, 0.14, 18), arrow, 0, 0, 0.27);
  lens.rotation.x = -Math.PI / 2;

  // the arrow: where it's pointing
  const shaft = add(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 8), arrow, 0, 0, 0.72);
  shaft.rotation.x = Math.PI / 2;
  const head = add(new THREE.ConeGeometry(0.075, 0.2, 14), arrow, 0, 0, 1.18);
  head.rotation.x = Math.PI / 2;

  // what it sees: from the lens to a 16:9 frame in front of it. A little roof on the frame says which way is up.
  const far = 1.05, h = iso ? 0.24 : Math.max(0.1, far * Math.tan(THREE.MathUtils.degToRad(fov / 2))), w = (h * 16) / 9;
  const nearH = iso ? h : 0.05, nearW = iso ? w : 0.09, nearZ = 0.34;
  const front = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector3(x, y, far));
  const back = [[-nearW, -nearH], [nearW, -nearH], [nearW, nearH], [-nearW, nearH]].map(([x, y]) => new THREE.Vector3(x, y, nearZ));
  const roof = [new THREE.Vector3(-w * 0.45, h * 1.08, far), new THREE.Vector3(0, h * 1.5, far), new THREE.Vector3(0, h * 1.5, far), new THREE.Vector3(w * 0.45, h * 1.08, far)];
  const points = [...back.flatMap((p, k) => [p, front[k]]), ...front.flatMap((p, k) => [p, front[(k + 1) % 4]]), ...(iso ? back.flatMap((p, k) => [p, back[(k + 1) % 4]]) : []), ...roof];
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial(onTop(color)));
  lines.renderOrder = 12;
  g.add(lines);

  g.scale.setScalar(size);
  g.userData.solids = solids;
  return g;
}
