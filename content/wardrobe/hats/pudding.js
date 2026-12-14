// 🍮 Christmas pudding: a hat. A round pudding with white icing dripping down and a sprig of holly on top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "pudding", emoji: "🍮", label: "Christmas pudding", fun: true, set: "xmas",
  build({ g, L, y, color }, kit) {
    const { PI, ball, dome } = kit;
    const cake = "#5A3622", icing = "#FBF8F2";
    dome(0.185, cake, -0.13);
    for (const [x, z] of [[0.08, 0.1], [-0.1, 0.06], [0.05, -0.12], [-0.06, -0.08], [0.13, -0.02]]) ball(g, 0.012, "#2E1A10", x, -0.005, z, 1, 0.6, 1, { shadow: false });   // the fruit
    ball(g, 0.13, icing, 0, 0.0, 0, 1, 0.42, 1);                                  // the icing on top…
    for (let k = 0; k < 9; k++) {                                                // …dripping down
      const a = (k / 9) * PI * 2 + 0.2, l = 0.025 + (k % 3) * 0.012;
      ball(g, 0.026, icing, Math.sin(a) * 0.13, -0.02 - l, Math.cos(a) * 0.13, 0.8, 1 + l * 12, 0.8, { shadow: false });
    }
    for (const s of [-1, 1]) {                                                   // the holly
      const leaf = ball(g, 0.035, "#2F7A3E", s * 0.035, 0.07, 0, 1.3, 0.25, 0.6);
      leaf.rotation.z = s * -0.35;
    }
    for (const [x, z] of [[-0.012, 0.01], [0.012, 0.012], [0, -0.008]]) ball(g, 0.016, "#D2453A", x, 0.085, z);
  },
};
