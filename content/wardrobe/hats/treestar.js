// ⭐ Tree-top star: a hat. A gold star that glows, on a headband: you're the top of the tree. How to edit: engine/content/wardrobe/README.md
export default {
  id: "treestar", emoji: "⭐", label: "Tree-top star", tall: true, fun: true, set: "xmas",
  colors: ["#FFD54A", "#E9EEF2", "#9FC6E8", "#F08DB0", "#D2453A", "#B79CFF"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, cyl, mat, gold } = kit;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.012, 8, 32, PI), mat("#2F8F4E"));
    band.position.y = -0.15; band.scale.z = 0.9;
    g.add(band);
    cyl(g, 0.008, 0.012, 0.06, null, 0, 0.02, 0, { seg: 8, m: gold });          // the stem
    const shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2, r = k % 2 ? 0.045 : 0.1;
      const x = Math.sin(a) * r, yy = Math.cos(a) * r;
      if (k) shape.lineTo(x, yy); else shape.moveTo(x, yy);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
    geo.translate(0, 0, -0.011);
    const star = new THREE.Mesh(geo, mat(color, { roughness: 0.3, metalness: 0.4, emissive: color, emissiveIntensity: 0.5 }));
    star.position.y = 0.17; star.castShadow = true;
    g.add(star);
  },
};
