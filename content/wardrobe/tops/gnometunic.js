// 🍄 Gnome tunic: a top. A long felt tunic with a leather belt and rolled-up cuffs. How to edit: engine/content/wardrobe/README.md
export default {
  id: "gnometunic", emoji: "🧥", label: "Gnome tunic", sleeves: "long", fun: true, set: "xmas", hem: false,
  build({ torso, body, L, trim }, kit) {
    const { cyl, box, group, torsoRing, torsoFront, buttons, shade, gold } = kit;
    const c = L.topColor;
    buttons(2, shade(c, 0.6), 0.22, 0.08);
    torsoRing(torso, 0.04, "#5A3A26", 0.03, 0.012);
    box(torso, 0.05, 0.05, 0.012, null, 0, 0.025, torsoFront(0) + 0.01, { r: 0.005, m: gold });
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.198, 0.235, 0.16, c, 0, -0.18, 0, { seg: 26 });
    cyl(skirt, 0.237, 0.237, 0.025, shade(c, 0.8), 0, -0.18, 0, { seg: 26 });
    return skirt;
  },
  sleeve({ shoulder, elbow, L }, kit) {
    kit.cyl(elbow, 0.064, 0.064, 0.045, kit.shade(L.topColor, 0.8), 0, -0.2, 0, { seg: 14 });
  },
};
