// 🌙 Night cap: a hat. A long striped sleeping cap that flops over to one side, with a pompom. How to edit: engine/content/wardrobe/README.md
export default {
  id: "nightcap", emoji: "🌙", label: "Night cap", tall: true, fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, cyl, group, ball, mat, lum } = kit;
    const c = color, st = lum(c) > 0.7 ? "#D2453A" : "#F4F1E8";
    cyl(g, 0.1, 0.17, 0.13, c, 0, -0.11, 0, { seg: 24 });
    cyl(g, 0.135, 0.15, 0.03, st, 0, -0.065, 0, { seg: 24, shadow: false });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.026, 8, 28), mat(st));
    rim.rotation.x = PI / 2; rim.position.y = -0.105;
    g.add(rim);
    const a = group(g, 0, 0.02, 0);                                             // then it bends over…
    a.rotation.z = -0.85;
    cyl(a, 0.06, 0.1, 0.14, c, 0, 0, 0, { seg: 18 });
    cyl(a, 0.078, 0.084, 0.025, st, 0, 0.05, 0, { seg: 18, shadow: false });
    const b = group(a, 0, 0.14, 0);                                             // …and down
    b.rotation.z = -1.05;
    cyl(b, 0.02, 0.06, 0.14, c, 0, 0, 0, { seg: 16 });
    cyl(b, 0.04, 0.046, 0.022, st, 0, 0.06, 0, { seg: 16, shadow: false });
    ball(b, 0.04, st, 0, 0.16, 0);
  },
};
