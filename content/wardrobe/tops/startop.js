// ⭐ Starry top: a top. A big shiny star on the chest and little sparkles all over. How to edit: engine/content/wardrobe/README.md
export default {
  id: "startop", emoji: "⭐", label: "Starry top", sleeves: "long", fun: true, set: "xmas",
  build({ torso, body, L, trim }, kit) {
    const { THREE, PI, ball, mat, torsoFront } = kit;
    const c = L.topColor, s = ["#E8B931", "#E8B04B", "#F4F1E8"].includes(c) ? "#C9CED6" : "#FFD54A";
    const m = mat(s, { roughness: 0.25, metalness: 0.5, emissive: s, emissiveIntensity: 0.25 });
    const star = (outer, inner) => {
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * PI * 2, r = k % 2 ? inner : outer; if (k) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(0, r); }
      return s;
    };
    const big = new THREE.Mesh(new THREE.ExtrudeGeometry(star(0.075, 0.033), { depth: 0.008, bevelEnabled: false }), m);
    big.position.set(0, 0.2, torsoFront(0) + 0.002);
    torso.add(big);
    const dots = [[-0.12, 0.33], [0.13, 0.31], [-0.1, 0.1], [0.11, 0.08], [-0.04, 0.03], [0.06, 0.36], [-0.14, 0.22], [0.15, 0.18], [0.02, 0.1]];
    for (const [x, y] of dots) {
      ball(torso, 0.008, null, x, y, torsoFront(x) + 0.002, 1, 1, 0.5, { m, shadow: false });
      ball(torso, 0.008, null, -x, y + 0.02, -torsoFront(x) - 0.002, 1, 1, 0.5, { m, shadow: false });
    }
  },
};
