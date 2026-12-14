// 🔴 Bauble necklace: an extra. Shiny baubles hanging from a gold chain. How to edit: engine/content/wardrobe/README.md
export default {
  id: "baubles", emoji: "🎄", label: "Bauble necklace", fun: true, set: "xmas",
  colors: ["multi", "#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { PI, ball, cyl, rod, group, mat, spring, gold } = kit;
    const cols = color === "multi" ? ["#D2453A", "#E8B931", "#3D6FC4", "#2F8F4E", "#F08DB0"] : [color];
    const n = 14, rx = 0.13, rz = 0.12, y = 0.42, droop = 0.12;
    const at = (k) => { const a = (k / n) * PI * 2, f = Math.max(0, Math.cos(a)); return [Math.sin(a) * rx, y - f * f * droop, Math.cos(a) * rz + f * 0.03]; };
    for (let k = 0; k < n; k++) rod(c.torso, at(k), at(k + 1), 0.004, null, { m: gold });
    [-2, -1, 0, 1, 2].forEach((k, i) => {
      const [x, yy, z] = at((k + n) % n), b = spring(group(c.torso, x, yy, z + 0.01), { stiffness: 0.35, drag: 0.2, weight: 0.6, tip: [0, -0.05, 0] });
      cyl(b, 0.008, 0.008, 0.012, null, 0, -0.016, 0, { seg: 8, m: gold, shadow: false });
      ball(b, k ? 0.022 : 0.028, null, 0, k ? -0.036 : -0.042, 0, 1, 1, 1, { m: mat(cols[i % cols.length], { roughness: 0.15, metalness: 0.45 }), shadow: false });
    });
  },
};
