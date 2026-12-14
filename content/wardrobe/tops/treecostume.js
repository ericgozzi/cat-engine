// 🎄 Tree costume: a top. Three tiers of branches, baubles all over and a gold garland: you are the Christmas tree. How to edit: engine/content/wardrobe/README.md
export default {
  id: "treecostume", emoji: "🎄", label: "Tree costume", sleeves: "long", fun: true, set: "xmas", hem: false,
  build({ torso, body, L, trim }, kit) {
    const { PI, cyl, ball, group, mat, shade } = kit;
    const c = L.topColor, dark = shade(c, 0.84), cols = ["#D2453A", "#E8B931", "#3D6FC4", "#F4F1E8", "#F08DB0", "#7E4FA6"];
    const shine = (col) => mat(col, { roughness: 0.2, metalness: 0.35 }), garland = mat("#F2C84B", { roughness: 0.2, metalness: 0.7 });
    // a tier: a cone of branches (9 sides: a bit jagged), baubles round its lower edge, and a garland
    const tier = (p, y, rb, rt, h, col, n, k0) => {
      cyl(p, rt, rb, h, col, 0, y, 0, { seg: 9 });
      for (let k = 0; k < n; k++) {
        const a = ((k + (k0 % 2) * 0.5) / n) * PI * 2, r = rb * 0.93 + 0.012;
        ball(p, 0.022, null, Math.sin(a) * r, y + 0.035, Math.cos(a) * r, 1, 1, 1, { m: shine(cols[(k + k0) % cols.length]), shadow: false });
      }
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * PI * 2, f = k / 22, r = rt + (rb - rt) * (0.25 + 0.5 * f) + 0.01;
        ball(p, 0.011, null, Math.sin(a) * r, y + h * (0.75 - 0.5 * f), Math.cos(a) * r, 1, 1, 1, { m: garland, shadow: false });
      }
    };
    tier(torso, 0.2, 0.24, 0.1, 0.17, c, 6, 0);
    tier(torso, 0.05, 0.28, 0.15, 0.17, dark, 7, 1);
    const skirt = group(body, 0, 0, 0);                                          // the bottom tier: over the hips
    tier(skirt, -0.22, 0.32, 0.19, 0.24, c, 8, 2);
    return skirt;
  },
};
