// 👑 Crown: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "crown", emoji: "👑", label: "Crown", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, cyl, mat, ball } = kit;
    const gold = mat("#E8B931", { roughness: 0.35, metalness: 0.55 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.06, 16, 1, true), gold);
    ring.material.side = THREE.DoubleSide;
    ring.position.y = 0.0;
    g.add(ring);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * PI * 2;
      cyl(g, 0, 0.026, 0.06, null, Math.sin(a) * 0.085, 0.03, Math.cos(a) * 0.085, { seg: 6, m: gold });
      ball(g, 0.012, "#D2453A", Math.sin(a) * 0.09, 0.0, Math.cos(a) * 0.09, 1, 1, 1, { shadow: false });
    }
  },
};
