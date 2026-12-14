// ❄️ Snowflake: a hat. A headband with a sparkly snowflake on a little stem. How to edit: engine/content/wardrobe/README.md
export default {
  id: "snowflake", emoji: "❄️", label: "Snowflake", tall: true, fun: true, set: "xmas",
  colors: ["#F4F1E8", "#9FC6E8", "#C9CED6", "#E8B931", "#F08DB0", "#7E4FA6"],
  build({ g, L, y, color }, kit) {
    const { THREE, PI, rod, ball, group, mat, mix, spring } = kit;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.012, 8, 32, PI), mat(mix(color, "#2F4B7A", 0.45)));
    band.position.y = -0.15; band.scale.z = 0.9;
    g.add(band);
    const w = spring(group(g, 0, 0.02, 0), { stiffness: 0.6, drag: 0.15, weight: 0.1, tip: [0, 0.16, 0] });
    rod(w, [0, 0, 0], [0, 0.08, 0], 0.005, "#C9CED6");
    const f = group(w, 0, 0.16, 0), m = mat(color, { roughness: 0.2, metalness: 0.3, emissive: color, emissiveIntensity: 0.25 });
    for (let k = 0; k < 6; k++) {                                                // six arms, each with two little branches
      const a = (k / 6) * PI * 2, at = (r) => [Math.sin(a) * r, Math.cos(a) * r, 0];
      rod(f, [0, 0, 0], at(0.085), 0.009, null, { m });
      for (const [r, l] of [[0.045, 0.03], [0.068, 0.02]]) for (const s of [-1, 1]) {
        const [x0, y0] = at(r), b = a + s * 0.8;
        rod(f, [x0, y0, 0], [x0 + Math.sin(b) * l, y0 + Math.cos(b) * l, 0], 0.006, null, { m });
      }
      ball(f, 0.012, null, ...at(0.088), 1, 1, 1, { m, shadow: false });
    }
    ball(f, 0.02, null, 0, 0, 0, 1, 1, 0.6, { m });
  },
};
