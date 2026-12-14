// 🎧 Earmuffs: a hat. Fluffy, for a snowy walk. How to edit: engine/content/wardrobe/README.md
export default {
  id: "earmuffs", emoji: "❄️", label: "Earmuffs", set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, ball, mat, mix } = kit;
    const c = color, fluff = mix(c, "#FFFFFF", 0.55);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.014, 8, 32, PI), mat(c));
    band.position.y = -0.15; band.scale.z = 0.9;
    g.add(band);
    for (const s of [-1, 1]) {
      ball(g, 0.065, fluff, s * 0.18, -0.16, 0, 0.6, 1, 1);
      ball(g, 0.04, "#FFFFFF", s * 0.21, -0.16, 0, 0.4, 0.8, 0.8, { shadow: false });
    }
  },
};
