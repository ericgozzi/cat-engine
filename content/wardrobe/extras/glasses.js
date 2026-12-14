// 👓 Glasses: an extra. How to edit: engine/content/wardrobe/README.md
// The frames are shared with the sunglasses (extras/sunnies.js): dark = with dark lenses, and the eyes hidden.
export function frames({ c, eye }, kit, dark) {
  const { THREE, INK, PI, cyl, rod, mat } = kit;
  const [ex, ey, ez] = eye;
  const frame = mat(INK, { roughness: 0.4 });
  const z = ez + 0.016;
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 6, 20), frame);
    ring.position.set(s * ex, ey, z);
    c.head.add(ring);
    if (dark) {
      const lens = cyl(c.head, 0.04, 0.04, 0.006, null, s * ex, ey, z, { seg: 18, m: mat("#1E2A33", { roughness: 0.15, metalness: 0.3 }), shadow: false });
      lens.rotation.x = PI / 2; lens.position.y = ey;
    }
    rod(c.head, [s * (ex + 0.042), ey, z], [s * 0.16, ey + 0.01, z - 0.12], 0.005, null, { m: frame });
  }
  rod(c.head, [-(ex - 0.042), ey, z], [ex - 0.042, ey, z], 0.005, null, { m: frame });
  c.eyes.forEach((e) => { e.visible = !dark; });
}

export default {
  id: "glasses", emoji: "👓", label: "Glasses", slot: "eyes",
  build(at, kit) {
    frames(at, kit, false);
  },
};
