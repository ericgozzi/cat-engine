// 🚁 Propeller: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "propeller", emoji: "🚁", label: "Propeller", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, box, cyl, group, mat, ball } = kit;
    ["#D2453A", "#E8B04B", "#3D6FC4", "#5DAA68"].forEach((col, q) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.178, 12, 12, (q * PI) / 2, PI / 2, 0, PI / 2), mat(col));
      m.position.y = -0.13; m.scale.set(1, 0.9, 0.95); m.castShadow = true;
      g.add(m);
    });
    cyl(g, 0.008, 0.008, 0.07, "#B8C2C8", 0, 0.02, 0, { seg: 8 });
    const spin = group(g, 0, 0.09, 0);
    for (const [s, col] of [[-1, "#D2453A"], [1, "#3D6FC4"]]) box(spin, 0.13, 0.008, 0.045, col, s * 0.065, -0.004, 0, { r: 0.003 }).rotation.x = s * 0.25;
    ball(spin, 0.016, "#E8B04B", 0, 0, 0);
    return spin;
  },
};
