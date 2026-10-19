// 🐷 Pig: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "pig", emoji: "🐷", label: "Pig", furs: ["#F2A7B5", "#E8C0A8", "#C9A08E"],
  head({ head, fur, out }, kit) {
    const { PI, cyl, group, ball, shade } = kit;
    const snout = cyl(head, 0.055, 0.055, 0.045, shade(fur, 0.92), 0, 0, 0, { seg: 20 });
    snout.rotation.x = PI / 2; snout.position.set(0, 0.095, 0.165);
    for (const s of [-1, 1]) ball(head, 0.012, "#8E4A5A", s * 0.02, 0.095, 0.19, 1, 1.3, 0.4, { shadow: false });
    out.ears = [-1, 1].map((s) => {
      const p = group(head, s * 0.1, 0.27, 0.02);
      p.rotation.set(0.5, 0, -s * 0.45);
      cyl(p, 0, 0.055, 0.11, fur, 0, 0, 0, { seg: 4 }).rotation.y = PI / 4;
      return p;
    });
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k <= 12; k++) { const a = k * 0.75; pts.push([Math.sin(a) * 0.035, 0.0 + Math.cos(a) * 0.035 - k * 0.004, -0.03 - k * 0.012, 0.013]); }
    chain(t, pts, fur);
    Object.assign(W, { speed: 6, amp: 0.3 });
  },
};
