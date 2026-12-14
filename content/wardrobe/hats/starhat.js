// 🌟 Star: a hat. A big shining star round the head: you are the star on top of the tree. How to edit: engine/content/wardrobe/README.md
export default {
  id: "starhat", emoji: "🌟", label: "Star costume", tall: true, fun: true, set: "xmas",
  colors: ["#FFD54A", "#E9EEF2", "#F08DB0", "#9FC6E8", "#D2453A", "#B79CFF", "#7CDB6A"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, mat } = kit;
    const star = (outer, inner) => {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * PI * 2, r = k % 2 ? inner : outer; if (k) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(0, r); }
      return s;
    };
    const geo = new THREE.ExtrudeGeometry(star(0.36, 0.17), { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    const m = new THREE.Mesh(geo, mat(color, { roughness: 0.35, metalness: 0.35, emissive: color, emissiveIntensity: 0.35 }));
    m.position.set(0, -0.14, -0.09); m.castShadow = true;                       // behind the head, the face in the middle
    g.add(m);
  },
};
