// 🌿 Mistletoe: a hat. A headband with a sprig bobbing above on a wire: stand under it. How to edit: engine/content/wardrobe/README.md
export default {
  id: "mistletoe", emoji: "🌿", label: "Mistletoe", tall: true, fun: true, set: "xmas",
  build({ g, L, y }, kit) {
    const { THREE, PI, rod, group, ball, mat, spring } = kit;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.012, 8, 32, PI), mat("#D2453A"));
    band.position.y = -0.15; band.scale.z = 0.9;                                // over the top, ear to ear
    g.add(band);
    // the wire and what's on it wobble as they move
    const w = spring(group(g, 0, 0.025, 0), { stiffness: 0.55, drag: 0.12, weight: 0.15, tip: [0, 0.26, 0.07] });
    rod(w, [0, 0, 0], [0, 0.24, 0.07], 0.004, "#2F3A40");
    const s = group(w, 0, 0.24, 0.07);
    for (const [x, rz] of [[-0.035, 0.7], [0.035, -0.7], [-0.02, 0.25], [0.02, -0.25]]) {
      const leaf = ball(s, 0.032, "#5E9B45", x, -0.03, 0, 0.55, 1.4, 0.35);
      leaf.rotation.z = rz;
    }
    for (const [x, z] of [[-0.012, 0.018], [0.012, 0.018], [0, 0.03]]) ball(s, 0.013, null, x, -0.055, z, 1, 1, 1, { m: mat("#F7F4EC", { roughness: 0.25 }), shadow: false });
    for (const sx of [-1, 1]) ball(s, 0.022, "#D2453A", sx * 0.022, 0.012, 0.004, 1.2, 0.8, 0.6);   // the bow
    ball(s, 0.012, "#B23A30", 0, 0.012, 0.01);
  },
};
