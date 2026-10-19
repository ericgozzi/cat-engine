// 🏴‍☠️ Pirate: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "pirate", emoji: "🏴‍☠️", label: "Pirate", fun: true,
  build({ g, L, y }, kit) {
    const { THREE, PI, INK, box, mat, ball } = kit;
    const geo = new THREE.CylinderGeometry(0.23, 0.23, 0.07, 28, 1, false, -PI / 2, PI); // half a disc, across the head
    const m = new THREE.Mesh(geo, mat(INK));
    m.rotation.x = -PI / 2; m.position.y = -0.09; m.castShadow = true;
    g.add(m);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.007, 6, 28, PI), mat("#E8B931", { roughness: 0.35, metalness: 0.5 }));
    edge.position.set(0, -0.09, 0.036);
    g.add(edge);
    ball(g, 0.038, "#F4F1E8", 0, 0.01, 0.045, 1, 1.05, 0.35);                    // skull…
    for (const s of [-1, 1]) { const b = box(g, 0.1, 0.016, 0.01, "#F4F1E8", 0, -0.065, 0.044, { r: 0 }); b.rotation.z = s * 0.55; } // …and bones
  },
};
