// 👷 Dungarees: trousers. How to edit: engine/content/wardrobe/README.md
export default {
  id: "overalls", emoji: "👷", label: "Dungarees",
  leg({ knee, L, paw, bare }, kit) {
    const { SHIN, cyl } = kit;
    const pc = L.pantsColor;
    cyl(knee, 0.088, 0.095, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
  },
  hips({ torso, body, L }, kit) {
    const { box, ball, torsoRing, strap, shade } = kit;
    const pc = L.pantsColor;
    torsoRing(torso, 0.08, pc, -0.07, 0.01);                                         // waist
    box(torso, 0.2, 0.2, 0.02, pc, 0, 0.0, 0.106, { r: 0.012 });                    // bib
    box(torso, 0.08, 0.06, 0.006, shade(pc, 0.85), 0, 0.09, 0.118, { r: 0.004 });   // pocket
    for (const s of [-1, 1]) {
      strap(torso, s * 0.08, 0.19, 0.12, pc);
      ball(torso, 0.016, "#E8B931", s * 0.08, 0.185, 0.128);
    }
  },
};
