// 🍭 Striped tights: trousers. Candy-cane stripes, for elves. How to edit: engine/content/wardrobe/README.md
export default {
  id: "elftights", emoji: "🍭", label: "Striped tights", fun: true, set: "xmas",
  thin: true,
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl, lum } = kit;
    const pc = L.pantsColor, st = lum(pc) > 0.7 ? "#D2453A" : "#F4F1E8";
    cyl(knee, 0.07, 0.06, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
    for (let k = 0; k < 5; k++) {
      const y = -0.06 - k * 0.07, r = 0.071 - (k / 5) * 0.009;
      cyl(knee, r, r, 0.032, st, 0, y - 0.016, 0, { seg: 14, shadow: false });
    }
  },
};
