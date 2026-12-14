// ✨ Tinsel: an extra. A shiny garland worn like a boa. How to edit: engine/content/wardrobe/README.md
export default {
  id: "tinsel", emoji: "✨", label: "Tinsel", fun: true, set: "xmas",
  build({ c, L, eye }, kit) {
    const { PI, ball, mat, group, spring } = kit;
    const shine = (col) => mat(col, { roughness: 0.18, metalness: 0.75 });
    const main = L.topColor === "#E8B04B" || L.topColor === "#E8B931" ? "#C9D3DC" : "#F2C84B";
    const m = [shine(main), shine(main === "#F2C84B" ? "#E8A93A" : "#E9EEF2")];
    const n = 30;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2, f = Math.max(0, Math.cos(a));
      ball(c.torso, 0.024, null, Math.sin(a) * 0.12, 0.43 - f * f * 0.03, Math.cos(a) * 0.11, 1, 1, 1, { m: m[k % 2], shadow: false });
    }
    const end = spring(group(c.torso, 0.06, 0.4, 0.11), { stiffness: 0.3, drag: 0.25, weight: 0.5, tip: [0, -0.2, 0] });   // one end hangs down the front
    for (let k = 0; k < 9; k++) ball(end, 0.022, null, Math.sin(k) * 0.006, -k * 0.024, 0, 1, 1, 1, { m: m[k % 2], shadow: false });
  },
};
