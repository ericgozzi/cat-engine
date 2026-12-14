// 🎅 Santa's beard: an extra. A big white fluffy beard and moustache. How to edit: engine/content/wardrobe/README.md
export default {
  id: "santabeard", emoji: "🧔", label: "Santa's beard", fun: true, set: "xmas", slot: "mouth",
  build({ c, L, eye }, kit) {
    const { ball, chain, snoutTip } = kit;
    const tip = snoutTip(c.head, eye[1]), w = "#FBF8F2", y = tip.y, z = tip.z;
    for (const [x, dy, dz, r, sy] of [
      [0, -0.1, -0.035, 0.085, 1], [-0.068, -0.075, -0.055, 0.066, 1], [0.068, -0.075, -0.055, 0.066, 1],
      [-0.115, -0.02, -0.09, 0.05, 1.2], [0.115, -0.02, -0.09, 0.05, 1.2], [0, -0.165, -0.05, 0.065, 1.1],
      [-0.045, -0.15, -0.05, 0.055, 1], [0.045, -0.15, -0.05, 0.055, 1], [0, -0.215, -0.06, 0.04, 1.2],
    ]) ball(c.head, r, w, x, y + dy, z + dz, 1, sy, 0.75);
    for (const s of [-1, 1]) chain(c.head, [[0, y - 0.03, z - 0.004, 0.017], [s * 0.035, y - 0.036, z - 0.012, 0.021], [s * 0.072, y - 0.024, z - 0.035, 0.015], [s * 0.088, y - 0.004, z - 0.05, 0.009]], w);
  },
};
