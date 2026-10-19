// 🎧 Headphones: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "headphones", emoji: "🎧", label: "Headphones",
  build({ g, L, y }, kit) {
    const { THREE, PI, cyl, mat } = kit;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 28, PI), mat("#2F3A40", { roughness: 0.4 }));
    band.position.y = -0.15;
    g.add(band);
    for (const s of [-1, 1]) {
      const cup = cyl(g, 0.062, 0.062, 0.05, L.topColor, s * 0.19, -0.175, 0, { seg: 18 });
      cup.rotation.z = PI / 2;
      const pad = cyl(g, 0.05, 0.05, 0.02, "#2F3A40", s * 0.165, -0.16, 0, { seg: 18 });
      pad.rotation.z = PI / 2;
    }
  },
};
