// 🐊 Crocodile: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "crocodile", emoji: "🐊", label: "Crocodile", furs: ["#5E9A55", "#7FA650"],
  skull: [1.02, 0.9, 0.92], // how the round skull is stretched (x, y, z)
  head({ head, fur, out }, kit) {
    const { box, cyl, ball, shade } = kit;
    const dark = shade(fur, 0.75);
    box(head, 0.2, 0.09, 0.22, fur, 0, 0.03, 0.15, { r: 0.04 });                // the long snout
    box(head, 0.19, 0.012, 0.2, "#7A2E2E", 0, 0.06, 0.155, { r: 0.004, shadow: false }); // mouth line
    for (const s of [-1, 1]) {
      ball(head, 0.014, dark, s * 0.035, 0.125, 0.245, 1, 0.6, 1, { shadow: false });  // nostrils
      for (const z of [0.1, 0.15, 0.2, 0.245]) cyl(head, 0.011, 0, 0.025, "#FFFFFF", s * 0.093, 0.045, z, { seg: 6, shadow: false }); // teeth
      ball(head, 0.058, fur, s * 0.07, 0.26, 0.05);                                    // eye bumps
    }
    for (const z of [-0.04, 0.0]) ball(head, 0.02, dark, 0, 0.31, z); // a little ridge
    out.earMotion = "none";
    out.eyes = [0.07, 0.27, 0.125];
    out.hatY = 0.29;
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k < 8; k++) pts.push([0, -0.06 - k * 0.09, -0.06 - k * 0.075, 0.1 - k * 0.011]);
    chain(t, pts, fur);
    W.amp = 0.08;
  },
};
