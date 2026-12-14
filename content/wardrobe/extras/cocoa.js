// ☕ Hot chocolate: an extra. A mug of cocoa with marshmallows. How to edit: engine/content/wardrobe/README.md
export default {
  id: "cocoa", emoji: "☕", label: "Hot chocolate", set: "xmas", slot: "hand",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { THREE, PI, cyl, box, group, mat } = kit;
    const g = group(c.arms[0].hand, 0, -0.02, 0.075);
    cyl(g, 0.045, 0.04, 0.09, color, 0, -0.05, 0, { seg: 16 });
    cyl(g, 0.04, 0.04, 0.004, "#6B3E26", 0, 0.036, 0, { seg: 16, shadow: false });
    for (const [x, z, r] of [[-0.015, 0.01, 0.3], [0.015, -0.005, 1.1], [0.0, -0.02, 0.6]]) box(g, 0.018, 0.016, 0.018, "#FFF6F0", x, 0.036, z, { r: 0.004, shadow: false }).rotation.y = r;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 14), mat(color));
    handle.position.set(0.045, -0.005, 0); handle.scale.x = 0.8;
    g.add(handle);
  },
};
