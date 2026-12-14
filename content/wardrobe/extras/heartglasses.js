// 😍 Heart glasses: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "heartglasses", emoji: "😍", label: "Heart glasses", fun: true, slot: "eyes",
  build({ c, L, eye }, kit) {
    const { THREE, rod, mat } = kit;
    const [ex, ey, ez] = eye;
    const pink = mat("#F05A8C", { roughness: 0.2, metalness: 0.1 });
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.042);
    heart.bezierCurveTo(-0.07, 0.0, -0.035, 0.055, 0, 0.022);
    heart.bezierCurveTo(0.035, 0.055, 0.07, 0.0, 0, -0.042);
    const geo = new THREE.ExtrudeGeometry(heart, { depth: 0.012, bevelEnabled: false, curveSegments: 10 });
    const z = ez + 0.012;
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(geo, pink);
      m.position.set(s * ex, ey, z);
      c.head.add(m);
      rod(c.head, [s * (ex + 0.045), ey + 0.01, z], [s * 0.16, ey + 0.015, z - 0.12], 0.005, null, { m: pink });
    }
    rod(c.head, [-(ex - 0.03), ey + 0.012, z + 0.006], [ex - 0.03, ey + 0.012, z + 0.006], 0.005, null, { m: pink });
    c.eyes.forEach((e) => { e.visible = false; });
  },
};
