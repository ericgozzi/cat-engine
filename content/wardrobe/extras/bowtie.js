// 🎀 Bow tie: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "bowtie", emoji: "🎀", label: "Bow tie", slot: "tie",
  build({ c, L, eye }, kit) {
    const { PI, cyl, group, ball, shade } = kit;
    const col = L.topColor === "#D2453A" ? "#2F3A40" : "#D2453A";
    const g = group(c.torso, 0, 0.37, L.top === "hoodie" ? 0.125 : 0.115);
    for (const s of [-1, 1]) {
      const w = cyl(g, 0, 0.045, 0.07, col, s * 0.035, -0.035, 0, { seg: 8 });
      w.rotation.z = s * PI / 2; w.scale.z = 0.45;
    }
    ball(g, 0.017, shade(col, 0.8), 0, 0, 0.004);
  },
};
