// 💰 Gold chain: an extra. How to edit: engine/content/wardrobe/README.md
export default {
  id: "chain", emoji: "💰", label: "Gold chain", fun: true,
  build({ c, L, eye }, kit) {
    const { THREE, PI, cyl, gold } = kit;
    const z0 = L.top === "hoodie" ? 0.125 : 0.115; // just in front of the top
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 32), gold);
    ring.rotation.x = PI / 2 + 0.6;
    ring.position.set(0, 0.38, 0.03);
    ring.castShadow = true;
    c.torso.add(ring);
    const coin = cyl(c.torso, 0.045, 0.045, 0.014, null, 0, 0, 0, { seg: 20, m: gold });
    coin.rotation.x = PI / 2; coin.position.set(0, 0.27, z0 + 0.012);
  },
};
