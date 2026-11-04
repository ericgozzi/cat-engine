// 🛡️ Knight's helmet: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "helmet", emoji: "🛡️", label: "Knight's helmet", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { cyl, ball, mat, dome } = kit;
    const metal = mat("#A7AEB6", { roughness: 0.3, metalness: 0.65 }), trim = mat("#7E8790", { roughness: 0.35, metalness: 0.6 });
    dome(0.186, null, -0.13, metal);
    cyl(g, 0.178, 0.182, 0.045, null, 0, -0.13, 0, { seg: 28, m: trim });       // the rim
    cyl(g, 0.014, 0.014, 0.13, null, 0, -0.19, 0.178, { seg: 8, m: trim });     // the nose guard
    // the plume, front to back
    for (const [py, pz, r] of [[0.075, 0.02, 0.03], [0.095, -0.04, 0.036], [0.085, -0.1, 0.034], [0.05, -0.15, 0.028], [0.0, -0.18, 0.02]]) ball(g, r, "#C9534A", 0, py, pz);
  },
};
