// 🥸 Moustache: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "mustache", emoji: "🥸", label: "Moustache", slot: "mouth",
  build({ c, L, eye }, kit) {
    const { chain, snoutTip, lum } = kit;
    const [ex, ey, ez] = eye;
    const tip = snoutTip(c.head, ey), y = tip.y - 0.028, z = tip.z - 0.012;
    const col = lum(L.fur) < 0.3 ? "#E8D9BF" : "#3A2A20";
    for (const s of [-1, 1]) chain(c.head, [[0, y, z, 0.013], [s * 0.028, y - 0.006, z - 0.004, 0.016], [s * 0.056, y - 0.001, z - 0.016, 0.013], [s * 0.074, y + 0.016, z - 0.026, 0.008]], col);
  },
};
