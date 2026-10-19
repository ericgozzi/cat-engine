// 🏴 Kilt: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "kilt", emoji: "🏴", label: "Kilt",
  bareThighs: true, // the thighs are fur (they're under a skirt)
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    // knee socks
    bare(SHIN - 0.12);
    cyl(knee, 0.062, 0.062, SHIN - 0.2, "#F4F1E8", 0, -SHIN + 0.08, 0, { seg: 12 });
    cyl(knee, 0.067, 0.067, 0.035, "#E3D9C8", 0, -0.16, 0, { seg: 12 });
  },
  hips({ torso, body, L }, kit) {
    const { cyl, group, ball, shade } = kit;
    const pc = L.pantsColor;
    // tartan bands, a belt and the sporran
    const kilt = group(body, 0, 0, 0);
    cyl(kilt, 0.19, 0.25, 0.28, pc, 0, -0.28, 0, { seg: 28 });
    const r = (y) => 0.19 + (-y / 0.28) * 0.06 + 0.003;
    for (const [y, h, col] of [[-0.24, 0.03, shade(pc, 0.65)], [-0.16, 0.03, shade(pc, 0.65)], [-0.2, 0.008, "#F4F1E8"], [-0.12, 0.008, "#E8B931"]]) {
      cyl(kilt, r(y + h), r(y), h, col, 0, y, 0, { seg: 28, shadow: false });
    }
    cyl(kilt, 0.195, 0.195, 0.03, "#3A2A20", 0, -0.02, 0, { seg: 28 });
    ball(kilt, 0.045, "#7A5236", 0, -0.08, 0.21, 1, 1.1, 0.5);
    ball(kilt, 0.012, "#E8B931", 0, -0.05, 0.232, 1, 1, 1, { shadow: false });
    return kilt;
  },
};
