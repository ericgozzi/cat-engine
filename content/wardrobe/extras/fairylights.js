// 💡 Fairy lights: an extra. A string of glowing bulbs round the neck. How to edit: engine/content/wardrobe/README.md
export default {
  id: "fairylights", emoji: "💡", label: "Fairy lights", fun: true, set: "xmas",
  colors: ["multi", "#FFE9A8", "#FFD54A", "#FF4A3D", "#4FC3F7", "#7CDB6A", "#FF8AD8", "#B79CFF"],   // (multi: every colour; then warm white…)
  build({ c, L, eye, color }, kit) {
    const { PI, ball, rod, mat } = kit;
    const cols = color === "multi" ? ["#FF4A3D", "#FFD54A", "#4FC3F7", "#7CDB6A", "#FF8AD8"] : [color];
    const n = 12, rx = 0.13, rz = 0.12, y = 0.42, droop = 0.14;
    const at = (k) => { const a = (k / n) * PI * 2, f = Math.max(0, Math.cos(a)); return [Math.sin(a) * rx, y - f * f * droop, Math.cos(a) * rz + f * 0.03]; };
    for (let k = 0; k < n; k++) {
      rod(c.torso, at(k), at(k + 1), 0.003, "#2F5A3A");
      const [x, yy, z] = at(k + 0.5), col = cols[k % cols.length];
      ball(c.torso, 0.024, null, x, yy - 0.012, z + 0.006, 0.85, 1.25, 0.85, { m: mat(col, { roughness: 0.2, emissive: col, emissiveIntensity: 0.9 }), shadow: false });
    }
  },
};
