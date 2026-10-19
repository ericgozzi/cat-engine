// 🦦 Otter: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "otter", emoji: "🦦", label: "Otter", furs: ["#8A5E3E", "#6E4A30", "#A47852"],
  head({ head, fur, out }, kit) {
    const { mix, nose, muzzle, roundEars, whiskers } = kit;
    muzzle(0.075, 0.11, 0.07, mix(fur, "#E8D6B8", 0.7), [1.3, 0.8, 0.8]);
    nose(0.1, 0.165, 0.025);
    whiskers(0.085, 0.16, "#E8DFD0");
    roundEars(0.15, 0.2, 0.035, fur, null);
  },
  tail({ t, fur, W }, kit) {
    const { chain } = kit;
    const pts = [];
    for (let k = 0; k < 7; k++) pts.push([0, -0.04 - k * 0.085, -0.06 - k * 0.05, 0.065 - k * 0.006]);
    chain(t, pts, fur);
    W.amp = 0.1;
  },
};
