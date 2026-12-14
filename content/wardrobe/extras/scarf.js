// 🧣 Scarf: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "scarf", emoji: "🧣", label: "Scarf", slot: "scarf",
  build({ c, L, eye }, kit) {
    const { THREE, PI, box, group, mat, shade, spring } = kit;
    const col = L.topColor === "#E8B04B" ? "#5DAA68" : "#E8B04B";
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.042, 10, 24), mat(col));
    ring.rotation.x = PI / 2; ring.position.y = 0.43;
    ring.castShadow = true;
    c.torso.add(ring);
    // its end hangs from the ring and swings (a spring)
    const end = spring(group(c.torso, 0.048, 0.32, 0.125), { stiffness: 0.35, drag: 0.3, weight: 0.5, tip: [0, -0.2, 0] });
    end.rotation.z = 0.12;
    box(end, 0.075, 0.2, 0.035, col, 0, -0.1, 0, { r: 0.015 });
    box(end, 0.078, 0.025, 0.04, shade(col, 0.8), 0, -0.08, 0, { r: 0.008, shadow: false });
  },
};
