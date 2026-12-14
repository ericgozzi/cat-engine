// 🏮 Lantern: an extra. A little lantern with a candle glowing inside, carried by its ring. How to edit: engine/content/wardrobe/README.md
export default {
  id: "lantern", emoji: "🏮", label: "Lantern", set: "xmas", slot: "hand",
  colors: ["#2F3A40", "#D2453A", "#1F6B4A", "#E8B931", "#C9CED6", "#3D6FC4"],
  build({ c, L, eye, color }, kit) {
    const { THREE, cyl, ball, rod, group, mat } = kit;
    const g = group(c.arms[0].hand, 0, -0.05, 0.04);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 14), mat(color));
    ring.position.y = -0.01;
    g.add(ring);
    cyl(g, 0.012, 0.05, 0.03, color, 0, -0.065, 0, { seg: 4 }).rotation.y = Math.PI / 4;   // the roof
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) rod(g, [x * 0.032, -0.07, z * 0.032], [x * 0.032, -0.16, z * 0.032], 0.004, color);
    cyl(g, 0.048, 0.048, 0.015, color, 0, -0.175, 0, { seg: 4 }).rotation.y = Math.PI / 4;   // the base
    cyl(g, 0.03, 0.03, 0.09, null, 0, -0.162, 0, { seg: 12, m: mat("#FFF4D6", { transparent: true, opacity: 0.35, roughness: 0.1 }), shadow: false });
    cyl(g, 0.01, 0.01, 0.035, "#FBF8F2", 0, -0.16, 0, { seg: 8, shadow: false });
    ball(g, 0.01, null, 0, -0.115, 0, 0.8, 1.5, 0.8, { m: mat("#FFC93A", { emissive: "#FFB21E", emissiveIntensity: 1 }), shadow: false });
  },
};
