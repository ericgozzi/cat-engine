// 🎓 Graduate: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "graduate", emoji: "🎓", label: "Graduate", fun: true,
  build({ g, L, y }, kit) {
    const { INK, box, rod, ball, dome } = kit;
    dome(0.17, INK, -0.12);
    box(g, 0.34, 0.018, 0.34, INK, 0, 0.02, 0, { r: 0.004 });
    const gold = "#E8B931";
    ball(g, 0.014, gold, 0, 0.045, 0);
    rod(g, [0, 0.045, 0], [0.16, 0.042, 0.12], 0.005, gold);
    rod(g, [0.16, 0.042, 0.12], [0.17, -0.08, 0.13], 0.006, gold);
    ball(g, 0.018, gold, 0.17, -0.09, 0.13, 1, 1.6, 1);
  },
};
