// 🧙 Wizard: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "wizard", emoji: "🧙", label: "Wizard", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { cyl, group, ball } = kit;
    const c = "#4B3F9E", star = "#FFE07A";
    g.rotation.set(-0.06, 0, 0.12);
    cyl(g, 0.24, 0.24, 0.012, c, 0, -0.07, 0, { seg: 32 });
    cyl(g, 0.03, 0.15, 0.34, c, 0, -0.06, 0, { seg: 24 });
    const tip = group(g, 0, 0.275, 0);
    tip.rotation.z = -0.7;
    cyl(tip, 0.003, 0.03, 0.12, c, 0, 0, 0, { seg: 16 });
    ball(tip, 0.02, star, 0, 0.125, 0);
    for (const [h, a] of [[0.05, 0.3], [0.13, -0.5], [0.2, 0.9], [0.09, 2.6], [0.17, -2.2]]) {
      const r = 0.15 - (h / 0.34) * 0.12 + 0.004;
      ball(g, 0.014, star, Math.sin(a) * r, -0.06 + h, Math.cos(a) * r, 1, 1, 1, { shadow: false });
    }
  },
};
