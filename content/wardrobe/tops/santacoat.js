// 🎅 Santa coat: a top. White fur down the front, round the cuffs and the hem, a black belt. How to edit: engine/content/wardrobe/README.md
export default {
  id: "santacoat", emoji: "🧥", label: "Santa coat", sleeves: "long", fun: true, set: "xmas",
  hem: false,            // the coat's own skirt is in build()
  build({ torso, body, L, trim }, kit) {
    const { box, cyl, group, torsoRing, torsoFront, gold, INK } = kit;
    const c = L.topColor, fur = "#FBF8F2";
    box(torso, 0.06, 0.42, 0.02, fur, 0, -0.03, torsoFront(0) - 0.004, { r: 0.01 });   // fur down the front
    torsoRing(torso, 0.045, INK, 0.06, 0.01);                                          // the belt
    box(torso, 0.07, 0.055, 0.012, null, 0, 0.055, torsoFront(0) + 0.008, { r: 0.006, m: gold });
    box(torso, 0.038, 0.028, 0.014, INK, 0, 0.069, torsoFront(0) + 0.01, { r: 0.004 });
    const skirt = group(body, 0, 0, 0);                                                // it flares over the hips
    cyl(skirt, 0.2, 0.235, 0.16, c, 0, -0.19, 0, { seg: 28 });
    cyl(skirt, 0.245, 0.245, 0.045, fur, 0, -0.215, 0, { seg: 28 });
    return skirt;
  },
  sleeve({ shoulder, elbow, L }, kit) {
    kit.cyl(elbow, 0.068, 0.068, 0.05, "#FBF8F2", 0, -0.215, 0, { seg: 14 });          // fur cuffs
  },
};
