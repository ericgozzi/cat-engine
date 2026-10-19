// 🌼 Flowers: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "flowers", emoji: "🌼", label: "Flowers",
  build({ g, L, y }, kit) {
    const { THREE, PI, mat, ball } = kit;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 28), mat("#5DAA68"));
    ring.rotation.x = PI / 2; ring.position.y = -0.03;
    g.add(ring);
    const cols = ["#F08DB0", "#FFE07A", "#FFFFFF", "#B79CFF"];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * PI * 2;
      ball(g, 0.032, cols[k % 4], Math.sin(a) * 0.14, -0.02, Math.cos(a) * 0.14, 1, 0.6, 1);
      ball(g, 0.012, "#E8A33A", Math.sin(a) * 0.14, 0.0, Math.cos(a) * 0.14, 1, 1, 1, { shadow: false });
    }
  },
};
