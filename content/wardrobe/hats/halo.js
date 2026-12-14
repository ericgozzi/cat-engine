// 😇 Halo: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "halo", emoji: "😇", label: "Halo", tall: true, fun: true,
  colors: ["#FFD95A", "#F4F1E8", "#C9CED6", "#F08DB0", "#9FC6E8", "#B79CFF"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, mat } = kit;
    const m = mat(color, { emissive: color, emissiveIntensity: 0.7, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 28), m);
    ring.rotation.x = PI / 2 - 0.15; ring.position.y = 0.11;
    g.add(ring);
  },
};
