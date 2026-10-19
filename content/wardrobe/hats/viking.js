// 🪓 Viking: a hat. How to edit: engine/content/wardrobe/README.md
export default {
  id: "viking", emoji: "🪓", label: "Viking", tall: true, fun: true,
  build({ g, L, y }, kit) {
    const { cyl, mat, chain, dome } = kit;
    const metal = mat("#A7AEB6", { roughness: 0.35, metalness: 0.6 });
    dome(0.182, null, -0.13, metal);
    cyl(g, 0.172, 0.176, 0.035, null, 0, -0.135, 0, { seg: 28, m: mat("#C9A54A", { roughness: 0.4, metalness: 0.5 }) });
    for (const s of [-1, 1]) chain(g, [[s * 0.15, -0.06, 0, 0.036], [s * 0.21, -0.03, 0, 0.03], [s * 0.26, 0.04, 0, 0.022], [s * 0.28, 0.12, 0, 0.012]], "#F4ECD8");
  },
};
