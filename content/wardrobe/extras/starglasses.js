// 🤩 Star glasses: an extra. Party glasses with big shiny stars round the eyes. How to edit: engine/content/wardrobe/README.md
export default {
  id: "starglasses", emoji: "🤩", label: "Star glasses", fun: true, set: "xmas", slot: "eyes",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ c, L, eye, color }, kit) {
    const { THREE, PI, rod, mat } = kit;
    const [ex, ey, ez] = eye, z = ez + 0.02, m = mat(color, { roughness: 0.25, metalness: 0.5 });
    const shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2, r = k % 2 ? 0.04 : 0.068;
      if (k) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(0, r);
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.03, 0, PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });
    for (const s of [-1, 1]) {
      const star = new THREE.Mesh(geo, m);
      star.position.set(s * ex, ey, z - 0.005);
      star.rotation.z = s * 0.15;
      c.head.add(star);
      rod(c.head, [s * (ex + 0.05), ey + 0.01, z - 0.004], [s * 0.16, ey + 0.015, z - 0.12], 0.005, null, { m });
    }
    rod(c.head, [-(ex - 0.035), ey + 0.005, z], [ex - 0.035, ey + 0.005, z], 0.006, null, { m });
  },
};
