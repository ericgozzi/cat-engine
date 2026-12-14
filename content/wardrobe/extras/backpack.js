// 🎒 Backpack: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "backpack", emoji: "🎒", label: "Backpack", slot: "back",
  build({ c, L, eye }, kit) {
    const { box, strap, shade } = kit;
    const col = L.topColor === "#E8B04B" ? "#5DAA68" : "#E8B04B";
    box(c.torso, 0.28, 0.3, 0.12, col, 0, 0.0, -0.17, { r: 0.04 });
    box(c.torso, 0.2, 0.11, 0.035, shade(col, 0.85), 0, 0.02, -0.24, { r: 0.015 });
    for (const s of [-1, 1]) strap(c.torso, s * 0.1, 0.06, 0.25, shade(col, 0.7), 0.014);
  },
};
