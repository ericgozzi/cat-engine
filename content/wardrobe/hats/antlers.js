// 🦌 Antlers: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "antlers", emoji: "🦌", label: "Antlers", tall: true, fun: true, set: "xmas",
  build({ g, L, y }, kit) {
    const { rod, ball } = kit;
    const c = "#8A6A4E";
    for (const s of [-1, 1]) {
      rod(g, [s * 0.08, -0.06, -0.02], [s * 0.17, 0.15, -0.03], 0.015, c);
      rod(g, [s * 0.12, 0.03, -0.025], [s * 0.21, 0.07, 0.02], 0.012, c);
      rod(g, [s * 0.155, 0.11, -0.03], [s * 0.1, 0.2, -0.02], 0.011, c);
      for (const p of [[s * 0.17, 0.15, -0.03], [s * 0.21, 0.07, 0.02], [s * 0.1, 0.2, -0.02]]) ball(g, 0.014, c, ...p);
    }
  },
};
