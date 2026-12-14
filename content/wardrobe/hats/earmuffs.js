// 🎧 Earmuffs: a hat. Fluffy, for a snowy walk. How to edit: engine/content/wardrobe/README.md
export default {
  id: "earmuffs", emoji: "❄️", label: "Earmuffs", set: "xmas",
  build({ g, L, y }, kit) {
    const { THREE, PI, ball, mat, mix } = kit;
    const c = L.topColor === "#F4F1E8" ? "#D2453A" : L.topColor, fluff = mix(c, "#FFFFFF", 0.55);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.014, 8, 32, PI), mat(c));
    band.position.y = -0.15; band.scale.z = 0.9;
    g.add(band);
    for (const s of [-1, 1]) {
      ball(g, 0.065, fluff, s * 0.18, -0.16, 0, 0.6, 1, 1);
      ball(g, 0.04, "#FFFFFF", s * 0.21, -0.16, 0, 0.4, 0.8, 0.8, { shadow: false });
    }
  },
};
