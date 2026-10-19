// 💃 Skirt: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "skirt", emoji: "💃", label: "Skirt",
  bareThighs: true, // the thighs are fur (they're under a skirt)
  leg({ knee, L, paw, bare }, kit) {
    bare();
  },
  hips({ torso, body, L }, kit) {
    const { cyl, group, shade } = kit;
    const pc = L.pantsColor;
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.19, 0.27, 0.3, pc, 0, -0.3, 0, { seg: 28 });
    cyl(skirt, 0.193, 0.193, 0.03, shade(pc, 0.85), 0, -0.02, 0, { seg: 28 });
    return skirt;
  },
};
