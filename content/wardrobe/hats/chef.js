// 👨‍🍳 Chef: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "chef", emoji: "👨‍🍳", label: "Chef", tall: true,
  build({ g, L, y }, kit) {
    const { PI, cyl, ball } = kit;
    const w = "#FBF8F2";
    cyl(g, 0.15, 0.14, 0.11, w, 0, -0.11, 0, { seg: 24 });
    ball(g, 0.16, w, 0, 0.11, 0, 1, 0.8, 1);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; ball(g, 0.08, w, Math.sin(a) * 0.11, 0.07, Math.cos(a) * 0.11); }
  },
};
