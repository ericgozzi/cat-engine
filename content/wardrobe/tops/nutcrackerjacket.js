// 💂 Nutcracker jacket: a top. A soldier's jacket: white belts crossed on the chest, gold buttons and epaulettes. How to edit: engine/content/wardrobe/README.md
export default {
  id: "nutcrackerjacket", emoji: "🪖", label: "Nutcracker jacket", sleeves: "long", fun: true, set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { rod, ball, cyl, box, torsoRing, torsoFront, gold, INK } = kit;
    const c = L.topColor, w = c === "#F4F1E8" ? "#2F3A40" : "#F4F1E8";
    torsoRing(torso, 0.03, "#E8B931", 0.385, 0.01);                               // gold collar
    for (const s of [-1, 1]) rod(torso, [s * 0.15, 0.37, 0.108], [-s * 0.13, 0.04, 0.116], 0.013, w);   // the belts, crossed
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) ball(torso, 0.011, null, s * 0.045, 0.11 + k * 0.07, torsoFront(0.045) + 0.004, 1, 1, 0.6, { m: gold, shadow: false });
    torsoRing(torso, 0.035, INK, 0.0, 0.012);
    box(torso, 0.05, 0.045, 0.012, null, 0, 0.0, torsoFront(0) + 0.012, { r: 0.005, m: gold });
    for (const s of [-1, 1]) {                                                   // the epaulettes and their fringe
      ball(torso, 0.055, null, s * 0.17, 0.42, 0, 1.1, 0.35, 1, { m: gold });
      for (let k = -2; k <= 2; k++) cyl(torso, 0.006, 0.006, 0.035, null, s * 0.215, 0.375, k * 0.02, { seg: 6, m: gold, shadow: false });
    }
  },
  sleeve({ shoulder, elbow, L }, kit) {
    kit.cyl(elbow, 0.058, 0.058, 0.03, null, 0, -0.2, 0, { seg: 14, m: kit.gold });
  },
};
