// 🎈 Balloon: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "balloon", emoji: "🎈", label: "Balloon", fun: true,
  build({ c, L, eye }, kit) {
    const { cyl, rod, mat, ball, group, spring } = kit;
    // tied at the waist (on a paw it would point anywhere when they sit or type)
    const col = L.topColor === "#D2453A" ? "#3D6FC4" : "#E5322B";
    // on its string from the knot, it bobs behind them as they go (a spring that floats: weight < 0)
    const b = spring(group(c.torso, -0.19, -0.02, 0.02), { stiffness: 0.12, drag: 0.2, weight: -0.25, tip: [-0.16, 1.13, 0.04] });
    rod(b, [0, 0, 0], [-0.15, 1.0, 0.04], 0.003, "#F4F1E8");
    ball(b, 0.13, null, -0.16, 1.13, 0.04, 1, 1.15, 1, { m: mat(col, { roughness: 0.25 }) });
    cyl(b, 0.0, 0.02, 0.025, col, -0.155, 0.99, 0.04, { seg: 8 });
  },
};
