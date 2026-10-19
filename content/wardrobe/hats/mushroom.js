// 🍄 Mushroom: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "mushroom", emoji: "🍄", label: "Mushroom", fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, mat, ball } = kit;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 12, 0, PI * 2, 0, PI / 2), mat("#D2453A"));
    cap.position.y = -0.07; cap.scale.y = 0.6; cap.castShadow = true;
    g.add(cap);
    for (const [a, e] of [[0, 0.5], [1.3, 0.35], [2.5, 0.6], [3.7, 0.4], [5, 0.55], [0.7, 1.1], [3, 1.15], [4.4, 0.95]]) {
      ball(g, 0.024, "#FBF8F2", 0.212 * Math.cos(e) * Math.sin(a), -0.07 + 0.212 * 0.6 * Math.sin(e), 0.212 * Math.cos(e) * Math.cos(a), 1, 0.7, 1, { shadow: false });
    }
  },
};
