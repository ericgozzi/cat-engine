// 🍄 Gnome hat: a hat. A tall felt hat pulled down over the eyes, its tip flopping forward, like a Christmas gnome's. How to edit: engine/content/wardrobe/README.md
export default {
  id: "gnomehat", emoji: "🔺", label: "Gnome hat", tall: true, fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, cyl, group, ball, mat, shade } = kit;
    cyl(g, 0.13, 0.205, 0.15, color, 0, -0.21, 0.012, { seg: 28 });           // down to the nose
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.203, 0.016, 8, 30), mat(shade(color, 0.86)));
    rim.rotation.x = PI / 2; rim.position.set(0, -0.205, 0.012);
    g.add(rim);
    const a = group(g, 0, -0.065, 0.005);                                       // then up, and over to the front
    cyl(a, 0.085, 0.13, 0.15, color, 0, 0, 0, { seg: 24 });
    const b = group(a, 0, 0.145, 0);
    b.rotation.x = 0.55;
    cyl(b, 0.04, 0.085, 0.13, color, 0, 0, 0, { seg: 20 });
    const t = group(b, 0, 0.125, 0);
    t.rotation.x = 0.75;
    cyl(t, 0.006, 0.04, 0.11, color, 0, 0, 0, { seg: 16 });
  },
};
