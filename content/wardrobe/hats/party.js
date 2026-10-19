// 🥳 Party hat: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "party", emoji: "🥳", label: "Party hat", tall: true,
  build({ g, L, y }, kit) {
    const { cyl, ball } = kit;
    g.rotation.z = 0.18;
    cyl(g, 0.004, 0.075, 0.22, "#F08DB0", 0, -0.02, 0, { seg: 16 });
    cyl(g, 0.045, 0.06, 0.04, "#FFE07A", 0, 0.05, 0, { seg: 16 });   // a stripe
    ball(g, 0.03, "#FFE07A", 0, 0.2, 0);
  },
};
