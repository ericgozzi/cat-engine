// 🍭 Candy cane: an extra. A big striped candy cane in one paw. How to edit: engine/content/wardrobe/README.md
export default {
  id: "candycane", emoji: "🍭", label: "Candy cane", fun: true, set: "xmas", slot: "hand",
  colors: ["#D2453A", "#2F8F4E", "#3D6FC4", "#F08DB0", "#7E4FA6", "#E8B931"],
  build({ c, L, eye, color }, kit) {
    const { THREE, PI, cyl, ball, group, mat } = kit;
    const g = group(c.arms[0].hand, 0, 0.0, 0.055), w = "#FBF8F2";
    for (let k = 0; k < 10; k++) cyl(g, 0.013, 0.013, 0.03, k % 2 ? w : color, 0, -0.16 + k * 0.03, 0, { seg: 10, shadow: k === 0 });
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.013, 8, 16, PI), mat(color));
    hook.position.set(0.035, 0.14, 0); hook.castShadow = true;
    g.add(hook);
    for (const a of [0.5, 1.6, 2.6]) ball(g, 0.0135, w, 0.035 + Math.cos(a) * 0.035, 0.14 + Math.sin(a) * 0.035, 0, 1, 1, 0.9, { shadow: false });
    cyl(g, 0.013, 0.013, 0.03, w, 0.07, 0.11, 0, { seg: 10, shadow: false });
  },
};
