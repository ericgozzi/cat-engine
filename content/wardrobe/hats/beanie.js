// 🧶 Beanie: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "beanie", emoji: "🧶", label: "Beanie",
  build({ g, L, y }, kit) {
    const { THREE, PI, mat, ball, shade, dome } = kit;
    const c = L.topColor === "#F4F1E8" ? "#D2453A" : L.topColor;
    dome(0.178, c, -0.13);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 8, 28), mat(shade(c, 0.85)));
    rim.rotation.x = PI / 2; rim.position.y = -0.11; rim.scale.y = 0.95;
    g.add(rim);
    ball(g, 0.04, "#F4F1E8", 0, 0.055, 0);
  },
};
