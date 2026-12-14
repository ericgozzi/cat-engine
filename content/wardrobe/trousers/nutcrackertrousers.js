// 💂 Soldier's trousers: trousers. With a gold stripe down the side and tall black boots. How to edit: engine/content/wardrobe/README.md
export default {
  id: "nutcrackertrousers", emoji: "🥾", label: "Soldier's trousers", fun: true, set: "xmas",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl, box, INK } = kit;
    cyl(knee, 0.088, 0.093, SHIN - 0.2, L.pantsColor, 0, -SHIN + 0.2, 0, { seg: 14 });
    for (const s of [-1, 1]) box(knee, 0.014, SHIN - 0.22, 0.02, "#E8B931", s * 0.089, -SHIN + 0.22, 0, { r: 0.004 });
    cyl(knee, 0.096, 0.1, 0.25, INK, 0, -SHIN - 0.005, 0.005, { seg: 14 });   // the boot, to below the knee
    cyl(knee, 0.104, 0.104, 0.02, INK, 0, -SHIN + 0.225, 0.005, { seg: 14 });
  },
};
