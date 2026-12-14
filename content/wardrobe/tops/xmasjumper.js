// 🎄 Christmas jumper: a top. A knitted band of snowflakes and a little tree on the front. How to edit: engine/content/wardrobe/README.md
export default {
  id: "xmasjumper", emoji: "🎄", label: "Christmas jumper", sleeves: "long", set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { cyl, ball, torsoRing, torsoFront, onFront, lum, mix } = kit;
    const c = L.topColor, knit = lum(c) > 0.7 ? "#D2453A" : "#F4F1E8";
    const tree = /^#[0-9a-f]{6}$/i.test(c) && parseInt(c.slice(3, 5), 16) > parseInt(c.slice(1, 3), 16) + 30 ? "#F4F1E8" : "#2F8F4E";   // a green jumper: a white tree
    torsoRing(torso, 0.012, knit, 0.345);                                         // the band across the chest
    torsoRing(torso, 0.012, knit, 0.275);
    for (let k = -4; k <= 4; k++) onFront(k * 0.036, 0.316, 0.011, k % 2 ? knit : mix(knit, c, 0.35), 0.5);
    torsoRing(torso, 0.016, knit, 0.035);                                         // and along the bottom
    for (const [i, w] of [[0, 0.06], [1, 0.045], [2, 0.03]]) {                    // the tree: three flat tiers
      const t = cyl(torso, 0.0, w, 0.06, tree, 0, 0.07 + i * 0.045, 0, { seg: 3, shadow: false });
      t.scale.z = 0.12; t.position.z = torsoFront(0) + 0.002;
    }
    ball(torso, 0.012, "#FFD54A", 0, 0.235, torsoFront(0) + 0.006, 1, 1, 0.5, { shadow: false });   // its star
    for (const [x, y, col] of [[-0.025, 0.1, "#D2453A"], [0.022, 0.13, "#3D6FC4"], [-0.01, 0.17, "#FFD54A"]]) onFront(x, y, 0.007, col, 0.6);
  },
  sleeve({ shoulder, elbow, L }, kit) {
    const { cyl, lum } = kit;
    const knit = lum(L.topColor) > 0.7 ? "#D2453A" : "#F4F1E8";
    cyl(elbow, 0.053, 0.053, 0.018, knit, 0, -0.06, 0, { seg: 12, shadow: false });
  },
};
