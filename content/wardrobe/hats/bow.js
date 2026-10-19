// 🎀 Bow: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "bow", emoji: "🎀", label: "Bow",
  build({ g, L, y }, kit) {
    const { PI, cyl, ball } = kit;
    g.position.set(0.11, y - 0.04, 0.04);
    g.rotation.z = 0.5;
    for (const s of [-1, 1]) {
      const w = cyl(g, 0.0, 0.05, 0.08, "#E0475E", s * 0.04, -0.04, 0, { seg: 8 });
      w.rotation.z = s * PI / 2; w.scale.z = 0.5;
    }
    ball(g, 0.022, "#C93A50", 0, 0, 0);
  },
};
