// 🎨 Beret: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "beret", emoji: "🎨", label: "Beret",
  build({ g, L, y }, kit) {
    const { ball } = kit;
    const c = L.topColor === "#2F3A40" ? "#B23A30" : "#2F3A40";
    g.rotation.z = -0.22;
    ball(g, 0.165, c, 0.015, -0.025, 0, 1, 0.3, 1);
    ball(g, 0.016, c, 0.015, 0.03, 0);
  },
};
