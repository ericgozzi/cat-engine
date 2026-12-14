// 💂 Nutcracker hat: a hat. A tall soldier's hat with gold bands, a gold badge and a plume. How to edit: engine/content/wardrobe/README.md
export default {
  id: "nutcrackerhat", emoji: "💂", label: "Nutcracker hat", tall: true, fun: true, set: "xmas",
  colors: ["#2F3A40", "#D2453A", "#2F4B7A", "#1F6B4A", "#F4F1E8", "#7E4FA6"],
  build({ g, L, y, color }, kit) {
    const { cyl, ball, box, gold, INK } = kit;
    cyl(g, 0.118, 0.1, 0.24, color, 0, -0.075, 0, { seg: 22 });
    for (const [yy, r] of [[-0.075, 0.102], [0.14, 0.119]]) cyl(g, r + 0.004, r + 0.004, 0.025, null, 0, yy, 0, { seg: 22, m: gold });
    box(g, 0.16, 0.012, 0.06, INK, 0, -0.07, 0.1, { r: 0.005 }).rotation.x = 0.2;   // the peak
    ball(g, 0.04, null, 0, 0.05, 0.11, 1, 1.15, 0.3, { m: gold });            // the badge
    ball(g, 0.042, color === "#D2453A" ? "#F4F1E8" : "#D2453A", 0, 0.215, 0, 0.75, 1.5, 0.75);   // the plume
  },
};
