// 🧣 Christmas scarf: an extra. Red, white and green stripes, tassels on the end. How to edit: engine/content/wardrobe/README.md
export default {
  id: "xmasscarf", emoji: "🧣", label: "Christmas scarf", set: "xmas",
  build({ c, L, eye }, kit) {
    const { THREE, PI, box, group, mat, spring } = kit;
    const red = "#D2453A", white = "#F4F1E8", green = "#2F8F4E";
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.042, 10, 24), mat(red));
    ring.rotation.x = PI / 2; ring.position.y = 0.43; ring.castShadow = true;
    c.torso.add(ring);
    for (const dy of [-0.018, 0.018]) {                                           // the stripes round the neck
      const s = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.043, 10, 24), mat(dy < 0 ? green : white));
      s.rotation.x = PI / 2; s.position.y = 0.43 + dy; s.scale.z = 0.25;
      c.torso.add(s);
    }
    const end = spring(group(c.torso, 0.048, 0.32, 0.125), { stiffness: 0.35, drag: 0.3, weight: 0.5, tip: [0, -0.22, 0] });
    end.rotation.z = 0.12;
    box(end, 0.075, 0.22, 0.035, red, 0, -0.12, 0, { r: 0.015 });
    for (const [y, col] of [[-0.06, white], [-0.1, green], [-0.14, white]]) box(end, 0.078, 0.018, 0.038, col, 0, y, 0, { r: 0.006, shadow: false });
    for (let k = -2; k <= 2; k++) box(end, 0.008, 0.035, 0.008, white, k * 0.016, -0.155, 0, { r: 0.003, shadow: false });
  },
};
