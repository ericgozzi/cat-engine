// 🍪 Gingerbread: a top. Icing squiggles, three gumdrop buttons and a smile of icing at the hem. How to edit: engine/content/wardrobe/README.md
export default {
  id: "gingerbread", emoji: "🍪", label: "Gingerbread", sleeves: "long", fun: true, set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { rod, ball, torsoFront } = kit;
    const icing = "#FBF8F2";
    for (const [y, col] of [[0.28, "#D2453A"], [0.2, "#2F8F4E"], [0.12, "#F4F1E8"]]) ball(torso, 0.022, col, 0, y, torsoFront(0) + 0.006, 1, 0.85, 0.6);
    const zig = (y, a) => {                                                       // a zigzag of icing across the front
      for (let k = -5; k < 5; k++) {
        const x0 = k * 0.034, x1 = x0 + 0.034, y0 = y + (k % 2 ? a : -a), y1 = y + (k % 2 ? -a : a);
        rod(torso, [x0, y0, torsoFront(x0) + 0.004], [x1, y1, torsoFront(x1) + 0.004], 0.0065, icing, { shadow: false });
      }
    };
    zig(0.37, 0.012);
    zig(0.02, 0.014);
  },
  sleeve({ shoulder, elbow, L }, kit) {
    const { PI, rod } = kit;
    for (let k = 0; k < 8; k++) {                                                 // icing round the wrists
      const a0 = (k / 8) * PI * 2, a1 = ((k + 1) / 8) * PI * 2, r = 0.056;
      rod(elbow, [Math.sin(a0) * r, -0.16 + (k % 2 ? 0.012 : -0.012), Math.cos(a0) * r], [Math.sin(a1) * r, -0.16 + (k % 2 ? -0.012 : 0.012), Math.cos(a1) * r], 0.006, "#FBF8F2", { shadow: false });
    }
  },
};
