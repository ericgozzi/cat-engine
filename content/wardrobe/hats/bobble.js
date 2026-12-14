// 🧶 Bobble hat: a hat. A knitted hat with a snowflake band and a big pompom. How to edit: engine/content/wardrobe/README.md
export default {
  id: "bobble", emoji: "🧶", label: "Bobble hat", set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, mat, ball, shade, mix, lum, dome } = kit;
    const c = color, knit = lum(c) > 0.7 ? "#D2453A" : "#F4F1E8";
    dome(0.18, c, -0.13);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.034, 8, 28), mat(shade(c, 0.85)));
    rim.rotation.x = PI / 2; rim.position.y = -0.105;
    g.add(rim);
    for (let k = 0; k < 14; k++) {                                              // the snowflake band: dots in the knit
      const a = (k / 14) * PI * 2;
      ball(g, k % 2 ? 0.011 : 0.016, knit, Math.sin(a) * 0.195, -0.105, Math.cos(a) * 0.195, 1, 1, 0.5, { shadow: false }).rotation.y = a;
    }
    const s = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 28), mat(knit));   // a stripe higher up
    s.rotation.x = PI / 2; s.position.y = -0.03; s.scale.set(0.98, 0.98, 1);
    g.add(s);
    ball(g, 0.07, mix(knit, c, 0.12), 0, 0.075, 0, 1, 0.92, 1);                 // the pompom
  },
};
