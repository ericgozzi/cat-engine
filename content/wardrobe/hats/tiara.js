// 💎 Tiara: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "tiara", emoji: "💎", label: "Tiara", fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, cyl, mat, ball } = kit;
    const m = mat("#E6E2EE", { roughness: 0.25, metalness: 0.7 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.008, 6, 24, PI), m);
    band.rotation.x = PI / 2; band.position.y = -0.04;
    g.add(band);
    for (let k = -2; k <= 2; k++) {
      const a = k * 0.38, x = Math.sin(a) * 0.14, z = Math.cos(a) * 0.14;
      cyl(g, 0, 0.018, k ? 0.045 : 0.075, null, x, -0.04, z, { seg: 6, m });
      if (k % 2 === 0) ball(g, k ? 0.011 : 0.017, k ? "#7FB3F0" : "#F08DB0", x * 1.02, -0.02, z * 1.02, 1, 1, 1, { shadow: false });
    }
  },
};
