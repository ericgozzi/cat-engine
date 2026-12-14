// 👑 Cracker crown: a hat. The tissue-paper crown out of a Christmas cracker. How to edit: engine/content/wardrobe/README.md
export default {
  id: "crackercrown", emoji: "🎉", label: "Cracker crown", fun: true, set: "xmas",
  colors: ["#E8B931", "#D2453A", "#2F8F4E", "#3D6FC4", "#F08DB0", "#7E4FA6", "#C9CED6", "#F4F1E8", "#9FC6E8"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, mat } = kit;
    const m = mat(color, { roughness: 0.85 }).clone();
    m.side = THREE.DoubleSide;
    g.rotation.z = -0.12;                                                       // a bit askew, as they always are
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.05, 28, 1, true), m);
    band.position.y = -0.085; band.castShadow = true;
    g.add(band);
    // the points: a triangle each, round the band
    const n = 10, pts = [];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * PI * 2, a1 = ((k + 0.5) / n) * PI * 2, a2 = ((k + 1) / n) * PI * 2;
      const at = (a, r, yy) => [Math.sin(a) * r, yy, Math.cos(a) * r];
      pts.push(...at(a0, 0.172, -0.06), ...at(a1, 0.165, 0.005), ...at(a2, 0.172, -0.06));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    geo.computeVertexNormals();
    const tips = new THREE.Mesh(geo, m);
    tips.castShadow = true;
    g.add(tips);
  },
};
