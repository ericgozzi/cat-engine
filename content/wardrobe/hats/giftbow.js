// 🎀 Gift bow: a hat. A big shiny ribbon bow on top, like a present. How to edit: engine/content/wardrobe/README.md
export default {
  id: "giftbow", emoji: "🎁", label: "Gift bow", fun: true, set: "xmas",
  colors: ["#D2453A", "#A3242F", "#2F8F4E", "#1F6B4A", "#E8B931", "#C9CED6", "#F4F1E8", "#9FC6E8", "#3D6FC4", "#F08DB0", "#7E4FA6", "#2F3A40"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, ball, group, mat } = kit;
    const m = mat(color, { roughness: 0.25, metalness: 0.35 });
    const b = group(g, 0.03, -0.02, 0.02);
    b.rotation.set(-0.25, 0, -0.2);
    b.scale.setScalar(1.4);
    for (const s of [-1, 1]) for (const [lift, len] of [[0.35, 1], [-0.25, 0.8]]) {   // four loops
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.05 * len, 0.017, 8, 18), m);
      loop.scale.set(1.25, 0.65, 1);
      loop.position.set(s * 0.055 * len, 0.02 + lift * 0.03, 0);
      loop.rotation.set(PI / 2 - lift, 0, s * 0.35);
      loop.castShadow = true;
      b.add(loop);
    }
    ball(b, 0.026, null, 0, 0.03, 0, 1, 1, 1, { m });                             // the knot
    for (const s of [-1, 1]) {                                                       // the tails, curling down the head
      const t = ball(b, 0.024, null, s * 0.05, -0.03, 0.06, 0.6, 0.25, 1.6, { m });
      t.rotation.set(0.6, s * 0.5, 0);
    }
  },
};
