// 🤠 Cowboy: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "cowboy", emoji: "🤠", label: "Cowboy",
  build({ g, L, y }, kit) {
    const { cyl, ball, shade } = kit;
    const c = "#8A5A3C";
    g.rotation.z = 0.08;
    const brim = cyl(g, 0.26, 0.25, 0.014, c, 0, -0.075, 0, { seg: 32 });
    brim.scale.z = 0.85;
    cyl(g, 0.1, 0.125, 0.15, c, 0, -0.07, 0, { seg: 24 });
    ball(g, 0.1, shade(c, 0.8), 0, 0.08, 0, 1, 0.22, 0.6);                    // the dent
    cyl(g, 0.127, 0.127, 0.03, "#3A2A20", 0, -0.055, 0, { seg: 24 });       // band
  },
};
