// 🐤 Duck: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "duck", emoji: "🐤", label: "Duck", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { INK, ball } = kit;
    // a rubber duck sitting on your head
    const yellow = "#FFD84A";
    g.scale.setScalar(1.3);
    ball(g, 0.075, yellow, 0, 0.03, -0.01, 1.15, 0.8, 1.25);
    ball(g, 0.05, yellow, 0, 0.11, 0.045);
    ball(g, 0.022, "#F08A3A", 0, 0.1, 0.1, 1.3, 0.55, 1.3);
    for (const s of [-1, 1]) ball(g, 0.008, INK, s * 0.025, 0.125, 0.085, 1, 1, 1, { shadow: false });
    ball(g, 0.03, yellow, 0, 0.06, -0.09);
  },
};
