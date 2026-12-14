// 🤵 Suit: a top. How to edit: engine/content/wardrobe/README.md
export default {
  id: "suit", emoji: "🤵", label: "Suit", sleeves: "long",
  build({ torso, body, L, trim }, kit) {
    const { box, torsoFront, shade, lum, buttons } = kit;
    const c = L.topColor;
    box(torso, 0.1, 0.17, 0.01, "#F7F4EC", 0, 0.235, 0.107, { r: 0.004 });        // the shirt in the V
    for (const s of [-1, 1]) {
      const lap = box(torso, 0.05, 0.2, 0.012, shade(c, 0.82), s * 0.065, 0.17, 0.112, { r: 0.006 });
      lap.rotation.z = -s * 0.32;                                                 // a V: wide at the shoulders
    }
    if (![L.acc, ...(L.accs || [])].some((id) => ["bowtie", "necktie", "scarf", "xmasscarf"].includes(id))) {   // (its own tie, unless there's one on)
      const tie = lum(c) < 0.25 ? "#D2453A" : "#2F3A40";
      box(torso, 0.026, 0.02, 0.012, tie, 0, 0.375, 0.11, { r: 0.004 });
      box(torso, 0.03, 0.13, 0.008, tie, 0, 0.245, 0.113, { r: 0.004 });
    }
    buttons(2, shade(c, 0.6), 0.07, 0.07);
    box(torso, 0.045, 0.025, 0.01, "#F7F4EC", 0.1, 0.26, torsoFront(0.1) + 0.002, { r: 0.003 }); // pocket square
  },
};
