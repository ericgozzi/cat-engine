// 🎩 Top hat: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "tophat", emoji: "🎩", label: "Top hat", tall: true,
  build({ g, L, y }, kit) {
    const { INK, cyl } = kit;
    g.rotation.z = 0.1;
    cyl(g, 0.15, 0.15, 0.014, INK, 0, -0.03, 0, { seg: 24 });
    cyl(g, 0.088, 0.09, 0.19, INK, 0, -0.03, 0, { seg: 20 });
    cyl(g, 0.092, 0.092, 0.035, "#D2453A", 0, -0.016, 0, { seg: 20 });
  },
};
