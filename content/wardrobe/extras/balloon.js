// 🎈 Balloon: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "balloon", emoji: "🎈", label: "Balloon", fun: true,
  build({ c, L, eye }, kit) {
    const { cyl, rod, mat, ball } = kit;
    // tied at the waist (on a paw it would point anywhere when they sit or type)
    const col = L.topColor === "#D2453A" ? "#3D6FC4" : "#E5322B";
    rod(c.torso, [-0.19, -0.02, 0.02], [-0.34, 0.98, 0.06], 0.003, "#F4F1E8");
    ball(c.torso, 0.13, null, -0.35, 1.11, 0.06, 1, 1.15, 1, { m: mat(col, { roughness: 0.25 }) });
    cyl(c.torso, 0.0, 0.02, 0.025, col, -0.345, 0.97, 0.06, { seg: 8 });
  },
};
