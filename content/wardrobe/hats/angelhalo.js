// 😇 Angel's halo: a hat. A glowing halo on a little wire that bobs as they move, with sparkles. How to edit: engine/content/wardrobe/README.md
export default {
  id: "angelhalo", emoji: "😇", label: "Angel's halo", tall: true, fun: true, set: "xmas",
  colors: ["#FFD95A", "#F4F1E8", "#C9CED6", "#F08DB0", "#9FC6E8", "#B79CFF"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, rod, ball, group, mat, spring } = kit;
    const m = mat(color, { emissive: color, emissiveIntensity: 0.75, roughness: 0.3 });
    const w = spring(group(g, 0, -0.06, -0.14), { stiffness: 0.5, drag: 0.15, weight: 0.2, tip: [0, 0.2, 0.12] });
    rod(w, [0, 0, 0], [0, 0.2, 0.1], 0.004, "#E9EEF2");
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 30), m);
    ring.rotation.x = PI / 2 - 0.2; ring.position.set(0, 0.2, 0.13);
    w.add(ring);
    for (const a of [0.6, 2.2, 4.1]) ball(w, 0.012, null, Math.sin(a) * 0.15, 0.2 + Math.cos(a) * 0.03 + 0.03, 0.13 + Math.cos(a) * 0.15, 1, 1, 1, { m, shadow: false });
  },
};
