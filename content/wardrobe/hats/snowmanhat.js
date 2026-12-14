// ⛄ Snowman's hat: a hat. A little black top hat with a ribbon and a sprig of holly. How to edit: engine/content/wardrobe/README.md
export default {
  id: "snowmanhat", emoji: "⛄", label: "Snowman's hat", tall: true, fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { INK, cyl, ball } = kit;
    g.rotation.z = -0.15;
    cyl(g, 0.16, 0.16, 0.014, INK, 0, -0.035, 0, { seg: 24 });
    cyl(g, 0.098, 0.1, 0.2, INK, 0, -0.035, 0, { seg: 20 });
    cyl(g, 0.103, 0.103, 0.04, color, 0, -0.018, 0, { seg: 20 });
    for (const [x, rz] of [[0.035, -0.5], [0.075, 0.4]]) ball(g, 0.026, "#2F7A3E", x, 0.005, 0.09, 1.3, 0.55, 0.25).rotation.z = rz;
    for (const [x, yy] of [[0.05, 0.012], [0.062, -0.004], [0.04, -0.006]]) ball(g, 0.011, "#D2453A", x, yy, 0.1, 1, 1, 1, { shadow: false });
  },
};
