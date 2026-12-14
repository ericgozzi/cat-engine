// 🧝 Elf tunic: a top. Pointy collar, a belt and a zigzag hem. How to edit: engine/content/wardrobe/README.md
export default {
  id: "elftunic", emoji: "🧝", label: "Elf tunic", sleeves: "long", fun: true, set: "xmas",
  hem: false,
  build({ torso, body, L, trim }, kit) {
    const { PI, box, cyl, group, torsoRing, torsoFront, collarPoints, gold, INK } = kit;
    const c = L.topColor, red = c === "#D2453A" ? "#2F8F4E" : "#D2453A";
    collarPoints(red);
    torsoRing(torso, 0.04, INK, 0.02, 0.01);
    box(torso, 0.055, 0.05, 0.012, null, 0, 0.015, torsoFront(0) + 0.008, { r: 0.005, m: gold });
    const skirt = group(body, 0, 0, 0);
    cyl(skirt, 0.195, 0.215, 0.08, c, 0, -0.1, 0, { seg: 24 });
    for (let k = 0; k < 14; k++) {                                                   // the points of the hem
      const a = (k / 14) * PI * 2, p = cyl(skirt, 0.04, 0, 0.07, k % 2 ? c : red, Math.sin(a) * 0.205, -0.17, Math.cos(a) * 0.2, { seg: 3, shadow: false });
      p.rotation.y = a; p.scale.z = 0.35;
    }
    return skirt;
  },
};
