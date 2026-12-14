// 🛌 Tartan pyjamas: trousers. Checked pyjama bottoms, for Christmas morning. How to edit: engine/content/wardrobe/README.md
export default {
  id: "pyjamas", emoji: "🛌", label: "Tartan pyjamas", set: "xmas",
  leg({ knee, L, paw, bare }, kit) {
    const { PI, SHIN, cyl, box, lum, shade } = kit;
    const pc = L.pantsColor, line = lum(pc) > 0.6 ? "#A3242F" : "#F4F1E8", dark = shade(pc, 0.7);
    cyl(knee, 0.09, 0.097, SHIN - 0.08, pc, 0, -SHIN + 0.08, 0, { seg: 14 });
    for (let k = 0; k < 4; k++) {                                               // the checks: dark bands and thin lines across…
      const y = -0.1 - k * 0.09, r = 0.0925 + k * 0.0012;
      cyl(knee, r, r, 0.034, dark, 0, y - 0.017, 0, { seg: 14, shadow: false });
      cyl(knee, r + 0.001, r + 0.001, 0.008, line, 0, y + 0.03, 0, { seg: 14, shadow: false });
    }
    for (let k = 0; k < 8; k++) {                                               // …and along
      const a = (k / 8) * PI * 2, b = box(knee, 0.009, SHIN - 0.12, 0.004, k % 2 ? line : dark, Math.sin(a) * 0.095, -SHIN + 0.1, Math.cos(a) * 0.095, { r: 0.002 });
      b.rotation.y = a;
    }
    cyl(knee, 0.1, 0.1, 0.03, dark, 0, -SHIN + 0.08, 0, { seg: 14 });
  },
};
