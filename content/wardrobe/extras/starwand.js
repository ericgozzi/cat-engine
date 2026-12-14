// 🪄 Star wand: an extra. A wand with a glowing star at the tip, and sparkles. How to edit: engine/content/wardrobe/README.md
export default {
  id: "starwand", emoji: "🪄", label: "Star wand", fun: true, set: "xmas", slot: "hand",
  colors: ["#FFD54A", "#E9EEF2", "#F08DB0", "#9FC6E8", "#B79CFF", "#7CDB6A", "#D2453A"],
  build({ c, L, eye, color }, kit) {
    const { THREE, PI, rod, ball, group, mat } = kit;
    const g = group(c.arms[0].hand, 0, 0.0, 0.05);
    g.rotation.x = 0.5;
    rod(g, [0, -0.06, 0], [0, 0.2, 0], 0.007, "#F4F1E8");
    const m = mat(color, { roughness: 0.25, metalness: 0.4, emissive: color, emissiveIntensity: 0.6 });
    const star = (outer, inner) => {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * PI * 2, r = k % 2 ? inner : outer; if (k) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(0, r); }
      return s;
    };
    const geo = new THREE.ExtrudeGeometry(star(0.055, 0.024), { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    geo.translate(0, 0, -0.007);
    const st = new THREE.Mesh(geo, m);
    st.position.y = 0.245; st.castShadow = true;
    g.add(st);
    for (const [x, y] of [[0.06, 0.3], [-0.05, 0.31], [0.04, 0.19], [-0.06, 0.22]]) ball(g, 0.008, null, x, y, 0, 1, 1, 1, { m, shadow: false });
  },
};
