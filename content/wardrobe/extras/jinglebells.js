// 🔔 Jingle bells: an extra. A red ribbon with three gold bells that swing. How to edit: engine/content/wardrobe/README.md
export default {
  id: "jinglebells", emoji: "🔔", label: "Jingle bells", fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { THREE, PI, ball, cyl, group, mat, gold, spring, INK } = kit;
    const ribbon = color;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 8, 24), mat(ribbon));
    ring.rotation.x = PI / 2 - 0.15; ring.position.set(0, 0.425, 0.01); ring.castShadow = true;
    c.torso.add(ring);
    for (const [x, s] of [[-0.045, 0.85], [0, 1], [0.045, 0.85]]) {
      const b = spring(group(c.torso, x, 0.4, 0.105), { stiffness: 0.3, drag: 0.15, weight: 0.6, tip: [0, -0.04, 0] });
      ball(b, 0.024 * s, null, 0, -0.035 * s, 0.006, 1, 1, 1, { m: gold });
      cyl(b, 0.006, 0.006, 0.012, null, 0, -0.012, 0.006, { seg: 8, m: gold, shadow: false });
      ball(b, 0.006, INK, 0, -0.05 * s, 0.022 * s, 1.6, 0.6, 1, { shadow: false });
    }
  },
};
