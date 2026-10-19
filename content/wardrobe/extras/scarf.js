// 🧣 Scarf: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "scarf", emoji: "🧣", label: "Scarf",
  build({ c, L, eye }, kit) {
    const { THREE, PI, box, mat, shade } = kit;
    const col = L.topColor === "#E8B04B" ? "#5DAA68" : "#E8B04B";
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.042, 10, 24), mat(col));
    ring.rotation.x = PI / 2; ring.position.y = 0.43;
    ring.castShadow = true;
    c.torso.add(ring);
    const tail = box(c.torso, 0.075, 0.2, 0.035, col, 0.06, 0.22, 0.125, { r: 0.015 });
    tail.rotation.z = 0.12;
    box(c.torso, 0.078, 0.025, 0.04, shade(col, 0.8), 0.06, 0.24, 0.125, { r: 0.008, shadow: false }).rotation.z = 0.12;
  },
};
