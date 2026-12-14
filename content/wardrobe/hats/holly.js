// 🌿 Holly crown: a hat. A ring of holly leaves and red berries round the head. How to edit: engine/content/wardrobe/README.md
export default {
  id: "holly", emoji: "🌿", label: "Holly crown", fun: true, set: "xmas",
  colors: ["#D2453A", "#F4F1E8", "#E8B931", "#C9CED6"],
  build({ g, L, y, color }, kit) {
    const { PI, ball, mat } = kit;
    const n = 16;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2, x = Math.sin(a) * 0.172, z = Math.cos(a) * 0.172;
      const leaf = ball(g, 0.04, k % 2 ? "#2F7A3E" : "#3E9450", x, -0.085, z, 0.42, 0.18, 1.1);
      leaf.rotation.set(0.25 * Math.cos(a), a + (k % 2 ? 0.7 : -0.7), 0.3);
      if (k % 3 === 0) for (const [dx, dy] of [[-0.012, 0.01], [0.012, 0.012], [0, -0.006]]) {
        ball(g, 0.014, null, x * 1.08 + Math.cos(a) * dx, -0.07 + dy, z * 1.08 - Math.sin(a) * dx, 1, 1, 1, { m: mat(color, { roughness: 0.25 }), shadow: false });
      }
    }
  },
};
