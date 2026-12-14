// 🧐 Monocle: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "monocle", emoji: "🧐", label: "Monocle", slot: "eyes",
  build({ c, L, eye }, kit) {
    const { THREE, PI, cyl, rod, mat, gold } = kit;
    const [ex, ey, ez] = eye;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 6, 20), gold);
    ring.position.set(ex, ey, ez + 0.018);
    c.head.add(ring);
    const lens = cyl(c.head, 0.04, 0.04, 0.004, null, ex, ey, ez + 0.016, { seg: 18, m: mat("#DDEEFF", { roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 }), shadow: false });
    lens.rotation.x = PI / 2; lens.position.y = ey;
    rod(c.head, [ex + 0.03, ey - 0.032, ez + 0.012], [ex + 0.06, ey - 0.2, ez - 0.04], 0.003, null, { m: gold });
  },
};
