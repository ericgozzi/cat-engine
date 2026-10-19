// 😇 Halo: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "halo", emoji: "😇", label: "Halo", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, mat } = kit;
    const m = mat("#FFD95A", { emissive: "#FFC93A", emissiveIntensity: 0.7, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 28), m);
    ring.rotation.x = PI / 2 - 0.15; ring.position.y = 0.11;
    g.add(ring);
  },
};
