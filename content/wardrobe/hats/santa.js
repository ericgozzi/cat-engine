// 🎅 Santa: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "santa", emoji: "🎅", label: "Santa", tall: true, fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#3D6FC4", "#2F4B7A", "#F08DB0", "#7E4FA6", "#E8B931", "#C9CED6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, cyl, group, mat, ball } = kit;
    const red = color, w = "#FBF8F2";
    const k = group(g, 0, -0.1, 0);
    k.rotation.z = -0.45;
    cyl(k, 0.025, 0.16, 0.3, red, 0, 0, 0, { seg: 24 });
    ball(k, 0.045, w, 0, 0.32, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.038, 10, 28), mat(w));
    rim.rotation.x = PI / 2; rim.position.y = -0.1;
    g.add(rim);
  },
};
