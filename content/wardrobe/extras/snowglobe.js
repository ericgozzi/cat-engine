// 🔮 Snow globe: an extra. A little glass globe with a tree and snow, on a wooden base. How to edit: engine/content/wardrobe/README.md
export default {
  id: "snowglobe", emoji: "🔮", label: "Snow globe", fun: true, set: "xmas", slot: "hand",
  build({ c, L, eye }, kit) {
    const { cyl, ball, group, mat } = kit;
    const g = group(c.arms[0].hand, 0, -0.02, 0.085);
    g.scale.setScalar(1.25);
    cyl(g, 0.045, 0.052, 0.035, "#7A4A2E", 0, -0.08, 0, { seg: 16 });
    ball(g, 0.042, "#FBF8F2", 0, -0.045, 0, 1, 0.3, 1, { shadow: false });    // the snow on the ground
    cyl(g, 0, 0.026, 0.055, "#2F8F4E", 0, -0.045, 0, { seg: 8, shadow: false });
    for (const [x, y, z] of [[0.025, 0.0, 0.01], [-0.02, 0.02, -0.01], [0.01, 0.035, 0.02], [-0.025, -0.01, 0.02], [0.02, 0.025, -0.02]]) ball(g, 0.005, "#FFFFFF", x, y, z, 1, 1, 1, { shadow: false });
    ball(g, 0.058, null, 0, -0.01, 0, 1, 1, 1, { m: mat("#E9F4F8", { transparent: true, opacity: 0.28, roughness: 0.05 }), shadow: false });
  },
};
