// 🦌 Reindeer jumper: a top. A reindeer's face knitted on the front, with a red nose. How to edit: engine/content/wardrobe/README.md
export default {
  id: "reindeerjumper", emoji: "🦌", label: "Reindeer jumper", sleeves: "long", set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { ball, rod, torsoRing, torsoFront, lum } = kit;
    const c = L.topColor, light = lum(c) > 0.6, brown = light ? "#8A5A3A" : "#B98552", knit = light ? "#A3242F" : "#F4F1E8";
    const z = torsoFront(0);
    ball(torso, 0.07, brown, 0, 0.2, z, 0.9, 1, 0.12, { shadow: false });        // the face
    ball(torso, 0.045, light ? "#D9B48A" : "#E6CDA6", 0, 0.165, z + 0.006, 1, 0.75, 0.12, { shadow: false });
    ball(torso, 0.022, "#FF3B2F", 0, 0.175, z + 0.012, 1, 1, 0.45, { shadow: false });   // the nose
    for (const s of [-1, 1]) {
      ball(torso, 0.011, "#2A2622", s * 0.028, 0.225, z + 0.009, 1, 1, 0.4, { shadow: false });
      ball(torso, 0.02, brown, s * 0.07, 0.24, z, 1.4, 0.7, 0.15, { shadow: false }).rotation.z = s * 0.4;   // the ears
      rod(torso, [s * 0.03, 0.26, z + 0.003], [s * 0.07, 0.34, z + 0.003], 0.007, knit);                     // the antlers
      rod(torso, [s * 0.05, 0.3, z + 0.003], [s * 0.1, 0.32, z + 0.003], 0.006, knit);
      rod(torso, [s * 0.06, 0.32, z + 0.003], [s * 0.05, 0.37, z + 0.003], 0.006, knit);
    }
    torsoRing(torso, 0.018, knit, 0.035, 0.008);
    torsoRing(torso, 0.008, knit, 0.07, 0.008);
  },
  sleeve({ shoulder, elbow, L }, kit) {
    const { cyl, lum } = kit;
    cyl(elbow, 0.053, 0.053, 0.018, lum(L.topColor) > 0.6 ? "#A3242F" : "#F4F1E8", 0, -0.06, 0, { seg: 12, shadow: false });
  },
};
